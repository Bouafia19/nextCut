/**
 * @fileoverview Normalizes vector document objects into millimeter CutPath representations.
 * Preserves physical dimensions, resolves rotations, and records curve approximations.
 */
import { getObjectBounds } from '../vector/geometry.js';
import { unitToMm } from '../vector/units.js';

/**
 * Flattens a quadratic Bézier curve within `toleranceMm`.
 * @param {{ x: number, y: number }} p0
 * @param {{ x: number, y: number }} p1
 * @param {{ x: number, y: number }} p2
 * @param {number} toleranceMm
 * @returns {Array<{ x: number, y: number }>}
 */
function flattenQuadraticBezier(p0, p1, p2, toleranceMm) {
  const c1 = { x: p0.x + (2 / 3) * (p1.x - p0.x), y: p0.y + (2 / 3) * (p1.y - p0.y) };
  const c2 = { x: p2.x + (2 / 3) * (p1.x - p2.x), y: p2.y + (2 / 3) * (p1.y - p2.y) };
  return flattenCubicBezier(p0, c1, c2, p2, toleranceMm);
}

/**
 * Parses an SVG `d` path string into normalized polyline points.
 * Returns `{ points, closed, approximationApplied, invalid }`.
 * @param {string} d
 * @param {number} toleranceMm
 * @returns {{ points: Array<{ x: number, y: number }>, closed: boolean, approximationApplied: boolean, invalid: boolean }}
 */
export function parseSvgPathData(d, toleranceMm = 0.1) {
  if (typeof d !== 'string' || !d.trim()) {
    return { points: [], closed: false, approximationApplied: false, invalid: true };
  }
  const tokenRe = /([a-zA-Z])|([-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?)/g;
  const tokens = [];
  let match;
  let lastIndex = 0;
  while ((match = tokenRe.exec(d)) !== null) {
    const gap = d.slice(lastIndex, match.index).trim();
    if (gap && !/^[,;\s]+$/.test(gap)) {
      return { points: [], closed: false, approximationApplied: false, invalid: true };
    }
    tokens.push(match[0]);
    lastIndex = tokenRe.lastIndex;
  }
  if (d.slice(lastIndex).trim()) {
    return { points: [], closed: false, approximationApplied: false, invalid: true };
  }

  const points = [];
  let closed = false;
  let approximationApplied = false;
  let curX = 0;
  let curY = 0;
  let startX = 0;
  let startY = 0;
  let idx = 0;
  let cmd = '';

  const readNum = () => {
    if (idx >= tokens.length || /^[a-zA-Z]$/.test(tokens[idx])) return null;
    const val = Number(tokens[idx++]);
    return Number.isFinite(val) ? val : null;
  };

  while (idx < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[idx])) {
      cmd = tokens[idx++];
      if (cmd === 'Z' || cmd === 'z') {
        closed = true;
        curX = startX;
        curY = startY;
        continue;
      }
    } else if (!cmd) {
      return { points: [], closed: false, approximationApplied: false, invalid: true };
    }

    const rel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === 'M') {
      const x = readNum();
      const y = readNum();
      if (x === null || y === null) return { points: [], closed: false, approximationApplied: false, invalid: true };
      curX = rel ? curX + x : x;
      curY = rel ? curY + y : y;
      startX = curX;
      startY = curY;
      points.push({ x: curX, y: curY });
      cmd = rel ? 'l' : 'L';
    } else if (upper === 'L') {
      const x = readNum();
      const y = readNum();
      if (x === null || y === null) return { points: [], closed: false, approximationApplied: false, invalid: true };
      curX = rel ? curX + x : x;
      curY = rel ? curY + y : y;
      points.push({ x: curX, y: curY });
    } else if (upper === 'H') {
      const x = readNum();
      if (x === null) return { points: [], closed: false, approximationApplied: false, invalid: true };
      curX = rel ? curX + x : x;
      points.push({ x: curX, y: curY });
    } else if (upper === 'V') {
      const y = readNum();
      if (y === null) return { points: [], closed: false, approximationApplied: false, invalid: true };
      curY = rel ? curY + y : y;
      points.push({ x: curX, y: curY });
    } else if (upper === 'C') {
      const x1 = readNum(); const y1 = readNum();
      const x2 = readNum(); const y2 = readNum();
      const x = readNum(); const y = readNum();
      if ([x1, y1, x2, y2, x, y].some((v) => v === null)) {
        return { points: [], closed: false, approximationApplied: false, invalid: true };
      }
      const p0 = { x: curX, y: curY };
      const p1 = { x: rel ? curX + x1 : x1, y: rel ? curY + y1 : y1 };
      const p2 = { x: rel ? curX + x2 : x2, y: rel ? curY + y2 : y2 };
      const p3 = { x: rel ? curX + x : x, y: rel ? curY + y : y };
      approximationApplied = true;
      points.push(...flattenCubicBezier(p0, p1, p2, p3, toleranceMm));
      curX = p3.x;
      curY = p3.y;
    } else if (upper === 'Q') {
      const x1 = readNum(); const y1 = readNum();
      const x = readNum(); const y = readNum();
      if ([x1, y1, x, y].some((v) => v === null)) {
        return { points: [], closed: false, approximationApplied: false, invalid: true };
      }
      const p0 = { x: curX, y: curY };
      const p1 = { x: rel ? curX + x1 : x1, y: rel ? curY + y1 : y1 };
      const p2 = { x: rel ? curX + x : x, y: rel ? curY + y : y };
      approximationApplied = true;
      points.push(...flattenQuadraticBezier(p0, p1, p2, toleranceMm));
      curX = p2.x;
      curY = p2.y;
    } else {
      return { points: [], closed: false, approximationApplied: false, invalid: true };
    }
  }

  return { points, closed, approximationApplied, invalid: points.length === 0 };
}

/**
 * Rotates a point around (cx, cy) by `deg` degrees.
 * @param {{ x: number, y: number }} pt
 * @param {number} cx
 * @param {number} cy
 * @param {number} deg
 * @returns {{ x: number, y: number }}
 */
function rotatePoint(pt, cx, cy, deg) {
  if (!deg) return pt;
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

/**
 * Adaptive De Casteljau flattening of a cubic Bézier curve within `toleranceMm`.
 * @param {{ x: number, y: number }} p0
 * @param {{ x: number, y: number }} p1
 * @param {{ x: number, y: number }} p2
 * @param {{ x: number, y: number }} p3
 * @param {number} toleranceMm
 * @param {number} [depth=0]
 * @returns {Array<{ x: number, y: number }>}
 */
function flattenCubicBezier(p0, p1, p2, p3, toleranceMm, depth = 0) {
  const chord = Math.hypot(p3.x - p0.x, p3.y - p0.y);
  const net =
    Math.hypot(p1.x - p0.x, p1.y - p0.y) +
    Math.hypot(p2.x - p1.x, p2.y - p1.y) +
    Math.hypot(p3.x - p2.x, p3.y - p2.y);

  if (net - chord <= toleranceMm || depth >= 8) {
    return [p3];
  }

  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const m01 = mid(p0, p1);
  const m12 = mid(p1, p2);
  const m23 = mid(p2, p3);
  const m012 = mid(m01, m12);
  const m123 = mid(m12, m23);
  const m0123 = mid(m012, m123);

  return [
    ...flattenCubicBezier(p0, m01, m012, m0123, toleranceMm, depth + 1),
    ...flattenCubicBezier(m0123, m123, m23, p3, toleranceMm, depth + 1),
  ];
}

/**
 * Converts a single vector object into a normalized CutPath.
 * @param {Record<string, any>} obj
 * @param {{ curveToleranceMm?: number }} [opts]
 * @returns {{
 *   id: string,
 *   sourceObjectId: string,
 *   name: string,
 *   layerId: string,
 *   sourceType: string,
 *   closed: boolean,
 *   points: Array<{ x: number, y: number }>,
 *   approximationApplied: boolean,
 *   approximationToleranceMm: number | null,
 *   unsupported?: boolean
 * }}
 */
export function normalizeVectorObject(obj, opts = {}) {
  const tol = Math.max(0.01, Number(opts.curveToleranceMm) || 0.1);
  const unit = opts.unit || 'mm';
  const toMm = (v) => unitToMm(Number(v), unit);

  const bounds = getObjectBounds(obj);
  const cx = toMm(bounds.x + bounds.width / 2);
  const cy = toMm(bounds.y + bounds.height / 2);
  const rot = Number(obj.rotation) || 0;
  const sx = Number.isFinite(Number(obj.scaleX)) ? Number(obj.scaleX) : 1;
  const sy = Number.isFinite(Number(obj.scaleY)) ? Number(obj.scaleY) : 1;

  let points = [];
  let closed = false;
  let approximationApplied = false;
  let invalidDimensions = false;
  let invalidSvgPath = false;

  if (obj.type === 'rect') {
    const x = toMm(obj.x);
    const y = toMm(obj.y);
    const w = toMm(obj.width);
    const h = toMm(obj.height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
      invalidDimensions = true;
    } else {
      points = [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
      ];
      closed = true;
    }
  } else if (obj.type === 'circle') {
    const r = obj.r !== undefined ? toMm(obj.r) : toMm(Number(obj.width) / 2);
    const circleCx = obj.cx !== undefined ? toMm(obj.cx) : cx;
    const circleCy = obj.cy !== undefined ? toMm(obj.cy) : cy;
    if (!Number.isFinite(r) || r <= 0 || !Number.isFinite(circleCx) || !Number.isFinite(circleCy)) {
      invalidDimensions = true;
    } else {
      const segments = Math.min(
        256,
        Math.max(24, Math.ceil((2 * Math.PI) / Math.acos(Math.max(-1, 1 - tol / Math.max(r, 1)))))
      );
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        points.push({ x: circleCx + r * Math.cos(a), y: circleCy + r * Math.sin(a) });
      }
      closed = true;
      approximationApplied = true;
    }
  } else if (obj.type === 'ellipse') {
    const rawW = toMm(obj.width);
    const rawH = toMm(obj.height);
    if (!Number.isFinite(rawW) || !Number.isFinite(rawH) || rawW <= 0 || rawH <= 0) {
      invalidDimensions = true;
    } else {
      const rx = rawW / 2;
      const ry = rawH / 2;
      const maxR = Math.max(rx, ry, 1);
      const segments = Math.min(
        256,
        Math.max(24, Math.ceil((2 * Math.PI) / Math.acos(Math.max(-1, 1 - tol / maxR))))
      );
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        points.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
      }
      closed = true;
      approximationApplied = true;
    }
  } else if (obj.type === 'line') {
    points = [
      { x: toMm(obj.x1), y: toMm(obj.y1) },
      { x: toMm(obj.x2), y: toMm(obj.y2) },
    ];
    closed = false;
  } else if (
    obj.type === 'polyline' ||
    obj.type === 'polygon' ||
    obj.type === 'path' ||
    obj.type === 'freehand'
  ) {
    if (typeof obj.d === 'string' && (!Array.isArray(obj.points) || obj.points.length === 0)) {
      const parsed = parseSvgPathData(obj.d, tol);
      if (parsed.invalid) {
        invalidSvgPath = true;
      } else {
        points = parsed.points.map((p) => ({ x: toMm(p.x), y: toMm(p.y) }));
        closed = Boolean(obj.closed) || parsed.closed || obj.type === 'polygon';
        approximationApplied = parsed.approximationApplied;
      }
    } else {
      const rawPts = Array.isArray(obj.points) ? obj.points : [];
      closed = Boolean(obj.closed) || obj.type === 'polygon';
      if (rawPts.length > 0) {
        points.push({ x: toMm(rawPts[0].x), y: toMm(rawPts[0].y) });
        for (let i = 1; i < rawPts.length; i++) {
          const prev = points[points.length - 1];
          const cur = rawPts[i];
          if (
            cur.cx1 !== undefined &&
            cur.cy1 !== undefined &&
            cur.cx2 !== undefined &&
            cur.cy2 !== undefined
          ) {
            approximationApplied = true;
            const flattened = flattenCubicBezier(
              prev,
              { x: toMm(cur.cx1), y: toMm(cur.cy1) },
              { x: toMm(cur.cx2), y: toMm(cur.cy2) },
              { x: toMm(cur.x), y: toMm(cur.y) },
              tol
            );
            points.push(...flattened);
          } else {
            points.push({ x: toMm(cur.x), y: toMm(cur.y) });
          }
        }
      }
    }
  } else {
    return {
      id: `cut_${obj.id}`,
      sourceObjectId: obj.id,
      name: obj.name || obj.id,
      layerId: obj.layerId,
      sourceType: String(obj.type || 'unknown'),
      closed: false,
      points: [],
      approximationApplied: false,
      approximationToleranceMm: null,
      unsupported: true,
    };
  }

  if ((sx !== 1 || sy !== 1) && points.length > 0) {
    points = points.map((p) => ({
      x: cx + (p.x - cx) * sx,
      y: cy + (p.y - cy) * sy,
    }));
  }

  if (rot !== 0 && points.length > 0) {
    points = points.map((p) => rotatePoint(p, cx, cy, rot));
  }

  return {
    id: `cut_${obj.id}`,
    sourceObjectId: obj.id,
    name: obj.name || obj.id,
    layerId: obj.layerId,
    sourceType: obj.type,
    closed,
    points,
    approximationApplied,
    approximationToleranceMm: approximationApplied ? tol : null,
    ...(invalidDimensions ? { invalidDimensions: true } : {}),
    ...(invalidSvgPath ? { invalidSvgPath: true } : {}),
  };
}

/**
 * Normalizes all visible objects on visible layers in a vector document.
 * @param {Record<string, any>} doc
 * @param {{ curveToleranceMm?: number, unit?: 'mm' | 'cm' | 'in' }} [opts]
 */
export function normalizeDocumentToPaths(doc, opts = {}) {
  const unit = opts.unit || doc?.units || 'mm';
  const visibleLayers = new Set((doc?.layers || []).filter((l) => l.visible).map((l) => l.id));
  const objects = (doc?.objects || []).filter(
    (o) => o.visible !== false && (!o.layerId || visibleLayers.has(o.layerId))
  );
  return objects.map((o) => normalizeVectorObject(o, { ...opts, unit }));
}
