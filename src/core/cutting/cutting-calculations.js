/**
 * @fileoverview Cutting length, travel distance, and estimated cutting time calculations.
 */
import { polylineLength } from './geometry-operations.js';

/**
 * Computes cutting metrics for ordered CutPaths and machine-independent parameters.
 * @param {Array<Record<string, any>>} paths
 * @param {number} travelMm
 * @param {{
 *   cuttingSpeedMmPerSec?: number,
 *   travelSpeedMmPerSec?: number,
 *   passes?: number,
 *   penUpDownDelaySec?: number
 * }} [params]
 */
export function calculateCuttingMetrics(paths, travelMm, params = {}) {
  const passes = Math.max(1, Number(params.passes) || 1);
  const singlePassCutMm = paths.reduce(
    (sum, p) => sum + polylineLength(p.points, p.closed),
    0
  );
  const totalCutLengthMm = singlePassCutMm * passes;
  const totalTravelMm = Number(travelMm) || 0;

  const cutSpeed = Number(params.cuttingSpeedMmPerSec) || 0;
  const travelSpeed = Number(params.travelSpeedMmPerSec) || cutSpeed * 1.5 || 0;
  const penDelay = Number(params.penUpDownDelaySec ?? 0.15);

  let estimatedTimeSec = null;
  if (cutSpeed > 0 && travelSpeed > 0) {
    estimatedTimeSec = Number(
      (
        totalCutLengthMm / cutSpeed +
        totalTravelMm / travelSpeed +
        paths.length * passes * penDelay
      ).toFixed(1)
    );
  }

  return {
    pathCount: paths.length,
    passes,
    totalCutLengthMm: Number(totalCutLengthMm.toFixed(2)),
    totalTravelMm: Number(totalTravelMm.toFixed(2)),
    estimatedTimeSec,
  };
}
