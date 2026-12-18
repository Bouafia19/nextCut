/**
 * @fileoverview Pure millimeter geometry primitives for the Cutting Preparation Engine.
 */

/**
 * Euclidean distance between two 2D points.
 * @param {{ x: number, y: number }} a
 * @param {{ x: number, y: number }} b
 * @returns {number}
 */
export function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Total path length in millimeters.
 * @param {Array<{ x: number, y: number }>} points
 * @param {boolean} [closed=false]
 * @returns {number}
 */
export function polylineLength(points, closed = false) {
  if (!Array.isArray(points) || points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += distance(points[i - 1], points[i]);
  }
  if (closed && points.length >= 2) {
    total += distance(points[points.length - 1], points[0]);
  }
  return total;
}

/**
 * Computes signed area via shoelace formula.
 * In SVG Y-down coordinates: > 0 is clockwise, < 0 is counter-clockwise.
 * @param {Array<{ x: number, y: number }>} points
 * @returns {number}
 */
export function polygonSignedArea(points) {
  if (!Array.isArray(points) || points.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    area += p1.x * p2.y - p2.x * p1.y;
  }
  return area / 2;
}

/**
 * Ray-casting point-in-polygon test.
 * @param {{ x: number, y: number }} pt
 * @param {Array<{ x: number, y: number }>} polygon
 * @returns {boolean}
 */
export function pointInPolygon(pt, polygon) {
  if (!Array.isArray(polygon) || polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Checks whether two closed line segments (a1-a2 and b1-b2) properly intersect.
 * @param {{ x: number, y: number }} a1
 * @param {{ x: number, y: number }} a2
 * @param {{ x: number, y: number }} b1
 * @param {{ x: number, y: number }} b2
 * @returns {boolean}
 */
export function segmentsIntersect(a1, a2, b1, b2) {
  const ccw = (p1, p2, p3) =>
    (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
  return (
    ccw(a1, b1, b2) !== ccw(a2, b1, b2) &&
    ccw(a1, a2, b1) !== ccw(a1, a2, b2)
  );
}

/**
 * Detects whether a polyline or closed polygon has any non-adjacent segment self-intersections.
 * @param {Array<{ x: number, y: number }>} points
 * @param {boolean} [closed=false]
 * @returns {boolean}
 */
export function hasSelfIntersection(points, closed = false) {
  if (!Array.isArray(points) || points.length < 4) return false;
  const segCount = closed ? points.length : points.length - 1;
  const getSeg = (i) => [points[i], points[(i + 1) % points.length]];

  for (let i = 0; i < segCount; i++) {
    const [a1, a2] = getSeg(i);
    for (let j = i + 2; j < segCount; j++) {
      if (closed && i === 0 && j === segCount - 1) continue;
      const [b1, b2] = getSeg(j);
      if (segmentsIntersect(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}

/**
 * Removes consecutive points closer than `minSegmentMm`.
 * @param {Array<{ x: number, y: number }>} points
 * @param {boolean} [closed=false]
 * @param {number} [minSegmentMm=0.01]
 * @returns {Array<{ x: number, y: number }>}
 */
export function cleanDegeneratePoints(points, closed = false, minSegmentMm = 0.01) {
  if (!Array.isArray(points) || points.length === 0) return [];
  const out = [{ x: points[0].x, y: points[0].y }];
  for (let i = 1; i < points.length; i++) {
    if (distance(out[out.length - 1], points[i]) >= minSegmentMm) {
      out.push({ x: points[i].x, y: points[i].y });
    }
  }
  if (closed && out.length > 2 && distance(out[out.length - 1], out[0]) < minSegmentMm) {
    out.pop();
  }
  return out;
}

/**
 * Computes axis-aligned bounding box of a point array.
 * @param {Array<{ x: number, y: number }>} points
 * @returns {{ minX: number, minY: number, maxX: number, maxY: number, width: number, height: number }}
 */
export function pointsBounds(points) {
  if (!points || points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

/**
 * Shortest Euclidean distance from point `pt` to line segment `a`-`b`.
 * @param {{ x: number, y: number }} pt
 * @param {{ x: number, y: number }} a
 * @param {{ x: number, y: number }} b
 * @returns {number}
 */
export function pointToSegmentDistance(pt, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return distance(pt, a);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return distance(pt, { x: a.x + t * dx, y: a.y + t * dy });
}

/**
 * Removes collinear intermediate vertices within `toleranceMm` without altering shape geometry.
 * @param {Array<{ x: number, y: number }>} points
 * @param {boolean} [closed=false]
 * @param {number} [toleranceMm=0.02]
 * @returns {Array<{ x: number, y: number }>}
 */
export function removeCollinearPoints(points, closed = false, toleranceMm = 0.02) {
  if (!Array.isArray(points) || points.length <= 2) return points ? [...points] : [];
  const pts = cleanDegeneratePoints(points, closed, Math.min(0.005, toleranceMm));
  if (pts.length <= 2) return pts;

  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) {
      out.push(pts[i]);
      continue;
    }
    const prev = out.length > 0 ? out[out.length - 1] : pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    if (pointToSegmentDistance(cur, prev, next) > toleranceMm) {
      out.push(cur);
    }
  }
  return out.length >= (closed ? 3 : 2) ? out : pts;
}
