/**
 * @fileoverview Material utilization, waste breakdown, remaining roll length, and cost calculations.
 */

/**
 * Calculates material usage and waste breakdown for a nesting layout.
 * @param {Array<Record<string, any>>} placed
 * @param {Record<string, any>} material
 */
export function calculateMaterialMetrics(placed, material) {
  const widthMm = Math.max(0, Number(material.rollWidthMm) || 0);
  const availLengthMm = Math.max(0, Number(material.availableLengthMm) || 0);
  const marginMm = Math.max(0, Number(material.edgeMarginMm) || 0);
  const spacingMm = Math.max(0, Number(material.partSpacingMm) || 0);

  let maxPartX = 0;
  let totalPartAreaMm2 = 0;
  let totalBoundingAreaMm2 = 0;

  for (const p of placed || []) {
    const b = p.geom?.bounds;
    if (b && b.maxX > maxPartX) maxPartX = b.maxX;
    const area = Number(p.part?.areaMm2) || 0;
    totalPartAreaMm2 += area;
    if (b) {
      totalBoundingAreaMm2 += (b.width || 0) * (b.height || 0);
    }
  }

  const usedLengthMm =
    placed && placed.length > 0
      ? Number((maxPartX + marginMm).toFixed(2))
      : 0;

  const totalUsedAreaMm2 = widthMm * usedLengthMm;
  const usableWidthMm = Math.max(0, widthMm - 2 * marginMm);
  const usableLengthMm = Math.max(0, usedLengthMm - 2 * marginMm);
  const usableMaterialAreaMm2 = usableWidthMm * usableLengthMm;

  const edgeMarginWasteMm2 = Math.max(0, totalUsedAreaMm2 - usableMaterialAreaMm2);
  const occupiedAreaMm2 = totalPartAreaMm2;
  const wasteAreaMm2 = Math.max(0, totalUsedAreaMm2 - occupiedAreaMm2);

  // Approximate spacing waste from half-perimeter clearance band around placed parts
  const spacingWasteMm2 =
    placed && placed.length > 1 && spacingMm > 0
      ? Math.min(
          Math.max(0, usableMaterialAreaMm2 - occupiedAreaMm2),
          Math.max(0, totalBoundingAreaMm2 - occupiedAreaMm2) * 0.25 +
            placed.length * spacingMm * Math.sqrt(Math.max(1, totalPartAreaMm2 / Math.max(1, placed.length)))
        )
      : 0;

  const geometricWasteMm2 = Math.max(0, wasteAreaMm2 - edgeMarginWasteMm2 - spacingWasteMm2);
  const unusedRollLengthMm = Math.max(0, Number((availLengthMm - usedLengthMm).toFixed(2)));

  const utilizationPercent =
    totalUsedAreaMm2 > 0
      ? Number(((occupiedAreaMm2 / totalUsedAreaMm2) * 100).toFixed(2))
      : 0;
  const wastePercent =
    totalUsedAreaMm2 > 0
      ? Number(((wasteAreaMm2 / totalUsedAreaMm2) * 100).toFixed(2))
      : 0;

  const pricePerSqM =
    material.pricePerSqM !== null &&
    material.pricePerSqM !== undefined &&
    Number.isFinite(Number(material.pricePerSqM)) &&
    Number(material.pricePerSqM) > 0
      ? Number(material.pricePerSqM)
      : null;

  const estimatedCost =
    pricePerSqM !== null
      ? Number(((totalUsedAreaMm2 / 1_000_000) * pricePerSqM).toFixed(2))
      : null;

  return {
    materialWidthMm: widthMm,
    availableLengthMm: availLengthMm,
    usedLengthMm,
    unusedRollLengthMm,
    remainingRollLengthMm: unusedRollLengthMm,
    totalPartAreaMm2: Number(totalPartAreaMm2.toFixed(2)),
    totalUsedAreaMm2: Number(totalUsedAreaMm2.toFixed(2)),
    usableMaterialAreaMm2: Number(usableMaterialAreaMm2.toFixed(2)),
    occupiedAreaMm2: Number(occupiedAreaMm2.toFixed(2)),
    wasteAreaMm2: Number(wasteAreaMm2.toFixed(2)),
    geometricWasteMm2: Number(geometricWasteMm2.toFixed(2)),
    edgeMarginWasteMm2: Number(edgeMarginWasteMm2.toFixed(2)),
    spacingWasteMm2: Number(spacingWasteMm2.toFixed(2)),
    utilizationPercent,
    wastePercent,
    estimatedCost,
  };
}
