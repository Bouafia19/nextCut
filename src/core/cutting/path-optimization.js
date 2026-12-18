/**
 * @fileoverview Heuristic cutting-path ordering (inside-first contour hierarchy + nearest-neighbor travel).
 * Note: This is a fast greedy heuristic, not a globally optimal TSP solver.
 */
import { distance } from './geometry-operations.js';
import { computeContourDepths } from './path-direction.js';

/**
 * Computes total rapid travel distance (pen-up moves between path end and next path start).
 * @param {Array<Record<string, any>>} paths
 * @param {{ x: number, y: number }} [startPoint={ x: 0, y: 0 }]
 * @returns {number}
 */
export function computeTravelDistance(paths, startPoint = { x: 0, y: 0 }) {
  let travel = 0;
  let cursor = { x: startPoint.x, y: startPoint.y };

  for (const p of paths) {
    const pts = p.points || [];
    if (pts.length === 0) continue;
    const entry = pts[0];
    const exit = p.closed ? pts[0] : pts[pts.length - 1];
    travel += distance(cursor, entry);
    cursor = exit;
  }
  return travel;
}

/**
 * Orders CutPaths using inside-first depth grouping and nearest-neighbor travel minimization.
 * @param {Array<Record<string, any>>} paths
 * @param {{
 *   enabled?: boolean,
 *   insideFirst?: boolean,
 *   startPoint?: { x: number, y: number }
 * }} [opts]
 * @returns {{
 *   orderedPaths: Array<Record<string, any>>,
 *   beforeTravelMm: number,
 *   afterTravelMm: number,
 *   savedTravelMm: number,
 *   algorithm: string
 * }}
 */
export function optimizeCutOrder(paths, opts = {}) {
  const startPoint = opts.startPoint || { x: 0, y: 0 };
  const beforeTravelMm = computeTravelDistance(paths, startPoint);

  if (opts.enabled === false || paths.length <= 1) {
    return {
      orderedPaths: [...paths],
      beforeTravelMm,
      afterTravelMm: beforeTravelMm,
      savedTravelMm: 0,
      algorithm: 'none',
    };
  }

  const insideFirst = opts.insideFirst !== false;
  const depths = computeContourDepths(paths);
  const remaining = paths.map((p) => ({
    path: p,
    depth: depths.get(p.id) ?? 0,
  }));

  const orderedPaths = [];
  let cursor = { x: startPoint.x, y: startPoint.y };

  if (insideFirst) {
    // Group by depth descending so inner cutouts are cut before outer surrounding contours
    const maxDepth = remaining.reduce((m, r) => Math.max(m, r.depth), 0);
    for (let d = maxDepth; d >= 0; d--) {
      const bucket = remaining.filter((r) => r.depth === d).map((r) => r.path);
      while (bucket.length > 0) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < bucket.length; i++) {
          const entry = bucket[i].points?.[0];
          if (!entry) continue;
          const dist = distance(cursor, entry);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        const [chosen] = bucket.splice(bestIdx, 1);
        orderedPaths.push(chosen);
        const pts = chosen.points || [];
        if (pts.length > 0) {
          cursor = chosen.closed ? pts[0] : pts[pts.length - 1];
        }
      }
    }
  } else {
    const pool = remaining.map((r) => r.path);
    while (pool.length > 0) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < pool.length; i++) {
        const entry = pool[i].points?.[0];
        if (!entry) continue;
        const dist = distance(cursor, entry);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      const [chosen] = pool.splice(bestIdx, 1);
      orderedPaths.push(chosen);
      const pts = chosen.points || [];
      if (pts.length > 0) {
        cursor = chosen.closed ? pts[0] : pts[pts.length - 1];
      }
    }
  }

  const afterTravelMm = computeTravelDistance(orderedPaths, startPoint);
  return {
    orderedPaths,
    beforeTravelMm,
    afterTravelMm,
    savedTravelMm: Math.max(0, beforeTravelMm - afterTravelMm),
    algorithm: insideFirst ? 'inside-first-nearest-neighbor' : 'nearest-neighbor',
  };
}
