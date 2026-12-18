/**
 * @fileoverview Toolpath generator orchestrating normalization, validation, offset, direction, and optimization.
 */
import { normalizeDocumentToPaths } from './path-normalization.js';
import { validateCutPaths } from './validation.js';
import { detectDuplicatePaths } from './duplicate-detection.js';
import { applyDirectionPolicy, getWindingDirection, reverseCutPath } from './path-direction.js';
import { applyBladeOffset } from './offset-engine.js';
import { optimizeCutOrder } from './path-optimization.js';
import { calculateCuttingMetrics } from './cutting-calculations.js';
import { createCuttingJobDocument } from './job-document.js';

/**
 * Default machine-independent cutting parameters.
 * @returns {Record<string, any>}
 */
export function createDefaultCuttingParameters() {
  return {
    bladeOffsetEnabled: true,
    bladeOffsetMm: 0.25,
    joinStyle: 'miter',
    miterLimit: 4,
    cuttingSpeedMmPerSec: 150,
    travelSpeedMmPerSec: 300,
    cuttingForce: 120,
    passes: 1,
    penUpDownDelaySec: 0.15,
    directionPolicy: 'outer-ccw-inner-cw',
    reversedObjectIds: [],
    optimizeOrder: true,
    insideFirst: true,
    startPoint: { x: 0, y: 0 },
    curveToleranceMm: 0.1,
    minSegmentMm: 0.2,
    duplicateToleranceMm: 0.05,
    requireClosed: false,
    excludeDuplicateIds: [],
  };
}

/**
 * Generates a complete, reproducible Cutting Job from a vector document and cutting parameters.
 * @param {{
 *   jobId?: string,
 *   createdAt?: string,
 *   projectId?: number | null,
 *   projectName?: string,
 *   document: Record<string, any>,
 *   parameters?: Record<string, any>
 * }} input
 */
export function generateCuttingJob({
  jobId,
  createdAt,
  projectId = null,
  projectName = 'Untitled',
  document,
  parameters = {},
}) {
  const params = { ...createDefaultCuttingParameters(), ...parameters };
  const docBounds = {
    widthMm: Number(document?.widthMm ?? 1524),
    heightMm: Number(document?.heightMm ?? 1000),
  };

  // 1. Normalize document geometry to mm CutPaths
  const allNormalized = normalizeDocumentToPaths(document, {
    curveToleranceMm: params.curveToleranceMm,
  });

  // Optional user-confirmed exclusion of duplicate object IDs
  const excludedSet = new Set(params.excludeDuplicateIds || []);
  const activeNormalized = allNormalized.filter((p) => !excludedSet.has(p.sourceObjectId));

  // 2. Validate normalized paths (never mutates)
  const validation = validateCutPaths(activeNormalized, docBounds, {
    minSegmentMm: params.minSegmentMm,
    requireClosed: params.requireClosed,
    duplicateToleranceMm: params.duplicateToleranceMm,
  });

  // 3. Duplicate summary
  const duplicates = detectDuplicatePaths(activeNormalized, params.duplicateToleranceMm);

  // Filter out invalid/unsupported/empty/negative-dimension paths from toolpath emission
  const cuttable = activeNormalized.filter(
    (p) =>
      !p.unsupported &&
      !p.invalidDimensions &&
      !p.invalidSvgPath &&
      Array.isArray(p.points) &&
      p.points.length >= 2 &&
      p.points.every((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y))
  );

  // 4. Apply cutting direction policy + any per-object manual reversals
  const reversedSet = new Set(params.reversedObjectIds || []);
  const directed = applyDirectionPolicy(cuttable, params.directionPolicy).map((p) => {
    if (!reversedSet.has(p.sourceObjectId)) return p;
    const rev = reverseCutPath(p);
    return { ...rev, winding: getWindingDirection(rev), manuallyReversed: true };
  });

  // 5. Apply blade offset compensation
  const offsetResult = applyBladeOffset(directed, params.bladeOffsetMm, {
    enabled: params.bladeOffsetEnabled,
    joinStyle: params.joinStyle,
    miterLimit: params.miterLimit,
  });

  // 6. Optimize cut order
  const optResult = optimizeCutOrder(offsetResult.compensatedPaths, {
    enabled: params.optimizeOrder,
    insideFirst: params.insideFirst,
    startPoint: params.startPoint,
  });

  // 7. Compute cutting metrics
  const metrics = calculateCuttingMetrics(optResult.orderedPaths, optResult.afterTravelMm, params);

  return createCuttingJobDocument({
    jobId,
    createdAt,
    projectId,
    projectName,
    documentSchemaVersion: document?.schemaVersion ?? 1,
    docBounds,
    parameters: params,
    originalPaths: activeNormalized,
    cuttingPaths: optResult.orderedPaths,
    validation,
    duplicates,
    offsetFailures: offsetResult.failures,
    optimization: {
      algorithm: optResult.algorithm,
      beforeTravelMm: Number(optResult.beforeTravelMm.toFixed(2)),
      afterTravelMm: Number(optResult.afterTravelMm.toFixed(2)),
      savedTravelMm: Number(optResult.savedTravelMm.toFixed(2)),
    },
    metrics,
  });
}
