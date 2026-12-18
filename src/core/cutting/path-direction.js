/**
 * @fileoverview Winding direction detection, path reversal, and contour hierarchy policies.
 */
import { pointInPolygon, polygonSignedArea } from './geometry-operations.js';

/**
 * Determines winding direction of a CutPath.
 * @param {{ points: Array<{ x: number, y: number }>, closed: boolean }} path
 * @returns {'cw' | 'ccw' | 'open'}
 */
export function getWindingDirection(path) {
  if (!path.closed || !path.points || path.points.length < 3) return 'open';
  const area = polygonSignedArea(path.points);
  if (Math.abs(area) < 1e-9) return 'open';
  return area > 0 ? 'cw' : 'ccw';
}

/**
 * Reverses a CutPath's point order without altering its geometry.
 * @param {Record<string, any>} path
 * @returns {Record<string, any>}
 */
export function reverseCutPath(path) {
  return {
    ...path,
    points: [...(path.points || [])].reverse(),
  };
}

/**
 * Computes containment depth for each closed path (0 = outer, 1 = hole, 2 = island, ...).
 * @param {Array<Record<string, any>>} paths
 * @returns {Map<string, number>}
 */
export function computeContourDepths(paths) {
  const depths = new Map();
  const closedPaths = paths.filter((p) => p.closed && p.points?.length >= 3);

  for (const p of paths) {
    if (!p.closed || !p.points?.length) {
      depths.set(p.id, 0);
      continue;
    }
    const probe = p.points[0];
    let depth = 0;
    for (const other of closedPaths) {
      if (other.id === p.id) continue;
      if (pointInPolygon(probe, other.points)) depth++;
    }
    depths.set(p.id, depth);
  }
  return depths;
}

/**
 * Applies a configurable cutting direction policy to normalized CutPaths.
 * @param {Array<Record<string, any>>} paths
 * @param {'preserve' | 'outer-ccw-inner-cw' | 'outer-cw-inner-ccw' | 'all-ccw' | 'all-cw'} [policy='outer-ccw-inner-cw']
 * @returns {Array<Record<string, any>>}
 */
export function applyDirectionPolicy(paths, policy = 'outer-ccw-inner-cw') {
  if (policy === 'preserve') {
    return paths.map((p) => ({ ...p, winding: getWindingDirection(p) }));
  }

  const depths = computeContourDepths(paths);
  return paths.map((p) => {
    const current = getWindingDirection(p);
    if (current === 'open') return { ...p, winding: 'open', depth: 0 };

    const depth = depths.get(p.id) ?? 0;
    const isInner = depth % 2 === 1;
    let target = current;

    if (policy === 'all-ccw') target = 'ccw';
    else if (policy === 'all-cw') target = 'cw';
    else if (policy === 'outer-ccw-inner-cw') target = isInner ? 'cw' : 'ccw';
    else if (policy === 'outer-cw-inner-ccw') target = isInner ? 'ccw' : 'cw';

    const nextPath = target !== current ? reverseCutPath(p) : { ...p };
    return {
      ...nextPath,
      winding: target,
      depth,
    };
  });
}
