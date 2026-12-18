/**
 * @fileoverview Heuristic 2D nesting placement algorithms.
 * Note: All algorithms are deterministic heuristics, not globally optimal exact solvers.
 */
import { getTransformedPartGeometry } from './collision-detection.js';
import { generateCandidatePositions, testPlacementCandidate } from './placement-generator.js';

/**
 * Resolves allowed angles for a specific part given the material policy.
 * @param {Record<string, any>} part
 * @param {Record<string, any>} material
 * @returns {number[]}
 */
export function getPartAllowedAngles(part, material) {
  if (Array.isArray(part.allowedAngles) && part.allowedAngles.length > 0) {
    return part.allowedAngles;
  }
  return Array.isArray(material.allowedAngles) && material.allowedAngles.length > 0
    ? material.allowedAngles
    : [0];
}

/**
 * Sorts unlocked part instances according to the requested ordering heuristic.
 * @param {Array<Record<string, any>>} instances
 * @param {'area-desc' | 'height-desc' | 'width-desc' | 'perimeter-desc'} sortMode
 */
export function sortInstances(instances, sortMode = 'area-desc') {
  const copy = [...instances];
  if (sortMode === 'height-desc') {
    return copy.sort((a, b) => b.part.heightMm - a.part.heightMm || b.part.areaMm2 - a.part.areaMm2);
  }
  if (sortMode === 'width-desc') {
    return copy.sort((a, b) => b.part.widthMm - a.part.widthMm || b.part.areaMm2 - a.part.areaMm2);
  }
  return copy.sort((a, b) => b.part.areaMm2 - a.part.areaMm2 || b.part.heightMm - a.part.heightMm);
}

/**
 * Runs a single heuristic placement pass over `unlockedInstances`, starting from `lockedPlacements`.
 * @param {{
 *   strategy: 'bottom-left-fill' | 'best-fit-decreasing' | 'skyline',
 *   sortMode?: 'area-desc' | 'height-desc' | 'width-desc',
 *   unlockedInstances: Array<Record<string, any>>,
 *   lockedPlacements: Array<Record<string, any>>,
 *   material: Record<string, any>,
 *   onProgress?: (pct: number) => void,
 *   isCancelled?: () => boolean
 * }} opts
 */
export function runPlacementStrategy(opts) {
  const {
    strategy = 'bottom-left-fill',
    sortMode = 'area-desc',
    unlockedInstances,
    lockedPlacements = [],
    material,
    onProgress,
    isCancelled,
  } = opts;

  const placed = [];
  const unplaced = [];
  let currentMaxX = Number(material.edgeMarginMm) || 0;

  for (const lp of lockedPlacements) {
    const geom = getTransformedPartGeometry(lp.part, lp);
    placed.push({
      ...lp,
      geom,
      locked: true,
    });
    if (geom.bounds.maxX > currentMaxX) currentMaxX = geom.bounds.maxX;
  }

  const ordered = sortInstances(unlockedInstances, sortMode);
  const total = ordered.length;

  for (let idx = 0; idx < total; idx++) {
    if (isCancelled && isCancelled()) {
      for (let rest = idx; rest < total; rest++) {
        unplaced.push({
          instanceId: ordered[rest].instanceId,
          partId: ordered[rest].part.partId,
          name: ordered[rest].part.name,
          reason: 'Optimization cancelled by user.',
        });
      }
      break;
    }

    const inst = ordered[idx];
    const part = inst.part;

    if (part.invalid) {
      unplaced.push({
        instanceId: inst.instanceId,
        partId: part.partId,
        name: part.name,
        reason: part.invalidReason || 'Invalid part geometry.',
      });
      continue;
    }

    const angles = getPartAllowedAngles(part, material);
    let bestPlacement = null;
    let bestScore = Infinity;

    for (const angleDeg of angles) {
      const sampleGeom = getTransformedPartGeometry(part, { x: 0, y: 0, angleDeg });
      const candidates = generateCandidatePositions(
        placed.map((p) => p.geom),
        material,
        sampleGeom.bounds
      );

      for (const pos of candidates) {
        const res = testPlacementCandidate(
          part,
          { x: pos.x, y: pos.y, angleDeg, mirrorX: false },
          placed,
          material
        );
        if (!res.valid) continue;

        let score;
        if (strategy === 'best-fit-decreasing') {
          const newMaxX = Math.max(currentMaxX, res.geom.bounds.maxX);
          score = newMaxX * 1e6 + pos.x * 1e3 + pos.y;
        } else if (strategy === 'skyline') {
          score = res.geom.bounds.maxX * 1e4 + pos.y * 10 + pos.x;
        } else {
          // bottom-left-fill (along horizontal roll: min X first, then min Y)
          score = pos.x * 1e4 + pos.y;
        }

        if (score < bestScore) {
          bestScore = score;
          bestPlacement = {
            instanceId: inst.instanceId,
            partId: part.partId,
            part,
            x: Number(pos.x.toFixed(3)),
            y: Number(pos.y.toFixed(3)),
            angleDeg,
            mirrorX: false,
            locked: false,
            geom: res.geom,
          };
          if (strategy === 'bottom-left-fill' && pos.x <= currentMaxX - sampleGeom.bounds.width) {
            break;
          }
        }
      }
    }

    if (bestPlacement) {
      placed.push(bestPlacement);
      if (bestPlacement.geom.bounds.maxX > currentMaxX) {
        currentMaxX = bestPlacement.geom.bounds.maxX;
      }
    } else {
      unplaced.push({
        instanceId: inst.instanceId,
        partId: part.partId,
        name: part.name,
        reason: 'No collision-free placement fits within material width/length and spacing rules.',
      });
    }

    if (onProgress) {
      onProgress(Math.round(((idx + 1) / Math.max(1, total)) * 100));
    }
  }

  return { placed, unplaced, usedMaxX: currentMaxX };
}
