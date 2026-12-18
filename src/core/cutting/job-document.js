/**
 * @fileoverview Versioned Cutting Job document builder and SVG/JSON exporters.
 */

export const CUTTING_JOB_FORMAT_VERSION = 1;

/**
 * Creates a reproducible Cutting Job document.
 * @param {Record<string, any>} data
 */
export function createCuttingJobDocument(data) {
  const bladeOffsetMm = data.parameters?.bladeOffsetEnabled
    ? Number(data.parameters?.bladeOffsetMm ?? 0)
    : 0;
  return {
    jobId: data.jobId || `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    formatVersion: CUTTING_JOB_FORMAT_VERSION,
    createdAt: data.createdAt || new Date().toISOString(),
    sourceProjectId: data.projectId ?? null,
    sourceProjectName: data.projectName || 'Untitled',
    sourceDocumentVersion: data.documentSchemaVersion ?? 1,
    dimensionsMm: {
      width: data.docBounds?.widthMm ?? 1524,
      height: data.docBounds?.heightMm ?? 1000,
    },
    units: 'mm',
    bladeOffsetMm,
    parameters: data.parameters,
    sourceGeometryRefs: (data.originalPaths || []).map((p) => p.sourceObjectId),
    originalPaths: data.originalPaths || [],
    cuttingPaths: data.cuttingPaths || [],
    validation: data.validation,
    duplicates: data.duplicates,
    offsetFailures: data.offsetFailures || [],
    optimization: data.optimization,
    metrics: data.metrics,
  };
}

/**
 * Exports a prepared Cutting Job to a color-coded millimeter SVG (cut paths + travel moves).
 * @param {Record<string, any>} job
 * @returns {string}
 */
export function exportCuttingJobToSvg(job) {
  const w = job?.dimensionsMm?.width || 1524;
  const h = job?.dimensionsMm?.height || 1000;
  const start = job?.parameters?.startPoint || { x: 0, y: 0 };

  const cutEls = [];
  const travelEls = [];
  let cursor = { x: start.x, y: start.y };

  for (const p of job?.cuttingPaths || []) {
    const pts = p.points || [];
    if (pts.length < 2) continue;
    const entry = pts[0];
    travelEls.push(
      `<line x1="${cursor.x}" y1="${cursor.y}" x2="${entry.x}" y2="${entry.y}" stroke="#FBBF24" stroke-width="0.6" stroke-dasharray="3 3" />`
    );
    const d = `M ${pts.map((pt) => `${pt.x} ${pt.y}`).join(' L ')}${p.closed ? ' Z' : ''}`;
    cutEls.push(`<path d="${d}" fill="none" stroke="#34D399" stroke-width="1" />`);
    cursor = p.closed ? pts[0] : pts[pts.length - 1];
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}">
  <g id="travel-moves">${travelEls.join('\n    ')}</g>
  <g id="cutting-paths">${cutEls.join('\n    ')}</g>
</svg>`;
}
