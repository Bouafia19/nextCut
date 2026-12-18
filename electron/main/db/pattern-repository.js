/**
 * @fileoverview Parameterized SQLite repositories for Vehicles, Components, Patterns, Versioning, and Calibration.
 */
import fs from 'node:fs';
import path from 'node:path';
import { calculateCalibration, sanitizeAndParseSvg } from '../services/pattern-service.js';

/**
 * Moves a managed pattern file to `.trash` inside `patternsDir`, verifying no path traversal or symlink escape.
 * @param {string} storedPath
 * @param {string} patternsDir
 */
function moveManagedFileToTrash(storedPath, patternsDir) {
  if (!storedPath || !patternsDir) return;
  const resolvedRoot = path.resolve(patternsDir);
  if (!fs.existsSync(resolvedRoot)) return;
  const realRoot = fs.realpathSync(resolvedRoot);
  const resolvedTarget = path.resolve(storedPath);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Refusing to delete file outside managed patterns directory.');
  }
  if (!fs.existsSync(resolvedTarget)) return;
  const lstat = fs.lstatSync(resolvedTarget);
  if (lstat.isSymbolicLink()) {
    throw new Error('Refusing to follow symbolic link in pattern storage.');
  }
  const realTarget = fs.realpathSync(resolvedTarget);
  if (!realTarget.startsWith(realRoot + path.sep)) {
    throw new Error('Refusing to delete file resolving outside managed patterns directory.');
  }
  const trashDir = path.join(realRoot, '.trash');
  fs.mkdirSync(trashDir, { recursive: true });
  const dest = path.join(trashDir, `${Date.now()}-${path.basename(realTarget)}`);
  fs.renameSync(realTarget, dest);
}

/**
 * Creates vehicle & pattern repositories bound to a SQLite database instance.
 * @param {import('better-sqlite3').Database} db
 * @param {(entityType: string, entityId: number | null, action: string, summary: string) => void} logActivity
 * @param {string} [patternsDir='']
 */
export function createPatternRepositories(db, logActivity, patternsDir = '') {
  return {
    manufacturers: {
      list({ search = '', activeOnly = false } = {}) {
        const conditions = ['1 = 1'];
        const params = [];
        if (activeOnly) conditions.push('is_active = 1');
        if (search.trim()) {
          conditions.push('(name LIKE ? OR country LIKE ?)');
          const term = `%${search.trim()}%`;
          params.push(term, term);
        }
        return db
          .prepare(`SELECT * FROM manufacturers WHERE ${conditions.join(' AND ')} ORDER BY name COLLATE NOCASE ASC`)
          .all(...params);
      },

      create({ name, country = '', logo_data = '', notes = '', is_active = 1 }) {
        const info = db
          .prepare(
            `INSERT INTO manufacturers (name, country, logo_data, notes, is_active)
             VALUES (?, ?, ?, ?, ?)`
          )
          .run(name, country, logo_data, notes, is_active ? 1 : 0);
        const created = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(info.lastInsertRowid);
        logActivity('manufacturer', created.id, 'created', `Added manufacturer "${created.name}"`);
        return created;
      },

      update(id, updates) {
        const existing = db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(id);
        if (!existing) return null;
        db.prepare(
          `UPDATE manufacturers
           SET name = ?, country = ?, logo_data = ?, notes = ?, is_active = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          updates.name ?? existing.name,
          updates.country ?? existing.country,
          updates.logo_data ?? existing.logo_data,
          updates.notes ?? existing.notes,
          updates.is_active !== undefined ? (updates.is_active ? 1 : 0) : existing.is_active,
          id
        );
        return db.prepare('SELECT * FROM manufacturers WHERE id = ?').get(id);
      },

      remove(id) {
        const mfg = db.prepare('SELECT id, name FROM manufacturers WHERE id = ?').get(id);
        if (!mfg) return false;
        const dep = db
          .prepare('SELECT COUNT(*) AS count FROM vehicle_models WHERE manufacturer_id = ?')
          .get(id);
        if (dep.count > 0) {
          throw new Error(
            `Cannot delete manufacturer "${mfg.name}": ${dep.count} vehicle model(s) depend on it.`
          );
        }
        const info = db.prepare('DELETE FROM manufacturers WHERE id = ?').run(id);
        return info.changes > 0;
      },
    },

    models: {
      list({ manufacturerId = null, search = '', category = 'all' } = {}) {
        const conditions = ['1 = 1'];
        const params = [];
        if (manufacturerId) {
          conditions.push('m.manufacturer_id = ?');
          params.push(manufacturerId);
        }
        if (category && category !== 'all') {
          conditions.push('m.category = ?');
          params.push(category);
        }
        if (search.trim()) {
          conditions.push('(m.name LIKE ? OR m.code LIKE ?)');
          const term = `%${search.trim()}%`;
          params.push(term, term);
        }
        return db
          .prepare(
            `SELECT m.*, mf.name AS manufacturer_name
             FROM vehicle_models m
             JOIN manufacturers mf ON mf.id = m.manufacturer_id
             WHERE ${conditions.join(' AND ')}
             ORDER BY mf.name COLLATE NOCASE ASC, m.name COLLATE NOCASE ASC`
          )
          .all(...params);
      },

      create({ manufacturer_id, name, code = '', category = 'sedan', body_type = '', notes = '' }) {
        const info = db
          .prepare(
            `INSERT INTO vehicle_models (manufacturer_id, name, code, category, body_type, notes)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(manufacturer_id, name, code, category, body_type, notes);
        return db.prepare('SELECT * FROM vehicle_models WHERE id = ?').get(info.lastInsertRowid);
      },

      update(id, updates) {
        const existing = db.prepare('SELECT * FROM vehicle_models WHERE id = ?').get(id);
        if (!existing) return null;
        db.prepare(
          `UPDATE vehicle_models
           SET manufacturer_id = ?, name = ?, code = ?, category = ?, body_type = ?, notes = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          updates.manufacturer_id ?? existing.manufacturer_id,
          updates.name ?? existing.name,
          updates.code ?? existing.code,
          updates.category ?? existing.category,
          updates.body_type ?? existing.body_type,
          updates.notes ?? existing.notes,
          id
        );
        return db.prepare('SELECT * FROM vehicle_models WHERE id = ?').get(id);
      },

      remove(id) {
        const model = db.prepare('SELECT id, name FROM vehicle_models WHERE id = ?').get(id);
        if (!model) return false;
        const dep = db
          .prepare('SELECT COUNT(*) AS count FROM vehicle_generations WHERE model_id = ?')
          .get(id);
        if (dep.count > 0) {
          throw new Error(
            `Cannot delete model "${model.name}": ${dep.count} generation(s) depend on it.`
          );
        }
        const info = db.prepare('DELETE FROM vehicle_models WHERE id = ?').run(id);
        return info.changes > 0;
      },
    },

    generations: {
      list({ modelId = null } = {}) {
        if (modelId) {
          return db
            .prepare('SELECT * FROM vehicle_generations WHERE model_id = ? ORDER BY start_year DESC, name ASC')
            .all(modelId);
        }
        return db
          .prepare(
            `SELECT g.*, m.name AS model_name, mf.name AS manufacturer_name
             FROM vehicle_generations g
             JOIN vehicle_models m ON m.id = g.model_id
             JOIN manufacturers mf ON mf.id = m.manufacturer_id
             ORDER BY mf.name ASC, m.name ASC, g.start_year DESC`
          )
          .all();
      },

      create({ model_id, name, start_year = null, end_year = null, facelift_info = '', notes = '' }) {
        const info = db
          .prepare(
            `INSERT INTO vehicle_generations (model_id, name, start_year, end_year, facelift_info, notes)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(model_id, name, start_year, end_year, facelift_info, notes);
        return db.prepare('SELECT * FROM vehicle_generations WHERE id = ?').get(info.lastInsertRowid);
      },

      update(id, updates) {
        const existing = db.prepare('SELECT * FROM vehicle_generations WHERE id = ?').get(id);
        if (!existing) return null;
        db.prepare(
          `UPDATE vehicle_generations
           SET model_id = ?, name = ?, start_year = ?, end_year = ?, facelift_info = ?, notes = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          updates.model_id ?? existing.model_id,
          updates.name ?? existing.name,
          updates.start_year !== undefined ? updates.start_year : existing.start_year,
          updates.end_year !== undefined ? updates.end_year : existing.end_year,
          updates.facelift_info ?? existing.facelift_info,
          updates.notes ?? existing.notes,
          id
        );
        return db.prepare('SELECT * FROM vehicle_generations WHERE id = ?').get(id);
      },

      remove(id) {
        const gen = db.prepare('SELECT id, name FROM vehicle_generations WHERE id = ?').get(id);
        if (!gen) return false;
        const dep = db
          .prepare('SELECT COUNT(*) AS count FROM patterns WHERE generation_id = ?')
          .get(id);
        if (dep.count > 0) {
          throw new Error(
            `Cannot delete generation "${gen.name}": ${dep.count} pattern(s) are assigned to it.`
          );
        }
        const info = db.prepare('DELETE FROM vehicle_generations WHERE id = ?').run(id);
        return info.changes > 0;
      },
    },

    components: {
      list({ category = 'all' } = {}) {
        if (category && category !== 'all') {
          return db
            .prepare('SELECT * FROM vehicle_components WHERE category = ? ORDER BY is_default DESC, name ASC')
            .all(category);
        }
        return db.prepare('SELECT * FROM vehicle_components ORDER BY category ASC, is_default DESC, name ASC').all();
      },

      create({ name, category = 'custom', notes = '' }) {
        const info = db
          .prepare('INSERT INTO vehicle_components (name, category, is_default, notes) VALUES (?, ?, 0, ?)')
          .run(name, category, notes);
        return db.prepare('SELECT * FROM vehicle_components WHERE id = ?').get(info.lastInsertRowid);
      },

      remove(id) {
        const info = db.prepare('DELETE FROM vehicle_components WHERE id = ? AND is_default = 0').run(id);
        return info.changes > 0;
      },
    },

    patterns: {
      list({ manufacturerId = null, modelId = null, generationId = null, componentId = null, category = 'all', search = '' } = {}) {
        const conditions = ['1 = 1'];
        const params = [];

        if (generationId) {
          conditions.push('p.generation_id = ?');
          params.push(generationId);
        } else if (modelId) {
          conditions.push('g.model_id = ?');
          params.push(modelId);
        } else if (manufacturerId) {
          conditions.push('m.manufacturer_id = ?');
          params.push(manufacturerId);
        }

        if (componentId) {
          conditions.push('p.component_id = ?');
          params.push(componentId);
        }
        if (category && category !== 'all') {
          conditions.push('p.category = ?');
          params.push(category);
        }
        if (search.trim()) {
          conditions.push('(p.name LIKE ? OR p.notes LIKE ? OR c.name LIKE ?)');
          const term = `%${search.trim()}%`;
          params.push(term, term, term);
        }

        return db
          .prepare(
            `SELECT p.*,
                    c.name AS component_name,
                    g.name AS generation_name,
                    m.name AS model_name,
                    mf.name AS manufacturer_name,
                    pv.version_number AS active_version_number,
                    pv.file_format AS active_file_format,
                    pv.original_filename AS active_filename
             FROM patterns p
             LEFT JOIN vehicle_components c ON c.id = p.component_id
             LEFT JOIN vehicle_generations g ON g.id = p.generation_id
             LEFT JOIN vehicle_models m ON m.id = g.model_id
             LEFT JOIN manufacturers mf ON mf.id = m.manufacturer_id
             LEFT JOIN pattern_versions pv ON pv.id = p.active_version_id
             WHERE ${conditions.join(' AND ')}
             ORDER BY p.updated_at DESC, p.id DESC`
          )
          .all(...params);
      },

      getById(id) {
        const pattern = db
          .prepare(
            `SELECT p.*,
                    c.name AS component_name,
                    g.name AS generation_name,
                    m.name AS model_name,
                    mf.name AS manufacturer_name
             FROM patterns p
             LEFT JOIN vehicle_components c ON c.id = p.component_id
             LEFT JOIN vehicle_generations g ON g.id = p.generation_id
             LEFT JOIN vehicle_models m ON m.id = g.model_id
             LEFT JOIN manufacturers mf ON mf.id = m.manufacturer_id
             WHERE p.id = ?`
          )
          .get(id);
        if (!pattern) return null;

        const versions = db
          .prepare('SELECT * FROM pattern_versions WHERE pattern_id = ? ORDER BY version_number DESC')
          .all(id);
        const activeVersion = versions.find((v) => v.id === pattern.active_version_id) || versions[0] || null;
        const calibrations = db
          .prepare('SELECT * FROM pattern_calibrations WHERE pattern_id = ? ORDER BY id DESC LIMIT 10')
          .all(id);

        return {
          ...pattern,
          activeVersion,
          versions,
          calibrations,
        };
      },

      findByChecksum(checksum) {
        return db
          .prepare(
            `SELECT pv.id, pv.pattern_id, pv.version_number, p.name AS pattern_name
             FROM pattern_versions pv
             JOIN patterns p ON p.id = pv.pattern_id
             WHERE pv.checksum = ?
             LIMIT 1`
          )
          .get(checksum) || null;
      },

      importPattern({ generationId = null, componentId = null, name, category, notes = '', storedFile }) {
        const tx = db.transaction(() => {
          const hasExplicitMm =
            storedFile.explicitWidthMm !== null && storedFile.explicitHeightMm !== null;

          const pInfo = db
            .prepare(
              `INSERT INTO patterns
                (generation_id, component_id, name, category, source_format, calibration_scale, width_mm, height_mm, calibration_status, notes)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              generationId,
              componentId,
              name,
              category,
              storedFile.format,
              1.0,
              hasExplicitMm ? storedFile.explicitWidthMm : null,
              hasExplicitMm ? storedFile.explicitHeightMm : null,
              hasExplicitMm ? 'calibrated' : 'uncalibrated',
              notes
            );
          const patternId = Number(pInfo.lastInsertRowid);

          const vInfo = db
            .prepare(
              `INSERT INTO pattern_versions
                (pattern_id, version_number, svg_content, checksum, notes, original_filename, stored_path, file_format, file_size, is_active)
               VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, 1)`
            )
            .run(
              patternId,
              storedFile.sanitizedSvg,
              storedFile.checksum,
              notes,
              storedFile.originalFilename,
              storedFile.storedPath,
              storedFile.format,
              storedFile.fileSize
            );
          const versionId = Number(vInfo.lastInsertRowid);

          db.prepare('UPDATE patterns SET active_version_id = ? WHERE id = ?').run(versionId, patternId);
          logActivity('pattern', patternId, 'imported', `Imported pattern "${name}" (${storedFile.format.toUpperCase()})`);
          return patternId;
        });

        const id = tx();
        return this.getById(id);
      },

      importNewVersion({ patternId, notes = '', storedFile }) {
        const tx = db.transaction(() => {
          const existing = db.prepare('SELECT * FROM patterns WHERE id = ?').get(patternId);
          if (!existing) throw new Error('Pattern not found.');

          const dup = db
            .prepare('SELECT id, version_number FROM pattern_versions WHERE pattern_id = ? AND checksum = ?')
            .get(patternId, storedFile.checksum);
          if (dup) {
            throw new Error(`Duplicate file: identical to version v${dup.version_number}.`);
          }

          const maxRow = db
            .prepare('SELECT COALESCE(MAX(version_number), 0) AS maxVer FROM pattern_versions WHERE pattern_id = ?')
            .get(patternId);
          const nextVer = maxRow.maxVer + 1;

          db.prepare('UPDATE pattern_versions SET is_active = 0 WHERE pattern_id = ?').run(patternId);

          const vInfo = db
            .prepare(
              `INSERT INTO pattern_versions
                (pattern_id, version_number, svg_content, checksum, notes, original_filename, stored_path, file_format, file_size, is_active)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
            )
            .run(
              patternId,
              nextVer,
              storedFile.sanitizedSvg,
              storedFile.checksum,
              notes,
              storedFile.originalFilename,
              storedFile.storedPath,
              storedFile.format,
              storedFile.fileSize
            );
          const versionId = Number(vInfo.lastInsertRowid);

          db.prepare(
            `UPDATE patterns
             SET active_version_id = ?, source_format = ?, calibration_status = 'uncalibrated',
                 width_mm = NULL, height_mm = NULL, calibration_scale = 1.0, updated_at = datetime('now')
             WHERE id = ?`
          ).run(versionId, storedFile.format, patternId);

          logActivity('pattern', patternId, 'version_added', `Imported v${nextVer} for "${existing.name}"`);
        });

        tx();
        return this.getById(patternId);
      },

      activateVersion({ patternId, versionId }) {
        const tx = db.transaction(() => {
          const ver = db
            .prepare('SELECT * FROM pattern_versions WHERE id = ? AND pattern_id = ?')
            .get(versionId, patternId);
          if (!ver) throw new Error('Pattern version not found.');

          db.prepare('UPDATE pattern_versions SET is_active = 0 WHERE pattern_id = ?').run(patternId);
          db.prepare('UPDATE pattern_versions SET is_active = 1 WHERE id = ?').run(versionId);
          db.prepare(
            `UPDATE patterns
             SET active_version_id = ?, source_format = ?, updated_at = datetime('now')
             WHERE id = ?`
          ).run(versionId, ver.file_format, patternId);
        });

        tx();
        return this.getById(patternId);
      },

      calibrate({ patternId, p1, p2, referenceMm }) {
        const pattern = this.getById(patternId);
        if (!pattern || !pattern.activeVersion) {
          throw new Error('Pattern or active version not found.');
        }

        const parsed = sanitizeAndParseSvg(pattern.activeVersion.svg_content);
        const calc = calculateCalibration({
          p1,
          p2,
          referenceMm,
          rawWidth: parsed.rawWidth,
          rawHeight: parsed.rawHeight,
        });

        const tx = db.transaction(() => {
          db.prepare(
            `INSERT INTO pattern_calibrations
              (pattern_id, version_id, point1_x, point1_y, point2_x, point2_y, pixel_distance, reference_mm, scale_factor, calibrated_width_mm, calibrated_height_mm)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            patternId,
            pattern.activeVersion.id,
            p1.x,
            p1.y,
            p2.x,
            p2.y,
            calc.pixelDistance,
            calc.referenceMm,
            calc.scaleFactor,
            calc.calibratedWidthMm,
            calc.calibratedHeightMm
          );

          db.prepare(
            `UPDATE patterns
             SET calibration_scale = ?, width_mm = ?, height_mm = ?, calibration_status = 'calibrated', updated_at = datetime('now')
             WHERE id = ?`
          ).run(calc.scaleFactor, calc.calibratedWidthMm, calc.calibratedHeightMm, patternId);

          logActivity(
            'pattern',
            patternId,
            'calibrated',
            `Calibrated "${pattern.name}" (${calc.calibratedWidthMm} × ${calc.calibratedHeightMm} mm)`
          );
        });

        tx();
        return this.getById(patternId);
      },

      resetCalibration(patternId) {
        const existing = db.prepare('SELECT id, name FROM patterns WHERE id = ?').get(patternId);
        if (!existing) return null;
        db.prepare(
          `UPDATE patterns
           SET calibration_scale = 1.0, width_mm = NULL, height_mm = NULL,
               calibration_status = 'uncalibrated', updated_at = datetime('now')
           WHERE id = ?`
        ).run(patternId);
        logActivity('pattern', patternId, 'calibration_reset', `Reset calibration for "${existing.name}"`);
        return this.getById(patternId);
      },

      remove(id) {
        const existing = db.prepare('SELECT id, name FROM patterns WHERE id = ?').get(id);
        if (!existing) return false;
        const versions = db
          .prepare('SELECT stored_path FROM pattern_versions WHERE pattern_id = ?')
          .all(id);

        const tx = db.transaction(() => {
          const info = db.prepare('DELETE FROM patterns WHERE id = ?').run(id);
          if (info.changes > 0) {
            logActivity('pattern', id, 'deleted', `Deleted pattern "${existing.name}"`);
            return true;
          }
          return false;
        });

        const deleted = tx();
        if (deleted && patternsDir) {
          for (const ver of versions) {
            moveManagedFileToTrash(ver.stored_path, patternsDir);
          }
        }
        return deleted;
      },
    },
  };
}
