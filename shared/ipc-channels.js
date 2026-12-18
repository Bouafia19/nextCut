/**
 * @fileoverview Shared IPC channel constants and runtime payload validators.
 * Used across Electron main, preload, and renderer processes.
 */

export const IPC_CHANNELS = Object.freeze({
  APP_GET_INFO: 'app:get-info',
  DASHBOARD_GET_SUMMARY: 'dashboard:get-summary',
  SETTINGS_GET_ALL: 'settings:get-all',
  SETTINGS_SET: 'settings:set',
  PROJECTS_LIST: 'projects:list',
  PROJECTS_GET: 'projects:get',
  PROJECTS_CREATE: 'projects:create',
  PROJECTS_UPDATE: 'projects:update',
  PROJECTS_ARCHIVE: 'projects:archive',
  PROJECTS_RESTORE: 'projects:restore',
  PROJECTS_DELETE: 'projects:delete',
  MATERIALS_LIST: 'materials:list',
  MATERIALS_CREATE: 'materials:create',
  MATERIALS_UPDATE: 'materials:update',
  MATERIALS_DELETE: 'materials:delete',
  SYSTEM_GET_DB_INFO: 'system:get-db-info',
  SYSTEM_BACKUP_DB: 'system:backup-db',
  SYSTEM_RESTORE_DB: 'system:restore-db',
  SYSTEM_BACKUP_FULL: 'system:backup-full',
  SYSTEM_RESTORE_FULL: 'system:restore-full',
  SYSTEM_EXPORT_SETTINGS: 'system:export-settings',
  LICENSE_GET_STATUS: 'license:get-status',
  LICENSE_ACTIVATE: 'license:activate',
  LICENSE_DEACTIVATE: 'license:deactivate',
  LICENSE_HEARTBEAT: 'license:heartbeat',
  MFG_LIST: 'mfg:list',
  MFG_CREATE: 'mfg:create',
  MFG_UPDATE: 'mfg:update',
  MFG_DELETE: 'mfg:delete',
  MODEL_LIST: 'model:list',
  MODEL_CREATE: 'model:create',
  MODEL_UPDATE: 'model:update',
  MODEL_DELETE: 'model:delete',
  GEN_LIST: 'gen:list',
  GEN_CREATE: 'gen:create',
  GEN_UPDATE: 'gen:update',
  GEN_DELETE: 'gen:delete',
  COMP_LIST: 'comp:list',
  COMP_CREATE: 'comp:create',
  COMP_DELETE: 'comp:delete',
  PATTERN_LIST: 'pattern:list',
  PATTERN_GET: 'pattern:get',
  PATTERN_IMPORT_DIALOG: 'pattern:import-dialog',
  PATTERN_IMPORT_VERSION_DIALOG: 'pattern:import-version-dialog',
  PATTERN_ACTIVATE_VERSION: 'pattern:activate-version',
  PATTERN_CALIBRATE: 'pattern:calibrate',
  PATTERN_RESET_CALIBRATION: 'pattern:reset-calibration',
  PATTERN_DELETE: 'pattern:delete',
  EDITOR_IMPORT_SVG_DIALOG: 'editor:import-svg-dialog',
  EDITOR_EXPORT_SVG_DIALOG: 'editor:export-svg-dialog',
  CUTTING_JOB_LIST: 'cutting-job:list',
  CUTTING_JOB_GET: 'cutting-job:get',
  CUTTING_JOB_SAVE: 'cutting-job:save',
  CUTTING_JOB_DELETE: 'cutting-job:delete',
  CUTTING_JOB_EXPORT_JSON: 'cutting-job:export-json',
  CUTTING_JOB_EXPORT_SVG: 'cutting-job:export-svg',
  NESTING_JOB_LIST: 'nesting-job:list',
  NESTING_JOB_GET: 'nesting-job:get',
  NESTING_JOB_SAVE: 'nesting-job:save',
  NESTING_JOB_UPDATE: 'nesting-job:update',
  NESTING_JOB_DUPLICATE: 'nesting-job:duplicate',
  NESTING_JOB_DELETE: 'nesting-job:delete',
  NESTING_JOB_CONSUME_MATERIAL: 'nesting-job:consume-material',
  NESTING_JOB_EXPORT_JSON: 'nesting-job:export-json',
  NESTING_JOB_EXPORT_SVG: 'nesting-job:export-svg',
  PLOTTER_DISCOVER: 'plotter:discover',
  PLOTTER_PROFILE_LIST: 'plotter:profile-list',
  PLOTTER_PROFILE_CREATE: 'plotter:profile-create',
  PLOTTER_PROFILE_UPDATE: 'plotter:profile-update',
  PLOTTER_PROFILE_DELETE: 'plotter:profile-delete',
  PLOTTER_PROFILE_SET_DEFAULT: 'plotter:profile-set-default',
  PLOTTER_CONNECT: 'plotter:connect',
  PLOTTER_DISCONNECT: 'plotter:disconnect',
  PLOTTER_STATUS: 'plotter:status',
  PLOTTER_GENERATE_COMMANDS: 'plotter:generate-commands',
  PLOTTER_TEST_MOVE: 'plotter:test-move',
  PLOTTER_SEND_JOB: 'plotter:send-job',
  PLOTTER_PAUSE_JOB: 'plotter:pause-job',
  PLOTTER_RESUME_JOB: 'plotter:resume-job',
  PLOTTER_CANCEL_JOB: 'plotter:cancel-job',
  PLOTTER_EMERGENCY_STOP: 'plotter:emergency-stop',
  PLOTTER_JOB_LIST: 'plotter:job-list',
  PLOTTER_EXPORT_PROTOCOL: 'plotter:export-protocol',
});

const ALLOWED_PROJECT_STATUSES = ['draft', 'ready', 'completed'];
const ALLOWED_MATERIAL_TYPES = ['ppf', 'tint', 'other'];
const ALLOWED_MATERIAL_UNITS = ['mm', 'cm', 'm', 'in', 'ft'];

/**
 * Validates that a value is a non-empty trimmed string within maxLength.
 * @param {unknown} value
 * @param {string} fieldName
 * @param {number} [maxLength=255]
 * @returns {string}
 */
export function assertNonEmptyString(value, fieldName, maxLength = 255) {
  if (typeof value !== 'string') {
    throw new TypeError(`${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new RangeError(`${fieldName} must not be empty`);
  }
  if (trimmed.length > maxLength) {
    throw new RangeError(`${fieldName} exceeds max length of ${maxLength}`);
  }
  return trimmed;
}

/**
 * Validates a positive integer ID.
 * @param {unknown} value
 * @param {string} [fieldName='id']
 * @returns {number}
 */
export function assertPositiveInt(value, fieldName = 'id') {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new RangeError(`${fieldName} must be a positive integer`);
  }
  return num;
}

/**
 * Validates an optional string up to maxLength.
 * @param {unknown} value
 * @param {string} fieldName
 * @param {number} [maxLength=1000]
 * @returns {string}
 */
export function assertOptionalString(value, fieldName, maxLength = 1000) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new TypeError(`${fieldName} must be a string`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new RangeError(`${fieldName} exceeds max length of ${maxLength}`);
  }
  return trimmed;
}

/**
 * Validates a finite number within [min, max].
 * @param {unknown} value
 * @param {string} fieldName
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function assertFiniteNumber(value, fieldName, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new RangeError(`${fieldName} must be a number between ${min} and ${max}`);
  }
  return num;
}

/**
 * Validates a settings key-value update payload.
 * @param {unknown} payload
 * @returns {{ key: string, value: string | number | boolean | object | null }}
 */
export function validateSettingPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Setting payload must be a plain object');
  }
  const key = assertNonEmptyString(payload.key, 'key', 100);
  if (!/^[a-zA-Z0-9_.-]+$/.test(key)) {
    throw new RangeError('Setting key contains invalid characters');
  }
  if (payload.value === undefined) {
    throw new TypeError('Setting value must be defined');
  }

  const settingValidators = {
    theme: (v) => ['dark', 'light', 'system'].includes(v),
    locale: (v) => ['en', 'fr', 'ar'].includes(v),
    units: (v) => ['mm', 'cm', 'in'].includes(v),
    startup_view: (v) => ['dashboard', 'projects', 'materials', 'editor'].includes(v),
    compact_sidebar: (v) => typeof v === 'boolean',
  };

  if (settingValidators[key] && !settingValidators[key](payload.value)) {
    throw new RangeError(`Invalid value for setting "${key}"`);
  }

  return { key, value: payload.value };
}

/**
 * Validates a project list query payload.
 * @param {unknown} payload
 */
export function validateProjectListPayload(payload) {
  if (payload === undefined || payload === null) return {};
  if (typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Project list filter must be a plain object');
  }
  const search = assertOptionalString(payload.search, 'search', 120);
  const status = payload.status ? String(payload.status) : 'all';
  if (status !== 'all' && !ALLOWED_PROJECT_STATUSES.includes(status)) {
    throw new RangeError(`Invalid project status filter: ${status}`);
  }
  const archived = Boolean(payload.archived);
  const sortBy = payload.sortBy === 'name' ? 'name' : 'updated_at';
  const sortDir = payload.sortDir === 'asc' ? 'asc' : 'desc';
  return { search, status, archived, sortBy, sortDir };
}

/**
 * Validates a project creation payload.
 * @param {unknown} payload
 */
export function validateCreateProjectPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Project payload must be a plain object');
  }
  const name = assertNonEmptyString(payload.name, 'name', 160);
  const description = assertOptionalString(payload.description, 'description', 2000);
  const customer_ref = assertOptionalString(payload.customer_ref, 'customer_ref', 160);
  const status = payload.status ? String(payload.status) : 'draft';
  if (!ALLOWED_PROJECT_STATUSES.includes(status)) {
    throw new RangeError(`Invalid project status: ${status}`);
  }
  return { name, description, customer_ref, status };
}

/**
 * Validates a project update payload.
 * @param {unknown} payload
 */
export function validateUpdateProjectPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Project update payload must be a plain object');
  }
  const id = assertPositiveInt(payload.id, 'id');
  const updates = {};
  if (payload.name !== undefined) {
    updates.name = assertNonEmptyString(payload.name, 'name', 160);
  }
  if (payload.description !== undefined) {
    updates.description = assertOptionalString(payload.description, 'description', 2000);
  }
  if (payload.customer_ref !== undefined) {
    updates.customer_ref = assertOptionalString(payload.customer_ref, 'customer_ref', 160);
  }
  if (payload.status !== undefined) {
    const status = String(payload.status);
    if (!ALLOWED_PROJECT_STATUSES.includes(status)) {
      throw new RangeError(`Invalid project status: ${status}`);
    }
    updates.status = status;
  }
  if (payload.document_json !== undefined) {
    updates.document_json = assertNonEmptyString(payload.document_json, 'document_json', 2_000_000);
  }
  return { id, updates };
}

/**
 * Validates a material list filter payload.
 * @param {unknown} payload
 */
export function validateMaterialListPayload(payload) {
  if (payload === undefined || payload === null) return {};
  if (typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Material list filter must be a plain object');
  }
  const search = assertOptionalString(payload.search, 'search', 120);
  const type = payload.type ? String(payload.type) : 'all';
  if (type !== 'all' && !ALLOWED_MATERIAL_TYPES.includes(type)) {
    throw new RangeError(`Invalid material type filter: ${type}`);
  }
  return { search, type };
}

/**
 * Validates material creation or update fields.
 * @param {unknown} payload
 * @param {boolean} [isUpdate=false]
 */
export function validateMaterialPayload(payload, isUpdate = false) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Material payload must be a plain object');
  }
  const id = isUpdate ? assertPositiveInt(payload.id, 'id') : undefined;
  const name = assertNonEmptyString(payload.name, 'name', 160);
  const type = String(payload.type || '');
  if (!ALLOWED_MATERIAL_TYPES.includes(type)) {
    throw new RangeError(`Invalid material type: ${type}`);
  }
  const brand = assertOptionalString(payload.brand, 'brand', 120);
  const supplier = assertOptionalString(payload.supplier, 'supplier', 160);
  const unit = payload.unit ? String(payload.unit) : 'mm';
  if (!ALLOWED_MATERIAL_UNITS.includes(unit)) {
    throw new RangeError(`Invalid material unit: ${unit}`);
  }
  const quantity = assertFiniteNumber(payload.quantity ?? 1, 'quantity', 0, 100000);
  const roll_width_mm = assertFiniteNumber(payload.roll_width_mm, 'roll_width_mm', 1, 10000);
  const roll_length_mm = assertFiniteNumber(payload.roll_length_mm, 'roll_length_mm', 1, 500000);
  const remaining_length_mm = assertFiniteNumber(
    payload.remaining_length_mm ?? roll_length_mm,
    'remaining_length_mm',
    0,
    roll_length_mm
  );
  const thickness_mil =
    payload.thickness_mil === null || payload.thickness_mil === '' || payload.thickness_mil === undefined
      ? null
      : assertFiniteNumber(payload.thickness_mil, 'thickness_mil', 0.1, 100);
  const notes = assertOptionalString(payload.notes, 'notes', 1000);

  return {
    ...(id ? { id } : {}),
    name,
    type,
    brand,
    supplier,
    unit,
    quantity,
    roll_width_mm,
    roll_length_mm,
    remaining_length_mm,
    thickness_mil,
    notes,
  };
}

/**
 * Validates a manufacturer payload.
 * @param {unknown} payload
 * @param {boolean} [isUpdate=false]
 */
export function validateManufacturerPayload(payload, isUpdate = false) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Manufacturer payload must be a plain object');
  }
  const id = isUpdate ? assertPositiveInt(payload.id, 'id') : undefined;
  const name = assertNonEmptyString(payload.name, 'name', 120);
  const country = assertOptionalString(payload.country, 'country', 80);
  const notes = assertOptionalString(payload.notes, 'notes', 1000);
  const is_active = payload.is_active === undefined ? 1 : payload.is_active ? 1 : 0;
  return { ...(id ? { id } : {}), name, country, notes, is_active };
}

/**
 * Validates a vehicle model payload.
 * @param {unknown} payload
 * @param {boolean} [isUpdate=false]
 */
export function validateVehicleModelPayload(payload, isUpdate = false) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Vehicle model payload must be a plain object');
  }
  const id = isUpdate ? assertPositiveInt(payload.id, 'id') : undefined;
  const manufacturer_id = assertPositiveInt(payload.manufacturer_id, 'manufacturer_id');
  const name = assertNonEmptyString(payload.name, 'name', 120);
  const code = assertOptionalString(payload.code, 'code', 80);
  const category = assertNonEmptyString(payload.category || 'sedan', 'category', 60).toLowerCase();
  const body_type = assertOptionalString(payload.body_type, 'body_type', 80);
  const notes = assertOptionalString(payload.notes, 'notes', 1000);
  return { ...(id ? { id } : {}), manufacturer_id, name, code, category, body_type, notes };
}

/**
 * Validates a vehicle generation payload.
 * @param {unknown} payload
 * @param {boolean} [isUpdate=false]
 */
export function validateGenerationPayload(payload, isUpdate = false) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Generation payload must be a plain object');
  }
  const id = isUpdate ? assertPositiveInt(payload.id, 'id') : undefined;
  const model_id = assertPositiveInt(payload.model_id, 'model_id');
  const name = assertNonEmptyString(payload.name, 'name', 120);
  const start_year =
    payload.start_year === null || payload.start_year === '' || payload.start_year === undefined
      ? null
      : assertFiniteNumber(payload.start_year, 'start_year', 1900, 2100);
  const end_year =
    payload.end_year === null || payload.end_year === '' || payload.end_year === undefined
      ? null
      : assertFiniteNumber(payload.end_year, 'end_year', 1900, 2100);
  if (start_year !== null && end_year !== null && end_year < start_year) {
    throw new RangeError('end_year must be >= start_year');
  }
  const facelift_info = assertOptionalString(payload.facelift_info, 'facelift_info', 200);
  const notes = assertOptionalString(payload.notes, 'notes', 1000);
  return { ...(id ? { id } : {}), model_id, name, start_year, end_year, facelift_info, notes };
}

/**
 * Validates a custom component payload.
 * @param {unknown} payload
 */
export function validateComponentPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Component payload must be a plain object');
  }
  const name = assertNonEmptyString(payload.name, 'name', 120);
  const category = String(payload.category || 'custom');
  if (!['ppf', 'tint', 'custom'].includes(category)) {
    throw new RangeError(`Invalid component category: ${category}`);
  }
  const notes = assertOptionalString(payload.notes, 'notes', 500);
  return { name, category, notes };
}

/**
 * Validates a pattern calibration payload.
 * @param {unknown} payload
 */
export function validateCalibrationPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Calibration payload must be a plain object');
  }
  const patternId = assertPositiveInt(payload.patternId, 'patternId');
  if (!payload.p1 || !payload.p2) {
    throw new TypeError('Both p1 and p2 reference points are required');
  }
  const p1 = {
    x: assertFiniteNumber(payload.p1.x, 'p1.x', -1e7, 1e7),
    y: assertFiniteNumber(payload.p1.y, 'p1.y', -1e7, 1e7),
  };
  const p2 = {
    x: assertFiniteNumber(payload.p2.x, 'p2.x', -1e7, 1e7),
    y: assertFiniteNumber(payload.p2.y, 'p2.y', -1e7, 1e7),
  };
  const referenceMm = assertFiniteNumber(payload.referenceMm, 'referenceMm', 0.01, 100000);
  return { patternId, p1, p2, referenceMm };
}

/**
 * Validates a prepared cutting job save payload.
 * @param {unknown} payload
 */
export function validatePreparedJobPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Prepared job payload must be a plain object');
  }
  const project_id =
    payload.project_id === null || payload.project_id === undefined
      ? null
      : assertPositiveInt(payload.project_id, 'project_id');
  const name = assertNonEmptyString(payload.name, 'name', 160);
  const format_version = assertPositiveInt(payload.format_version ?? 1, 'format_version');
  const parameters_json = assertNonEmptyString(payload.parameters_json, 'parameters_json', 100_000);
  const job_json = assertNonEmptyString(payload.job_json, 'job_json', 5_000_000);
  const total_cut_length_mm = assertFiniteNumber(payload.total_cut_length_mm ?? 0, 'total_cut_length_mm', 0, 1e9);
  const total_travel_mm = assertFiniteNumber(payload.total_travel_mm ?? 0, 'total_travel_mm', 0, 1e9);
  const estimated_time_sec =
    payload.estimated_time_sec === null || payload.estimated_time_sec === undefined
      ? null
      : assertFiniteNumber(payload.estimated_time_sec, 'estimated_time_sec', 0, 1e8);
  const warning_count = assertFiniteNumber(payload.warning_count ?? 0, 'warning_count', 0, 100000);
  const error_count = assertFiniteNumber(payload.error_count ?? 0, 'error_count', 0, 100000);
  return {
    project_id,
    name,
    format_version,
    parameters_json,
    job_json,
    total_cut_length_mm,
    total_travel_mm,
    estimated_time_sec,
    warning_count,
    error_count,
  };
}

/**
 * Validates a nesting job save payload.
 * @param {unknown} payload
 */
export function validateNestingJobPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Nesting job payload must be a plain object');
  }
  const name = assertNonEmptyString(payload.name, 'name', 160);
  const format_version = assertPositiveInt(payload.format_version ?? 1, 'format_version');
  const material_id =
    payload.material_id === null || payload.material_id === undefined
      ? null
      : assertPositiveInt(payload.material_id, 'material_id');
  const used_length_mm = assertFiniteNumber(payload.used_length_mm ?? 0, 'used_length_mm', 0, 1e8);
  const utilization_percent = assertFiniteNumber(payload.utilization_percent ?? 0, 'utilization_percent', 0, 100);
  const placed_count = assertFiniteNumber(payload.placed_count ?? 0, 'placed_count', 0, 100000);
  const unplaced_count = assertFiniteNumber(payload.unplaced_count ?? 0, 'unplaced_count', 0, 100000);
  const job_json = assertNonEmptyString(payload.job_json, 'job_json', 10_000_000);
  return {
    name,
    format_version,
    material_id,
    used_length_mm,
    utilization_percent,
    placed_count,
    unplaced_count,
    job_json,
  };
}

/**
 * Validates a nesting material consumption payload.
 * @param {unknown} payload
 */
export function validateConsumeMaterialPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Consume material payload must be a plain object');
  }
  const nestingJobId = assertPositiveInt(payload.nestingJobId, 'nestingJobId');
  const materialId = assertPositiveInt(payload.materialId, 'materialId');
  const lengthMm = assertFiniteNumber(payload.lengthMm, 'lengthMm', 0.01, 1e8);
  return { nestingJobId, materialId, lengthMm };
}

const ALLOWED_PROTOCOLS = ['hpgl', 'hpgl2', 'dmpl'];
const ALLOWED_CONN_TYPES = ['sim', 'serial', 'usb', 'network'];

/**
 * Validates a plotter profile create/update payload.
 * @param {unknown} payload
 */
export function validatePlotterProfilePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new TypeError('Plotter profile payload must be a plain object');
  }
  const name = assertNonEmptyString(payload.name, 'name', 120);
  const manufacturer = assertOptionalString(payload.manufacturer, 'manufacturer', 80) || 'Generic';
  const model = assertOptionalString(payload.model, 'model', 80) || 'Standard';
  const protocol = String(payload.protocol || 'hpgl');
  if (!ALLOWED_PROTOCOLS.includes(protocol)) {
    throw new RangeError(`protocol must be one of: ${ALLOWED_PROTOCOLS.join(', ')}`);
  }
  const connection_type = String(payload.connection_type || 'sim');
  if (!ALLOWED_CONN_TYPES.includes(connection_type)) {
    throw new RangeError(`connection_type must be one of: ${ALLOWED_CONN_TYPES.join(', ')}`);
  }
  const max_width_mm = assertFiniteNumber(payload.max_width_mm ?? 1524, 'max_width_mm', 50, 10000);
  const max_length_mm = assertFiniteNumber(payload.max_length_mm ?? 50000, 'max_length_mm', 50, 200000);
  const blade_offset_mm = assertFiniteNumber(payload.blade_offset_mm ?? 0.25, 'blade_offset_mm', 0, 5);
  const default_speed = assertFiniteNumber(payload.default_speed ?? 50, 'default_speed', 1, 2000);
  const default_pressure = assertFiniteNumber(payload.default_pressure ?? 120, 'default_pressure', 1, 1000);

  const connection_config =
    typeof payload.connection_config === 'string'
      ? payload.connection_config
      : JSON.stringify(payload.connection_config || {});
  const calibration_json =
    typeof payload.calibration_json === 'string'
      ? payload.calibration_json
      : JSON.stringify(payload.calibration_json || {});
  const capabilities_json =
    typeof payload.capabilities_json === 'string'
      ? payload.capabilities_json
      : JSON.stringify(payload.capabilities_json || {});

  return {
    name,
    manufacturer,
    model,
    protocol,
    connection_type,
    connection_config,
    max_width_mm,
    max_length_mm,
    blade_offset_mm,
    default_speed,
    default_pressure,
    calibration_json,
    capabilities_json,
    is_default: Boolean(payload.is_default),
  };
}
