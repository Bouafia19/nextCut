import { describe, it, expect } from 'vitest';
import {
  docToScreen,
  formatDimension,
  mmToUnit,
  screenToDoc,
  unitToMm,
  zoomAroundPoint,
  zoomToBounds,
} from '../src/core/vector/units.js';
import {
  boxesIntersect,
  buildSvgPathD,
  computeAlignmentDeltas,
  computeDistributionDeltas,
  getObjectBounds,
  getSelectionBounds,
  resizeObjectToBounds,
  snapPointToGrid,
  snapPointToObjects,
  translateObject,
} from '../src/core/vector/geometry.js';
import { createHistoryManager } from '../src/core/vector/history.js';
import {
  DOCUMENT_SCHEMA_VERSION,
  createEmptyDocument,
  createVectorObject,
  exportDocumentToSvg,
  importSvgToObjects,
  migrateDocument,
  serializeDocument,
} from '../src/core/vector/document.js';

describe('Vector Units & Coordinate Transformations', () => {
  it('converts between mm, cm, and inches accurately', () => {
    expect(mmToUnit(25.4, 'in')).toBeCloseTo(1, 5);
    expect(unitToMm(10, 'cm')).toBeCloseTo(100, 5);
    expect(formatDimension(150, 'mm')).toBe('150.0 mm');
  });

  it('converts screen <-> document coordinates and zooms around anchor', () => {
    const vp = { zoom: 2, panX: 50, panY: 30 };
    const doc = screenToDoc({ x: 150, y: 130 }, vp);
    expect(doc).toEqual({ x: 50, y: 50 });
    expect(docToScreen(doc, vp)).toEqual({ x: 150, y: 130 });

    const zoomed = zoomAroundPoint(vp, 4, { x: 150, y: 130 });
    expect(zoomed.zoom).toBe(4);
    // Anchor point must remain at the same screen coordinate after zoom
    expect(docToScreen(doc, zoomed)).toEqual({ x: 150, y: 130 });

    const fit = zoomToBounds({ x: 0, y: 0, width: 1000, height: 500 }, { width: 1080, height: 580 }, 40);
    expect(fit.zoom).toBeCloseTo(1, 5);
  });
});

describe('Vector Geometry & Transformations', () => {
  it('computes bounds, snapping, translation, and resizing', () => {
    const r = createVectorObject('rect', { layerId: 'l1', x: 10, y: 20, width: 100, height: 50 });
    expect(getObjectBounds(r)).toEqual({ x: 10, y: 20, width: 100, height: 50 });

    const moved = translateObject(r, 15, -5);
    expect(moved.x).toBe(25);
    expect(moved.y).toBe(15);

    const resized = resizeObjectToBounds(r, { width: 200, height: 100 });
    expect(resized.width).toBe(200);
    expect(resized.height).toBe(100);

    expect(snapPointToGrid({ x: 47, y: 103 }, 50)).toEqual({ x: 50, y: 100 });
    expect(snapPointToObjects({ x: 112, y: 21 }, [r], 5)).toEqual({ x: 110, y: 20 });
    expect(boxesIntersect(getObjectBounds(r), { x: 50, y: 50, width: 10, height: 10 })).toBe(true);
  });

  it('computes alignment, distribution, selection bounds, and SVG path d', () => {
    const a = createVectorObject('rect', { id: 'a', layerId: 'l1', x: 0, y: 0, width: 20, height: 20 });
    const b = createVectorObject('rect', { id: 'b', layerId: 'l1', x: 40, y: 10, width: 20, height: 20 });
    const c = createVectorObject('rect', { id: 'c', layerId: 'l1', x: 100, y: 20, width: 20, height: 20 });

    expect(getSelectionBounds([a, c])).toEqual({ x: 0, y: 0, width: 120, height: 40 });

    const align = computeAlignmentDeltas([a, b], 'left');
    expect(align.get('b').dx).toBe(-40);

    const dist = computeDistributionDeltas([a, b, c], 'horizontal');
    expect(dist.get('b').dx).toBe(10); // moves from x=40 to x=50

    const pathObj = createVectorObject('path', {
      layerId: 'l1',
      points: [{ x: 0, y: 0 }, { cx1: 10, cy1: 0, cx2: 20, cy2: 10, x: 30, y: 10 }],
      closed: true,
    });
    expect(buildSvgPathD(pathObj)).toBe('M 0 0 C 10 0, 20 10, 30 10 Z');
  });
});

describe('Command History (Undo / Redo)', () => {
  it('executes, undoes, redoes, and clears redo stack on new action', () => {
    const history = createHistoryManager({ maxEntries: 10 });
    let value = 0;

    history.execute({
      label: 'Add 5',
      redo: () => { value += 5; },
      undo: () => { value -= 5; },
    });
    expect(value).toBe(5);
    expect(history.canUndo).toBe(true);

    history.undo();
    expect(value).toBe(0);
    expect(history.canRedo).toBe(true);

    history.redo();
    expect(value).toBe(5);

    history.undo();
    history.execute({
      label: 'Add 2',
      redo: () => { value += 2; },
      undo: () => { value -= 2; },
    });
    expect(value).toBe(2);
    expect(history.canRedo).toBe(false);
  });
});

describe('Document Serialization, Migration, and SVG Import/Export', () => {
  it('migrates legacy documents, imports SVG with scale, and exports valid mm SVG', () => {
    const empty = createEmptyDocument({ widthMm: 1200, heightMm: 800 });
    expect(empty.schemaVersion).toBe(DOCUMENT_SCHEMA_VERSION);

    const migrated = migrateDocument('{"layers":[],"objects":[{"type":"rect","x":10,"y":10,"width":50,"height":20}]}');
    expect(migrated.layers).toHaveLength(1);
    expect(migrated.objects).toHaveLength(1);
    expect(migrated.objects[0].layerId).toBe(migrated.layers[0].id);

    const svgIn = '<svg viewBox="0 0 100 100"><rect x="10" y="20" width="30" height="40"/><path d="M 0 0 L 10 10 Z"/></svg>';
    const imported = importSvgToObjects(svgIn, { layerId: migrated.activeLayerId, scaleToMm: 2 });
    expect(imported).toHaveLength(2);
    expect(imported[0].width).toBe(60); // 30 * 2mm

    migrated.objects.push(...imported);
    const serialized = serializeDocument(migrated);
    const reopened = migrateDocument(serialized);
    expect(reopened.objects).toHaveLength(3);

    const svgOut = exportDocumentToSvg(reopened);
    expect(svgOut).toContain('width="1524mm"');
    expect(svgOut).toContain('<rect');
    expect(svgOut).toContain('<path');
  });
});
