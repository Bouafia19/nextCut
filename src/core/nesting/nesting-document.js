/**
 * @fileoverview Versioned Nesting Job document builder.
 */

export const NESTING_JOB_FORMAT_VERSION = 1;

/**
 * Builds a reproducible, versioned Nesting Job document.
 * @param {Record<string, any>} data
 */
export function createNestingJobDocument(data) {
  const now = new Date().toISOString();
  const parts = (data.parts || []).map((p) => ({
    partId: p.partId,
    name: p.name,
    sourceProjectId: p.sourceProjectId ?? null,
    sourceProjectName: p.sourceProjectName || 'Untitled',
    sourceCuttingJobId: p.sourceCuttingJobId || null,
    sourceObjectIds: p.sourceObjectIds || [],
    outer: p.outer,
    holes: p.holes || [],
    cuttingContours: p.cuttingContours || [],
    widthMm: p.widthMm,
    heightMm: p.heightMm,
    areaMm2: p.areaMm2,
    outerAreaMm2: p.outerAreaMm2,
    quantity: p.quantity,
    allowedAngles: p.allowedAngles || null,
    allowMirroring: Boolean(p.allowMirroring),
    invalid: Boolean(p.invalid),
    invalidReason: p.invalidReason || null,
  }));

  const placements = (data.placed || []).map((pl) => ({
    instanceId: pl.instanceId,
    partId: pl.partId,
    x: pl.x,
    y: pl.y,
    angleDeg: pl.angleDeg || 0,
    mirrorX: Boolean(pl.mirrorX),
    locked: Boolean(pl.locked),
  }));

  return {
    nestingJobId:
      data.nestingJobId ||
      `nest_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    formatVersion: NESTING_JOB_FORMAT_VERSION,
    name: data.name || 'Untitled Nesting Job',
    createdAt: data.createdAt || now,
    updatedAt: data.updatedAt || now,
    sourceCuttingJobRefs: Array.from(
      new Set(parts.map((p) => p.sourceCuttingJobId).filter(Boolean))
    ),
    sourceProjectRefs: Array.from(
      new Set(parts.map((p) => p.sourceProjectId).filter((id) => id !== null && id !== undefined))
    ),
    material: data.material,
    strategy: data.strategy || 'auto-best',
    strategyUsed: data.strategyUsed || data.strategy || 'auto-best',
    isHeuristic: true,
    parts,
    placements,
    unplaced: data.unplaced || [],
    calculations: data.calculations,
    validation: data.validation,
  };
}
