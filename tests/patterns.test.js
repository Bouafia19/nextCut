import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { initDatabase, createRepositories } from '../electron/main/db/database.js';
import {
  calculateCalibration,
  parseDxfToSvg,
  sanitizeAndParseSvg,
  storePatternFile,
} from '../electron/main/services/pattern-service.js';
import {
  validateCalibrationPayload,
  validateGenerationPayload,
  validateManufacturerPayload,
  validateVehicleModelPayload,
} from '../shared/ipc-channels.js';
import {
  createFullBackup,
  restoreFullBackup,
  validateFullBackup,
} from '../electron/main/services/backup-service.js';

describe('Pattern Service: SVG Sanitization, DXF Parsing, Storage, Calibration', () => {
  it('sanitizes malicious SVG scripts, event handlers, and unsafe hrefs', () => {
    const malicious = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" onload="alert(1)">
        <script>fetch('https://evil.test')</script>
        <foreignObject><div>bad</div></foreignObject>
        <a href="javascript:alert(2)"><rect width="50" height="50" onclick="evil()"/></a>
        <path d="M 0 0 L 100 100" />
      </svg>
    `;
    const parsed = sanitizeAndParseSvg(malicious);
    expect(parsed.sanitizedSvg).not.toContain('<script');
    expect(parsed.sanitizedSvg).not.toContain('foreignObject');
    expect(parsed.sanitizedSvg).not.toContain('onload');
    expect(parsed.sanitizedSvg).not.toContain('onclick');
    expect(parsed.sanitizedSvg).not.toContain('javascript:');
    expect(parsed.sanitizedSvg).toContain('<path d="M 0 0 L 100 100" />');
    expect(parsed.rawWidth).toBe(200);
    expect(parsed.rawHeight).toBe(100);
    expect(parsed.explicitWidthMm).toBeNull();
  });

  it('rejects empty or malformed SVG', () => {
    expect(() => sanitizeAndParseSvg('')).toThrow();
    expect(() => sanitizeAndParseSvg('<div>not an svg</div>')).toThrow();
  });

  it('parses ASCII DXF LINE and LWPOLYLINE into SVG and rejects binary DXF', () => {
    const dxf = [
      '0', 'SECTION',
      '2', 'ENTITIES',
      '0', 'LINE', '10', '0', '20', '0', '11', '100', '21', '50',
      '0', 'LWPOLYLINE', '70', '1', '10', '10', '20', '10', '10', '20', '20', '10', '10', '20', '20', '20',
      '0', 'ENDSEC',
      '0', 'EOF',
    ].join('\n');

    const parsed = parseDxfToSvg(dxf);
    expect(parsed.entityCount).toBe(2);
    expect(parsed.sanitizedSvg).toContain('<line');
    expect(parsed.sanitizedSvg).toContain('<polygon');
    expect(parsed.rawWidth).toBe(100);
    expect(parsed.rawHeight).toBe(50);

    expect(() => parseDxfToSvg('AutoCAD Binary DXF\r\n')).toThrow();
  });

  it('stores pattern files in managed directory with UUID and SHA-256 checksum', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nextcut-pat-'));
    const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200"><rect width="400" height="200"/></svg>');

    const stored = storePatternFile({
      patternsDir: tmpDir,
      originalFilename: '../../hood.svg',
      buffer: svgBuf,
    });

    expect(stored.originalFilename).toBe('hood.svg');
    expect(stored.storedPath.startsWith(tmpDir)).toBe(true);
    expect(fs.existsSync(stored.storedPath)).toBe(true);
    expect(stored.checksum).toHaveLength(64);
    expect(stored.format).toBe('svg');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('computes precise calibration without accumulating scaling error', () => {
    const c1 = calculateCalibration({
      p1: { x: 0, y: 0 },
      p2: { x: 100, y: 0 },
      referenceMm: 500,
      rawWidth: 400,
      rawHeight: 200,
    });
    expect(c1.scaleFactor).toBe(5);
    expect(c1.calibratedWidthMm).toBe(2000);
    expect(c1.calibratedHeightMm).toBe(1000);

    expect(() =>
      calculateCalibration({ p1: { x: 5, y: 5 }, p2: { x: 5, y: 5 }, referenceMm: 100, rawWidth: 100, rawHeight: 100 })
    ).toThrow();
  });
});

describe('Vehicle & Pattern Database Repositories & IPC Validators', () => {
  it('supports Manufacturer -> Model -> Generation -> Component -> Pattern -> Versioning -> Calibration', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nextcut-patdb-'));
    const db = initDatabase(':memory:');
    const repos = createRepositories(db, ':memory:', tmpDir);

    // Seeded components exist from migration 003
    expect(repos.components.list({ category: 'ppf' }).length).toBeGreaterThanOrEqual(10);
    const customComp = repos.components.create({ name: 'Fuel Door', category: 'custom' });
    expect(customComp.is_default).toBe(0);

    // Taxonomy CRUD
    const mfg = repos.manufacturers.create({ name: 'Porsche', country: 'Germany' });
    const model = repos.models.create({ manufacturer_id: mfg.id, name: '911', code: '992', category: 'coupe' });
    const gen = repos.generations.create({ model_id: model.id, name: '992.1', start_year: 2019, end_year: 2024 });

    // Import v1
    const v1File = storePatternFile({
      patternsDir: tmpDir,
      originalFilename: 'hood_v1.svg',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 300"><rect width="500" height="300"/></svg>'),
    });
    const pat = repos.patterns.importPattern({
      generationId: gen.id,
      componentId: customComp.id,
      name: '911 Hood',
      category: 'ppf',
      storedFile: v1File,
    });
    expect(pat.versions).toHaveLength(1);
    expect(pat.calibration_status).toBe('uncalibrated');

    // Calibrate & reset
    const calibrated = repos.patterns.calibrate({
      patternId: pat.id,
      p1: { x: 0, y: 0 },
      p2: { x: 250, y: 0 },
      referenceMm: 500,
    });
    expect(calibrated.calibration_status).toBe('calibrated');
    expect(calibrated.width_mm).toBe(1000);
    expect(calibrated.height_mm).toBe(600);

    const reset = repos.patterns.resetCalibration(pat.id);
    expect(reset.calibration_status).toBe('uncalibrated');
    expect(reset.width_mm).toBeNull();

    // Import v2 (preserves v1) and reject duplicate v2
    const v2File = storePatternFile({
      patternsDir: tmpDir,
      originalFilename: 'hood_v2.svg',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300"><rect width="600" height="300"/></svg>'),
    });
    const patV2 = repos.patterns.importNewVersion({ patternId: pat.id, storedFile: v2File });
    expect(patV2.versions).toHaveLength(2);
    expect(patV2.activeVersion.version_number).toBe(2);

    expect(() => repos.patterns.importNewVersion({ patternId: pat.id, storedFile: v2File })).toThrow();

    // Activate v1 again
    const v1Id = patV2.versions.find((v) => v.version_number === 1).id;
    const reactivated = repos.patterns.activateVersion({ patternId: pat.id, versionId: v1Id });
    expect(reactivated.activeVersion.version_number).toBe(1);

    // Delete pattern
    expect(repos.patterns.remove(pat.id)).toBe(true);
    expect(repos.patterns.getById(pat.id)).toBeNull();

    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('validates vehicle and calibration IPC payloads', () => {
    expect(validateManufacturerPayload({ name: '  Audi  ', country: 'Germany' }).name).toBe('Audi');
    expect(validateVehicleModelPayload({ manufacturer_id: 1, name: 'RS6', category: 'wagon' }).category).toBe('wagon');
    expect(() => validateGenerationPayload({ model_id: 1, name: 'C8', start_year: 2024, end_year: 2020 })).toThrow();
    expect(() => validateCalibrationPayload({ patternId: 1, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 }, referenceMm: -5 })).toThrow();
  });

  it('blocks taxonomy deletion when dependent records exist and moves deleted pattern files to .trash', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nextcut-taxdel-'));
    const db = initDatabase(':memory:');
    const repos = createRepositories(db, ':memory:', tmpDir);

    const mfg = repos.manufacturers.create({ name: 'Tesla' });
    const model = repos.models.create({ manufacturer_id: mfg.id, name: 'Model 3', category: 'sedan' });
    const gen = repos.generations.create({ model_id: model.id, name: 'Highland', start_year: 2024 });

    const stored = storePatternFile({
      patternsDir: tmpDir,
      originalFilename: 'bumper.svg',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="100" height="50"/></svg>'),
    });
    const pat = repos.patterns.importPattern({
      generationId: gen.id,
      name: 'M3 Bumper',
      category: 'ppf',
      storedFile: stored,
    });

    // Blocked deletions
    expect(() => repos.manufacturers.remove(mfg.id)).toThrow(/depend on it/);
    expect(() => repos.models.remove(model.id)).toThrow(/depend on it/);
    expect(() => repos.generations.remove(gen.id)).toThrow(/assigned to it/);

    // Delete pattern -> file moved to .trash
    expect(repos.patterns.remove(pat.id)).toBe(true);
    expect(fs.existsSync(stored.storedPath)).toBe(false);
    const trashFiles = fs.readdirSync(path.join(tmpDir, '.trash'));
    expect(trashFiles).toHaveLength(1);

    // Now taxonomy can be deleted bottom-up
    expect(repos.generations.remove(gen.id)).toBe(true);
    expect(repos.models.remove(model.id)).toBe(true);
    expect(repos.manufacturers.remove(mfg.id)).toBe(true);

    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates and restores complete application backups (.ncbak) with DB and pattern files', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nextcut-fullbak-'));
    const dbPath = path.join(tmpRoot, 'nextcut.db');
    const patternsDir = path.join(tmpRoot, 'patterns');
    const backupPath = path.join(tmpRoot, 'app.ncbak');

    let db = initDatabase(dbPath);
    let repos = createRepositories(db, dbPath, patternsDir);

    const stored = storePatternFile({
      patternsDir,
      originalFilename: 'door.svg',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect width="200" height="100"/></svg>'),
    });
    repos.patterns.importPattern({ name: 'Door PPF', category: 'ppf', storedFile: stored });

    const bakRes = await createFullBackup({ db, patternsDir, destPath: backupPath });
    expect(bakRes.patternCount).toBe(1);
    expect(validateFullBackup(backupPath).patterns).toHaveLength(1);

    // Mutate state after backup
    repos.patterns.importPattern({
      name: 'Extra Pattern',
      category: 'tint',
      storedFile: storePatternFile({
        patternsDir,
        originalFilename: 'extra.svg',
        buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"><rect width="50" height="50"/></svg>'),
      }),
    });
    expect(repos.patterns.list()).toHaveLength(2);

    // Restore from backup
    const restoreRes = restoreFullBackup({
      srcPath: backupPath,
      activeDbPath: dbPath,
      patternsDir,
      closeDb: () => db.close(),
      reopenDb: () => {
        db = initDatabase(dbPath);
        repos = createRepositories(db, dbPath, patternsDir);
      },
    });
    expect(restoreRes.restoredPatterns).toBe(1);
    expect(repos.patterns.list()).toHaveLength(1);
    expect(repos.patterns.list()[0].name).toBe('Door PPF');

    db.close();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });
});
