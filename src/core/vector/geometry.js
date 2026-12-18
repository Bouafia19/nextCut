/**
 * @fileoverview Pure geometry utilities for vector objects (bounds, snapping, alignment, distribution).
 */

/**
 * Computes axis-aligned bounding box for any vector object in document mm.
 * @param {Record<string, any>} obj
 * @returns {{ x: number, y: number, width: number, height: number }}
 */
export function getObjectBounds(obj) {
  if (!obj) return { x: 0, y: 0, width: 0, height: 0 };

  if (obj.type === 'rect' || obj.type === 'ellipse') {
    return {
      x: Number(obj.x) || 0,
      y: Number(obj.y) || 0,
      width: Math.max(0, Number(obj.width) || 0),
      height: Math.max(0, Number(obj.height) || 0),
    };
  }

  if (obj.type === 'line') {
    const x1 = Number(obj.x1) || 0;
    const y1 = Number(obj.y1) || 0;
    const x2 = Number(obj.x2) || 0;
    const y2 = Number(obj.y2) || 0;
    return {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1),
    };
  }

  if (obj.type === 'polyline' || obj.type === 'path' || obj.type === 'freehand') {
    const pts = Array.isArray(obj.points) ? obj.points : [];
    if (pts.length === 0) {
      return {
        x: Number(obj.x) || 0,
        y: Number(obj.y) || 0,
        width: Number(obj.width) || 0,
        height: Number(obj.height) || 0,
      };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return {
      x: minX,
      y: minY,
      width: Math.max(0, maxX - minX),
      height: Math.max(0, maxY - minY),
    };
  }

  return {
    x: Number(obj.x) || 0,
    y: Number(obj.y) || 0,
    width: Number(obj.width) || 0,
    height: Number(obj.height) || 0,
  };
}

/**
 * Computes combined bounding box for a list of objects.
 * @param {Array<Record<string, any>>} objects
 * @returns {{ x: number, y: number, width: number, height: number } | null}
 */
export function getSelectionBounds(objects) {
  if (!objects || objects.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const obj of objects) {
    const b = getObjectBounds(obj);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.width > maxX) maxX = b.x + b.width;
    if (b.y + b.height > maxY) maxY = b.y + b.height;
  }
  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

/**
 * Checks whether two axis-aligned bounding boxes intersect.
 * @param {{ x: number, y: number, width: number, height: number }} a
 * @param {{ x: number, y: number, width: number, height: number }} b
 * @returns {boolean}
 */
export function boxesIntersect(a, b) {
  return !(
    a.x + a.width < b.x ||
    b.x + b.width < a.x ||
    a.y + a.height < b.y ||
    b.y + b.height < a.y
  );
}

/**
 * Snaps a point to the nearest grid intersection.
 * @param {{ x: number, y: number }} pt
 * @param {number} spacingMm
 * @returns {{ x: number, y: number }}
 */
export function snapPointToGrid(pt, spacingMm) {
  if (!spacingMm || spacingMm <= 0) return pt;
  return {
    x: Math.round(pt.x / spacingMm) * spacingMm,
    y: Math.round(pt.y / spacingMm) * spacingMm,
  };
}

/**
 * Snaps a point to nearby object bounding box edges/centers within toleranceMm.
 * @param {{ x: number, y: number }} pt
 * @param {Array<Record<string, any>>} objects
 * @param {number} [toleranceMm=5]
 * @returns {{ x: number, y: number }}
 */
export function snapPointToObjects(pt, objects, toleranceMm = 5) {
  let bestX = pt.x;
  let bestY = pt.y;
  let minDx = toleranceMm;
  let minDy = toleranceMm;

  for (const obj of objects) {
    const b = getObjectBounds(obj);
    const xs = [b.x, b.x + b.width / 2, b.x + b.width];
    const ys = [b.y, b.y + b.height / 2, b.y + b.height];
    for (const cx of xs) {
      const dx = Math.abs(pt.x - cx);
      if (dx < minDx) {
        minDx = dx;
        bestX = cx;
      }
    }
    for (const cy of ys) {
      const dy = Math.abs(pt.y - cy);
      if (dy < minDy) {
        minDy = dy;
        bestY = cy;
      }
    }
  }
  return { x: bestX, y: bestY };
}

/**
 * Translates an object by (dx, dy) in mm.
 * @param {Record<string, any>} obj
 * @param {number} dx
 * @param {number} dy
 * @returns {Record<string, any>}
 */
export function translateObject(obj, dx, dy) {
  if (obj.type === 'line') {
    return { ...obj, x1: obj.x1 + dx, y1: obj.y1 + dy, x2: obj.x2 + dx, y2: obj.y2 + dy };
  }
  if (obj.type === 'polyline' || obj.type === 'path' || obj.type === 'freehand') {
    return {
      ...obj,
      points: (obj.points || []).map((p) => ({
        ...p,
        x: p.x + dx,
        y: p.y + dy,
        ...(p.cx1 !== undefined ? { cx1: p.cx1 + dx, cy1: p.cy1 + dy } : {}),
        ...(p.cx2 !== undefined ? { cx2: p.cx2 + dx, cy2: p.cy2 + dy } : {}),
      })),
    };
  }
  return { ...obj, x: (obj.x || 0) + dx, y: (obj.y || 0) + dy };
}

/**
 * Scales an object to fit a target bounding box (or updates x/y/width/height).
 * @param {Record<string, any>} obj
 * @param {{ x?: number, y?: number, width?: number, height?: number }} target
 * @returns {Record<string, any>}
 */
export function resizeObjectToBounds(obj, target) {
  const cur = getObjectBounds(obj);
  const nextX = target.x ?? cur.x;
  const nextY = target.y ?? cur.y;
  const nextW = target.width !== undefined ? Math.max(0.5, target.width) : cur.width;
  const nextH = target.height !== undefined ? Math.max(0.5, target.height) : cur.height;

  if (obj.type === 'rect' || obj.type === 'ellipse') {
    return { ...obj, x: nextX, y: nextY, width: nextW, height: nextH };
  }

  const sx = cur.width > 0 ? nextW / cur.width : 1;
  const sy = cur.height > 0 ? nextH / cur.height : 1;

  if (obj.type === 'line') {
    return {
      ...obj,
      x1: nextX + (obj.x1 - cur.x) * sx,
      y1: nextY + (obj.y1 - cur.y) * sy,
      x2: nextX + (obj.x2 - cur.x) * sx,
      y2: nextY + (obj.y2 - cur.y) * sy,
    };
  }

  if (obj.type === 'polyline' || obj.type === 'path' || obj.type === 'freehand') {
    return {
      ...obj,
      points: (obj.points || []).map((p) => ({
        ...p,
        x: nextX + (p.x - cur.x) * sx,
        y: nextY + (p.y - cur.y) * sy,
        ...(p.cx1 !== undefined
          ? { cx1: nextX + (p.cx1 - cur.x) * sx, cy1: nextY + (p.cy1 - cur.y) * sy }
          : {}),
        ...(p.cx2 !== undefined
          ? { cx2: nextX + (p.cx2 - cur.x) * sx, cy2: nextY + (p.cy2 - cur.y) * sy }
          : {}),
      })),
    };
  }

  return obj;
}

/**
 * Computes translation deltas to align selected objects.
 * @param {Array<Record<string, any>>} objects
 * @param {'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom'} mode
 * @returns {Map<string, { dx: number, dy: number }>}
 */
export function computeAlignmentDeltas(objects, mode) {
  const deltas = new Map();
  const selBounds = getSelectionBounds(objects);
  if (!selBounds || objects.length < 2) return deltas;

  for (const obj of objects) {
    const b = getObjectBounds(obj);
    let dx = 0;
    let dy = 0;
    if (mode === 'left') dx = selBounds.x - b.x;
    else if (mode === 'centerX') dx = selBounds.x + selBounds.width / 2 - (b.x + b.width / 2);
    else if (mode === 'right') dx = selBounds.x + selBounds.width - (b.x + b.width);
    else if (mode === 'top') dy = selBounds.y - b.y;
    else if (mode === 'centerY') dy = selBounds.y + selBounds.height / 2 - (b.y + b.height / 2);
    else if (mode === 'bottom') dy = selBounds.y + selBounds.height - (b.y + b.height);
    deltas.set(obj.id, { dx, dy });
  }
  return deltas;
}

/**
 * Computes translation deltas to distribute 3+ selected objects evenly.
 * @param {Array<Record<string, any>>} objects
 * @param {'horizontal' | 'vertical'} axis
 * @returns {Map<string, { dx: number, dy: number }>}
 */
export function computeDistributionDeltas(objects, axis) {
  const deltas = new Map();
  if (objects.length < 3) return deltas;

  const entries = objects.map((obj) => ({ obj, b: getObjectBounds(obj) }));
  if (axis === 'horizontal') {
    entries.sort((a, b) => a.b.x - b.b.x);
    const first = entries[0].b.x;
    const last = entries[entries.length - 1].b.x;
    const step = (last - first) / (entries.length - 1);
    entries.forEach((entry, idx) => {
      deltas.set(entry.obj.id, { dx: first + idx * step - entry.b.x, dy: 0 });
    });
  } else {
    entries.sort((a, b) => a.b.y - b.b.y);
    const first = entries[0].b.y;
    const last = entries[entries.length - 1].b.y;
    const step = (last - first) / (entries.length - 1);
    entries.forEach((entry, idx) => {
      deltas.set(entry.obj.id, { dx: 0, dy: first + idx * step - entry.b.y });
    });
  }
  return deltas;
}

/**
 * Generates an SVG path `d` attribute string from a point-based object.
 * @param {Record<string, any>} obj
 * @returns {string}
 */
export function buildSvgPathD(obj) {
  const pts = Array.isArray(obj.points) ? obj.points : [];
  if (pts.length === 0) return '';
  const parts = [`M ${pts[0].x} ${pts[0].y}`];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p.cx1 !== undefined && p.cy1 !== undefined && p.cx2 !== undefined && p.cy2 !== undefined) {
      parts.push(`C ${p.cx1} ${p.cy1}, ${p.cx2} ${p.cy2}, ${p.x} ${p.y}`);
    } else {
      parts.push(`L ${p.x} ${p.y}`);
    }
  }
  if (obj.closed) parts.push('Z');
  return parts.join(' ');
}
