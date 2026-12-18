/**
 * @fileoverview Canonical duplicate-path and duplicate-segment detection
 * invariant to start point, direction, and collinear intermediate vertices.
 */
import { removeCollinearPoints } from './geometry-operations.js';

/**
 * Builds a quantized canonical string for a sequence of points.
 * @param {Array<{ x: number, y: number }>} pts
 * @param {number} tol
 * @param {boolean} closed
 * @returns {string}
 */
function canonicalizeSequence(pts, tol, closed) {
  const q = pts.map((p) => `${Math.round(p.x / tol)},${Math.round(p.y / tol)}`);
  if (!closed || q.length <= 1) {
    return q.join(';');
  }
  let bestIdx = 0;
  for (let i = 1; i < q.length; i++) {
    if (q[i] < q[bestIdx]) bestIdx = i;
  }
  const rotated = [...q.slice(bestIdx), ...q.slice(0, bestIdx)];
  return rotated.join(';');
}

/**
 * Computes a direction- and start-point-invariant signature for a CutPath.
 * Simplifies collinear intermediate vertices so equivalent segmentations match.
 * @param {{ points: Array<{ x: number, y: number }>, closed: boolean }} path
 * @param {number} [toleranceMm=0.05]
 * @returns {string}
 */
export function computePathSignature(path, toleranceMm = 0.05) {
  const tol = Math.max(0.001, Number(toleranceMm) || 0.05);
  const rawPts = path.points || [];
  if (rawPts.length === 0) return 'empty';
  const pts = removeCollinearPoints(rawPts, Boolean(path.closed), tol * 0.5);
  const fwd = canonicalizeSequence(pts, tol, path.closed);
  const rev = canonicalizeSequence([...pts].reverse(), tol, path.closed);
  return `${path.closed ? 'C' : 'O'}:${fwd < rev ? fwd : rev}`;
}

/**
 * Detects geometrically identical paths within `toleranceMm`.
 * @param {Array<Record<string, any>>} paths
 * @param {number} [toleranceMm=0.05]
 * @returns {{
 *   groups: Array<{ signature: string, keepId: string, duplicateIds: string[] }>,
 *   duplicateIds: string[]
 * }}
 */
export function detectDuplicatePaths(paths, toleranceMm = 0.05) {
  const bySig = new Map();
  for (const p of paths) {
    if (!p.points || p.points.length < 2) continue;
    const sig = computePathSignature(p, toleranceMm);
    if (!bySig.has(sig)) bySig.set(sig, []);
    bySig.get(sig).push(p);
  }

  const groups = [];
  const duplicateIds = [];
  for (const [signature, list] of bySig.entries()) {
    if (list.length > 1) {
      const keepId = list[0].sourceObjectId;
      const dups = list.slice(1).map((x) => x.sourceObjectId);
      groups.push({ signature, keepId, duplicateIds: dups });
      duplicateIds.push(...dups);
    }
  }

  return { groups, duplicateIds };
}

/**
 * Detects duplicate/overlapping line segments within paths or across non-duplicate paths.
 * @param {Array<Record<string, any>>} paths
 * @param {number} [toleranceMm=0.05]
 * @returns {Array<{ objectId: string, name: string, count: number }>}
 */
export function detectDuplicateSegments(paths, toleranceMm = 0.05) {
  const tol = Math.max(0.001, Number(toleranceMm) || 0.05);
  const seen = new Map();
  const countsByObj = new Map();

  for (const p of paths) {
    const pts = p.points || [];
    if (pts.length < 2) continue;
    const segCount = p.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) <= 0.001) continue;
      const ka = `${Math.round(a.x / tol)},${Math.round(a.y / tol)}`;
      const kb = `${Math.round(b.x / tol)},${Math.round(b.y / tol)}`;
      const segKey = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (seen.has(segKey)) {
        const entry = countsByObj.get(p.sourceObjectId) || {
          objectId: p.sourceObjectId,
          name: p.name || p.sourceObjectId,
          count: 0,
        };
        entry.count += 1;
        countsByObj.set(p.sourceObjectId, entry);
      } else {
        seen.set(segKey, p.sourceObjectId);
      }
    }
  }

  return Array.from(countsByObj.values());
}
