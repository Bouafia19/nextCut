/**
 * @fileoverview Multi-strategy nesting optimizer preserving locked placements.
 * Evaluates deterministic heuristic strategies and selects the shortest valid layout.
 */
import { expandPartInstances } from './part-normalization.js';
import { runPlacementStrategy } from './nesting-algorithms.js';

export const NESTING_STRATEGIES = Object.freeze([
  'auto-best',
  'bottom-left-fill',
  'best-fit-decreasing',
  'skyline',
]);

/**
 * Optimizes placement of `parts` on `material`, preserving any `lockedPlacements`.
 * @param {{
 *   parts: Array<Record<string, any>>,
 *   material: Record<string, any>,
 *   strategy?: 'auto-best' | 'bottom-left-fill' | 'best-fit-decreasing' | 'skyline',
 *   lockedPlacements?: Array<Record<string, any>>,
 *   onProgress?: (pct: number) => void,
 *   isCancelled?: () => boolean
 * }} opts
 */
export function optimizeNesting(opts) {
  const {
    parts = [],
    material,
    strategy = 'auto-best',
    lockedPlacements = [],
    onProgress,
    isCancelled,
  } = opts;

  const allInstances = expandPartInstances(parts);
  const lockedIds = new Set(lockedPlacements.map((p) => p.instanceId));
  const unlockedInstances = allInstances.filter((inst) => !lockedIds.has(inst.instanceId));

  // Hydrate locked placements with latest part reference
  const partById = new Map(parts.map((p) => [p.partId, p]));
  const hydratedLocked = lockedPlacements
    .map((lp) => {
      const part = lp.part || partById.get(lp.partId);
      return part ? { ...lp, part } : null;
    })
    .filter(Boolean);

  const attempts =
    strategy === 'auto-best'
      ? [
          { strategy: 'bottom-left-fill', sortMode: 'area-desc' },
          { strategy: 'best-fit-decreasing', sortMode: 'height-desc' },
          { strategy: 'skyline', sortMode: 'width-desc' },
        ]
      : [{ strategy, sortMode: 'area-desc' }];

  let bestResult = null;
  let bestStrategyUsed = attempts[0].strategy;

  for (let i = 0; i < attempts.length; i++) {
    if (isCancelled && isCancelled()) break;
    const att = attempts[i];
    const res = runPlacementStrategy({
      strategy: att.strategy,
      sortMode: att.sortMode,
      unlockedInstances,
      lockedPlacements: hydratedLocked,
      material,
      onProgress: (pct) => {
        if (onProgress) {
          onProgress(Math.round(((i + pct / 100) / attempts.length) * 100));
        }
      },
      isCancelled,
    });

    if (
      !bestResult ||
      res.unplaced.length < bestResult.unplaced.length ||
      (res.unplaced.length === bestResult.unplaced.length && res.usedMaxX < bestResult.usedMaxX)
    ) {
      bestResult = res;
      bestStrategyUsed = `${att.strategy} (${att.sortMode})`;
    }
  }

  return {
    placed: bestResult?.placed || [],
    unplaced: bestResult?.unplaced || [],
    strategyUsed: bestStrategyUsed,
    isHeuristic: true,
  };
}
