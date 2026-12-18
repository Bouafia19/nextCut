/**
 * @fileoverview Versioned SQLite schema migrations for nextCut.
 */

/**
 * Ordered list of database migrations.
 * @type {Array<{ version: number, name: string, up: (db: import('better-sqlite3').Database) => void }>}
 */
export const MIGRATIONS = [
  {
    version: 1,
    name: '001_initial_schema',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS customers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          phone TEXT,
          email TEXT,
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS vehicles (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          manufacturer TEXT NOT NULL,
          model TEXT NOT NULL,
          generation TEXT,
          year_from INTEGER,
          year_to INTEGER,
          body_type TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS patterns (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          category TEXT NOT NULL CHECK (category IN ('tint', 'ppf')),
          panel_or_window TEXT,
          source_format TEXT NOT NULL DEFAULT 'svg',
          calibration_scale REAL NOT NULL DEFAULT 1.0,
          width_mm REAL,
          height_mm REAL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS pattern_versions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          pattern_id INTEGER NOT NULL REFERENCES patterns(id) ON DELETE CASCADE,
          version_number INTEGER NOT NULL,
          svg_content TEXT NOT NULL,
          checksum TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS projects (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
          vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE SET NULL,
          document_json TEXT NOT NULL DEFAULT '{"layers":[],"objects":[]}',
          status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'ready', 'completed', 'archived')),
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS materials (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          type TEXT NOT NULL CHECK (type IN ('ppf', 'tint', 'other')),
          brand TEXT,
          roll_width_mm REAL NOT NULL,
          roll_length_mm REAL NOT NULL,
          remaining_length_mm REAL NOT NULL,
          thickness_mil REAL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS plotter_profiles (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          manufacturer TEXT,
          model TEXT,
          protocol TEXT NOT NULL CHECK (protocol IN ('hpgl', 'dmpl', 'sim')),
          connection_type TEXT NOT NULL CHECK (connection_type IN ('serial', 'usb', 'network', 'sim')),
          connection_config TEXT NOT NULL DEFAULT '{}',
          max_width_mm REAL NOT NULL DEFAULT 1524,
          blade_offset_mm REAL NOT NULL DEFAULT 0.25,
          default_speed INTEGER NOT NULL DEFAULT 50,
          default_pressure INTEGER NOT NULL DEFAULT 120,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS cutting_jobs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
          plotter_profile_id INTEGER REFERENCES plotter_profiles(id) ON DELETE SET NULL,
          material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'paused', 'completed', 'cancelled', 'failed')),
          estimated_length_mm REAL DEFAULT 0,
          estimated_area_m2 REAL DEFAULT 0,
          is_simulated INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          completed_at TEXT
        );

        CREATE TABLE IF NOT EXISTS job_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          cutting_job_id INTEGER NOT NULL REFERENCES cutting_jobs(id) ON DELETE CASCADE,
          event TEXT NOT NULL,
          details TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS licensing_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          status TEXT NOT NULL DEFAULT 'not_activated',
          token_id TEXT,
          device_id TEXT,
          activated_at TEXT,
          expires_at TEXT,
          last_seen_at TEXT,
          raw_token TEXT
        );

        CREATE TABLE IF NOT EXISTS activation_records (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          token_id TEXT,
          device_id TEXT,
          result TEXT NOT NULL,
          details TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        INSERT OR IGNORE INTO licensing_state (id, status) VALUES (1, 'not_activated');
        INSERT OR IGNORE INTO app_settings (key, value) VALUES ('theme', '"dark"');
        INSERT OR IGNORE INTO app_settings (key, value) VALUES ('locale', '"en"');
        INSERT OR IGNORE INTO app_settings (key, value) VALUES ('units', '"mm"');
      `);
    },
  },
  {
    version: 2,
    name: '002_phase3_projects_materials',
    up(db) {
      db.exec(`
        ALTER TABLE projects ADD COLUMN description TEXT NOT NULL DEFAULT '';
        ALTER TABLE projects ADD COLUMN customer_ref TEXT NOT NULL DEFAULT '';
        ALTER TABLE projects ADD COLUMN is_archived INTEGER NOT NULL DEFAULT 0;

        UPDATE projects SET is_archived = 1, status = 'draft' WHERE status = 'archived';

        ALTER TABLE materials ADD COLUMN supplier TEXT NOT NULL DEFAULT '';
        ALTER TABLE materials ADD COLUMN unit TEXT NOT NULL DEFAULT 'mm';
        ALTER TABLE materials ADD COLUMN quantity REAL NOT NULL DEFAULT 1;
        ALTER TABLE materials ADD COLUMN notes TEXT NOT NULL DEFAULT '';

        CREATE TABLE IF NOT EXISTS activity_log (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          entity_type TEXT NOT NULL,
          entity_id INTEGER,
          action TEXT NOT NULL,
          summary TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        INSERT OR IGNORE INTO app_settings (key, value) VALUES ('startup_view', '"dashboard"');
      `);
    },
  },
  {
    version: 3,
    name: '003_phase4_vehicle_patterns',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS manufacturers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE COLLATE NOCASE,
          country TEXT NOT NULL DEFAULT '',
          logo_data TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS vehicle_models (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          manufacturer_id INTEGER NOT NULL REFERENCES manufacturers(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          code TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'sedan',
          body_type TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(manufacturer_id, name, code)
        );

        CREATE TABLE IF NOT EXISTS vehicle_generations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          model_id INTEGER NOT NULL REFERENCES vehicle_models(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          start_year INTEGER,
          end_year INTEGER,
          facelift_info TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(model_id, name)
        );

        CREATE TABLE IF NOT EXISTS vehicle_components (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          category TEXT NOT NULL CHECK (category IN ('ppf', 'tint', 'custom')),
          is_default INTEGER NOT NULL DEFAULT 0,
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(name, category)
        );

        ALTER TABLE patterns ADD COLUMN generation_id INTEGER REFERENCES vehicle_generations(id) ON DELETE SET NULL;
        ALTER TABLE patterns ADD COLUMN component_id INTEGER REFERENCES vehicle_components(id) ON DELETE SET NULL;
        ALTER TABLE patterns ADD COLUMN calibration_status TEXT NOT NULL DEFAULT 'uncalibrated';
        ALTER TABLE patterns ADD COLUMN active_version_id INTEGER;
        ALTER TABLE patterns ADD COLUMN notes TEXT NOT NULL DEFAULT '';

        ALTER TABLE pattern_versions ADD COLUMN original_filename TEXT NOT NULL DEFAULT '';
        ALTER TABLE pattern_versions ADD COLUMN stored_path TEXT NOT NULL DEFAULT '';
        ALTER TABLE pattern_versions ADD COLUMN file_format TEXT NOT NULL DEFAULT 'svg';
        ALTER TABLE pattern_versions ADD COLUMN file_size INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE pattern_versions ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;

        CREATE TABLE IF NOT EXISTS pattern_calibrations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          pattern_id INTEGER NOT NULL REFERENCES patterns(id) ON DELETE CASCADE,
          version_id INTEGER REFERENCES pattern_versions(id) ON DELETE SET NULL,
          point1_x REAL NOT NULL,
          point1_y REAL NOT NULL,
          point2_x REAL NOT NULL,
          point2_y REAL NOT NULL,
          pixel_distance REAL NOT NULL,
          reference_mm REAL NOT NULL,
          scale_factor REAL NOT NULL,
          calibrated_width_mm REAL,
          calibrated_height_mm REAL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_vehicle_models_mfg ON vehicle_models(manufacturer_id);
        CREATE INDEX IF NOT EXISTS idx_vehicle_generations_model ON vehicle_generations(model_id);
        CREATE INDEX IF NOT EXISTS idx_patterns_generation ON patterns(generation_id);
        CREATE INDEX IF NOT EXISTS idx_patterns_component ON patterns(component_id);
        CREATE INDEX IF NOT EXISTS idx_pattern_versions_pattern ON pattern_versions(pattern_id);
        CREATE INDEX IF NOT EXISTS idx_pattern_calibrations_pattern ON pattern_calibrations(pattern_id);

        INSERT OR IGNORE INTO vehicle_components (name, category, is_default) VALUES
          ('Hood', 'ppf', 1),
          ('Front Bumper', 'ppf', 1),
          ('Front Fenders', 'ppf', 1),
          ('Headlights', 'ppf', 1),
          ('Mirrors', 'ppf', 1),
          ('Doors', 'ppf', 1),
          ('Rear Bumper', 'ppf', 1),
          ('Side Skirts', 'ppf', 1),
          ('Roof', 'ppf', 1),
          ('Trunk', 'ppf', 1),
          ('Front Windshield', 'tint', 1),
          ('Rear Windshield', 'tint', 1),
          ('Front Left Window', 'tint', 1),
          ('Front Right Window', 'tint', 1),
          ('Rear Left Window', 'tint', 1),
          ('Rear Right Window', 'tint', 1),
          ('Quarter Windows', 'tint', 1),
          ('Sunroof', 'tint', 1);
      `);
    },
  },
  {
    version: 4,
    name: '004_phase6_cutting_jobs',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS prepared_cutting_jobs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
          name TEXT NOT NULL,
          format_version INTEGER NOT NULL DEFAULT 1,
          parameters_json TEXT NOT NULL,
          job_json TEXT NOT NULL,
          total_cut_length_mm REAL NOT NULL DEFAULT 0,
          total_travel_mm REAL NOT NULL DEFAULT 0,
          estimated_time_sec REAL,
          warning_count INTEGER NOT NULL DEFAULT 0,
          error_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_prepared_cutting_jobs_project
          ON prepared_cutting_jobs(project_id);
      `);
    },
  },
  {
    version: 5,
    name: '005_phase7_nesting_jobs',
    up(db) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS nesting_jobs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          format_version INTEGER NOT NULL DEFAULT 1,
          material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
          status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'finalized')),
          used_length_mm REAL NOT NULL DEFAULT 0,
          utilization_percent REAL NOT NULL DEFAULT 0,
          placed_count INTEGER NOT NULL DEFAULT 0,
          unplaced_count INTEGER NOT NULL DEFAULT 0,
          is_consumed INTEGER NOT NULL DEFAULT 0,
          consumed_length_mm REAL NOT NULL DEFAULT 0,
          consumed_at TEXT,
          job_json TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_nesting_jobs_material
          ON nesting_jobs(material_id);
      `);
    },
  },
  {
    version: 6,
    name: '006_phase8_plotter_integration',
    up(db) {
      db.exec(`
        ALTER TABLE plotter_profiles ADD COLUMN max_length_mm REAL NOT NULL DEFAULT 50000;
        ALTER TABLE plotter_profiles ADD COLUMN calibration_json TEXT NOT NULL DEFAULT '{}';
        ALTER TABLE plotter_profiles ADD COLUMN capabilities_json TEXT NOT NULL DEFAULT '{}';
        ALTER TABLE plotter_profiles ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'protocol-supported-unverified';
        ALTER TABLE plotter_profiles ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE plotter_profiles ADD COLUMN updated_at TEXT NOT NULL DEFAULT (datetime('now'));

        ALTER TABLE cutting_jobs ADD COLUMN nesting_job_id INTEGER REFERENCES nesting_jobs(id) ON DELETE SET NULL;
        ALTER TABLE cutting_jobs ADD COLUMN job_name TEXT NOT NULL DEFAULT '';
        ALTER TABLE cutting_jobs ADD COLUMN protocol TEXT NOT NULL DEFAULT 'hpgl';
        ALTER TABLE cutting_jobs ADD COLUMN execution_token TEXT;
        ALTER TABLE cutting_jobs ADD COLUMN transmission_state TEXT NOT NULL DEFAULT 'generated';
        ALTER TABLE cutting_jobs ADD COLUMN machine_commands TEXT NOT NULL DEFAULT '';
        ALTER TABLE cutting_jobs ADD COLUMN error_message TEXT NOT NULL DEFAULT '';
        ALTER TABLE cutting_jobs ADD COLUMN progress_percent REAL NOT NULL DEFAULT 0;
        ALTER TABLE cutting_jobs ADD COLUMN simulation_log_json TEXT NOT NULL DEFAULT '[]';

        CREATE TABLE IF NOT EXISTS plotter_connections (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          plotter_profile_id INTEGER REFERENCES plotter_profiles(id) ON DELETE CASCADE,
          event TEXT NOT NULL,
          details TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        INSERT INTO plotter_profiles
          (name, manufacturer, model, protocol, connection_type, connection_config,
           max_width_mm, max_length_mm, blade_offset_mm, default_speed, default_pressure,
           verification_status, is_default, capabilities_json)
        VALUES
          ('Simulated Film Plotter (Virtual)', 'nextCut', 'Simulator v1', 'hpgl', 'sim', '{}',
           1524, 50000, 0.25, 150, 120, 'simulated', 1,
           '{"supportsPause":true,"supportsResume":true,"supportsCancel":true,"supportsEmergencyStop":true,"supportsStatusQuery":true,"stepsPerMm":40,"supportedCommands":["IN","SP","PA","PU","PD","VS","FS","RO","PG"]}');
      `);
    },
  },
  {
    version: 7,
    name: '007_phase9_licensing_antireplay',
    up(db) {
      // Check for existing duplicate token_ids before adding unique constraint
      const duplicates = db.prepare(`
        SELECT token_id, COUNT(*) as cnt
        FROM activation_records
        WHERE token_id IS NOT NULL
        GROUP BY token_id
        HAVING cnt > 1
      `).all();

      if (duplicates.length > 0) {
        console.warn('[Migration v7] Found existing duplicate token_ids in activation_records:', duplicates);
        // Do not silently delete - report and allow manual resolution
        throw new Error(
          `Migration v7 blocked: ${duplicates.length} duplicate token_id(s) found in activation_records. ` +
          `Resolve duplicates manually before applying migration. Duplicates: ${JSON.stringify(duplicates)}`
        );
      }

      // Add unique index on token_id to prevent replay
      db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_activation_records_token_id
        ON activation_records(token_id)
        WHERE token_id IS NOT NULL;
      `);

      // Add unique partial index on licensing_state to enforce single active license
      db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_licensing_state_active
        ON licensing_state(status)
        WHERE status = 'active';
      `);
    },
  },
];
