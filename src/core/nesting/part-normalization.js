/**
 * @fileoverview Normalizes Phase 6 Cutting Jobs into rigid placement-ready NestingParts,
 * grouping outer contours with their contained inner holes/details.
 */
import { pointInPolygon, pointsBounds, polygonArea } from './polygon-geometry.js';

/**
 * Normalizes a list of CuttingPaths from one Phase 6 CuttingJob into NestingParts.
 * Groups inner contours with their enclosing outer contour as a single rigid part.
 * @param {Record<string, any>} cuttingJob
 * @param {{ jobRefId?: string, defaultQuantity?: number }} [opts]
 * @returns {Array<Record<string, any>>}
 */
export function extractPartsFromCuttingJob(cuttingJob, opts = {}) {
  const paths = cuttingJob?.cuttingPaths || [];
  if (paths.length === 0) return [];

  const jobRefId = opts.jobRefId || cuttingJob.jobId || `job_${cuttingJob.sourceProjectId ?? 'x'}`;
  const defaultQty = Math.max(1, Number(opts.defaultQuantity) || 1);

  // Compute area & bounds for each path
  const items = paths.map((p, idx) => {
    const pts = p.points || [];
    const area = p.closed && pts.length >= 3 ? polygonArea(pts) : 0;
    const bounds = pointsBounds(pts);
    return { path: p, idx, pts, area, bounds };
  });

  // Sort largest area first to identify outer contours vs contained inner contours
  const sorted = [...items].sort((a, b) => b.area - a.area);
  const parentOf = new Map();

  for (let i = 0; i < sorted.length; i++) {
    const child = sorted[i];
    if (child.pts.length === 0) continue;
    const probe = child.pts[0];
    // Find smallest enclosing closed contour with strictly larger area
    let enclosing = null;
    for (let j = i - 1; j >= 0; j--) {
      const candidate = sorted[j];
      if (!candidate.path.closed || candidate.pts.length < 3) continue;
      if (candidate.area <= child.area + 1e-6) continue;
      if (
        probe.x >= candidate.bounds.minX &&
        probe.x <= candidate.bounds.maxX &&
        probe.y >= candidate.bounds.minY &&
        probe.y <= candidate.bounds.maxY &&
        pointInPolygon(probe, candidate.pts)
      ) {
        enclosing = candidate;
        break;
      }
    }
    if (enclosing) {
      parentOf.set(child.idx, enclosing.idx);
    }
  }

  // Group children under root outer contours
  const groups = new Map();
  for (const item of items) {
    let rootIdx = item.idx;
    while (parentOf.has(rootIdx)) {
      rootIdx = parentOf.get(rootIdx);
    }
    if (!groups.has(rootIdx)) groups.set(rootIdx, []);
    groups.get(rootIdx).push(item);
  }

  const parts = [];
  let partCounter = 0;
  for (const [rootIdx, members] of groups.entries()) {
    partCounter++;
    const root = items.find((it) => it.idx === rootIdx);
    const allPts = members.flatMap((m) => m.pts);
    const b = pointsBounds(allPts);

    const invalid =
      !root.path.closed ||
      root.pts.length < 3 ||
      root.area < 1e-4 ||
      allPts.some((pt) => !Number.isFinite(pt.x) || !Number.isFinite(pt.y));

    const shift = (pts) => pts.map((p) => ({ x: p.x - b.minX, y: p.y - b.minY }));

    const outer = shift(root.pts);
    const holes = members
      .filter((m) => m.idx !== rootIdx && m.path.closed && m.pts.length >= 3)
      .map((m) => shift(m.pts));

    const holeArea = holes.reduce((sum, h) => sum + polygonArea(h), 0);
    const netAreaMm2 = Math.max(0, root.area - holeArea);

    const cuttingContours = members.map((m) => ({
      id: m.path.id,
      sourceObjectId: m.path.sourceObjectId,
      name: m.path.name || m.path.sourceObjectId,
      closed: Boolean(m.path.closed),
      winding: m.path.winding || 'open',
      offsetAppliedMm: Number(m.path.offsetAppliedMm) || 0,
      points: shift(m.pts),
    }));

    parts.push({
      partId: `${jobRefId}__part_${partCounter}_${root.path.sourceObjectId}`,
      name: root.path.name || `Part ${partCounter}`,
      sourceProjectId: cuttingJob.sourceProjectId ?? null,
      sourceProjectName: cuttingJob.sourceProjectName || 'Untitled',
      sourceCuttingJobId: jobRefId,
      sourceObjectIds: members.map((m) => m.path.sourceObjectId),
      outer,
      holes,
      cuttingContours,
      widthMm: b.width,
      heightMm: b.height,
      areaMm2: netAreaMm2,
      outerAreaMm2: root.area,
      quantity: defaultQty,
      allowedAngles: null, // null = inherit material policy
      allowMirroring: false,
      invalid,
      invalidReason: invalid
        ? !root.path.closed
          ? 'Open contour cannot be nested as a closed film part.'
          : 'Degenerate or zero-area polygon.'
        : null,
    });
  }

  return parts;
}

/**
 * Expands part templates by their configured `quantity` into individual part instances for placement.
 * @param {Array<Record<string, any>>} parts
 * @returns {Array<Record<string, any>>}
 */
export function expandPartInstances(parts) {
  const instances = [];
  for (const part of parts) {
    const qty = Math.max(0, Math.floor(Number(part.quantity) || 0));
    for (let q = 1; q <= qty; q++) {
      instances.push({
        instanceId: `${part.partId}__#${q}`,
        copyIndex: q,
        part,
      });
    }
  }
  return instances;
}
