/**
 * @fileoverview SQLite database manager with WAL mode, migrations, and parameterized repositories.
 */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { MIGRATIONS } from './migrations.js';
import { createPatternRepositories } from './pattern-repository.js';

/**
 * Opens the SQLite database, enables WAL and foreign keys, and runs pending migrations.
 * @param {string} dbPath - Absolute path to the SQLite file (or ':memory:' for tests).
 * @returns {import('better-sqlite3').Database}
 */
export function initDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  runMigrations(db, dbPath);
  return db;
}

/**
 * Runs any unapplied migrations inside a transaction.
 * @param {import('better-sqlite3').Database} db
 * @param {string} dbPath
 */
export function runMigrations(db, dbPath) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all();
  const appliedVersions = new Set(appliedRows.map((row) => row.version));
  const pending = MIGRATIONS.filter((m) => !appliedVersions.has(m.version));

  if (pending.length > 0 && dbPath !== ':memory:' && fs.existsSync(dbPath)) {
    const stat = fs.statSync(dbPath);
    if (stat.size > 0) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      fs.copyFileSync(dbPath, `${dbPath}.bak.${stamp}`);
    }
  }

  const insertMigration = db.prepare(
    'INSERT INTO schema_migrations (version, name) VALUES (?, ?)'
  );

  for (const migration of pending) {
    const applyTx = db.transaction(() => {
      migration.up(db);
      insertMigration.run(migration.version, migration.name);
    });
    applyTx();
  }
}

/**
 * Creates repository helpers bound to a SQLite database instance.
 * @param {import('better-sqlite3').Database} db
 * @param {string} [dbPath=':memory:']
 */
export function createRepositories(db, dbPath = ':memory:', patternsDir = '') {
  const logActivity = (entityType, entityId, action, summary) => {
    db.prepare(
      'INSERT INTO activity_log (entity_type, entity_id, action, summary) VALUES (?, ?, ?, ?)'
    ).run(entityType, entityId, action, summary);
  };

  const patternRepos = createPatternRepositories(db, logActivity, patternsDir);

  return {
    ...patternRepos,
    settings: {
      /**
       * @returns {Record<string, unknown>}
       */
      getAll() {
        const rows = db.prepare('SELECT key, value FROM app_settings').all();
        const result = {};
        for (const row of rows) {
          try {
            result[row.key] = JSON.parse(row.value);
          } catch {
            result[row.key] = row.value;
          }
        }
        return result;
      },

      /**
       * @param {string} key
       * @param {unknown} value
       */
      set(key, value) {
        const serialized = JSON.stringify(value);
        db.prepare(`
          INSERT INTO app_settings (key, value, updated_at)
          VALUES (?, ?, datetime('now'))
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = datetime('now')
        `).run(key, serialized);
        return { key, value };
      },
    },

    projects: {
      /**
       * Lists projects with optional search, status, archive filter, and sorting.
       * @param {{ search?: string, status?: string, archived?: boolean, sortBy?: string, sortDir?: string, limit?: number }} [opts]
       */
      list(opts = {}) {
        const {
          search = '',
          status = 'all',
          archived = false,
          sortBy = 'updated_at',
          sortDir = 'desc',
          limit = 200,
        } = opts;

        const conditions = ['is_archived = ?'];
        const params = [archived ? 1 : 0];

        if (status && status !== 'all') {
          conditions.push('status = ?');
          params.push(status);
        }

        if (search && search.trim()) {
          conditions.push('(name LIKE ? OR description LIKE ? OR customer_ref LIKE ?)');
          const term = `%${search.trim()}%`;
          params.push(term, term, term);
        }

        const sortCol = sortBy === 'name' ? 'name COLLATE NOCASE' : 'updated_at';
        const direction = sortDir === 'asc' ? 'ASC' : 'DESC';
        params.push(limit);

        return db
          .prepare(
            `SELECT id, name, description, customer_ref, status, is_archived, created_at, updated_at
             FROM projects
             WHERE ${conditions.join(' AND ')}
             ORDER BY ${sortCol} ${direction}, id DESC
             LIMIT ?`
          )
          .all(...params);
      },

      /**
       * Fetches a single project including its saved document_json.
       * @param {number} id
       */
      getById(id) {
        return db
          .prepare(
            `SELECT id, name, description, customer_ref, document_json, status, is_archived, created_at, updated_at
             FROM projects WHERE id = ?`
          )
          .get(id) || null;
      },

      /**
       * @param {{ name: string, description?: string, customer_ref?: string, status?: string }} data
       */
      create({ name, description = '', customer_ref = '', status = 'draft' }) {
        const info = db
          .prepare(
            `INSERT INTO projects (name, description, customer_ref, status, is_archived)
             VALUES (?, ?, ?, ?, 0)`
          )
          .run(name, description, customer_ref, status);
        const created = this.getById(Number(info.lastInsertRowid));
        logActivity('project', created.id, 'created', `Created project "${created.name}"`);
        return created;
      },

      /**
       * @param {number} id
       * @param {{ name?: string, description?: string, customer_ref?: string, status?: string, document_json?: string }} updates
       */
      update(id, updates) {
        const existing = this.getById(id);
        if (!existing) return null;

        const nextName = updates.name !== undefined ? updates.name : existing.name;
        const nextDesc = updates.description !== undefined ? updates.description : existing.description;
        const nextRef = updates.customer_ref !== undefined ? updates.customer_ref : existing.customer_ref;
        const nextStatus = updates.status !== undefined ? updates.status : existing.status;
        const nextDoc = updates.document_json !== undefined ? updates.document_json : existing.document_json;

        db.prepare(
          `UPDATE projects
           SET name = ?, description = ?, customer_ref = ?, status = ?, document_json = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextName, nextDesc, nextRef, nextStatus, nextDoc, id);

        const updated = this.getById(id);
        logActivity('project', id, 'updated', `Updated project "${updated.name}"`);
        return updated;
      },

      /**
       * @param {number} id
       */
      archive(id) {
        const existing = this.getById(id);
        if (!existing) return null;
        db.prepare(
          `UPDATE projects SET is_archived = 1, updated_at = datetime('now') WHERE id = ?`
        ).run(id);
        logActivity('project', id, 'archived', `Archived project "${existing.name}"`);
        return this.getById(id);
      },

      /**
       * @param {number} id
       */
      restore(id) {
        const existing = this.getById(id);
        if (!existing) return null;
        db.prepare(
          `UPDATE projects SET is_archived = 0, updated_at = datetime('now') WHERE id = ?`
        ).run(id);
        logActivity('project', id, 'restored', `Restored project "${existing.name}"`);
        return this.getById(id);
      },

      /**
       * @param {number} id
       * @returns {boolean}
       */
      remove(id) {
        const existing = this.getById(id);
        if (!existing) return false;
        const info = db.prepare('DELETE FROM projects WHERE id = ?').run(id);
        if (info.changes > 0) {
          logActivity('project', id, 'deleted', `Deleted project "${existing.name}"`);
          return true;
        }
        return false;
      },
    },

    materials: {
      /**
       * @param {{ search?: string, type?: string }} [opts]
       */
      list(opts = {}) {
        const { search = '', type = 'all' } = opts;
        const conditions = ['1 = 1'];
        const params = [];

        if (type && type !== 'all') {
          conditions.push('type = ?');
          params.push(type);
        }

        if (search && search.trim()) {
          conditions.push('(name LIKE ? OR brand LIKE ? OR supplier LIKE ?)');
          const term = `%${search.trim()}%`;
          params.push(term, term, term);
        }

        return db
          .prepare(
            `SELECT id, name, type, brand, supplier, unit, quantity, roll_width_mm, roll_length_mm,
                    remaining_length_mm, thickness_mil, notes, created_at, updated_at
             FROM materials
             WHERE ${conditions.join(' AND ')}
             ORDER BY updated_at DESC, id DESC`
          )
          .all(...params);
      },

      /**
       * @param {number} id
       */
      getById(id) {
        return db
          .prepare(
            `SELECT id, name, type, brand, supplier, unit, quantity, roll_width_mm, roll_length_mm,
                    remaining_length_mm, thickness_mil, notes, created_at, updated_at
             FROM materials WHERE id = ?`
          )
          .get(id) || null;
      },

      /**
       * @param {Record<string, unknown>} data
       */
      create(data) {
        const info = db
          .prepare(
            `INSERT INTO materials
              (name, type, brand, supplier, unit, quantity, roll_width_mm, roll_length_mm, remaining_length_mm, thickness_mil, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            data.name,
            data.type,
            data.brand ?? '',
            data.supplier ?? '',
            data.unit ?? 'mm',
            data.quantity ?? 1,
            data.roll_width_mm,
            data.roll_length_mm,
            data.remaining_length_mm ?? data.roll_length_mm,
            data.thickness_mil ?? null,
            data.notes ?? ''
          );
        const created = this.getById(Number(info.lastInsertRowid));
        logActivity('material', created.id, 'created', `Added material "${created.name}"`);
        return created;
      },

      /**
       * @param {number} id
       * @param {Record<string, unknown>} updates
       */
      update(id, updates) {
        const existing = this.getById(id);
        if (!existing) return null;

        db.prepare(
          `UPDATE materials
           SET name = ?, type = ?, brand = ?, supplier = ?, unit = ?, quantity = ?,
               roll_width_mm = ?, roll_length_mm = ?, remaining_length_mm = ?,
               thickness_mil = ?, notes = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          updates.name ?? existing.name,
          updates.type ?? existing.type,
          updates.brand ?? existing.brand,
          updates.supplier ?? existing.supplier,
          updates.unit ?? existing.unit,
          updates.quantity ?? existing.quantity,
          updates.roll_width_mm ?? existing.roll_width_mm,
          updates.roll_length_mm ?? existing.roll_length_mm,
          updates.remaining_length_mm ?? existing.remaining_length_mm,
          updates.thickness_mil !== undefined ? updates.thickness_mil : existing.thickness_mil,
          updates.notes ?? existing.notes,
          id
        );
        const updated = this.getById(id);
        logActivity('material', id, 'updated', `Updated material "${updated.name}"`);
        return updated;
      },

      /**
       * @param {number} id
       * @returns {boolean}
       */
      remove(id) {
        const existing = this.getById(id);
        if (!existing) return false;
        const info = db.prepare('DELETE FROM materials WHERE id = ?').run(id);
        if (info.changes > 0) {
          logActivity('material', id, 'deleted', `Deleted material "${existing.name}"`);
          return true;
        }
        return false;
      },
    },

    dashboard: {
      getSummary() {
        const activeProjects = db
          .prepare('SELECT COUNT(*) AS count FROM projects WHERE is_archived = 0')
          .get().count;
        const archivedProjects = db
          .prepare('SELECT COUNT(*) AS count FROM projects WHERE is_archived = 1')
          .get().count;
        const patternCount = db.prepare('SELECT COUNT(*) AS count FROM patterns').get().count;
        const materialCount = db.prepare('SELECT COUNT(*) AS count FROM materials').get().count;
        const jobCount = db.prepare('SELECT COUNT(*) AS count FROM cutting_jobs').get().count;

        const recentProjects = db
          .prepare(
            `SELECT id, name, description, customer_ref, status, updated_at
             FROM projects
             WHERE is_archived = 0
             ORDER BY updated_at DESC, id DESC
             LIMIT 5`
          )
          .all();

        const recentJobs = db
          .prepare('SELECT id, status, is_simulated, created_at FROM cutting_jobs ORDER BY created_at DESC LIMIT 5')
          .all();

        const recentActivity = db
          .prepare('SELECT id, entity_type, entity_id, action, summary, created_at FROM activity_log ORDER BY id DESC LIMIT 8')
          .all();

        const license = db
          .prepare('SELECT status, expires_at, device_id FROM licensing_state WHERE id = 1')
          .get();

        return {
          counts: {
            projects: activeProjects,
            archivedProjects,
            patterns: patternCount,
            materials: materialCount,
            cuttingJobs: jobCount,
          },
          recentProjects,
          recentJobs,
          recentActivity,
          license: license || { status: 'not_activated', expires_at: null, device_id: null },
        };
      },
    },

    system: {
      getDbInfo() {
        const row = db.prepare('SELECT MAX(version) AS version FROM schema_migrations').get();
        let sizeBytes = 0;
        if (dbPath !== ':memory:' && fs.existsSync(dbPath)) {
          sizeBytes = fs.statSync(dbPath).size;
        }
        return {
          dbPath,
          patternsDir,
          schemaVersion: row?.version ?? 0,
          sizeBytes,
        };
      },

      /**
       * Creates a consistent SQLite backup at destPath.
       * @param {string} destPath
       */
      async backupTo(destPath) {
        await db.backup(destPath);
        return { destPath };
      },
    },

    licensing: {
      getState() {
        return db
          .prepare('SELECT status, token_id, device_id, activated_at, expires_at, last_seen_at, raw_token FROM licensing_state WHERE id = 1')
          .get();
      },
      setState({ status, token_id, device_id, activated_at, expires_at, last_seen_at, raw_token }) {
        db.prepare(`
          UPDATE licensing_state
          SET status = ?, token_id = ?, device_id = ?, activated_at = ?, expires_at = ?, last_seen_at = ?, raw_token = ?
          WHERE id = 1
        `).run(status, token_id, device_id, activated_at, expires_at, last_seen_at, raw_token);
        return db
          .prepare('SELECT status, token_id, device_id, activated_at, expires_at, last_seen_at, raw_token FROM licensing_state WHERE id = 1')
          .get();
      },
      recordActivation({ token_id, device_id, result, details }) {
        db.prepare(`
          INSERT INTO activation_records (token_id, device_id, result, details)
          VALUES (?, ?, ?, ?)
        `).run(token_id, device_id, result, details);
      },
    },

    preparedJobs: {
      list(projectId = null) {
        if (projectId) {
          return db
            .prepare(
              `SELECT id, project_id, name, format_version, total_cut_length_mm, total_travel_mm,
                      estimated_time_sec, warning_count, error_count, created_at, updated_at
               FROM prepared_cutting_jobs
               WHERE project_id = ?
               ORDER BY updated_at DESC, id DESC`
            )
            .all(projectId);
        }
        return db
          .prepare(
            `SELECT j.id, j.project_id, p.name AS project_name, j.name, j.format_version,
                    j.total_cut_length_mm, j.total_travel_mm, j.estimated_time_sec,
                    j.warning_count, j.error_count, j.created_at, j.updated_at
             FROM prepared_cutting_jobs j
             LEFT JOIN projects p ON p.id = j.project_id
             ORDER BY j.updated_at DESC, j.id DESC`
          )
          .all();
      },

      getById(id) {
        return (
          db.prepare('SELECT * FROM prepared_cutting_jobs WHERE id = ?').get(id) || null
        );
      },

      save({
        project_id = null,
        name,
        format_version = 1,
        parameters_json,
        job_json,
        total_cut_length_mm = 0,
        total_travel_mm = 0,
        estimated_time_sec = null,
        warning_count = 0,
        error_count = 0,
      }) {
        const info = db
          .prepare(
            `INSERT INTO prepared_cutting_jobs
              (project_id, name, format_version, parameters_json, job_json,
               total_cut_length_mm, total_travel_mm, estimated_time_sec, warning_count, error_count)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            project_id,
            name,
            format_version,
            parameters_json,
            job_json,
            total_cut_length_mm,
            total_travel_mm,
            estimated_time_sec,
            warning_count,
            error_count
          );
        const created = this.getById(Number(info.lastInsertRowid));
        logActivity('cutting_job', created.id, 'prepared', `Prepared cutting job "${created.name}"`);
        return created;
      },

      remove(id) {
        const existing = this.getById(id);
        if (!existing) return false;
        const info = db.prepare('DELETE FROM prepared_cutting_jobs WHERE id = ?').run(id);
        if (info.changes > 0) {
          logActivity('cutting_job', id, 'deleted', `Deleted prepared cutting job "${existing.name}"`);
          return true;
        }
        return false;
      },
    },

    nestingJobs: {
      list() {
        return db
          .prepare(
            `SELECT n.id, n.name, n.format_version, n.material_id, m.name AS material_name,
                    n.status, n.used_length_mm, n.utilization_percent,
                    n.placed_count, n.unplaced_count, n.is_consumed, n.consumed_length_mm,
                    n.consumed_at, n.created_at, n.updated_at
             FROM nesting_jobs n
             LEFT JOIN materials m ON m.id = n.material_id
             ORDER BY n.updated_at DESC, n.id DESC`
          )
          .all();
      },

      getById(id) {
        return db.prepare('SELECT * FROM nesting_jobs WHERE id = ?').get(id) || null;
      },

      save({
        name,
        format_version = 1,
        material_id = null,
        used_length_mm = 0,
        utilization_percent = 0,
        placed_count = 0,
        unplaced_count = 0,
        job_json,
      }) {
        const info = db
          .prepare(
            `INSERT INTO nesting_jobs
              (name, format_version, material_id, used_length_mm, utilization_percent,
               placed_count, unplaced_count, job_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            name,
            format_version,
            material_id,
            used_length_mm,
            utilization_percent,
            placed_count,
            unplaced_count,
            job_json
          );
        const created = this.getById(Number(info.lastInsertRowid));
        logActivity('nesting_job', created.id, 'created', `Saved nesting job "${created.name}"`);
        return created;
      },

      update(id, updates) {
        const existing = this.getById(id);
        if (!existing) return null;
        const nextName = updates.name !== undefined ? updates.name : existing.name;
        const nextMatId = updates.material_id !== undefined ? updates.material_id : existing.material_id;
        const nextLen = updates.used_length_mm !== undefined ? updates.used_length_mm : existing.used_length_mm;
        const nextUtil = updates.utilization_percent !== undefined ? updates.utilization_percent : existing.utilization_percent;
        const nextPlaced = updates.placed_count !== undefined ? updates.placed_count : existing.placed_count;
        const nextUnplaced = updates.unplaced_count !== undefined ? updates.unplaced_count : existing.unplaced_count;
        const nextJson = updates.job_json !== undefined ? updates.job_json : existing.job_json;

        db.prepare(
          `UPDATE nesting_jobs
           SET name = ?, material_id = ?, used_length_mm = ?, utilization_percent = ?,
               placed_count = ?, unplaced_count = ?, job_json = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextName, nextMatId, nextLen, nextUtil, nextPlaced, nextUnplaced, nextJson, id);

        const updated = this.getById(id);
        logActivity('nesting_job', id, 'updated', `Updated nesting job "${updated.name}"`);
        return updated;
      },

      duplicate(id, newName = null) {
        const existing = this.getById(id);
        if (!existing) return null;
        const copyName = newName || `${existing.name} (Copy)`;
        return this.save({
          name: copyName,
          format_version: existing.format_version,
          material_id: existing.material_id,
          used_length_mm: existing.used_length_mm,
          utilization_percent: existing.utilization_percent,
          placed_count: existing.placed_count,
          unplaced_count: existing.unplaced_count,
          job_json: existing.job_json,
        });
      },

      remove(id) {
        const existing = this.getById(id);
        if (!existing) return false;
        const info = db.prepare('DELETE FROM nesting_jobs WHERE id = ?').run(id);
        if (info.changes > 0) {
          logActivity('nesting_job', id, 'deleted', `Deleted nesting job "${existing.name}"`);
          return true;
        }
        return false;
      },

      consumeMaterial({ nestingJobId, materialId, lengthMm }) {
        const tx = db.transaction(() => {
          const job = db.prepare('SELECT * FROM nesting_jobs WHERE id = ?').get(nestingJobId);
          if (!job) throw new Error('Nesting job not found.');
          if (job.is_consumed) {
            throw new Error('Material has already been consumed for this nesting job.');
          }
          if (job.unplaced_count > 0) {
            throw new Error('Cannot finalize consumption when unplaced parts remain.');
          }
          const mat = db.prepare('SELECT * FROM materials WHERE id = ?').get(materialId);
          if (!mat) throw new Error('Selected material inventory record not found.');
          const len = Number(lengthMm);
          if (!Number.isFinite(len) || len <= 0) {
            throw new Error('Consumed length must be positive.');
          }
          if (mat.remaining_length_mm < len) {
            throw new Error(
              `Insufficient remaining roll length (${mat.remaining_length_mm} mm available, ${len} mm required).`
            );
          }

          db.prepare(
            `UPDATE materials
             SET remaining_length_mm = remaining_length_mm - ?, updated_at = datetime('now')
             WHERE id = ?`
          ).run(len, materialId);

          db.prepare(
            `UPDATE nesting_jobs
             SET status = 'finalized', is_consumed = 1, consumed_length_mm = ?,
                 material_id = ?, consumed_at = datetime('now'), updated_at = datetime('now')
             WHERE id = ?`
          ).run(len, materialId, nestingJobId);

          logActivity(
            'material',
            materialId,
            'consumed',
            `Consumed ${len.toFixed(1)} mm from "${mat.name}" for nesting job "${job.name}"`
          );

          return {
            nestingJob: db.prepare('SELECT * FROM nesting_jobs WHERE id = ?').get(nestingJobId),
            material: db.prepare('SELECT * FROM materials WHERE id = ?').get(materialId),
          };
        });
        return tx();
      },
    },

    plotters: {
      listProfiles() {
        return db
          .prepare('SELECT * FROM plotter_profiles ORDER BY is_default DESC, id ASC')
          .all();
      },

      getProfile(id) {
        return db.prepare('SELECT * FROM plotter_profiles WHERE id = ?').get(id) || null;
      },

      createProfile(data) {
        const info = db
          .prepare(
            `INSERT INTO plotter_profiles
              (name, manufacturer, model, protocol, connection_type, connection_config,
               max_width_mm, max_length_mm, blade_offset_mm, default_speed, default_pressure,
               calibration_json, capabilities_json, verification_status, is_default)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            data.name,
            data.manufacturer || 'Generic',
            data.model || 'Standard',
            data.protocol || 'hpgl',
            data.connection_type || 'sim',
            data.connection_config || '{}',
            data.max_width_mm ?? 1524,
            data.max_length_mm ?? 50000,
            data.blade_offset_mm ?? 0.25,
            data.default_speed ?? 50,
            data.default_pressure ?? 120,
            data.calibration_json || '{}',
            data.capabilities_json || '{}',
            data.verification_status || (data.connection_type === 'sim' ? 'simulated' : 'protocol-supported-unverified'),
            data.is_default ? 1 : 0
          );
        const created = this.getProfile(Number(info.lastInsertRowid));
        if (created.is_default) this.setDefaultProfile(created.id);
        logActivity('plotter', created.id, 'created', `Created plotter profile "${created.name}"`);
        return created;
      },

      updateProfile(id, updates) {
        const existing = this.getProfile(id);
        if (!existing) return null;
        db.prepare(
          `UPDATE plotter_profiles
           SET name = ?, manufacturer = ?, model = ?, protocol = ?, connection_type = ?,
               connection_config = ?, max_width_mm = ?, max_length_mm = ?,
               blade_offset_mm = ?, default_speed = ?, default_pressure = ?,
               calibration_json = ?, capabilities_json = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(
          updates.name ?? existing.name,
          updates.manufacturer ?? existing.manufacturer,
          updates.model ?? existing.model,
          updates.protocol ?? existing.protocol,
          updates.connection_type ?? existing.connection_type,
          updates.connection_config ?? existing.connection_config,
          updates.max_width_mm ?? existing.max_width_mm,
          updates.max_length_mm ?? existing.max_length_mm,
          updates.blade_offset_mm ?? existing.blade_offset_mm,
          updates.default_speed ?? existing.default_speed,
          updates.default_pressure ?? existing.default_pressure,
          updates.calibration_json ?? existing.calibration_json,
          updates.capabilities_json ?? existing.capabilities_json,
          id
        );
        return this.getProfile(id);
      },

      setDefaultProfile(id) {
        const existing = this.getProfile(id);
        if (!existing) return null;
        const tx = db.transaction(() => {
          db.prepare('UPDATE plotter_profiles SET is_default = 0').run();
          db.prepare('UPDATE plotter_profiles SET is_default = 1 WHERE id = ?').run(id);
        });
        tx();
        return this.getProfile(id);
      },

      deleteProfile(id) {
        const existing = this.getProfile(id);
        if (!existing) return false;
        const info = db.prepare('DELETE FROM plotter_profiles WHERE id = ?').run(id);
        if (info.changes > 0) {
          logActivity('plotter', id, 'deleted', `Deleted plotter profile "${existing.name}"`);
          return true;
        }
        return false;
      },

      logConnection(profileId, event, details = {}) {
        db.prepare(
          `INSERT INTO plotter_connections (plotter_profile_id, event, details) VALUES (?, ?, ?)`
        ).run(profileId, event, JSON.stringify(details));
      },

      listJobs() {
        return db
          .prepare(
            `SELECT c.*, p.name AS profile_name
             FROM cutting_jobs c
             LEFT JOIN plotter_profiles p ON p.id = c.plotter_profile_id
             ORDER BY c.created_at DESC, c.id DESC`
          )
          .all();
      },

      createJob(data) {
        const info = db
          .prepare(
            `INSERT INTO cutting_jobs
              (project_id, plotter_profile_id, material_id, nesting_job_id, job_name,
               protocol, execution_token, status, transmission_state, estimated_length_mm,
               is_simulated, machine_commands, progress_percent, simulation_log_json)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            data.project_id ?? null,
            data.plotter_profile_id ?? null,
            data.material_id ?? null,
            data.nesting_job_id ?? null,
            data.job_name || 'Cut Job',
            data.protocol || 'hpgl',
            data.execution_token || null,
            data.status || 'pending',
            data.transmission_state || 'generated',
            data.estimated_length_mm ?? 0,
            data.is_simulated ? 1 : 0,
            data.machine_commands || '',
            data.progress_percent ?? 0,
            data.simulation_log_json || '[]'
          );
        const created = db.prepare('SELECT * FROM cutting_jobs WHERE id = ?').get(Number(info.lastInsertRowid));
        logActivity('cutting_job', created.id, 'created', `Created machine job "${created.job_name}"`);
        return created;
      },

      updateJobState(id, updates) {
        const existing = db.prepare('SELECT * FROM cutting_jobs WHERE id = ?').get(id);
        if (!existing) return null;
        const completedAt =
          updates.status === 'completed' || updates.transmission_state === 'completed'
            ? new Date().toISOString()
            : existing.completed_at;
        db.prepare(
          `UPDATE cutting_jobs
           SET status = ?, transmission_state = ?, progress_percent = ?,
               error_message = ?, simulation_log_json = ?, completed_at = ?
           WHERE id = ?`
        ).run(
          updates.status ?? existing.status,
          updates.transmission_state ?? existing.transmission_state,
          updates.progress_percent ?? existing.progress_percent,
          updates.error_message ?? existing.error_message,
          updates.simulation_log_json ?? existing.simulation_log_json,
          completedAt,
          id
        );
        return db.prepare('SELECT * FROM cutting_jobs WHERE id = ?').get(id);
      },
    },
  };
}
