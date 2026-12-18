/**
 * @fileoverview Pattern file validation, SVG sanitization, ASCII DXF parsing,
 * managed file storage, and calibration calculations.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const MAX_PATTERN_BYTES = 10 * 1024 * 1024; // 10 MB

/**
 * Parses an SVG length attribute into raw numeric value and unit.
 * @param {string | undefined} raw
 * @returns {{ value: number | null, unit: string }}
 */
function parseSvgLength(raw) {
  if (!raw) return { value: null, unit: '' };
  const match = String(raw).trim().match(/^([+-]?\d+(?:\.\d+)?)\s*(mm|cm|in|pt|pc|px|%)?$/i);
  if (!match) return { value: null, unit: '' };
  return { value: Number(match[1]), unit: (match[2] || '').toLowerCase() };
}

/**
 * Converts a length with unit to millimeters only when an explicit physical unit is present.
 * @param {number | null} value
 * @param {string} unit
 * @returns {number | null}
 */
function toExplicitMm(value, unit) {
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  if (unit === 'mm') return value;
  if (unit === 'cm') return value * 10;
  if (unit === 'in') return value * 25.4;
  return null;
}

/**
 * Validates and sanitizes an SVG string, removing scripts, event handlers, and unsafe references.
 * @param {string} rawSvg
 * @returns {{
 *   sanitizedSvg: string,
 *   rawWidth: number,
 *   rawHeight: number,
 *   viewBox: string,
 *   explicitWidthMm: number | null,
 *   explicitHeightMm: number | null
 * }}
 */
export function sanitizeAndParseSvg(rawSvg) {
  if (typeof rawSvg !== 'string' || !rawSvg.trim()) {
    throw new Error('SVG content is empty.');
  }

  const trimmed = rawSvg.trim();
  const svgStart = trimmed.search(/<svg[\s>]/i);
  const svgEnd = trimmed.search(/<\/svg\s*>/i);
  if (svgStart === -1 || svgEnd === -1 || svgEnd < svgStart) {
    throw new Error('Invalid SVG: missing <svg> root element.');
  }

  let cleaned = trimmed.slice(svgStart, svgEnd + 6);

  // Remove dangerous tags and their contents
  const dangerousTags = ['script', 'foreignObject', 'iframe', 'object', 'embed', 'applet'];
  for (const tag of dangerousTags) {
    const pairRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    const selfRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    cleaned = cleaned.replace(pairRegex, '').replace(selfRegex, '');
  }

  // Remove inline event handlers (onload, onclick, onerror, etc.)
  cleaned = cleaned.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Neutralize javascript:/vbscript:/data:text/html and external http(s) hrefs
  cleaned = cleaned.replace(
    /\s+(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (match, dq, sq) => {
      const val = (dq ?? sq ?? '').trim();
      if (/^(?:javascript:|vbscript:|data:text\/html|https?:\/\/|\/\/)/i.test(val)) {
        return '';
      }
      return match;
    }
  );

  // Extract root <svg ...> attributes
  const openTagMatch = cleaned.match(/<svg\b([^>]*)>/i);
  const attrs = openTagMatch ? openTagMatch[1] : '';

  const vbMatch = attrs.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
  const wMatch = attrs.match(/\bwidth\s*=\s*["']([^"']+)["']/i);
  const hMatch = attrs.match(/\bheight\s*=\s*["']([^"']+)["']/i);

  const parsedW = parseSvgLength(wMatch?.[1]);
  const parsedH = parseSvgLength(hMatch?.[1]);

  let vbX = 0;
  let vbY = 0;
  let vbW = parsedW.value && parsedW.value > 0 ? parsedW.value : 1000;
  let vbH = parsedH.value && parsedH.value > 0 ? parsedH.value : 1000;

  if (vbMatch) {
    const parts = vbMatch[1].trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
      [vbX, vbY, vbW, vbH] = parts;
    }
  }

  const viewBox = `${vbX} ${vbY} ${vbW} ${vbH}`;
  const explicitWidthMm = toExplicitMm(parsedW.value, parsedW.unit);
  const explicitHeightMm = toExplicitMm(parsedH.value, parsedH.unit);

  return {
    sanitizedSvg: cleaned,
    rawWidth: vbW,
    rawHeight: vbH,
    viewBox,
    explicitWidthMm,
    explicitHeightMm,
  };
}

/**
 * Parses an ASCII DXF file's ENTITIES section into a clean SVG preview.
 * Supports LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, and ARC.
 * @param {string} rawDxf
 * @returns {{
 *   sanitizedSvg: string,
 *   rawWidth: number,
 *   rawHeight: number,
 *   viewBox: string,
 *   entityCount: number
 * }}
 */
export function parseDxfToSvg(rawDxf) {
  if (typeof rawDxf !== 'string' || !rawDxf.trim()) {
    throw new Error('DXF content is empty.');
  }
  if (rawDxf.startsWith('AutoCAD Binary DXF')) {
    throw new Error('Binary DXF files are not supported. Export as ASCII DXF.');
  }

  const lines = rawDxf.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  if (lines.length < 6) {
    throw new Error('Malformed DXF file.');
  }

  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number.parseInt(lines[i].trim(), 10);
    if (Number.isNaN(code)) continue;
    pairs.push({ code, value: lines[i + 1].trim() });
  }

  let inEntities = false;
  const entities = [];
  let current = null;
  let activePolyline = null;

  for (let i = 0; i < pairs.length; i++) {
    const { code, value } = pairs[i];
    if (code === 2 && value === 'ENTITIES') {
      inEntities = true;
      continue;
    }
    if (inEntities && code === 0 && value === 'ENDSEC') {
      if (current) entities.push(current);
      if (activePolyline) entities.push(activePolyline);
      break;
    }
    if (!inEntities) continue;

    if (code === 0) {
      if (value === 'VERTEX' && activePolyline) {
        current = { type: 'VERTEX' };
        continue;
      }
      if (value === 'SEQEND' && activePolyline) {
        if (current && current.type === 'VERTEX') {
          activePolyline.vertices.push({ x: current.x ?? 0, y: current.y ?? 0 });
        }
        entities.push(activePolyline);
        activePolyline = null;
        current = null;
        continue;
      }
      if (current && current.type === 'VERTEX' && activePolyline) {
        activePolyline.vertices.push({ x: current.x ?? 0, y: current.y ?? 0 });
      } else if (current) {
        entities.push(current);
      }

      if (value === 'POLYLINE') {
        activePolyline = { type: 'POLYLINE', vertices: [], closed: false };
        current = null;
      } else {
        current = { type: value, vertices: [] };
      }
      continue;
    }

    const target = current || activePolyline;
    if (!target) continue;

    if (target.type === 'LWPOLYLINE') {
      if (code === 10) target.vertices.push({ x: Number(value), y: 0 });
      else if (code === 20 && target.vertices.length > 0) {
        target.vertices[target.vertices.length - 1].y = Number(value);
      } else if (code === 70) {
        target.closed = (Number(value) & 1) === 1;
      }
    } else if (target.type === 'POLYLINE') {
      if (code === 70) target.closed = (Number(value) & 1) === 1;
    } else {
      if (code === 10) target.x = Number(value);
      else if (code === 20) target.y = Number(value);
      else if (code === 11) target.x2 = Number(value);
      else if (code === 21) target.y2 = Number(value);
      else if (code === 40) target.r = Number(value);
      else if (code === 50) target.startAngle = Number(value);
      else if (code === 51) target.endAngle = Number(value);
    }
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const track = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  const svgElements = [];
  for (const ent of entities) {
    if (ent.type === 'LINE' && [ent.x, ent.y, ent.x2, ent.y2].every(Number.isFinite)) {
      track(ent.x, -ent.y);
      track(ent.x2, -ent.y2);
      svgElements.push(`<line x1="${ent.x}" y1="${-ent.y}" x2="${ent.x2}" y2="${-ent.y2}" />`);
    } else if ((ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') && ent.vertices.length >= 2) {
      const pts = ent.vertices
        .filter((v) => Number.isFinite(v.x) && Number.isFinite(v.y))
        .map((v) => {
          track(v.x, -v.y);
          return `${v.x},${-v.y}`;
        });
      if (pts.length >= 2) {
        const tag = ent.closed ? 'polygon' : 'polyline';
        svgElements.push(`<${tag} points="${pts.join(' ')}" />`);
      }
    } else if (ent.type === 'CIRCLE' && [ent.x, ent.y, ent.r].every(Number.isFinite) && ent.r > 0) {
      track(ent.x - ent.r, -ent.y - ent.r);
      track(ent.x + ent.r, -ent.y + ent.r);
      svgElements.push(`<circle cx="${ent.x}" cy="${-ent.y}" r="${ent.r}" />`);
    } else if (
      ent.type === 'ARC' &&
      [ent.x, ent.y, ent.r, ent.startAngle, ent.endAngle].every(Number.isFinite) &&
      ent.r > 0
    ) {
      const a1 = (ent.startAngle * Math.PI) / 180;
      const a2 = (ent.endAngle * Math.PI) / 180;
      const x1 = ent.x + ent.r * Math.cos(a1);
      const y1 = -(ent.y + ent.r * Math.sin(a1));
      const x2 = ent.x + ent.r * Math.cos(a2);
      const y2 = -(ent.y + ent.r * Math.sin(a2));
      let diff = ent.endAngle - ent.startAngle;
      if (diff < 0) diff += 360;
      const largeArc = diff > 180 ? 1 : 0;
      track(x1, y1);
      track(x2, y2);
      svgElements.push(`<path d="M ${x1} ${y1} A ${ent.r} ${ent.r} 0 ${largeArc} 0 ${x2} ${y2}" />`);
    }
  }

  if (svgElements.length === 0 || !Number.isFinite(minX)) {
    throw new Error('No supported vector entities (LINE, POLYLINE, CIRCLE, ARC) found in DXF.');
  }

  const width = Math.max(maxX - minX, 1);
  const height = Math.max(maxY - minY, 1);
  const pad = Math.max(width, height) * 0.02;
  const viewBox = `${minX - pad} ${minY - pad} ${width + pad * 2} ${height + pad * 2}`;
  const strokeWidth = Math.max(width, height) * 0.0025;

  const sanitizedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
  <g fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">
    ${svgElements.join('\n    ')}
  </g>
</svg>`;

  return {
    sanitizedSvg,
    rawWidth: width,
    rawHeight: height,
    viewBox,
    entityCount: svgElements.length,
  };
}

/**
 * Validates, parses, and stores a pattern file in application-managed storage.
 * @param {{ patternsDir: string, originalFilename: string, buffer: Buffer }} params
 */
export function storePatternFile({ patternsDir, originalFilename, buffer }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error('Pattern file is empty.');
  }
  if (buffer.length > MAX_PATTERN_BYTES) {
    throw new Error('Pattern file exceeds 10 MB limit.');
  }

  const safeBaseName = path.basename(String(originalFilename || 'pattern'));
  const ext = path.extname(safeBaseName).toLowerCase();
  if (ext !== '.svg' && ext !== '.dxf') {
    throw new Error(`Unsupported pattern format "${ext}". Supported formats: .svg, .dxf`);
  }

  const format = ext.slice(1);
  const rawText = buffer.toString('utf8');
  const parsed = format === 'svg' ? sanitizeAndParseSvg(rawText) : parseDxfToSvg(rawText);

  const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
  fs.mkdirSync(patternsDir, { recursive: true });

  const uniqueName = `${crypto.randomUUID()}${ext}`;
  const storedPath = path.join(patternsDir, uniqueName);
  const resolvedDir = path.resolve(patternsDir);
  const resolvedTarget = path.resolve(storedPath);
  if (!resolvedTarget.startsWith(resolvedDir + path.sep)) {
    throw new Error('Invalid storage path.');
  }

  fs.writeFileSync(resolvedTarget, buffer);

  return {
    format,
    originalFilename: safeBaseName,
    storedPath: resolvedTarget,
    fileSize: buffer.length,
    checksum,
    sanitizedSvg: parsed.sanitizedSvg,
    rawWidth: parsed.rawWidth,
    rawHeight: parsed.rawHeight,
    viewBox: parsed.viewBox,
    explicitWidthMm: parsed.explicitWidthMm ?? null,
    explicitHeightMm: parsed.explicitHeightMm ?? null,
  };
}

/**
 * Computes precise millimeter calibration from two points in unscaled SVG viewBox units.
 * @param {{
 *   p1: { x: number, y: number },
 *   p2: { x: number, y: number },
 *   referenceMm: number,
 *   rawWidth: number,
 *   rawHeight: number
 * }} params
 */
export function calculateCalibration({ p1, p2, referenceMm, rawWidth, rawHeight }) {
  const dx = Number(p2.x) - Number(p1.x);
  const dy = Number(p2.y) - Number(p1.y);
  const pixelDistance = Math.hypot(dx, dy);

  if (!Number.isFinite(pixelDistance) || pixelDistance <= 0) {
    throw new RangeError('Calibration reference points must be distinct.');
  }
  const ref = Number(referenceMm);
  if (!Number.isFinite(ref) || ref <= 0) {
    throw new RangeError('Reference distance in mm must be greater than 0.');
  }

  const scaleFactor = ref / pixelDistance;
  const calibratedWidthMm = Number((Number(rawWidth) * scaleFactor).toFixed(3));
  const calibratedHeightMm = Number((Number(rawHeight) * scaleFactor).toFixed(3));

  return {
    pixelDistance: Number(pixelDistance.toFixed(6)),
    referenceMm: ref,
    scaleFactor,
    calibratedWidthMm,
    calibratedHeightMm,
  };
}
