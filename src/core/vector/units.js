/**
 * @fileoverview Millimeter-based coordinate system and viewport transformations.
 * Internal document units are always millimeters (1 doc unit = 1 mm).
 */

const UNIT_FACTORS_FROM_MM = Object.freeze({
  mm: 1,
  cm: 0.1,
  in: 1 / 25.4,
});

/**
 * Converts millimeters to the specified display unit.
 * @param {number} mm
 * @param {'mm' | 'cm' | 'in'} unit
 * @returns {number}
 */
export function mmToUnit(mm, unit = 'mm') {
  const factor = UNIT_FACTORS_FROM_MM[unit] ?? 1;
  return mm * factor;
}

/**
 * Converts a value in the specified display unit back to internal millimeters.
 * @param {number} value
 * @param {'mm' | 'cm' | 'in'} unit
 * @returns {number}
 */
export function unitToMm(value, unit = 'mm') {
  const factor = UNIT_FACTORS_FROM_MM[unit] ?? 1;
  return value / factor;
}

/**
 * Formats a millimeter value in the target unit with appropriate precision.
 * @param {number} mm
 * @param {'mm' | 'cm' | 'in'} [unit='mm']
 * @returns {string}
 */
export function formatDimension(mm, unit = 'mm') {
  const val = mmToUnit(mm, unit);
  const decimals = unit === 'in' ? 3 : unit === 'cm' ? 2 : 1;
  return `${val.toFixed(decimals)} ${unit}`;
}

/**
 * Converts screen/canvas-local pixel coordinates to document coordinates (mm).
 * @param {{ x: number, y: number }} screenPt
 * @param {{ zoom: number, panX: number, panY: number }} viewport
 * @returns {{ x: number, y: number }}
 */
export function screenToDoc(screenPt, viewport) {
  return {
    x: (screenPt.x - viewport.panX) / viewport.zoom,
    y: (screenPt.y - viewport.panY) / viewport.zoom,
  };
}

/**
 * Converts document coordinates (mm) to screen/canvas-local pixel coordinates.
 * @param {{ x: number, y: number }} docPt
 * @param {{ zoom: number, panX: number, panY: number }} viewport
 * @returns {{ x: number, y: number }}
 */
export function docToScreen(docPt, viewport) {
  return {
    x: docPt.x * viewport.zoom + viewport.panX,
    y: docPt.y * viewport.zoom + viewport.panY,
  };
}

/**
 * Computes a new viewport zoomed around a specific screen anchor point.
 * @param {{ zoom: number, panX: number, panY: number }} viewport
 * @param {number} nextZoom
 * @param {{ x: number, y: number }} anchorScreen
 * @returns {{ zoom: number, panX: number, panY: number }}
 */
export function zoomAroundPoint(viewport, nextZoom, anchorScreen) {
  const clampedZoom = Math.min(20, Math.max(0.05, nextZoom));
  const docAnchor = screenToDoc(anchorScreen, viewport);
  return {
    zoom: clampedZoom,
    panX: anchorScreen.x - docAnchor.x * clampedZoom,
    panY: anchorScreen.y - docAnchor.y * clampedZoom,
  };
}

/**
 * Computes a viewport that fits a document bounding box into a canvas pixel size.
 * @param {{ x: number, y: number, width: number, height: number }} bounds
 * @param {{ width: number, height: number }} canvasSize
 * @param {number} [paddingPx=40]
 * @returns {{ zoom: number, panX: number, panY: number }}
 */
export function zoomToBounds(bounds, canvasSize, paddingPx = 40) {
  const availW = Math.max(canvasSize.width - paddingPx * 2, 50);
  const availH = Math.max(canvasSize.height - paddingPx * 2, 50);
  const bw = Math.max(bounds.width, 10);
  const bh = Math.max(bounds.height, 10);
  const zoom = Math.min(20, Math.max(0.05, Math.min(availW / bw, availH / bh)));
  const panX = canvasSize.width / 2 - (bounds.x + bw / 2) * zoom;
  const panY = canvasSize.height / 2 - (bounds.y + bh / 2) * zoom;
  return { zoom, panX, panY };
}
