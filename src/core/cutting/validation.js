/**
 * @fileoverview Geometry and cutting-path validation without mutating source geometry.
 */
import { detectDuplicatePaths, detectDuplicateSegments } from './duplicate-detection.js';
import {
  distance,
  hasSelfIntersection,
  pointsBounds,
  polylineLength,
} from './geometry-operations.js';

/**
 * Validates normalized CutPaths against document bounds and tolerances.
 * @param {Array<Record<string, any>>} paths
 * @param {{ widthMm?: number, heightMm?: number }} [docBounds]
 * @param {{
 *   minSegmentMm?: number,
 *   requireClosed?: boolean,
 *   duplicateToleranceMm?: number
 * }} [opts]
 * @returns {{
 *   valid: boolean,
 *   errors: Array<Record<string, any>>,
 *   warnings: Array<Record<string, any>>,
 *   issues: Array<Record<string, any>>
 * }}
 */
export function validateCutPaths(paths, docBounds = {}, opts = {}) {
  const minSeg = Number(opts.minSegmentMm ?? 0.2);
  const requireClosed = Boolean(opts.requireClosed ?? false);
  const dupTol = Number(opts.duplicateToleranceMm ?? 0.05);
  const issues = [];

  const addIssue = (issue) => issues.push(issue);

  if (
    docBounds.widthMm !== undefined &&
    docBounds.heightMm !== undefined &&
    (!Number.isFinite(Number(docBounds.widthMm)) ||
      !Number.isFinite(Number(docBounds.heightMm)) ||
      Number(docBounds.widthMm) <= 0 ||
      Number(docBounds.heightMm) <= 0)
  ) {
    addIssue({
      severity: 'error',
      type: 'INVALID_DIMENSIONS',
      objectId: 'document',
      message: `Document dimensions (${docBounds.widthMm} × ${docBounds.heightMm} mm) must be positive.`,
      suggestion: 'Set positive millimeter width and height for the cutting sheet.',
      autoFixable: false,
    });
  }

  for (const p of paths) {
    if (p.unsupported) {
      addIssue({
        severity: 'error',
        type: 'UNSUPPORTED_GEOMETRY',
        objectId: p.sourceObjectId,
        message: `Unsupported geometry type "${p.sourceType}" on "${p.name}".`,
        suggestion: 'Convert or redraw using supported vector primitives.',
        autoFixable: false,
      });
      continue;
    }

    if (p.invalidSvgPath) {
      addIssue({
        severity: 'error',
        type: 'INVALID_SVG_PATH',
        objectId: p.sourceObjectId,
        message: `Object "${p.name}" contains invalid or malformed SVG path data.`,
        suggestion: 'Re-import or repair the SVG path data before cutting.',
        autoFixable: false,
      });
      continue;
    }

    if (p.invalidDimensions) {
      addIssue({
        severity: 'error',
        type: 'INVALID_DIMENSIONS',
        objectId: p.sourceObjectId,
        message: `Object "${p.name}" has invalid or non-positive dimensions.`,
        suggestion: 'Set positive width, height, or radius values.',
        autoFixable: false,
      });
      continue;
    }

    const pts = p.points || [];
    if (pts.length < 2) {
      addIssue({
        severity: 'error',
        type: 'EMPTY_PATH',
        objectId: p.sourceObjectId,
        message: `Path "${p.name}" has fewer than 2 points.`,
        suggestion: 'Delete this empty object or add geometry.',
        autoFixable: true,
      });
      continue;
    }

    const hasInvalidCoord = pts.some(
      (pt) => !Number.isFinite(pt.x) || !Number.isFinite(pt.y)
    );
    if (hasInvalidCoord) {
      addIssue({
        severity: 'error',
        type: 'INVALID_COORDINATES',
        objectId: p.sourceObjectId,
        message: `Path "${p.name}" contains non-finite coordinates.`,
        suggestion: 'Inspect and recreate the affected object.',
        autoFixable: false,
      });
      continue;
    }

    const totalLen = polylineLength(pts, p.closed);
    if (totalLen <= 0.001) {
      addIssue({
        severity: 'error',
        type: 'ZERO_LENGTH_PATH',
        objectId: p.sourceObjectId,
        message: `Path "${p.name}" has zero length.`,
        suggestion: 'Remove degenerate object.',
        autoFixable: true,
      });
      continue;
    }

    let zeroSegCount = 0;
    let shortSegCount = 0;
    const segCount = p.closed ? pts.length : pts.length - 1;
    for (let i = 0; i < segCount; i++) {
      const len = distance(pts[i], pts[(i + 1) % pts.length]);
      if (len <= 0.001) zeroSegCount++;
      else if (len < minSeg) shortSegCount++;
    }

    if (zeroSegCount > 0) {
      addIssue({
        severity: 'warning',
        type: 'ZERO_LENGTH_SEGMENT',
        objectId: p.sourceObjectId,
        message: `Path "${p.name}" has ${zeroSegCount} zero-length segment(s).`,
        suggestion: 'Clean degenerate points before cutting.',
        autoFixable: true,
      });
    }

    if (shortSegCount > 0) {
      addIssue({
        severity: 'warning',
        type: 'SHORT_SEGMENT',
        objectId: p.sourceObjectId,
        message: `Path "${p.name}" has ${shortSegCount} segment(s) shorter than ${minSeg} mm.`,
        suggestion: 'Simplify micro-segments to avoid blade chatter.',
        autoFixable: true,
      });
    }

    if (!p.closed) {
      addIssue({
        severity: requireClosed ? 'error' : 'warning',
        type: 'OPEN_CONTOUR',
        objectId: p.sourceObjectId,
        message: `Path "${p.name}" is an open contour.`,
        suggestion: 'Close the contour if it represents a full film cutout.',
        autoFixable: true,
      });
    }

    if (hasSelfIntersection(pts, p.closed)) {
      addIssue({
        severity: 'warning',
        type: 'SELF_INTERSECTION',
        objectId: p.sourceObjectId,
        message: `Path "${p.name}" appears to self-intersect.`,
        suggestion: 'Inspect nodes in the Vector Editor to resolve crossing segments.',
        autoFixable: false,
      });
    }

    if (docBounds.widthMm > 0 && docBounds.heightMm > 0) {
      const b = pointsBounds(pts);
      if (b.minX < 0 || b.minY < 0 || b.maxX > docBounds.widthMm || b.maxY > docBounds.heightMm) {
        addIssue({
          severity: 'warning',
          type: 'OUT_OF_BOUNDS',
          objectId: p.sourceObjectId,
          message: `Path "${p.name}" extends outside document bounds (${docBounds.widthMm} × ${docBounds.heightMm} mm).`,
          suggestion: 'Move or resize the object inside the material sheet.',
          autoFixable: false,
        });
      }
    }
  }

  const dups = detectDuplicatePaths(paths, dupTol);
  const dupIdSet = new Set(dups.duplicateIds);
  for (const dupId of dups.duplicateIds) {
    addIssue({
      severity: 'warning',
      type: 'DUPLICATE_PATH',
      objectId: dupId,
      message: `Duplicate geometry detected for object "${dupId}".`,
      suggestion: 'Remove duplicate path to prevent double-cutting the film.',
      autoFixable: true,
    });
  }

  const dupSegs = detectDuplicateSegments(
    paths.filter((p) => !dupIdSet.has(p.sourceObjectId)),
    dupTol
  );
  for (const segInfo of dupSegs) {
    addIssue({
      severity: 'warning',
      type: 'DUPLICATE_SEGMENT',
      objectId: segInfo.objectId,
      message: `Path "${segInfo.name}" shares ${segInfo.count} overlapping/duplicate segment(s).`,
      suggestion: 'Inspect overlapping edges to avoid double-scoring the film.',
      autoFixable: false,
    });
  }

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    issues,
  };
}
