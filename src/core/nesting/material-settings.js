/**
 * @fileoverview Material and roll/sheet configuration model for the Nesting Engine.
 */

export const STANDARD_ROLL_PRESETS = Object.freeze([
  { id: 'ppf-60', name: 'PPF 60" Roll (1524 mm)', category: 'ppf', widthMm: 1524, lengthMm: 15000, isContinuousRoll: true },
  { id: 'ppf-48', name: 'PPF 48" Roll (1219 mm)', category: 'ppf', widthMm: 1219, lengthMm: 15000, isContinuousRoll: true },
  { id: 'ppf-36', name: 'PPF 36" Roll (914 mm)', category: 'ppf', widthMm: 914, lengthMm: 15000, isContinuousRoll: true },
  { id: 'tint-40', name: 'Tint 40" Roll (1016 mm)', category: 'tint', widthMm: 1016, lengthMm: 30000, isContinuousRoll: true },
  { id: 'tint-24', name: 'Tint 24" Roll (610 mm)', category: 'tint', widthMm: 610, lengthMm: 30000, isContinuousRoll: true },
  { id: 'sheet-custom', name: 'Custom Sheet', category: 'other', widthMm: 1000, lengthMm: 1500, isContinuousRoll: false },
]);

export const ROTATION_POLICY_ANGLES = Object.freeze({
  '0': [0],
  '0-180': [0, 180],
  '0-90-180-270': [0, 90, 180, 270],
});

/**
 * Resolves allowed rotation angles in degrees from a policy or custom array.
 * @param {'0' | '0-180' | '0-90-180-270' | 'custom'} policy
 * @param {number[]} [customAngles=[0]]
 * @returns {number[]}
 */
export function resolveAllowedAngles(policy = '0-180', customAngles = [0]) {
  if (policy === 'custom') {
    const valid = (Array.isArray(customAngles) ? customAngles : [0])
      .map((a) => Number(a))
      .filter((a) => Number.isFinite(a))
      .map((a) => ((a % 360) + 360) % 360);
    const unique = Array.from(new Set(valid));
    return unique.length > 0 ? unique : [0];
  }
  return ROTATION_POLICY_ANGLES[policy] || [0, 180];
}

/**
 * Creates a normalized material/roll configuration for nesting.
 * @param {Record<string, any>} [overrides]
 * @returns {Record<string, any>}
 */
export function createMaterialConfig(overrides = {}) {
  const rotationPolicy = overrides.rotationPolicy || '0-180';
  const allowedAngles = resolveAllowedAngles(rotationPolicy, overrides.customAngles);
  const isContinuousRoll = overrides.isContinuousRoll !== false;
  const availableLengthMm = Number(overrides.availableLengthMm ?? 15000);
  const maxNestingLengthMm = Number(
    overrides.maxNestingLengthMm ?? (isContinuousRoll ? availableLengthMm : availableLengthMm)
  );

  return {
    materialId: overrides.materialId ?? null,
    name: overrides.name || 'PPF 60" Roll (1524 mm)',
    category: overrides.category || 'ppf',
    supplier: overrides.supplier || '',
    brand: overrides.brand || '',
    rollWidthMm: Number(overrides.rollWidthMm ?? 1524),
    availableLengthMm,
    maxNestingLengthMm,
    isContinuousRoll,
    thicknessMil: overrides.thicknessMil ?? null,
    edgeMarginMm: Math.max(0, Number(overrides.edgeMarginMm ?? 10)),
    partSpacingMm: Math.max(0, Number(overrides.partSpacingMm ?? 8)),
    rotationPolicy,
    customAngles: Array.isArray(overrides.customAngles) ? [...overrides.customAngles] : [0, 180],
    allowedAngles,
    allowMirroring: Boolean(overrides.allowMirroring ?? false),
    pricePerSqM:
      overrides.pricePerSqM !== undefined &&
      overrides.pricePerSqM !== null &&
      Number.isFinite(Number(overrides.pricePerSqM)) &&
      Number(overrides.pricePerSqM) > 0
        ? Number(overrides.pricePerSqM)
        : null,
    notes: overrides.notes || '',
  };
}

/**
 * Converts a SQLite `materials` inventory row into a Nesting `MaterialConfig`.
 * Does not mutate inventory.
 * @param {Record<string, any>} row
 * @param {Record<string, any>} [overrides]
 * @returns {Record<string, any>}
 */
export function fromInventoryMaterial(row, overrides = {}) {
  if (!row) return createMaterialConfig(overrides);
  const avail = Number(row.remaining_length_mm ?? row.roll_length_mm ?? 15000);
  return createMaterialConfig({
    materialId: row.id,
    name: row.name,
    category: row.type || 'ppf',
    supplier: row.supplier || '',
    brand: row.brand || '',
    rollWidthMm: Number(row.roll_width_mm) || 1524,
    availableLengthMm: avail,
    maxNestingLengthMm: avail,
    isContinuousRoll: true,
    thicknessMil: row.thickness_mil ?? null,
    notes: row.notes || '',
    ...overrides,
  });
}
