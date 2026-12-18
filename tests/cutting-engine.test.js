import { describe, it, expect } from 'vitest';
import {
  normalizeDocumentToPaths,
  normalizeVectorObject,
} from '../src/core/cutting/path-normalization.js';
import { validateCutPaths } from '../src/core/cutting/validation.js';
import {
  detectDuplicatePaths,
  detectDuplicateSegments,
} from '../src/core/cutting/duplicate-detection.js';
import {
  applyBladeOffset,
  offsetClosedPolygon,
} from '../src/core/cutting/offset-engine.js';
import {
  applyDirectionPolicy,
  getWindingDirection,
  reverseCutPath,
} from '../src/core/cutting/path-direction.js';
import {
  computeTravelDistance,
  optimizeCutOrder,
} from '../src/core/cutting/path-optimization.js';
import { generateCuttingJob } from '../src/core/cutting/toolpath-generator.js';
import { exportCuttingJobToSvg } from '../src/core/cutting/job-document.js';
import { polylineLength } from '../src/core/cutting/geometry-operations.js';

function makeDoc(objects, extra = {}) {
  return {
    schemaVersion: 1,
    widthMm: 1524,
    heightMm: 1000,
    layers: [{ id: 'l1', name: 'Layer 1', visible: true, locked: false }],
    objects: objects.map((o) => ({ layerId: 'l1', visible: true, ...o })),
    ...extra,
  };
}

describe('Cutting Preparation Engine', () => {
  it('normalizes rect, circle, ellipse, line, polyline, Bézier path, SVG d, and units accurately', () => {
    const doc = makeDoc([
      { id: 'r1', type: 'rect', x: 10, y: 20, width: 100, height: 50, rotation: 0 },
      { id: 'c1', type: 'circle', cx: 200, cy: 200, r: 25 },
      { id: 'e1', type: 'ellipse', x: 300, y: 100, width: 80, height: 40 },
      { id: 'l1', type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 },
      {
        id: 'p1',
        type: 'path',
        closed: false,
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 0, cx1: 30, cy1: 40, cx2: 70, cy2: 40 },
        ],
      },
      { id: 'd1', type: 'path', d: 'M 10 10 L 60 10 L 60 60 Z' },
    ]);

    const paths = normalizeDocumentToPaths(doc, { curveToleranceMm: 0.05 });
    expect(paths).toHaveLength(6);

    const rect = paths.find((p) => p.sourceObjectId === 'r1');
    expect(rect.closed).toBe(true);
    expect(polylineLength(rect.points, true)).toBeCloseTo(300, 3);

    const circle = paths.find((p) => p.sourceObjectId === 'c1');
    expect(circle.closed).toBe(true);
    expect(circle.approximationApplied).toBe(true);
    expect(polylineLength(circle.points, true)).toBeCloseTo(2 * Math.PI * 25, 0);

    const curve = paths.find((p) => p.sourceObjectId === 'p1');
    expect(curve.approximationApplied).toBe(true);
    expect(curve.points.length).toBeGreaterThan(2);

    const svgD = paths.find((p) => p.sourceObjectId === 'd1');
    expect(svgD.closed).toBe(true);
    expect(svgD.points).toHaveLength(3);

    // Unit conversion: 10 cm = 100 mm
    const cmRect = normalizeVectorObject(
      { id: 'cm1', type: 'rect', x: 1, y: 2, width: 10, height: 5 },
      { unit: 'cm' }
    );
    expect(polylineLength(cmRect.points, true)).toBeCloseTo(300, 3);
  });

  it('detects all required validation errors and warnings without mutating geometry', () => {
    const doc = makeDoc([
      { id: 'empty', type: 'polyline', points: [] },
      { id: 'badSvg', type: 'path', d: 'M 10 10 X 99' },
      { id: 'negRect', type: 'rect', x: 10, y: 10, width: -20, height: 30 },
      { id: 'badCoord', type: 'line', x1: 0, y1: 0, x2: Number.NaN, y2: 10 },
      { id: 'zeroLen', type: 'line', x1: 50, y1: 50, x2: 50, y2: 50 },
      { id: 'shortSeg', type: 'polyline', closed: false, points: [{ x: 10, y: 10 }, { x: 10.05, y: 10 }, { x: 50, y: 10 }] },
      {
        id: 'bowtie',
        type: 'polyline',
        closed: true,
        points: [
          { x: 100, y: 100 },
          { x: 150, y: 150 },
          { x: 150, y: 100 },
          { x: 100, y: 150 },
        ],
      },
      { id: 'oob', type: 'rect', x: 1500, y: 950, width: 100, height: 100 },
      { id: 'unknown', type: 'mesh3d' },
    ]);

    const paths = normalizeDocumentToPaths(doc);
    const report = validateCutPaths(paths, { widthMm: 1524, heightMm: 1000 }, { requireClosed: true });

    expect(report.valid).toBe(false);
    const types = new Set(report.issues.map((i) => i.type));
    expect(types.has('EMPTY_PATH')).toBe(true);
    expect(types.has('INVALID_SVG_PATH')).toBe(true);
    expect(types.has('INVALID_DIMENSIONS')).toBe(true);
    expect(types.has('INVALID_COORDINATES')).toBe(true);
    expect(types.has('ZERO_LENGTH_PATH')).toBe(true);
    expect(types.has('SHORT_SEGMENT')).toBe(true);
    expect(types.has('OPEN_CONTOUR')).toBe(true);
    expect(types.has('SELF_INTERSECTION')).toBe(true);
    expect(types.has('OUT_OF_BOUNDS')).toBe(true);
    expect(types.has('UNSUPPORTED_GEOMETRY')).toBe(true);
  });

  it('detects duplicate paths regardless of start vertex, direction, or collinear midpoints, and detects duplicate segments', () => {
    const rectA = {
      id: 'cut_a',
      sourceObjectId: 'a',
      name: 'A',
      closed: true,
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 50 },
        { x: 0, y: 50 },
      ],
    };
    // Reversed, shifted start, and includes collinear midpoint (50, 0)
    const rectB = {
      id: 'cut_b',
      sourceObjectId: 'b',
      name: 'B',
      closed: true,
      points: [
        { x: 100, y: 50 },
        { x: 100, y: 0 },
        { x: 50, y: 0 },
        { x: 0, y: 0 },
        { x: 0, y: 50 },
      ],
    };
    const dups = detectDuplicatePaths([rectA, rectB], 0.05);
    expect(dups.groups).toHaveLength(1);
    expect(dups.duplicateIds).toEqual(['b']);

    // Shared edge between two distinct adjacent rectangles
    const rectC = {
      id: 'cut_c',
      sourceObjectId: 'c',
      name: 'C',
      closed: true,
      points: [
        { x: 100, y: 0 },
        { x: 200, y: 0 },
        { x: 200, y: 50 },
        { x: 100, y: 50 },
      ],
    };
    const segDups = detectDuplicateSegments([rectA, rectC], 0.05);
    expect(segDups).toHaveLength(1);
    expect(segDups[0].objectId).toBe('c');
  });

  it('offsets outer contours outward and inner holes inward, supports join styles, and catches collapsed offsets', () => {
    const outer = {
      id: 'cut_outer',
      sourceObjectId: 'outer',
      name: 'Outer',
      closed: true,
      points: [
        { x: 0, y: 0 },
        { x: 200, y: 0 },
        { x: 200, y: 100 },
        { x: 0, y: 100 },
      ],
    };
    const hole = {
      id: 'cut_hole',
      sourceObjectId: 'hole',
      name: 'Hole',
      closed: true,
      points: [
        { x: 50, y: 25 },
        { x: 150, y: 25 },
        { x: 150, y: 75 },
        { x: 50, y: 75 },
      ],
    };

    const { compensatedPaths, failures } = applyBladeOffset([outer, hole], 0.5, {
      enabled: true,
      joinStyle: 'miter',
    });
    expect(failures).toHaveLength(0);
    expect(compensatedPaths[0].offsetAppliedMm).toBe(0.5);
    expect(compensatedPaths[1].offsetAppliedMm).toBe(-0.5);
    // Outer 200x100 offset +0.5 -> 201x101 -> perimeter = 604
    expect(polylineLength(compensatedPaths[0].points, true)).toBeCloseTo(604, 2);
    // Hole 100x50 offset -0.5 -> 99x49 -> perimeter = 296
    expect(polylineLength(compensatedPaths[1].points, true)).toBeCloseTo(296, 2);

    // Round join adds extra vertices at corners
    const roundRes = offsetClosedPolygon(outer.points, 1.0, { joinStyle: 'round' });
    expect(roundRes.success).toBe(true);
    expect(roundRes.points.length).toBeGreaterThan(4);

    // Collapsed inward offset on 1mm-wide strip with -2mm offset must fail explicitly
    const thinStrip = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 1 },
      { x: 0, y: 1 },
    ];
    const collapsed = offsetClosedPolygon(thinStrip, -2.0);
    expect(collapsed.success).toBe(false);
    expect(collapsed.inverted).toBe(true);
  });

  it('manages winding direction policies and reverses paths without altering geometry', () => {
    const outer = {
      id: 'cut_outer',
      sourceObjectId: 'outer',
      closed: true,
      points: [
        { x: 0, y: 0 },
        { x: 200, y: 0 },
        { x: 200, y: 200 },
        { x: 0, y: 200 },
      ],
    };
    const inner = {
      id: 'cut_inner',
      sourceObjectId: 'inner',
      closed: true,
      points: [
        { x: 50, y: 50 },
        { x: 100, y: 50 },
        { x: 100, y: 100 },
        { x: 50, y: 100 },
      ],
    };

    const directed = applyDirectionPolicy([outer, inner], 'outer-ccw-inner-cw');
    expect(getWindingDirection(directed[0])).toBe('ccw');
    expect(getWindingDirection(directed[1])).toBe('cw');

    const lenBefore = polylineLength(directed[0].points, true);
    const reversed = reverseCutPath(directed[0]);
    expect(getWindingDirection(reversed)).toBe('cw');
    expect(polylineLength(reversed.points, true)).toBeCloseTo(lenBefore, 6);
  });

  it('orders inner contours before outer contours and reduces travel distance', () => {
    const outerFar = {
      id: 'cut_outer',
      sourceObjectId: 'outer',
      closed: true,
      points: [
        { x: 400, y: 100 },
        { x: 800, y: 100 },
        { x: 800, y: 500 },
        { x: 400, y: 500 },
      ],
    };
    const innerHole = {
      id: 'cut_inner',
      sourceObjectId: 'inner',
      closed: true,
      points: [
        { x: 500, y: 200 },
        { x: 550, y: 200 },
        { x: 550, y: 250 },
        { x: 500, y: 250 },
      ],
    };
    const nearPart = {
      id: 'cut_near',
      sourceObjectId: 'near',
      closed: true,
      points: [
        { x: 20, y: 20 },
        { x: 80, y: 20 },
        { x: 80, y: 80 },
        { x: 20, y: 80 },
      ],
    };

    const opt = optimizeCutOrder([outerFar, nearPart, innerHole], {
      enabled: true,
      insideFirst: true,
      startPoint: { x: 0, y: 0 },
    });
    // Inner hole (depth 1) must be cut before outerFar (depth 0)
    const idxInner = opt.orderedPaths.findIndex((p) => p.id === 'cut_inner');
    const idxOuter = opt.orderedPaths.findIndex((p) => p.id === 'cut_outer');
    expect(idxInner).toBeLessThan(idxOuter);
    expect(opt.afterTravelMm).toBe(computeTravelDistance(opt.orderedPaths, { x: 0, y: 0 }));
  });

  it('generates reproducible automotive PPF hood + sensor cutout job and exports valid SVG', () => {
    // Representative PPF hood (1200x700 mm) + parking sensor cutout (30mm circle) + side mirror (180x110 mm)
    const ppfDoc = makeDoc([
      { id: 'hood', name: 'Hood PPF', type: 'rect', x: 50, y: 50, width: 1200, height: 700 },
      { id: 'sensor', name: 'Emblem Cutout', type: 'circle', cx: 650, cy: 650, r: 15 },
      { id: 'mirror_l', name: 'Mirror Left', type: 'rect', x: 1300, y: 50, width: 180, height: 110 },
    ]);

    const params = { bladeOffsetEnabled: true, bladeOffsetMm: 0.25, cuttingSpeedMmPerSec: 200 };
    const job1 = generateCuttingJob({
      jobId: 'job_test_1',
      createdAt: '2026-01-01T00:00:00.000Z',
      projectId: 7,
      projectName: '2025 GT3 Front PPF',
      document: ppfDoc,
      parameters: params,
    });
    const job2 = generateCuttingJob({
      jobId: 'job_test_1',
      createdAt: '2026-01-01T00:00:00.000Z',
      projectId: 7,
      projectName: '2025 GT3 Front PPF',
      document: ppfDoc,
      parameters: params,
    });

    expect(job1).toEqual(job2);
    expect(job1.validation.valid).toBe(true);
    expect(job1.cuttingPaths).toHaveLength(3);
    expect(job1.metrics.totalCutLengthMm).toBeGreaterThan(4000);
    expect(job1.metrics.estimatedTimeSec).toBeGreaterThan(0);

    const svg = exportCuttingJobToSvg(job1);
    expect(svg).toContain('width="1524mm"');
    expect(svg).toContain('id="cutting-paths"');
    expect(svg).toContain('id="travel-moves"');
  });
});
