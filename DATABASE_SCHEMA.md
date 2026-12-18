# DATABASE SCHEMA — nextCut

**Engine:** SQLite via `better-sqlite3` (WAL mode enabled, foreign keys enforced).  
**Location:** `app.getPath('userData')/data/nextcut.db`.  
**Migrations:** Versioned SQL/JS migrations tracked in `schema_migrations`.

---

## Core Entities

1. **`schema_migrations`**: `version (INTEGER PK)`, `name (TEXT)`, `applied_at (TEXT)`
2. **`app_settings`**: `key (TEXT PK)`, `value (TEXT JSON)`, `updated_at (TEXT)`
3. **`customers`**: `id (INTEGER PK)`, `name`, `phone`, `email`, `notes`, `created_at`, `updated_at`
4. **`manufacturers`**: `id (INTEGER PK)`, `name (UNIQUE COLLATE NOCASE)`, `country`, `logo_data`, `notes`, `is_active`, `created_at`, `updated_at`
5. **`vehicle_models`**: `id (INTEGER PK)`, `manufacturer_id (FK)`, `name`, `code`, `category`, `body_type`, `notes`, `created_at`, `updated_at`
6. **`vehicle_generations`**: `id (INTEGER PK)`, `model_id (FK)`, `name`, `start_year`, `end_year`, `facelift_info`, `notes`, `created_at`, `updated_at`
7. **`vehicle_components`**: `id (INTEGER PK)`, `name`, `category ('ppf'|'tint'|'custom')`, `is_default`, `notes`, `created_at`
8. **`patterns`**: `id (INTEGER PK)`, `vehicle_id (FK NULL)`, `generation_id (FK NULL)`, `component_id (FK NULL)`, `name`, `category ('tint'|'ppf')`, `panel_or_window`, `source_format`, `calibration_scale`, `width_mm`, `height_mm`, `calibration_status`, `active_version_id`, `notes`, `created_at`, `updated_at`
9. **`pattern_versions`**: `id (INTEGER PK)`, `pattern_id (FK)`, `version_number`, `svg_content`, `checksum`, `original_filename`, `stored_path`, `file_format`, `file_size`, `is_active`, `notes`, `created_at`
10. **`pattern_calibrations`**: `id (INTEGER PK)`, `pattern_id (FK)`, `version_id (FK NULL)`, `point1_x`, `point1_y`, `point2_x`, `point2_y`, `pixel_distance`, `reference_mm`, `scale_factor`, `calibrated_width_mm`, `calibrated_height_mm`, `created_at`
7. **`projects`**: `id (INTEGER PK)`, `name`, `description`, `customer_ref`, `customer_id (FK NULL)`, `vehicle_id (FK NULL)`, `document_json`, `status ('draft'|'ready'|'completed')`, `is_archived (INTEGER DEFAULT 0)`, `created_at`, `updated_at`
8. **`materials`**: `id (INTEGER PK)`, `name`, `type ('ppf'|'tint'|'other')`, `brand`, `supplier`, `unit`, `quantity`, `roll_width_mm`, `roll_length_mm`, `remaining_length_mm`, `thickness_mil`, `notes`, `created_at`, `updated_at`
9. **`plotter_profiles`**: `id (INTEGER PK)`, `name`, `manufacturer`, `model`, `protocol ('hpgl'|'dmpl'|'sim')`, `connection_type ('serial'|'usb'|'network'|'sim')`, `connection_config (JSON)`, `max_width_mm`, `blade_offset_mm`, `default_speed`, `default_pressure`, `created_at`
10. **`cutting_jobs`**: `id (INTEGER PK)`, `project_id (FK NULL)`, `plotter_profile_id (FK NULL)`, `material_id (FK NULL)`, `status ('pending'|'running'|'paused'|'completed'|'cancelled'|'failed')`, `estimated_length_mm`, `estimated_area_m2`, `is_simulated (INTEGER)`, `created_at`, `completed_at`
11. **`job_history`**: `id (INTEGER PK)`, `cutting_job_id (FK)`, `event`, `details (JSON)`, `created_at`
13. **`licensing_state`**: `id (INTEGER PK CHECK id=1)`, `status`, `token_id`, `device_id`, `activated_at`, `expires_at`, `last_seen_at`, `raw_token`
14. **`activation_records`**: `id (INTEGER PK)`, `token_id`, `device_id`, `result`, `details`, `created_at`
15. **`activity_log`**: `id (INTEGER PK)`, `entity_type`, `entity_id`, `action`, `summary`, `created_at`
16. **`prepared_cutting_jobs`**: `id (INTEGER PK)`, `project_id (FK NULL)`, `name`, `format_version`, `parameters_json`, `job_json`, `total_cut_length_mm`, `total_travel_mm`, `estimated_time_sec`, `warning_count`, `error_count`, `created_at`, `updated_at`
17. **`nesting_jobs`**: `id (INTEGER PK)`, `name`, `format_version`, `material_id (FK NULL)`, `status ('draft'|'finalized')`, `used_length_mm`, `utilization_percent`, `placed_count`, `unplaced_count`, `is_consumed`, `consumed_length_mm`, `consumed_at`, `job_json`, `created_at`, `updated_at`

---

## Backup & Data Preservation

- Automated pre-migration backup (`nextcut.db.bak.<timestamp>`).
- User-triggered export/import backup from Settings.
- Customer projects, patterns, and job history remain intact and readable even if a license expires.
