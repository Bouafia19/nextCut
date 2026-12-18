/**
 * @fileoverview Candidate placement coordinate generator for 2D polygon nesting.
 */
import {
  checkPartWithinMaterialBounds,
  getTransformedPartGeometry,
  polygonsCollideOrViolateSpacing,
} from './collision-detection.js';

/**
 * Generates sorted candidate `(x, y)` coordinates from placed parts, margins, and spacing.
 * @param {Array<{ bounds: { minX: number, minY: number, maxX: number, maxY: number } }>} placedGeoms
 * @param {Record<string, any>} material
 * @param {{ width: number, height: number }} partBounds
 * @returns {Array<{ x: number, y: number }>}
 */
export function generateCandidatePositions(placedGeoms, material, partBounds) {
  const margin = Math.max(0, Number(material.edgeMarginMm) || 0);
  const spacing = Math.max(0, Number(material.partSpacingMm) || 0);
  const maxY = (Number(material.rollWidthMm) || 0) - margin - partBounds.height;
  const maxX = (Number(material.maxNestingLengthMm ?? material.availableLengthMm) || 0) - partBounds.width;

  const xs = new Set([margin]);
  const ys = new Set([margin]);

  for (const g of placedGeoms) {
    const nx = g.bounds.maxX + spacing;
    const ny = g.bounds.maxY + spacing;
    if (nx <= maxX + 1e-4) xs.add(Number(nx.toFixed(3)));
    if (ny <= maxY + 1e-4) ys.add(Number(ny.toFixed(3)));
    // Also try aligning with existing minX / minY for tighter concave packing
    if (g.bounds.minX >= margin && g.bounds.minX <= maxX + 1e-4) xs.add(Number(g.bounds.minX.toFixed(3)));
    if (g.bounds.minY >= margin && g.bounds.minY <= maxY + 1e-4) ys.add(Number(g.bounds.minY.toFixed(3)));
  }

  const sortedX = Array.from(xs).sort((a, b) => a - b);
  const sortedY = Array.from(ys).sort((a, b) => a - b);

  const candidates = [];
  for (const x of sortedX) {
    for (const y of sortedY) {
      candidates.push({ x, y });
    }
  }
  return candidates;
}

/**
 * Tests if placing `part` at `(x, y, angleDeg)` is valid against material bounds and all `placedGeoms`.
 * @param {Record<string, any>} part
 * @param {{ x: number, y: number, angleDeg: number, mirrorX?: boolean }} candidate
 * @param {Array<Record<string, any>>} placedGeoms
 * @param {Record<string, any>} material
 */
export function testPlacementCandidate(part, candidate, placedGeoms, material) {
  const geom = getTransformedPartGeometry(part, candidate);
  const boundsCheck = checkPartWithinMaterialBounds(geom, material);
  if (!boundsCheck.valid) {
    return { valid: false, reason: boundsCheck.reason };
  }
  const spacing = Math.max(0, Number(material.partSpacingMm) || 0);
  for (const existing of placedGeoms) {
    const col = polygonsCollideOrViolateSpacing(geom, existing.geom, spacing);
    if (col.collides) {
      return { valid: false, reason: 'Collision or insufficient spacing with existing part.' };
    }
  }
  return { valid: true, geom };
}
