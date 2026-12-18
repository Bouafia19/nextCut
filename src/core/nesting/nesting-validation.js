/**
 * @fileoverview Structured nesting layout validation (bounds, collisions, spacing, rotation, unplaced parts).
 */
import {
  checkPartWithinMaterialBounds,
  getTransformedPartGeometry,
  polygonsCollideOrViolateSpacing,
} from './collision-detection.js';
import { getPartAllowedAngles } from './nesting-algorithms.js';

/**
 * Validates a complete nesting layout and returns errors/warnings without mutating state.
 * @param {{
 *   placed: Array<Record<string, any>>,
 *   unplaced: Array<Record<string, any>>,
 *   material: Record<string, any>
 * }} input
 */
export function validateNestingLayout({ placed = [], unplaced = [], material }) {
  const issues = [];
  const addIssue = (issue) => issues.push(issue);

  if (!material || Number(material.rollWidthMm) <= 0 || Number(material.availableLengthMm) <= 0) {
    addIssue({
      severity: 'error',
      type: 'INVALID_MATERIAL_DIMENSIONS',
      instanceId: 'material',
      message: 'Material roll/sheet width and available length must be positive.',
    });
  }

  const hydrated = placed.map((p) => ({
    ...p,
    geom: p.geom || getTransformedPartGeometry(p.part, p),
  }));

  const spacing = Math.max(0, Number(material?.partSpacingMm) || 0);

  for (let i = 0; i < hydrated.length; i++) {
    const item = hydrated[i];
    if (item.part?.invalid) {
      addIssue({
        severity: 'error',
        type: 'INVALID_PART_GEOMETRY',
        instanceId: item.instanceId,
        message: `Part "${item.part.name}" has invalid geometry: ${item.part.invalidReason || 'unknown'}.`,
      });
    }

    const boundsRes = checkPartWithinMaterialBounds(item.geom, material);
    if (!boundsRes.valid) {
      const isLenExceeded = boundsRes.reason?.includes('length');
      addIssue({
        severity: 'error',
        type: isLenExceeded ? 'EXCEEDED_MATERIAL_LENGTH' : 'OUT_OF_MATERIAL_BOUNDS',
        instanceId: item.instanceId,
        message: `Part "${item.part?.name || item.instanceId}": ${boundsRes.reason}`,
      });
    }

    const allowed = getPartAllowedAngles(item.part || {}, material || {});
    const normAngle = ((Number(item.angleDeg) || 0) % 360 + 360) % 360;
    if (!allowed.some((a) => Math.abs(a - normAngle) < 1e-3)) {
      addIssue({
        severity: 'error',
        type: 'ROTATION_POLICY_VIOLATION',
        instanceId: item.instanceId,
        message: `Part "${item.part?.name || item.instanceId}" rotation ${normAngle}° is not permitted by policy (${allowed.join(', ')}°).`,
      });
    }

    for (let j = i + 1; j < hydrated.length; j++) {
      const other = hydrated[j];
      const col = polygonsCollideOrViolateSpacing(item.geom, other.geom, spacing);
      if (col.collides) {
        const overlap = col.minDistanceMm < 1e-4;
        addIssue({
          severity: 'error',
          type: overlap ? 'OVERLAPPING_PARTS' : 'INSUFFICIENT_SPACING',
          instanceId: item.instanceId,
          otherInstanceId: other.instanceId,
          message: overlap
            ? `Part "${item.part?.name}" overlaps "${other.part?.name}".`
            : `Part "${item.part?.name}" and "${other.part?.name}" spacing (${col.minDistanceMm.toFixed(2)} mm) is below ${spacing} mm.`,
        });
      }
    }
  }

  for (const up of unplaced) {
    addIssue({
      severity: 'error',
      type: 'UNPLACED_PART',
      instanceId: up.instanceId,
      message: `Part "${up.name}" could not be placed: ${up.reason}`,
    });
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return {
    valid: errors.length === 0,
    productionReady: errors.length === 0 && unplaced.length === 0 && hydrated.length > 0,
    errors,
    warnings,
    issues,
  };
}
