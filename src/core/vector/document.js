/**
 * @fileoverview Versioned vector document serialization, migration, SVG import/export, and object factories.
 */
import { buildSvgPathD, getObjectBounds } from './geometry.js';

export const DOCUMENT_SCHEMA_VERSION = 1;

/**
 * Generates a compact unique ID for layers and vector objects.
 * @param {string} [prefix='obj']
 * @returns {string}
 */
export function createId(prefix = 'obj') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Creates a default layer.
 * @param {string} [name='Layer 1']
 * @returns {{ id: string, name: string, visible: boolean, locked: boolean }}
 */
export function createLayer(name = 'Layer 1') {
  return {
    id: createId('layer'),
    name,
    visible: true,
    locked: false,
  };
}

/**
 * Creates a new empty versioned vector document.
 * @param {{ widthMm?: number, heightMm?: number }} [opts]
 */
export function createEmptyDocument(opts = {}) {
  const layer = createLayer('Layer 1');
  return {
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    widthMm: opts.widthMm ?? 1524,
    heightMm: opts.heightMm ?? 1000,
    activeLayerId: layer.id,
    layers: [layer],
    objects: [],
    sourcePattern: null,
  };
}

/**
 * Migrates and validates any stored `document_json` string or object into the current schema.
 * @param {string | Record<string, any> | null | undefined} raw
 */
export function migrateDocument(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return createEmptyDocument();
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    return createEmptyDocument();
  }

  const layers =
    Array.isArray(parsed.layers) && parsed.layers.length > 0
      ? parsed.layers.map((l, idx) => ({
          id: l.id || createId('layer'),
          name: l.name || `Layer ${idx + 1}`,
          visible: l.visible !== false,
          locked: Boolean(l.locked),
        }))
      : [createLayer('Layer 1')];

  const defaultLayerId = layers[0].id;
  const objects = Array.isArray(parsed.objects)
    ? parsed.objects.map((o) => ({
        ...o,
        id: o.id || createId('obj'),
        layerId: layers.some((l) => l.id === o.layerId) ? o.layerId : defaultLayerId,
        visible: o.visible !== false,
        locked: Boolean(o.locked),
        rotation: Number.isFinite(Number(o.rotation)) ? Number(o.rotation) : 0,
        stroke: o.stroke ?? '#38BDF8',
        strokeWidth: Number.isFinite(Number(o.strokeWidth)) ? Number(o.strokeWidth) : 1.5,
        fill: o.fill ?? 'none',
      }))
    : [];

  return {
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    widthMm: Number(parsed.widthMm) > 0 ? Number(parsed.widthMm) : 1524,
    heightMm: Number(parsed.heightMm) > 0 ? Number(parsed.heightMm) : 1000,
    activeLayerId: layers.some((l) => l.id === parsed.activeLayerId)
      ? parsed.activeLayerId
      : defaultLayerId,
    layers,
    objects,
    sourcePattern: parsed.sourcePattern || null,
  };
}

/**
 * Serializes a vector document to JSON string.
 * @param {Record<string, any>} doc
 * @returns {string}
 */
export function serializeDocument(doc) {
  return JSON.stringify({
    ...doc,
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
  });
}

/**
 * Creates a vector object with consistent defaults.
 * @param {'rect' | 'ellipse' | 'line' | 'polyline' | 'path' | 'freehand'} type
 * @param {Record<string, any>} props
 */
export function createVectorObject(type, props) {
  return {
    id: createId('obj'),
    type,
    name: props.name || `${type.charAt(0).toUpperCase() + type.slice(1)}`,
    layerId: props.layerId,
    groupId: props.groupId || null,
    visible: true,
    locked: false,
    rotation: 0,
    fill: props.fill ?? 'none',
    stroke: props.stroke ?? '#38BDF8',
    strokeWidth: props.strokeWidth ?? 1.5,
    ...props,
  };
}

/**
 * Parses basic SVG elements (`<rect>`, `<ellipse>`, `<circle>`, `<line>`, `<polyline>`, `<polygon>`, `<path>`)
 * into internal millimeter-scaled vector objects.
 * @param {string} svgText
 * @param {{ layerId: string, scaleToMm?: number }} opts
 * @returns {Array<Record<string, any>>}
 */
export function importSvgToObjects(svgText, { layerId, scaleToMm = 1 }) {
  if (typeof svgText !== 'string' || !svgText.trim()) {
    throw new Error('SVG content is empty.');
  }
  const s = Number.isFinite(scaleToMm) && scaleToMm > 0 ? scaleToMm : 1;
  const objects = [];

  const getAttr = (attrs, name) => {
    const m = attrs.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i'));
    return m ? m[1] : null;
  };

  const rectRegex = /<rect\b([^>]*)\/?>/gi;
  let match;
  while ((match = rectRegex.exec(svgText)) !== null) {
    const attrs = match[1];
    objects.push(
      createVectorObject('rect', {
        layerId,
        x: (Number(getAttr(attrs, 'x')) || 0) * s,
        y: (Number(getAttr(attrs, 'y')) || 0) * s,
        width: (Number(getAttr(attrs, 'width')) || 10) * s,
        height: (Number(getAttr(attrs, 'height')) || 10) * s,
      })
    );
  }

  const circleRegex = /<circle\b([^>]*)\/?>/gi;
  while ((match = circleRegex.exec(svgText)) !== null) {
    const attrs = match[1];
    const cx = (Number(getAttr(attrs, 'cx')) || 0) * s;
    const cy = (Number(getAttr(attrs, 'cy')) || 0) * s;
    const r = (Number(getAttr(attrs, 'r')) || 5) * s;
    objects.push(
      createVectorObject('ellipse', {
        layerId,
        x: cx - r,
        y: cy - r,
        width: r * 2,
        height: r * 2,
      })
    );
  }

  const lineRegex = /<line\b([^>]*)\/?>/gi;
  while ((match = lineRegex.exec(svgText)) !== null) {
    const attrs = match[1];
    objects.push(
      createVectorObject('line', {
        layerId,
        x1: (Number(getAttr(attrs, 'x1')) || 0) * s,
        y1: (Number(getAttr(attrs, 'y1')) || 0) * s,
        x2: (Number(getAttr(attrs, 'x2')) || 0) * s,
        y2: (Number(getAttr(attrs, 'y2')) || 0) * s,
      })
    );
  }

  const polyRegex = /<(polyline|polygon)\b([^>]*)\/?>/gi;
  while ((match = polyRegex.exec(svgText)) !== null) {
    const tag = match[1].toLowerCase();
    const attrs = match[2];
    const rawPts = (getAttr(attrs, 'points') || '').trim().split(/[\s,]+/).map(Number);
    const points = [];
    for (let i = 0; i + 1 < rawPts.length; i += 2) {
      if (Number.isFinite(rawPts[i]) && Number.isFinite(rawPts[i + 1])) {
        points.push({ x: rawPts[i] * s, y: rawPts[i + 1] * s });
      }
    }
    if (points.length >= 2) {
      objects.push(
        createVectorObject('polyline', {
          layerId,
          points,
          closed: tag === 'polygon',
        })
      );
    }
  }

  const pathRegex = /<path\b([^>]*)\/?>/gi;
  while ((match = pathRegex.exec(svgText)) !== null) {
    const attrs = match[1];
    const d = getAttr(attrs, 'd') || '';
    const tokens = d.match(/[MLCZmlcz]|[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?/g) || [];
    const points = [];
    let closed = false;
    let cmd = 'M';
    let idx = 0;
    while (idx < tokens.length) {
      if (/^[MLCZmlcz]$/.test(tokens[idx])) {
        cmd = tokens[idx++];
        if (cmd === 'Z' || cmd === 'z') closed = true;
        continue;
      }
      if ((cmd === 'M' || cmd === 'L') && idx + 1 < tokens.length) {
        points.push({ x: Number(tokens[idx]) * s, y: Number(tokens[idx + 1]) * s });
        idx += 2;
      } else if (cmd === 'C' && idx + 5 < tokens.length) {
        points.push({
          cx1: Number(tokens[idx]) * s,
          cy1: Number(tokens[idx + 1]) * s,
          cx2: Number(tokens[idx + 2]) * s,
          cy2: Number(tokens[idx + 3]) * s,
          x: Number(tokens[idx + 4]) * s,
          y: Number(tokens[idx + 5]) * s,
        });
        idx += 6;
      } else {
        idx += 1;
      }
    }
    if (points.length >= 2) {
      objects.push(createVectorObject('path', { layerId, points, closed }));
    }
  }

  return objects;
}

/**
 * Exports a vector document to a clean millimeter-dimensioned SVG string.
 * @param {Record<string, any>} doc
 * @returns {string}
 */
export function exportDocumentToSvg(doc) {
  const visibleLayers = new Set((doc.layers || []).filter((l) => l.visible).map((l) => l.id));
  const elements = [];

  for (const obj of doc.objects || []) {
    if (!obj.visible || !visibleLayers.has(obj.layerId)) continue;
    const b = getObjectBounds(obj);
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    const transform = obj.rotation ? ` transform="rotate(${obj.rotation} ${cx} ${cy})"` : '';
    const common = `fill="${obj.fill || 'none'}" stroke="${obj.stroke || '#000'}" stroke-width="${obj.strokeWidth ?? 1}"${transform}`;

    if (obj.type === 'rect') {
      elements.push(`<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" ${common} />`);
    } else if (obj.type === 'ellipse') {
      elements.push(
        `<ellipse cx="${obj.x + obj.width / 2}" cy="${obj.y + obj.height / 2}" rx="${obj.width / 2}" ry="${obj.height / 2}" ${common} />`
      );
    } else if (obj.type === 'line') {
      elements.push(`<line x1="${obj.x1}" y1="${obj.y1}" x2="${obj.x2}" y2="${obj.y2}" ${common} />`);
    } else if (obj.type === 'polyline' || obj.type === 'path' || obj.type === 'freehand') {
      const d = buildSvgPathD(obj);
      if (d) elements.push(`<path d="${d}" ${common} />`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.widthMm}mm" height="${doc.heightMm}mm" viewBox="0 0 ${doc.widthMm} ${doc.heightMm}">
  ${elements.join('\n  ')}
</svg>`;
}
