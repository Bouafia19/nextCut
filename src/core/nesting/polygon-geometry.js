/**
 * @fileoverview Pure millimeter 2D polygon geometry utilities for the Nesting Engine.
 * Reuses core primitives from cutting/geometry-operations.js.
 */
import {
  pointInPolygon,
  pointToSegmentDistance,
  pointsBounds,
  polygonSignedArea,
  segmentsIntersect,
} from '../cutting/geometry-operations.js';

export { pointInPolygon, pointsBounds, polygonSignedArea, segmentsIntersect };

/**
 * Rotates a point around (0, 0) by `angleDeg` degrees and optionally mirrors X,
 * then translates by (tx, ty).
 * @param {{ x: number, y: number }} pt
 * @param {number} angleDeg
 * @param {number} [tx=0]
 * @param {number} [ty=0]
 * @param {boolean} [mirrorX=false]
 * @returns {{ x: number, y: number }}
 */
export function transformPoint(pt, angleDeg = 0, tx = 0, ty = 0, mirrorX = false) {
  let x = mirrorX ? -pt.x : pt.x;
  let y = pt.y;
  if (angleDeg !== 0) {
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    x = rx;
    y = ry;
  }
  return { x: x + tx, y: y + ty };
}

/**
 * Transforms an array of points and normalizes its origin if requested.
 * @param {Array<{ x: number, y: number }>} points
 * @param {{ angleDeg?: number, tx?: number, ty?: number, mirrorX?: boolean }} [opts]
 * @returns {Array<{ x: number, y: number }>}
 */
export function transformPolygon(points, opts = {}) {
  const angleDeg = Number(opts.angleDeg) || 0;
  const tx = Number(opts.tx) || 0;
  const ty = Number(opts.ty) || 0;
  const mirrorX = Boolean(opts.mirrorX);
  return (points || []).map((p) => transformPoint(p, angleDeg, tx, ty, mirrorX));
}

/**
 * Computes the positive unsigned area of a closed polygon in mm^2.
 * @param {Array<{ x: number, y: number }>} points
 * @returns {number}
 */
export function polygonArea(points) {
  return Math.abs(polygonSignedArea(points));
}

/**
 * Shortest Euclidean distance between two closed/open line segments (a1-a2) and (b1-b2).
 * @param {{ x: number, y: number }} a1
 * @param {{ x: number, y: number }} a2
 * @param {{ x: number, y: number }} b1
 * @param {{ x: number, y: number }} b2
 * @returns {number}
 */
export function segmentToSegmentDistance(a1, a2, b1, b2) {
  if (segmentsIntersect(a1, a2, b1, b2)) return 0;
  return Math.min(
    pointToSegmentDistance(a1, b1, b2),
    pointToSegmentDistance(a2, b1, b2),
    pointToSegmentDistance(b1, a1, a2),
    pointToSegmentDistance(b2, a1, a2)
  );
}

/**
 * Checks whether a point is strictly inside a polygon's outer ring and NOT inside any of its holes.
 * @param {{ x: number, y: number }} pt
 * @param {Array<{ x: number, y: number }>} outer
 * @param {Array<Array<{ x: number, y: number }>>} [holes=[]]
 * @returns {boolean}
 */
export function pointInPolygonWithHoles(pt, outer, holes = []) {
  if (!pointInPolygon(pt, outer)) return false;
  for (const h of holes) {
    if (pointInPolygon(pt, h)) return false;
  }
  return true;
}

/**
 * Computes minimum distance between two closed polygons (all edges vs all edges).
 * Returns 0 if any edges intersect.
 * @param {Array<{ x: number, y: number }>} polyA
 * @param {Array<{ x: number, y: number }>} polyB
 * @returns {number}
 */
export function minPolygonDistance(polyA, polyB) {
  if (!polyA?.length || !polyB?.length) return Infinity;
  let minD = Infinity;
  const nA = polyA.length;
  const nB = polyB.length;
  for (let i = 0; i < nA; i++) {
    const a1 = polyA[i];
    const a2 = polyA[(i + 1) % nA];
    for (let j = 0; j < nB; j++) {
      const b1 = polyB[j];
      const b2 = polyB[(j + 1) % nB];
      const d = segmentToSegmentDistance(a1, a2, b1, b2);
      if (d === 0) return 0;
      if (d < minD) minD = d;
    }
  }
  return minD;
}

/**
 * Checks if two axis-aligned bounding boxes overlap (with optional expansion `pad`).
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} a
 * @param {{ minX: number, minY: number, maxX: number, maxY: number }} b
 * @param {number} [pad=0]
 * @returns {boolean}
 */
export function aabbOverlaps(a, b, pad = 0) {
  return !(
    a.maxX + pad < b.minX ||
    b.maxX + pad < a.minX ||
    a.maxY + pad < b.minY ||
    b.maxY + pad < a.minY
  );
}
