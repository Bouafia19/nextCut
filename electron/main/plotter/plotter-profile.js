/**
 * @fileoverview Plotter device profile model, calibration defaults, and safe test-move generator.
 * Separates verified simulated profiles from unverified generic protocol templates.
 */

export const VERIFICATION_STATUSES = Object.freeze([
  'simulated',
  'protocol-supported-unverified',
  'hardware-tested-verified',
]);

/**
 * Creates a default device calibration object.
 * @param {Record<string, any>} [overrides]
 */
export function createDefaultCalibration(overrides = {}) {
  return {
    scaleX: Number(overrides.scaleX) || 1.0,
    scaleY: Number(overrides.scaleY) || 1.0,
    invertX: Boolean(overrides.invertX ?? false),
    invertY: Boolean(overrides.invertY ?? false),
    originXMm: Number(overrides.originXMm) || 0,
    originYMm: Number(overrides.originYMm) || 0,
    offsetXMm: Number(overrides.offsetXMm) || 0,
    offsetYMm: Number(overrides.offsetYMm) || 0,
    lastCalibratedAt: overrides.lastCalibratedAt || null,
  };
}

/**
 * Calculates scale correction factor from expected vs measured physical test distance.
 * @param {number} expectedMm
 * @param {number} measuredMm
 * @param {number} [currentScale=1.0]
 * @returns {number}
 */
export function calculateScaleCorrection(expectedMm, measuredMm, currentScale = 1.0) {
  const exp = Number(expectedMm);
  const meas = Number(measuredMm);
  const cur = Number(currentScale) || 1.0;
  if (!Number.isFinite(exp) || !Number.isFinite(meas) || exp <= 0 || meas <= 0) {
    throw new RangeError('Expected and measured distances must be positive numbers.');
  }
  return Number(((exp / meas) * cur).toFixed(6));
}

/**
 * Generates a safe pen-up bounding-box or calibration line test path in mm.
 * @param {{ xMm?: number, yMm?: number, widthMm?: number, heightMm?: number, penDown?: boolean }} [opts]
 */
export function generateSafeTestMovePaths(opts = {}) {
  const x = Math.max(0, Number(opts.xMm ?? 10));
  const y = Math.max(0, Number(opts.yMm ?? 10));
  const w = Math.max(10, Math.min(500, Number(opts.widthMm ?? 100)));
  const h = Math.max(10, Math.min(500, Number(opts.heightMm ?? 100)));
  return [
    {
      id: 'test_move_box',
      name: 'Calibration Test Square',
      closed: true,
      points: [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ],
    },
  ];
}

/**
 * Normalizes a SQLite `plotter_profiles` row into a runtime profile object.
 * @param {Record<string, any>} row
 */
export function normalizePlotterProfile(row) {
  let connCfg = {};
  let cal = {};
  let caps = {};
  try {
    connCfg = typeof row.connection_config === 'string' ? JSON.parse(row.connection_config) : row.connection_config || {};
  } catch {
    connCfg = {};
  }
  try {
    cal = typeof row.calibration_json === 'string' ? JSON.parse(row.calibration_json) : row.calibration_json || {};
  } catch {
    cal = {};
  }
  try {
    caps = typeof row.capabilities_json === 'string' ? JSON.parse(row.capabilities_json) : row.capabilities_json || {};
  } catch {
    caps = {};
  }

  return {
    id: row.id,
    name: row.name,
    manufacturer: row.manufacturer || 'Generic',
    model: row.model || 'Standard',
    protocol: row.protocol || 'hpgl',
    connectionType: row.connection_type || 'sim',
    connectionConfig: connCfg,
    maxWidthMm: Number(row.max_width_mm) || 1524,
    maxLengthMm: Number(row.max_length_mm) || 50000,
    stepsPerMm: Number(caps.stepsPerMm) || 40,
    bladeOffsetMm: Number(row.blade_offset_mm) || 0.25,
    defaultSpeed: Number(row.default_speed) || 50,
    defaultPressure: Number(row.default_pressure) || 120,
    supportedCommands: caps.supportedCommands || ['IN', 'SP', 'PA', 'PU', 'PD', 'VS', 'FS'],
    verificationStatus: row.verification_status || (row.connection_type === 'sim' ? 'simulated' : 'protocol-supported-unverified'),
    isDefault: Boolean(row.is_default),
    calibration: createDefaultCalibration(cal),
    capabilities: {
      supportsPause: Boolean(caps.supportsPause ?? (row.connection_type === 'sim')),
      supportsResume: Boolean(caps.supportsResume ?? (row.connection_type === 'sim')),
      supportsCancel: Boolean(caps.supportsCancel ?? true),
      supportsEmergencyStop: Boolean(caps.supportsEmergencyStop ?? (row.connection_type === 'sim')),
      supportsStatusQuery: Boolean(caps.supportsStatusQuery ?? (row.connection_type === 'sim')),
      supportsForce: Boolean(caps.supportsForce ?? true),
      supportsSpeed: Boolean(caps.supportsSpeed ?? true),
    },
  };
}
