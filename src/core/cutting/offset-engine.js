/**
 * @fileoverview Blade-offset compensation engine for closed contours with miter limiting
 * and post-offset self-intersection detection.
 */
import {
  cleanDegeneratePoints,
  hasSelfIntersection,
  polygonSignedArea,
} from './geometry-operations.js';
import { computeContourDepths } from './path-direction.js';

/**
 * Offsets a closed polygon by `offsetMm` (positive = outward, negative = inward).
 * Uses edge normals and miter-limited bisectors (falls back to bevel above miterLimit).
 * @param {Array<{ x: number, y: number }>} points
 * @param {number} offsetMm
 * @param {{ miterLimit?: number }} [opts]
 * @returns {{ success: boolean, points: Array<{ x: number, y: number }>, selfIntersects: boolean, error?: string }}
 */
export function offsetClosedPolygon(points, offsetMm, opts = {}) {
  const miterLimit = Number(opts.miterLimit ?? 4);
  const joinStyle = opts.joinStyle || 'miter';
  const cleaned = cleanDegeneratePoints(points, true, 0.005);
  if (cleaned.length < 3) {
    return {
      success: false,
      points: cleaned,
      selfIntersects: false,
      error: 'Polygon requires at least 3 distinct vertices for offsetting.',
    };
  }
  if (Math.abs(offsetMm) < 1e-6) {
    return { success: true, points: cleaned, selfIntersects: false };
  }

  // Ensure consistent CCW orientation in Y-down space (area < 0) so outward normal is right-hand
  const signedArea = polygonSignedArea(cleaned);
  if (Math.abs(signedArea) < 1e-6) {
    return {
      success: false,
      points: cleaned,
      selfIntersects: false,
      error: 'Degenerate zero-area polygon cannot be offset.',
    };
  }
  const wasCw = signedArea > 0;
  const poly = wasCw ? [...cleaned].reverse() : cleaned;
  const n = poly.length;

  const outwardNormal = (a, b) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    // In SVG Y-down CCW (area < 0), outward normal is (-dy/len, dx/len)
    return { x: -dy / len, y: dx / len };
  };

  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const cur = poly[i];
    const next = poly[(i + 1) % n];

    const n1 = outwardNormal(prev, cur);
    const n2 = outwardNormal(cur, next);

    const bx = n1.x + n2.x;
    const by = n1.y + n2.y;
    const bLen = Math.hypot(bx, by);

    if (bLen < 1e-6) {
      out.push({ x: cur.x + n1.x * offsetMm, y: cur.y + n1.y * offsetMm });
      continue;
    }

    const ux = bx / bLen;
    const uy = by / bLen;
    const cosHalf = ux * n1.x + uy * n1.y;

    // Cross product of n1 and n2 determines if corner is convex/outer (in Y-down CCW)
    const cross = n1.x * n2.y - n1.y * n2.x;
    const isOuterCorner = offsetMm > 0 ? cross < -1e-6 : cross > 1e-6;

    if (joinStyle === 'round' && isOuterCorner) {
      const a1 = Math.atan2(n1.y, n1.x);
      let a2 = Math.atan2(n2.y, n2.x);
      let delta = a2 - a1;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      const steps = Math.max(2, Math.min(12, Math.ceil(Math.abs(delta) / (Math.PI / 8))));
      const r = Math.abs(offsetMm);
      const sign = offsetMm >= 0 ? 1 : -1;
      for (let s = 0; s <= steps; s++) {
        const ang = a1 + (delta * s) / steps;
        out.push({
          x: cur.x + Math.cos(ang) * r * sign,
          y: cur.y + Math.sin(ang) * r * sign,
        });
      }
    } else if (joinStyle === 'bevel' || cosHalf <= 1 / miterLimit) {
      // Bevel join or bevel fallback for sharp corners exceeding miterLimit
      out.push({ x: cur.x + n1.x * offsetMm, y: cur.y + n1.y * offsetMm });
      out.push({ x: cur.x + n2.x * offsetMm, y: cur.y + n2.y * offsetMm });
    } else {
      const dist = offsetMm / cosHalf;
      out.push({ x: cur.x + ux * dist, y: cur.y + uy * dist });
    }
  }

  const finalPts = wasCw ? out.reverse() : out;
  const newArea = polygonSignedArea(finalPts);
  const inverted =
    Math.abs(newArea) < 1e-6 || Math.sign(newArea) !== Math.sign(signedArea);
  const selfIntersects = hasSelfIntersection(finalPts, true);
  const failed = selfIntersects || inverted;

  return {
    success: !failed,
    points: finalPts,
    selfIntersects,
    inverted,
    ...(failed
      ? {
          error: inverted
            ? `Offset of ${offsetMm} mm collapsed or inverted contour "${points.length} pts".`
            : `Offset of ${offsetMm} mm caused self-intersection.`,
        }
      : {}),
  };
}

/**
 * Applies blade-offset compensation to CutPaths.
 * Outer contours offset outward (+bladeOffsetMm); odd-depth inner holes offset inward (-bladeOffsetMm).
 * Preserves original paths and reports failures explicitly.
 * @param {Array<Record<string, any>>} paths
 * @param {number} bladeOffsetMm
 * @param {{ enabled?: boolean, miterLimit?: number }} [opts]
 * @returns {{
 *   compensatedPaths: Array<Record<string, any>>,
 *   failures: Array<{ objectId: string, name: string, error: string }>
 * }}
 */
export function applyBladeOffset(paths, bladeOffsetMm, opts = {}) {
  const enabled = opts.enabled !== false && Math.abs(Number(bladeOffsetMm) || 0) > 1e-6;
  if (!enabled) {
    return {
      compensatedPaths: paths.map((p) => ({ ...p, offsetAppliedMm: 0 })),
      failures: [],
    };
  }

  const depths = computeContourDepths(paths);
  const failures = [];
  const compensatedPaths = [];

  for (const p of paths) {
    if (!p.closed) {
      compensatedPaths.push({ ...p, offsetAppliedMm: 0 });
      continue;
    }
    const depth = depths.get(p.id) ?? 0;
    const signedOffset = depth % 2 === 1 ? -Number(bladeOffsetMm) : Number(bladeOffsetMm);
    const res = offsetClosedPolygon(p.points, signedOffset, opts);

    if (!res.success) {
      failures.push({
        objectId: p.sourceObjectId,
        name: p.name,
        error: res.error || 'Offset failed.',
      });
      compensatedPaths.push({ ...p, offsetAppliedMm: 0, offsetFailed: true });
    } else {
      compensatedPaths.push({
        ...p,
        points: res.points,
        offsetAppliedMm: signedOffset,
      });
    }
  }

  return { compensatedPaths, failures };
}
