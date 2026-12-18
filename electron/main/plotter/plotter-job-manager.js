/**
 * @fileoverview Machine job generation, validation, and duplicate-submission guard.
 */
import { generateHpglCommands } from './protocols/hpgl.js';
import { generateHpgl2Commands } from './protocols/hpgl2.js';
import { generateDmplCommands } from './protocols/dmpl.js';

export const TRANSMISSION_STATES = Object.freeze([
  'generated',
  'queued',
  'transmitted',
  'acknowledged',
  'completed',
  'failed',
  'cancelled',
  'unknown',
]);

/**
 * Generates machine-ready protocol commands from final cutting paths and a plotter profile.
 * Never re-applies blade offset.
 * @param {{
 *   paths: Array<Record<string, any>>,
 *   profile: Record<string, any>,
 *   jobParams?: Record<string, any>
 * }} input
 */
export function generateMachineJob({ paths, profile, jobParams = {} }) {
  const proto = profile?.protocol || 'hpgl';
  if (proto === 'dmpl') {
    return generateDmplCommands(paths, profile, jobParams);
  }
  if (proto === 'hpgl2') {
    return generateHpgl2Commands(paths, profile, jobParams);
  }
  return generateHpglCommands(paths, profile, jobParams);
}
