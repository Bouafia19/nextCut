import { describe, it, expect } from 'vitest';
import { generateCuttingJob } from '../src/core/cutting/toolpath-generator.js';
import {
  createMaterialConfig,
  fromInventoryMaterial,
  resolveAllowedAngles,
} from '../src/core/nesting/material-settings.js';
import { extractPartsFromCuttingJob } from '../src/core/nesting/part-normalization.js';
import {
  checkPartWithinMaterialBounds,
  getTransformedPartGeometry,
  polygonsCollideOrViolateSpacing,
} from '../src/core/nesting/collision-detection.js';
import { optimizeNesting } from '../src/core/nesting/nesting-optimizer.js';
import { calculateMaterialMetrics } from '../src/core/nesting/material-calculations.js';
import { validateNestingLayout } from '../src/core/nesting/nesting-validation.js';
import { createNestingJobDocument } from '../src/core/nesting/nesting-document.js';
import {
  exportNestingJobToJson,
  exportNestingJobToSvg,
  extractFinalCuttingPaths,
} from '../src/core/nesting/nesting-export.js';

function makeDoc(objects) {
  return {
    schemaVersion: 1,
    widthMm: 2000,
    heightMm: 1500,
    layers: [{ id: 'l1', name: 'Layer 1', visible: true, locked: false }],
    objects: objects.map((o) => ({ layerId: 'l1', visible: true, ...o })),
  };
}

describe('Material Nesting Engine (Phase 7)', () => {
  it('configures roll/sheet materials and rotation policies without mutating inventory', () => {
    const invRow = {
      id: 4,
      name: 'XPEL Ultimate 60in',
      type: 'ppf',
      brand: 'XPEL',
      supplier: 'AutoFilm',
      roll_width_mm: 1524,
      roll_length_mm: 15000,
      remaining_length_mm: 9500,
      thickness_mil: 8,
    };
    const mat = fromInventoryMaterial(invRow, { edgeMarginMm: 12, partSpacingMm: 10 });
    expect(mat.materialId).toBe(4);
    expect(mat.rollWidthMm).toBe(1524);
    expect(mat.availableLengthMm).toBe(9500);
    expect(invRow.remaining_length_mm).toBe(9500);

    expect(resolveAllowedAngles('0')).toEqual([0]);
    expect(resolveAllowedAngles('0-180')).toEqual([0, 180]);
    expect(resolveAllowedAngles('0-90-180-270')).toEqual([0, 90, 180, 270]);
    expect(resolveAllowedAngles('custom', [0, 45, 405])).toEqual([0, 45]);
  });

  it('normalizes Phase 6 cutting jobs into rigid parts, grouping inner holes with outer contours', () => {
    const cutJob = generateCuttingJob({
      jobId: 'cut_ppf_1',
      projectId: 10,
      projectName: 'GT3 Hood',
      document: makeDoc([
        { id: 'hood', name: 'Hood', type: 'rect', x: 100, y: 100, width: 1000, height: 600 },
        { id: 'emblem', name: 'Emblem Hole', type: 'rect', x: 550, y: 550, width: 80, height: 40 },
        { id: 'mirror', name: 'Mirror', type: 'rect', x: 1200, y: 100, width: 180, height: 110 },
      ]),
      parameters: { bladeOffsetEnabled: true, bladeOffsetMm: 0.25 },
    });

    const parts = extractPartsFromCuttingJob(cutJob);
    expect(parts).toHaveLength(2);

    const hoodPart = parts.find((p) => p.name === 'Hood');
    expect(hoodPart.holes).toHaveLength(1);
    expect(hoodPart.cuttingContours).toHaveLength(2);
    expect(hoodPart.areaMm2).toBeLessThan(hoodPart.outerAreaMm2);
    expect(hoodPart.sourceProjectId).toBe(10);
    expect(hoodPart.sourceCuttingJobId).toBe('cut_ppf_1');
  });

  it('detects collisions, narrow spacing violations, concave interlocking, and rotated bounds accurately', () => {
    // L-shaped concave part: 100x100 with 60x60 notch
    const lPart = {
      partId: 'l_shape',
      name: 'L-Shape',
      outer: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 40 },
        { x: 40, y: 40 },
        { x: 40, y: 100 },
        { x: 0, y: 100 },
      ],
      holes: [],
    };
    const smallBox = {
      partId: 'box',
      name: 'Small Box',
      outer: [
        { x: 0, y: 0 },
        { x: 40, y: 0 },
        { x: 40, y: 40 },
        { x: 0, y: 40 },
      ],
      holes: [],
    };

    const gL = getTransformedPartGeometry(lPart, { x: 10, y: 10, angleDeg: 0 });
    // Place smallBox inside the concave notch at (60, 60) with 10mm clearance from (40,40)
    const gBoxInNotch = getTransformedPartGeometry(smallBox, { x: 60, y: 60, angleDeg: 0 });
    expect(polygonsCollideOrViolateSpacing(gL, gBoxInNotch, 5).collides).toBe(false);
    // With 25mm spacing required, distance=20mm must fail
    expect(polygonsCollideOrViolateSpacing(gL, gBoxInNotch, 25).collides).toBe(true);

    // Touching boundary at spacing=0 is valid; at spacing=1mm it violates
    const gBoxTouch = getTransformedPartGeometry(smallBox, { x: 110, y: 10, angleDeg: 0 });
    expect(polygonsCollideOrViolateSpacing(gL, gBoxTouch, 0).collides).toBe(false);
    expect(polygonsCollideOrViolateSpacing(gL, gBoxTouch, 1).collides).toBe(true);

    // 90 deg rotation swaps width/height without scaling
    const rectPart = {
      partId: 'r',
      name: 'Rect',
      outer: [
        { x: 0, y: 0 },
        { x: 200, y: 0 },
        { x: 200, y: 50 },
        { x: 0, y: 50 },
      ],
      holes: [],
    };
    const gRot = getTransformedPartGeometry(rectPart, { x: 10, y: 10, angleDeg: 90 });
    expect(gRot.bounds.width).toBeCloseTo(50, 4);
    expect(gRot.bounds.height).toBeCloseTo(200, 4);
  });

  it('runs multiple heuristic strategies, calculates material metrics, and handles unplaced parts explicitly', () => {
    const cutJob = generateCuttingJob({
      jobId: 'cut_tint_1',
      projectId: 3,
      projectName: 'Sedan Tint Kit',
      document: makeDoc([
        { id: 'rear_ws', name: 'Rear Windshield', type: 'rect', x: 0, y: 0, width: 1100, height: 550 },
        { id: 'door_fl', name: 'Front Left', type: 'rect', x: 1200, y: 0, width: 750, height: 420 },
        { id: 'door_fr', name: 'Front Right', type: 'rect', x: 0, y: 600, width: 750, height: 420 },
        { id: 'door_rl', name: 'Rear Left', type: 'rect', x: 800, y: 600, width: 620, height: 390 },
        { id: 'door_rr', name: 'Rear Right', type: 'rect', x: 0, y: 1100, width: 620, height: 390 },
      ]),
      parameters: { bladeOffsetEnabled: true, bladeOffsetMm: 0.2 },
    });

    const parts = extractPartsFromCuttingJob(cutJob);
    const mat = createMaterialConfig({
      rollWidthMm: 1016,
      availableLengthMm: 10000,
      edgeMarginMm: 10,
      partSpacingMm: 8,
      rotationPolicy: '0-90-180-270',
      pricePerSqM: 25,
    });

    for (const strat of ['bottom-left-fill', 'best-fit-decreasing', 'skyline', 'auto-best']) {
      const res = optimizeNesting({ parts, material: mat, strategy: strat });
      expect(res.unplaced).toHaveLength(0);
      expect(res.placed).toHaveLength(5);
      const val = validateNestingLayout({ placed: res.placed, unplaced: res.unplaced, material: mat });
      expect(val.productionReady).toBe(true);
    }

    const best = optimizeNesting({ parts, material: mat, strategy: 'auto-best' });
    const calc = calculateMaterialMetrics(best.placed, mat);
    expect(calc.usedLengthMm).toBeGreaterThan(0);
    expect(calc.utilizationPercent).toBeGreaterThan(0);
    expect(calc.utilizationPercent + calc.wastePercent).toBeCloseTo(100, 1);
    expect(calc.estimatedCost).toBeGreaterThan(0);
    expect(calc.remainingRollLengthMm).toBeCloseTo(10000 - calc.usedLengthMm, 2);

    // Oversized part that cannot fit width must appear in unplaced, never omitted
    const tinyRoll = createMaterialConfig({ rollWidthMm: 300, availableLengthMm: 2000 });
    const failRes = optimizeNesting({ parts, material: tinyRoll, strategy: 'bottom-left-fill' });
    expect(failRes.unplaced.length).toBeGreaterThan(0);
    const failVal = validateNestingLayout({ placed: failRes.placed, unplaced: failRes.unplaced, material: tinyRoll });
    expect(failVal.productionReady).toBe(false);
    expect(failVal.errors.some((e) => e.type === 'UNPLACED_PART')).toBe(true);
  });

  it('preserves locked placements, validates manual moves, and exports cutting paths without re-offsetting', () => {
    const cutJob = generateCuttingJob({
      jobId: 'cut_lock_1',
      projectId: 5,
      projectName: 'PPF Kit',
      document: makeDoc([
        { id: 'p1', name: 'Fender L', type: 'rect', x: 0, y: 0, width: 400, height: 200 },
        { id: 'p2', name: 'Fender R', type: 'rect', x: 500, y: 0, width: 400, height: 200 },
      ]),
      parameters: { bladeOffsetEnabled: true, bladeOffsetMm: 0.3 },
    });

    const parts = extractPartsFromCuttingJob(cutJob);
    const mat = createMaterialConfig({ rollWidthMm: 1524, availableLengthMm: 5000, edgeMarginMm: 10, partSpacingMm: 10 });

    const lockedPlacement = {
      instanceId: `${parts[0].partId}__#1`,
      partId: parts[0].partId,
      part: parts[0],
      x: 500,
      y: 200,
      angleDeg: 0,
      locked: true,
    };

    const res = optimizeNesting({
      parts,
      material: mat,
      strategy: 'bottom-left-fill',
      lockedPlacements: [lockedPlacement],
    });

    const foundLocked = res.placed.find((p) => p.instanceId === lockedPlacement.instanceId);
    expect(foundLocked.x).toBe(500);
    expect(foundLocked.y).toBe(200);
    expect(foundLocked.locked).toBe(true);

    // Manual out-of-bounds move must be caught by checkPartWithinMaterialBounds
    const badGeom = getTransformedPartGeometry(parts[0], { x: 2, y: 2, angleDeg: 0 });
    expect(checkPartWithinMaterialBounds(badGeom, mat).valid).toBe(false);

    // Build versioned document & export JSON/SVG + final cutting paths
    const calc = calculateMaterialMetrics(res.placed, mat);
    const val = validateNestingLayout({ placed: res.placed, unplaced: res.unplaced, material: mat });
    const doc = createNestingJobDocument({
      nestingJobId: 'nest_fixed_1',
      name: 'PPF Fender Nest',
      material: mat,
      parts,
      placed: res.placed,
      unplaced: res.unplaced,
      calculations: calc,
      validation: val,
    });

    const jsonStr = exportNestingJobToJson(doc);
    const parsed = JSON.parse(jsonStr);
    expect(parsed.formatVersion).toBe(1);
    expect(parsed.sourceCuttingJobRefs).toContain('cut_lock_1');

    const svgStr = exportNestingJobToSvg(doc);
    expect(svgStr).toContain('id="nested-cutting-paths"');

    const finalPaths = extractFinalCuttingPaths(doc);
    expect(finalPaths).toHaveLength(2);
    // Blade offset from Phase 6 is preserved, not re-applied
    expect(finalPaths[0].offsetAppliedMm).toBe(0.3);
  });
});
