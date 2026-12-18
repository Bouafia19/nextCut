/**
 * @fileoverview JSON/SVG exporters and final cutting path extractor for Nesting Jobs.
 */
import { pointsBounds, transformPolygon } from './polygon-geometry.js';

/**
 * Extracts final translated & rotated cutting paths for all placed parts without
 * re-applying Phase 6 blade offset compensation.
 * @param {Record<string, any>} nestingJob
 * @returns {Array<Record<string, any>>}
 */
export function extractFinalCuttingPaths(nestingJob) {
  const partMap = new Map((nestingJob?.parts || []).map((p) => [p.partId, p]));
  const finalPaths = [];

  for (const pl of nestingJob?.placements || []) {
    const part = partMap.get(pl.partId);
    if (!part) continue;

    const angleDeg = Number(pl.angleDeg) || 0;
    const mirrorX = Boolean(pl.mirrorX);
    const rotatedOuter = transformPolygon(part.outer, { angleDeg, mirrorX });
    const rotBounds = pointsBounds(rotatedOuter);
    const dx = Number(pl.x) - rotBounds.minX;
    const dy = Number(pl.y) - rotBounds.minY;

    for (const contour of part.cuttingContours || []) {
      const transformed = transformPolygon(contour.points, { angleDeg, mirrorX }).map((pt) => ({
        x: Number((pt.x + dx).toFixed(4)),
        y: Number((pt.y + dy).toFixed(4)),
      }));
      finalPaths.push({
        id: `${pl.instanceId}__${contour.id}`,
        instanceId: pl.instanceId,
        partId: part.partId,
        sourceProjectId: part.sourceProjectId,
        sourceCuttingJobId: part.sourceCuttingJobId,
        sourceObjectId: contour.sourceObjectId,
        name: contour.name,
        closed: contour.closed,
        winding: contour.winding,
        offsetAppliedMm: contour.offsetAppliedMm,
        points: transformed,
      });
    }
  }

  return finalPaths;
}

/**
 * Exports a Nesting Job to formatted JSON.
 * @param {Record<string, any>} nestingJob
 * @returns {string}
 */
export function exportNestingJobToJson(nestingJob) {
  return JSON.stringify(nestingJob, null, 2);
}

/**
 * Exports a Nesting Job layout to a millimeter SVG (roll boundary, margins, placed parts, holes).
 * @param {Record<string, any>} nestingJob
 * @returns {string}
 */
export function exportNestingJobToSvg(nestingJob) {
  const mat = nestingJob?.material || {};
  const widthMm = Number(mat.rollWidthMm) || 1524;
  const usedLen = Math.max(
    Number(nestingJob?.calculations?.usedLengthMm) || 0,
    100
  );
  const margin = Number(mat.edgeMarginMm) || 0;
  const finalPaths = extractFinalCuttingPaths(nestingJob);

  const pathEls = finalPaths.map((p) => {
    const d = `M ${p.points.map((pt) => `${pt.x} ${pt.y}`).join(' L ')}${p.closed ? ' Z' : ''}`;
    return `<path d="${d}" fill="none" stroke="#34D399" stroke-width="0.8" />`;
  });

  const usableW = Math.max(0, usedLen - 2 * margin);
  const usableH = Math.max(0, widthMm - 2 * margin);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${usedLen}mm" height="${widthMm}mm" viewBox="0 0 ${usedLen} ${widthMm}">
  <rect x="0" y="0" width="${usedLen}" height="${widthMm}" fill="none" stroke="#64748B" stroke-width="1" />
  <rect x="${margin}" y="${margin}" width="${usableW}" height="${usableH}" fill="none" stroke="#38BDF8" stroke-width="0.5" stroke-dasharray="4 4" />
  <g id="nested-cutting-paths">
    ${pathEls.join('\n    ')}
  </g>
</svg>`;
}
