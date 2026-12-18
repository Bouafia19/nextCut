/**
 * @fileoverview Broad-phase AABB + exact narrow-phase polygon collision and clearance detection.
 * Roll coordinate convention (horizontal roll):
 *   X = length along roll (0 .. maxNestingLengthMm)
 *   Y = width across roll (0 .. rollWidthMm)
 */
import {
  aabbOverlaps,
  minPolygonDistance,
  pointInPolygonWithHoles,
  pointsBounds,
  transformPolygon,
} from './polygon-geometry.js';

const CLEARANCE_EPS = 1e-4;

/**
 * Computes transformed polygon geometry for a part placed at `(x, y)` with `angleDeg` rotation.
 * `(x, y)` is the top-left corner of the rotated part's axis-aligned bounding box.
 * @param {Record<string, any>} part
 * @param {{ x: number, y: number, angleDeg?: number, mirrorX?: boolean }} placement
 */
export function getTransformedPartGeometry(part, placement) {
  const angleDeg = Number(placement.angleDeg) || 0;
  const mirrorX = Boolean(placement.mirrorX);
  const rotatedOuter = transformPolygon(part.outer, { angleDeg, mirrorX });
  const rotBounds = pointsBounds(rotatedOuter);
  const dx = Number(placement.x) - rotBounds.minX;
  const dy = Number(placement.y) - rotBounds.minY;

  const shift = (pts) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
  const outer = shift(rotatedOuter);
  const holes = (part.holes || []).map((h) => shift(transformPolygon(h, { angleDeg, mirrorX })));
  const bounds = {
    minX: Number(placement.x),
    minY: Number(placement.y),
    maxX: Number(placement.x) + rotBounds.width,
    maxY: Number(placement.y) + rotBounds.height,
    width: rotBounds.width,
    height: rotBounds.height,
  };

  return { outer, holes, bounds, dx, dy, angleDeg, mirrorX };
}

/**
 * Checks if a transformed part geometry lies strictly within material roll/sheet bounds
 * respecting `edgeMarginMm`.
 * @param {ReturnType<typeof getTransformedPartGeometry>} geom
 * @param {Record<string, any>} material
 * @returns {{ valid: boolean, reason?: string }}
 */
export function checkPartWithinMaterialBounds(geom, material) {
  const margin = Math.max(0, Number(material.edgeMarginMm) || 0);
  const widthMm = Number(material.rollWidthMm) || 0;
  const maxLenMm = Number(material.maxNestingLengthMm ?? material.availableLengthMm) || 0;

  if (widthMm <= 0 || maxLenMm <= 0) {
    return { valid: false, reason: 'Invalid material dimensions.' };
  }

  const b = geom.bounds;
  if (b.minX < margin - CLEARANCE_EPS || b.minY < margin - CLEARANCE_EPS) {
    return { valid: false, reason: 'Part violates left/top edge margin.' };
  }
  if (b.maxY > widthMm - margin + CLEARANCE_EPS) {
    return { valid: false, reason: 'Part exceeds material roll width (including edge margin).' };
  }
  if (b.maxX > maxLenMm + CLEARANCE_EPS) {
    return { valid: false, reason: 'Part exceeds maximum nesting roll/sheet length.' };
  }
  if (!material.isContinuousRoll && b.maxX > maxLenMm - margin + CLEARANCE_EPS) {
    return { valid: false, reason: 'Part violates right sheet edge margin.' };
  }
  return { valid: true };
}

/**
 * Tests whether two placed part geometries collide or violate `partSpacingMm`.
 * Uses AABB broad-phase followed by exact polygon containment & edge-distance checks.
 * @param {ReturnType<typeof getTransformedPartGeometry>} geomA
 * @param {ReturnType<typeof getTransformedPartGeometry>} geomB
 * @param {number} [partSpacingMm=0]
 * @returns {{ collides: boolean, minDistanceMm: number }}
 */
export function polygonsCollideOrViolateSpacing(geomA, geomB, partSpacingMm = 0) {
  const spacing = Math.max(0, Number(partSpacingMm) || 0);

  // Broad-phase AABB filter
  if (!aabbOverlaps(geomA.bounds, geomB.bounds, spacing - CLEARANCE_EPS)) {
    return { collides: false, minDistanceMm: Infinity };
  }

  // Containment checks (handles one polygon strictly inside another, respecting holes)
  for (const pt of geomA.outer) {
    if (pointInPolygonWithHoles(pt, geomB.outer, geomB.holes)) {
      return { collides: true, minDistanceMm: 0 };
    }
  }
  for (const pt of geomB.outer) {
    if (pointInPolygonWithHoles(pt, geomA.outer, geomA.holes)) {
      return { collides: true, minDistanceMm: 0 };
    }
  }

  // Exact minimum edge-to-edge distance between outer rings
  let minD = minPolygonDistance(geomA.outer, geomB.outer);
  if (minD < spacing - CLEARANCE_EPS) {
    return { collides: true, minDistanceMm: minD };
  }

  // Check spacing against holes if any
  for (const hB of geomB.holes) {
    const d = minPolygonDistance(geomA.outer, hB);
    if (d < minD) minD = d;
    if (d < spacing - CLEARANCE_EPS) return { collides: true, minDistanceMm: d };
  }
  for (const hA of geomA.holes) {
    const d = minPolygonDistance(hA, geomB.outer);
    if (d < minD) minD = d;
    if (d < spacing - CLEARANCE_EPS) return { collides: true, minDistanceMm: d };
  }

  return { collides: false, minDistanceMm: minD };
}
