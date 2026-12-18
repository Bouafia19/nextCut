/**
 * @fileoverview Standard HPGL (Hewlett-Packard Graphics Language) command generator and validator.
 * Pure Node.js ES module; testable without Electron or hardware.
 */

export const DEFAULT_HPGL_STEPS_PER_MM = 40; // 1 HPGL unit = 0.025 mm

/**
 * Converts a millimeter point to integer HPGL plotter units using profile & calibration settings.
 * @param {{ x: number, y: number }} pt
 * @param {Record<string, any>} profile
 * @returns {{ x: number, y: number }}
 */
export function mmToHpglCoords(pt, profile = {}) {
  const stepsPerMm = Number(profile.stepsPerMm) || DEFAULT_HPGL_STEPS_PER_MM;
  const cal = profile.calibration || {};
  const scaleX = Number(cal.scaleX) || 1;
  const scaleY = Number(cal.scaleY) || 1;
  const originX = Number(cal.originXMm) || 0;
  const originY = Number(cal.originYMm) || 0;
  const offsetX = Number(cal.offsetXMm) || 0;
  const offsetY = Number(cal.offsetYMm) || 0;
  const maxW = Number(profile.maxWidthMm) || 1524;
  const maxL = Number(profile.maxLengthMm) || 50000;

  let mx = (pt.x + offsetX) * scaleX;
  let my = (pt.y + offsetY) * scaleY;
  if (cal.invertX) mx = maxL - mx;
  if (cal.invertY) my = maxW - my;

  const hx = Math.round((mx + originX) * stepsPerMm);
  const hy = Math.round((my + originY) * stepsPerMm);
  return { x: hx, y: hy };
}

/**
 * Validates that millimeter coordinates fit within machine cutting boundaries.
 * @param {Array<{ points: Array<{ x: number, y: number }> }>} paths
 * @param {Record<string, any>} profile
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validatePathsAgainstMachineBounds(paths, profile = {}) {
  const errors = [];
  const maxL = Number(profile.maxLengthMm) || 50000;
  const maxW = Number(profile.maxWidthMm) || 1524;

  for (const p of paths || []) {
    for (const pt of p.points || []) {
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
        errors.push(`Non-finite coordinate detected in path "${p.name || p.id}".`);
        break;
      }
      if (pt.x < -1e-3 || pt.y < -1e-3 || pt.x > maxL + 1e-3 || pt.y > maxW + 1e-3) {
        errors.push(
          `Path "${p.name || p.id}" coordinate (${pt.x.toFixed(1)}, ${pt.y.toFixed(1)} mm) exceeds machine cutting area (${maxL} × ${maxW} mm).`
        );
        break;
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Generates validated HPGL commands from normalized/extracted final cutting paths.
 * Never re-applies blade offset.
 * @param {Array<Record<string, any>>} paths
 * @param {Record<string, any>} profile
 * @param {Record<string, any>} [jobParams={}]
 * @returns {{ commands: string[], commandText: string, stats: Record<string, any>, errors: string[] }}
 */
export function generateHpglCommands(paths, profile = {}, jobParams = {}) {
  const boundsCheck = validatePathsAgainstMachineBounds(paths, profile);
  if (!boundsCheck.valid) {
    return { commands: [], commandText: '', stats: { commandCount: 0 }, errors: boundsCheck.errors };
  }

  const term = profile.terminator ?? ';';
  const supported = new Set(profile.supportedCommands || ['IN', 'SP', 'PA', 'PU', 'PD', 'VS', 'FS']);
  const cmds = [];

  if (supported.has('IN')) cmds.push(`IN${term}`);
  if (supported.has('PA')) cmds.push(`PA${term}`);
  if (supported.has('SP')) cmds.push(`SP1${term}`);

  const speed = Number(jobParams.cuttingSpeedMmPerSec ?? profile.defaultSpeed);
  if (supported.has('VS') && Number.isFinite(speed) && speed > 0) {
    cmds.push(`VS${Math.max(1, Math.min(100, Math.round(speed / 10)))}${term}`);
  }

  const force = Number(jobParams.cuttingForce ?? profile.defaultPressure);
  if (supported.has('FS') && Number.isFinite(force) && force > 0) {
    cmds.push(`FS${Math.max(1, Math.min(400, Math.round(force)))}${term}`);
  }

  const rot = Number(jobParams.machineRotationDeg);
  if (supported.has('RO') && [0, 90, 180, 270].includes(rot) && rot !== 0) {
    cmds.push(`RO${rot}${term}`);
  }

  let cutDistMm = 0;
  let travelDistMm = 0;
  let cursorMm = { x: 0, y: 0 };

  for (const p of paths || []) {
    const pts = p.points || [];
    if (pts.length < 2) continue;

    // Safe pen-up travel to start of path
    const startMm = pts[0];
    travelDistMm += Math.hypot(startMm.x - cursorMm.x, startMm.y - cursorMm.y);
    const startH = mmToHpglCoords(startMm, profile);
    if (Math.abs(startH.x) > 1e7 || Math.abs(startH.y) > 1e7) {
      return {
        commands: [],
        commandText: '',
        stats: { commandCount: 0 },
        errors: [`HPGL coordinate overflow at (${startH.x}, ${startH.y}).`],
      };
    }
    cmds.push(`PU${startH.x},${startH.y}${term}`);

    // Pen-down cutting segments
    const downCoords = [];
    let prevMm = startMm;
    for (let i = 1; i < pts.length; i++) {
      const curMm = pts[i];
      cutDistMm += Math.hypot(curMm.x - prevMm.x, curMm.y - prevMm.y);
      const h = mmToHpglCoords(curMm, profile);
      downCoords.push(`${h.x},${h.y}`);
      prevMm = curMm;
    }
    if (p.closed) {
      cutDistMm += Math.hypot(startMm.x - prevMm.x, startMm.y - prevMm.y);
      downCoords.push(`${startH.x},${startH.y}`);
      cursorMm = startMm;
    } else {
      cursorMm = prevMm;
    }
    cmds.push(`PD${downCoords.join(',')}${term}`);
  }

  // Return pen up to origin safely
  cmds.push(`PU0,0${term}`);
  if (supported.has('PG')) cmds.push(`PG${term}`);

  return {
    commands: cmds,
    commandText: cmds.join('\n'),
    stats: {
      commandCount: cmds.length,
      cutDistanceMm: Number(cutDistMm.toFixed(2)),
      travelDistanceMm: Number(travelDistMm.toFixed(2)),
      pathCount: (paths || []).length,
    },
    errors: [],
  };
}

/**
 * Parses and validates HPGL command stream syntax and coordinate limits.
 * @param {string} commandText
 * @param {{ maxXUnits?: number, maxYUnits?: number }} [limits]
 */
export function parseAndValidateHpgl(commandText, limits = {}) {
  const maxX = Number(limits.maxXUnits ?? 1e7);
  const maxY = Number(limits.maxYUnits ?? 1e7);
  const raw = String(commandText || '')
    .split(/[;\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed = [];
  const errors = [];
  let penDown = false;
  let cur = { x: 0, y: 0 };

  for (let i = 0; i < raw.length; i++) {
    const token = raw[i];
    const op = token.slice(0, 2).toUpperCase();
    const arg = token.slice(2).trim();

    if (!/^[A-Z]{2}$/.test(op)) {
      errors.push(`Line ${i + 1}: Invalid HPGL opcode "${token}".`);
      continue;
    }

    if (op === 'IN' || op === 'PA' || op === 'PG' || op === 'OE' || op === 'OS') {
      if (op === 'IN') {
        penDown = false;
        cur = { x: 0, y: 0 };
      }
      parsed.push({ op, args: [], penDown });
    } else if (op === 'SP' || op === 'VS' || op === 'FS' || op === 'RO') {
      const n = Number(arg);
      if (!Number.isFinite(n)) {
        errors.push(`Line ${i + 1}: "${op}" requires numeric argument.`);
        continue;
      }
      parsed.push({ op, args: [n], penDown });
    } else if (op === 'PU' || op === 'PD' || op === 'PR') {
      penDown = op === 'PD' ? true : op === 'PU' ? false : penDown;
      if (!arg) {
        parsed.push({ op, points: [], penDown });
        continue;
      }
      const nums = arg.split(',').map((v) => Number(v.trim()));
      if (nums.length % 2 !== 0 || nums.some((n) => !Number.isFinite(n))) {
        errors.push(`Line ${i + 1}: "${op}" has malformed coordinate pair.`);
        continue;
      }
      const pts = [];
      for (let k = 0; k < nums.length; k += 2) {
        const x = op === 'PR' ? cur.x + nums[k] : nums[k];
        const y = op === 'PR' ? cur.y + nums[k + 1] : nums[k + 1];
        if (x < -1 || y < -1 || x > maxX || y > maxY) {
          errors.push(`Line ${i + 1}: Coordinate (${x}, ${y}) out of machine bounds.`);
        }
        cur = { x, y };
        pts.push(cur);
      }
      parsed.push({ op, points: pts, penDown });
    } else {
      errors.push(`Line ${i + 1}: Unsupported HPGL command "${op}".`);
    }
  }

  return { valid: errors.length === 0, parsed, errors };
}
