import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { initDatabase, createRepositories } from '../electron/main/db/database.js';

describe('SQLite Database & Repositories', () => {
  it('supports full Projects CRUD, archiving, restoring, search, and sorting', () => {
    const db = initDatabase(':memory:');
    const repos = createRepositories(db);

    const p1 = repos.projects.create({
      name: '2024 Porsche 911 PPF',
      description: 'Full front wrap',
      customer_ref: 'CUST-001',
      status: 'draft',
    });
    const p2 = repos.projects.create({
      name: 'BMW M3 Window Tint',
      customer_ref: 'CUST-002',
      status: 'ready',
    });

    expect(p1.id).toBe(1);
    expect(p1.is_archived).toBe(0);

    // Read full project
    const loaded = repos.projects.getById(p1.id);
    expect(loaded.document_json).toBe('{"layers":[],"objects":[]}');

    // Update / rename
    const updated = repos.projects.update(p1.id, {
      name: '2024 Porsche 911 GT3 PPF',
      status: 'completed',
    });
    expect(updated.name).toBe('2024 Porsche 911 GT3 PPF');
    expect(updated.status).toBe('completed');

    // Search & filter
    const filtered = repos.projects.list({ search: 'BMW', status: 'ready' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe(p2.id);

    // Sort by name asc
    const sorted = repos.projects.list({ sortBy: 'name', sortDir: 'asc' });
    expect(sorted.map((p) => p.id)).toEqual([p1.id, p2.id]);

    // Archive & Restore
    repos.projects.archive(p1.id);
    expect(repos.projects.list({ archived: false })).toHaveLength(1);
    expect(repos.projects.list({ archived: true })).toHaveLength(1);

    const summaryAfterArchive = repos.dashboard.getSummary();
    expect(summaryAfterArchive.counts.projects).toBe(1);
    expect(summaryAfterArchive.counts.archivedProjects).toBe(1);

    repos.projects.restore(p1.id);
    expect(repos.projects.list({ archived: false })).toHaveLength(2);

    // Delete
    expect(repos.projects.remove(p2.id)).toBe(true);
    expect(repos.projects.getById(p2.id)).toBeNull();
    expect(repos.projects.remove(9999)).toBe(false);

    db.close();
  });

  it('supports Materials CRUD, filtering, and quantity tracking', () => {
    const db = initDatabase(':memory:');
    const repos = createRepositories(db);

    const ppf = repos.materials.create({
      name: 'XPEL Ultimate Plus 60in',
      type: 'ppf',
      brand: 'XPEL',
      supplier: 'AutoFilm DZ',
      unit: 'mm',
      quantity: 3,
      roll_width_mm: 1524,
      roll_length_mm: 15000,
      remaining_length_mm: 12500,
      thickness_mil: 8,
    });

    repos.materials.create({
      name: '3M Ceramic IR 20%',
      type: 'tint',
      brand: '3M',
      supplier: 'TintSupply',
      unit: 'mm',
      quantity: 2,
      roll_width_mm: 1016,
      roll_length_mm: 30000,
      remaining_length_mm: 30000,
      thickness_mil: 2,
    });

    expect(repos.materials.list({ type: 'ppf' })).toHaveLength(1);
    expect(repos.materials.list({ search: 'TintSupply' })).toHaveLength(1);

    const updated = repos.materials.update(ppf.id, { quantity: 2, remaining_length_mm: 8000 });
    expect(updated.quantity).toBe(2);
    expect(updated.remaining_length_mm).toBe(8000);

    expect(repos.materials.remove(ppf.id)).toBe(true);
    expect(repos.materials.list()).toHaveLength(1);

    db.close();
  });

  it('persists settings across database reopen and creates valid SQLite backups', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nextcut-db-test-'));
    const dbPath = path.join(tmpDir, 'nextcut.db');
    const backupPath = path.join(tmpDir, 'backup.db');

    let db = initDatabase(dbPath);
    let repos = createRepositories(db, dbPath);
    repos.settings.set('theme', 'light');
    repos.settings.set('locale', 'ar');
    repos.settings.set('units', 'cm');
    await repos.system.backupTo(backupPath);
    const info = repos.system.getDbInfo();
    expect(info.schemaVersion).toBe(7);
    db.close();

    // Reopen persisted DB
    db = initDatabase(dbPath);
    repos = createRepositories(db, dbPath);
    const settings = repos.settings.getAll();
    expect(settings.theme).toBe('light');
    expect(settings.locale).toBe('ar');
    expect(settings.units).toBe('cm');
    db.close();

    expect(fs.existsSync(backupPath)).toBe(true);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('supports prepared_cutting_jobs persistence, listing, and deletion', () => {
    const db = initDatabase(':memory:');
    const repos = createRepositories(db);

    const proj = repos.projects.create({ name: '2025 Model Y PPF' });
    const saved = repos.preparedJobs.save({
      project_id: proj.id,
      name: 'Model Y Hood — Cut Job',
      format_version: 1,
      parameters_json: JSON.stringify({ bladeOffsetMm: 0.25 }),
      job_json: JSON.stringify({ formatVersion: 1, cuttingPaths: [] }),
      total_cut_length_mm: 3250.5,
      total_travel_mm: 410.2,
      estimated_time_sec: 24.5,
      warning_count: 1,
      error_count: 0,
    });

    expect(saved.id).toBeGreaterThan(0);
    expect(saved.project_id).toBe(proj.id);

    const listAll = repos.preparedJobs.list();
    expect(listAll).toHaveLength(1);
    expect(listAll[0].project_name).toBe('2025 Model Y PPF');

    const listByProj = repos.preparedJobs.list(proj.id);
    expect(listByProj).toHaveLength(1);

    const fetched = repos.preparedJobs.getById(saved.id);
    expect(fetched.total_cut_length_mm).toBe(3250.5);

    expect(repos.preparedJobs.remove(saved.id)).toBe(true);
    expect(repos.preparedJobs.getById(saved.id)).toBeNull();
    db.close();
  });

  it('supports nesting_jobs CRUD, duplication, and transactional inventory consumption', () => {
    const db = initDatabase(':memory:');
    const repos = createRepositories(db);

    const mat = repos.materials.create({
      name: 'XPEL 60in Roll',
      type: 'ppf',
      roll_width_mm: 1524,
      roll_length_mm: 15000,
      remaining_length_mm: 5000,
      quantity: 1,
    });

    const job = repos.nestingJobs.save({
      name: 'Porsche Front PPF Nest',
      format_version: 1,
      material_id: mat.id,
      used_length_mm: 1850,
      utilization_percent: 72.5,
      placed_count: 4,
      unplaced_count: 0,
      job_json: JSON.stringify({ formatVersion: 1, placements: [] }),
    });

    expect(job.id).toBeGreaterThan(0);
    expect(repos.nestingJobs.list()).toHaveLength(1);

    const dup = repos.nestingJobs.duplicate(job.id, 'Porsche Front PPF Nest Copy');
    expect(dup.name).toBe('Porsche Front PPF Nest Copy');
    expect(repos.nestingJobs.list()).toHaveLength(2);

    // Transactional material consumption
    const consumed = repos.nestingJobs.consumeMaterial({
      nestingJobId: job.id,
      materialId: mat.id,
      lengthMm: 1850,
    });
    expect(consumed.material.remaining_length_mm).toBe(3150);
    expect(consumed.nestingJob.is_consumed).toBe(1);
    expect(consumed.nestingJob.status).toBe('finalized');

    // Prevent double consumption
    expect(() =>
      repos.nestingJobs.consumeMaterial({
        nestingJobId: job.id,
        materialId: mat.id,
        lengthMm: 1850,
      })
    ).toThrow();

    // Prevent over-consumption beyond remaining_length_mm
    expect(() =>
      repos.nestingJobs.consumeMaterial({
        nestingJobId: dup.id,
        materialId: mat.id,
        lengthMm: 9999,
      })
    ).toThrow();

    expect(repos.nestingJobs.remove(dup.id)).toBe(true);
    db.close();
  });
});
