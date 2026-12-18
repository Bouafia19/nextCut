/**
 * @fileoverview Documented DMPL (Digital Microprocessor Plotting Language) command generator & validator.
 * Separated strictly from HPGL. Unsupported model-specific extensions are explicitly rejected.
 */
import { mmToHpglCoords, validatePathsAgainstMachineBounds } from './hpgl.js';

export const DMPL_SUPPORTED_COMMANDS = Object.freeze([';:', 'H', 'A', 'U', 'D', 'V', 'E']);

/**
 * Generates documented DMPL commands for compatible plotters.
 * Standard DMPL resolution defaults to 0.025mm/step (40 steps/mm) unless overridden by profile.
 * @param {Array<Record<string, any>>} paths
 * @param {Record<string, any>} profile
 * @param {Record<string, any>} [jobParams={}]
 */
export function generateDmplCommands(paths, profile = {}, jobParams = {}) {
  const boundsCheck = validatePathsAgainstMachineBounds(paths, profile);
  if (!boundsCheck.valid) {
    return { commands: [], commandText: '', stats: { commandCount: 0 }, errors: boundsCheck.errors };
  }

  const cmds = [';:', 'H', 'A']; // Initialize, Home, Absolute addressing
  const speed = Number(jobParams.cuttingSpeedMmPerSec ?? profile.defaultSpeed);
  if (Number.isFinite(speed) && speed > 0) {
    cmds.push(`V${Math.max(1, Math.min(10, Math.round(speed / 25)))}`);
  }

  let cutDistMm = 0;
  let travelDistMm = 0;
  let cursorMm = { x: 0, y: 0 };

  for (const p of paths || []) {
    const pts = p.points || [];
    if (pts.length < 2) continue;

    const startMm = pts[0];
    travelDistMm += Math.hypot(startMm.x - cursorMm.x, startMm.y - cursorMm.y);
    const s = mmToHpglCoords(startMm, profile);
    cmds.push(`U${s.x},${s.y}`);

    let prevMm = startMm;
    for (let i = 1; i < pts.length; i++) {
      const curMm = pts[i];
      cutDistMm += Math.hypot(curMm.x - prevMm.x, curMm.y - prevMm.y);
      const d = mmToHpglCoords(curMm, profile);
      cmds.push(`D${d.x},${d.y}`);
      prevMm = curMm;
    }
    if (p.closed) {
      cutDistMm += Math.hypot(startMm.x - prevMm.x, startMm.y - prevMm.y);
      cmds.push(`D${s.x},${s.y}`);
      cursorMm = startMm;
    } else {
      cursorMm = prevMm;
    }
  }

  cmds.push('U0,0', 'E'); // Pen up home, End plot

  return {
    commands: cmds,
    commandText: cmds.join('\n'),
    stats: {
      commandCount: cmds.length,
      cutDistanceMm: Number(cutDistMm.toFixed(2)),
      travelDistanceMm: Number(travelDistMm.toFixed(2)),
      pathCount: (paths || []).length,
      protocol: 'dmpl',
    },
    errors: [],
  };
}

/**
 * Validates a DMPL command stream.
 * @param {string} commandText
 * @param {{ maxXUnits?: number, maxYUnits?: number }} [limits]
 */
export function parseAndValidateDmpl(commandText, limits = {}) {
  const maxX = Number(limits.maxXUnits ?? 1e7);
  const maxY = Number(limits.maxYUnits ?? 1e7);
  const lines = String(commandText || '')
    .split(/[\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const parsed = [];
  const errors = [];
  let penDown = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === ';:' || line === 'H' || line === 'A' || line === 'E') {
      if (line === 'H') penDown = false;
      parsed.push({ op: line, penDown });
    } else if (line.startsWith('V')) {
      const v = Number(line.slice(1));
      if (!Number.isFinite(v) || v < 1) {
        errors.push(`Line ${i + 1}: Invalid DMPL velocity "${line}".`);
      } else {
        parsed.push({ op: 'V', args: [v], penDown });
      }
    } else if (line.startsWith('U') || line.startsWith('D')) {
      const op = line[0];
      penDown = op === 'D';
      const parts = line.slice(1).split(',').map((n) => Number(n.trim()));
      if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) {
        errors.push(`Line ${i + 1}: Malformed DMPL coordinates "${line}".`);
        continue;
      }
      if (parts[0] < -1 || parts[1] < -1 || parts[0] > maxX || parts[1] > maxY) {
        errors.push(`Line ${i + 1}: DMPL coordinate (${parts[0]}, ${parts[1]}) out of bounds.`);
      }
      parsed.push({ op, points: [{ x: parts[0], y: parts[1] }], penDown });
    } else {
      errors.push(`Line ${i + 1}: Unsupported DMPL command "${line}".`);
    }
  }

  return { valid: errors.length === 0, parsed, errors };
}
