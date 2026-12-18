/**
 * @fileoverview HPGL-2 protocol wrapper distinguishing HPGL-2 capabilities from basic HPGL.
 */
import { generateHpglCommands, parseAndValidateHpgl } from './hpgl.js';

export const HPGL2_ONLY_COMMANDS = Object.freeze(['BP', 'PS', 'RO', 'PW']);

/**
 * Generates HPGL-2 command stream (with Begin Plot `BP` initialization when supported).
 * @param {Array<Record<string, any>>} paths
 * @param {Record<string, any>} profile
 * @param {Record<string, any>} [jobParams={}]
 */
export function generateHpgl2Commands(paths, profile = {}, jobParams = {}) {
  const base = generateHpglCommands(paths, profile, jobParams);
  if (base.errors.length > 0) return base;

  const supported = new Set(profile.supportedCommands || []);
  const term = profile.terminator ?? ';';
  const cmds = [...base.commands];
  if (supported.has('BP')) {
    cmds.unshift(`BP${term}`);
  }
  return {
    ...base,
    commands: cmds,
    commandText: cmds.join('\n'),
    stats: { ...base.stats, commandCount: cmds.length, protocol: 'hpgl2' },
  };
}

export { parseAndValidateHpgl as parseAndValidateHpgl2 };
