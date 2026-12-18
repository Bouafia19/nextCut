/**
 * @fileoverview Pinia store for the modular SVG Vector Design Editor.
 */
import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import {
  createEmptyDocument,
  createId,
  createLayer,
  createVectorObject,
  exportDocumentToSvg,
  importSvgToObjects,
  migrateDocument,
  serializeDocument,
} from '../core/vector/document.js';
import {
  computeAlignmentDeltas,
  computeDistributionDeltas,
  getObjectBounds,
  getSelectionBounds,
  resizeObjectToBounds,
  snapPointToGrid,
  snapPointToObjects,
  translateObject,
} from '../core/vector/geometry.js';
import { createHistoryManager } from '../core/vector/history.js';
import { zoomAroundPoint, zoomToBounds } from '../core/vector/units.js';

export const useEditorStore = defineStore('editor', () => {
  const projectId = ref(null);
  const projectName = ref('Untitled Design');
  const isDirty = ref(false);
  const lastSavedAt = ref(null);
  const autosaveEnabled = ref(true);

  const document = ref(createEmptyDocument());
  const viewport = ref({ zoom: 0.5, panX: 40, panY: 40 });
  const canvasSize = ref({ width: 900, height: 600 });

  const activeTool = ref('select');
  const selectedIds = ref([]);
  const cursorDocPos = ref({ x: 0, y: 0 });

  const gridEnabled = ref(true);
  const gridSpacingMm = ref(50);
  const snapToGrid = ref(true);
  const snapToObject = ref(true);
  const rulersEnabled = ref(true);

  const historyVersion = ref(0);
  const history = createHistoryManager({ maxEntries: 120 });

  const canUndo = computed(() => {
    void historyVersion.value;
    return history.canUndo;
  });
  const canRedo = computed(() => {
    void historyVersion.value;
    return history.canRedo;
  });

  const activeLayer = computed(
    () =>
      document.value.layers.find((l) => l.id === document.value.activeLayerId) ||
      document.value.layers[0]
  );

  const selectedObjects = computed(() => {
    const idSet = new Set(selectedIds.value);
    return document.value.objects.filter((o) => idSet.has(o.id));
  });

  const selectionBounds = computed(() => getSelectionBounds(selectedObjects.value));

  function markDirty() {
    isDirty.value = true;
    historyVersion.value++;
  }

  function snapPoint(pt, excludeIds = []) {
    let out = { ...pt };
    if (snapToGrid.value && gridSpacingMm.value > 0) {
      out = snapPointToGrid(out, gridSpacingMm.value);
    }
    if (snapToObject.value) {
      const ex = new Set(excludeIds);
      const candidates = document.value.objects.filter((o) => o.visible && !ex.has(o.id));
      out = snapPointToObjects(out, candidates, 5 / Math.max(viewport.value.zoom, 0.2));
    }
    return out;
  }

  function isObjectEditable(obj) {
    if (!obj || obj.locked || !obj.visible) return false;
    const layer = document.value.layers.find((l) => l.id === obj.layerId);
    return Boolean(layer && layer.visible && !layer.locked);
  }

  function newDesign(opts = {}) {
    projectId.value = null;
    projectName.value = opts.name || 'Untitled Design';
    document.value = createEmptyDocument(opts);
    selectedIds.value = [];
    history.clear();
    isDirty.value = false;
    lastSavedAt.value = null;
    historyVersion.value++;
    zoomToFit();
  }

  async function openProject(id) {
    if (!window.nextCut) return null;
    const proj = await window.nextCut.projects.get(id);
    if (!proj) return null;
    projectId.value = proj.id;
    projectName.value = proj.name;
    document.value = migrateDocument(proj.document_json);
    selectedIds.value = [];
    history.clear();
    isDirty.value = false;
    lastSavedAt.value = proj.updated_at;
    historyVersion.value++;
    zoomToFit();
    return proj;
  }

  async function saveProject() {
    if (!window.nextCut) return null;
    const json = serializeDocument(document.value);
    if (projectId.value) {
      const updated = await window.nextCut.projects.update({
        id: projectId.value,
        document_json: json,
      });
      isDirty.value = false;
      lastSavedAt.value = updated?.updated_at || new Date().toISOString();
      return updated;
    }
    const created = await window.nextCut.projects.create({
      name: projectName.value,
      status: 'draft',
    });
    const updated = await window.nextCut.projects.update({
      id: created.id,
      document_json: json,
    });
    projectId.value = updated.id;
    isDirty.value = false;
    lastSavedAt.value = updated.updated_at;
    return updated;
  }

  /**
   * Creates a new editable project from a calibrated or uncalibrated vehicle pattern without modifying the source pattern.
   * @param {number} patternId
   */
  async function createProjectFromPattern(patternId) {
    if (!window.nextCut) return null;
    const pattern = await window.nextCut.patterns.get(patternId);
    if (!pattern || !pattern.activeVersion) {
      throw new Error('Pattern or active version not found.');
    }

    const doc = createEmptyDocument({
      widthMm: pattern.width_mm || 1524,
      heightMm: pattern.height_mm || 1000,
    });
    doc.sourcePattern = {
      patternId: pattern.id,
      patternName: pattern.name,
      versionId: pattern.activeVersion.id,
      versionNumber: pattern.activeVersion.version_number,
      calibrationStatus: pattern.calibration_status,
      calibrationScale: pattern.calibration_scale,
    };

    const scaleToMm =
      pattern.calibration_status === 'calibrated' && pattern.calibration_scale > 0
        ? pattern.calibration_scale
        : 1;

    const imported = importSvgToObjects(pattern.activeVersion.svg_content, {
      layerId: doc.activeLayerId,
      scaleToMm,
    });
    doc.objects = imported;

    const created = await window.nextCut.projects.create({
      name: `${pattern.name} (Copy)`,
      description: `Working copy from pattern v${pattern.activeVersion.version_number}`,
      status: 'draft',
    });
    const updated = await window.nextCut.projects.update({
      id: created.id,
      document_json: serializeDocument(doc),
    });

    projectId.value = updated.id;
    projectName.value = updated.name;
    document.value = migrateDocument(updated.document_json);
    selectedIds.value = [];
    history.clear();
    isDirty.value = false;
    lastSavedAt.value = updated.updated_at;
    historyVersion.value++;
    zoomToFit();
    return updated;
  }

  function addObject(obj) {
    if (!activeLayer.value || activeLayer.value.locked) return;
    const newObj = createVectorObject(obj.type, {
      ...obj,
      layerId: obj.layerId || activeLayer.value.id,
    });
    history.execute({
      label: 'Add object',
      redo: () => {
        document.value.objects.push(newObj);
        selectedIds.value = [newObj.id];
      },
      undo: () => {
        document.value.objects = document.value.objects.filter((o) => o.id !== newObj.id);
        selectedIds.value = selectedIds.value.filter((id) => id !== newObj.id);
      },
    });
    markDirty();
  }

  function deleteSelected() {
    const targets = selectedObjects.value.filter(isObjectEditable);
    if (targets.length === 0) return;
    const snapshot = targets.map((o) => ({
      obj: structuredClone(o),
      index: document.value.objects.findIndex((x) => x.id === o.id),
    }));
    const targetIds = new Set(targets.map((o) => o.id));

    history.execute({
      label: 'Delete objects',
      redo: () => {
        document.value.objects = document.value.objects.filter((o) => !targetIds.has(o.id));
        selectedIds.value = [];
      },
      undo: () => {
        const sorted = [...snapshot].sort((a, b) => a.index - b.index);
        for (const item of sorted) {
          document.value.objects.splice(item.index, 0, structuredClone(item.obj));
        }
        selectedIds.value = snapshot.map((s) => s.obj.id);
      },
    });
    markDirty();
  }

  function duplicateSelected() {
    const targets = selectedObjects.value;
    if (targets.length === 0) return;
    const clones = targets.map((o) => {
      const cloned = translateObject(structuredClone(o), 20, 20);
      cloned.id = createId('obj');
      cloned.name = `${o.name} Copy`;
      return cloned;
    });
    const cloneIds = new Set(clones.map((c) => c.id));
    const prevSel = [...selectedIds.value];

    history.execute({
      label: 'Duplicate objects',
      redo: () => {
        document.value.objects.push(...clones.map((c) => structuredClone(c)));
        selectedIds.value = clones.map((c) => c.id);
      },
      undo: () => {
        document.value.objects = document.value.objects.filter((o) => !cloneIds.has(o.id));
        selectedIds.value = prevSel;
      },
    });
    markDirty();
  }

  function replaceObjectsWithHistory(label, beforeList, afterList) {
    const afterMap = new Map(afterList.map((o) => [o.id, structuredClone(o)]));
    const beforeMap = new Map(beforeList.map((o) => [o.id, structuredClone(o)]));
    history.execute({
      label,
      redo: () => {
        document.value.objects = document.value.objects.map((o) =>
          afterMap.has(o.id) ? structuredClone(afterMap.get(o.id)) : o
        );
      },
      undo: () => {
        document.value.objects = document.value.objects.map((o) =>
          beforeMap.has(o.id) ? structuredClone(beforeMap.get(o.id)) : o
        );
      },
    });
    markDirty();
  }

  function commitObjectTransform(label, beforeSnapshots) {
    const afterSnapshots = beforeSnapshots.map((b) => {
      const cur = document.value.objects.find((o) => o.id === b.id);
      return structuredClone(cur || b);
    });
    const beforeMap = new Map(beforeSnapshots.map((o) => [o.id, structuredClone(o)]));
    const afterMap = new Map(afterSnapshots.map((o) => [o.id, structuredClone(o)]));

    history.pushApplied({
      label,
      redo: () => {
        document.value.objects = document.value.objects.map((o) =>
          afterMap.has(o.id) ? structuredClone(afterMap.get(o.id)) : o
        );
      },
      undo: () => {
        document.value.objects = document.value.objects.map((o) =>
          beforeMap.has(o.id) ? structuredClone(beforeMap.get(o.id)) : o
        );
      },
    });
    markDirty();
  }

  function updateSelectedProperties(patch) {
    const targets = selectedObjects.value.filter(isObjectEditable);
    if (!targets.length) return;
    const before = targets.map((o) => structuredClone(o));
    const after = targets.map((o) => {
      let updated = { ...o };
      if (patch.x !== undefined || patch.y !== undefined || patch.width !== undefined || patch.height !== undefined) {
        const b = getObjectBounds(o);
        updated = resizeObjectToBounds(updated, {
          x: patch.x !== undefined ? Number(patch.x) : b.x,
          y: patch.y !== undefined ? Number(patch.y) : b.y,
          width: patch.width !== undefined ? Number(patch.width) : b.width,
          height: patch.height !== undefined ? Number(patch.height) : b.height,
        });
      }
      for (const k of ['name', 'fill', 'stroke', 'strokeWidth', 'rotation', 'closed', 'visible', 'locked', 'layerId']) {
        if (patch[k] !== undefined) updated[k] = patch[k];
      }
      return updated;
    });
    replaceObjectsWithHistory('Update properties', before, after);
  }

  function toggleObjectLock(id) {
    const obj = document.value.objects.find((o) => o.id === id);
    if (!obj) return;
    const before = [structuredClone(obj)];
    const after = [{ ...structuredClone(obj), locked: !obj.locked }];
    replaceObjectsWithHistory('Toggle lock', before, after);
  }

  function alignSelected(mode) {
    const targets = selectedObjects.value.filter(isObjectEditable);
    const deltas = computeAlignmentDeltas(targets, mode);
    if (deltas.size === 0) return;
    const before = targets.map((o) => structuredClone(o));
    const after = targets.map((o) => {
      const d = deltas.get(o.id);
      return d ? translateObject(o, d.dx, d.dy) : o;
    });
    replaceObjectsWithHistory(`Align ${mode}`, before, after);
  }

  function distributeSelected(axis) {
    const targets = selectedObjects.value.filter(isObjectEditable);
    const deltas = computeDistributionDeltas(targets, axis);
    if (deltas.size === 0) return;
    const before = targets.map((o) => structuredClone(o));
    const after = targets.map((o) => {
      const d = deltas.get(o.id);
      return d ? translateObject(o, d.dx, d.dy) : o;
    });
    replaceObjectsWithHistory(`Distribute ${axis}`, before, after);
  }

  function groupSelected() {
    const targets = selectedObjects.value.filter(isObjectEditable);
    if (targets.length < 2) return;
    const gid = createId('grp');
    const before = targets.map((o) => structuredClone(o));
    const after = targets.map((o) => ({ ...structuredClone(o), groupId: gid }));
    replaceObjectsWithHistory('Group objects', before, after);
  }

  function ungroupSelected() {
    const targets = selectedObjects.value.filter((o) => o.groupId && isObjectEditable(o));
    if (!targets.length) return;
    const before = targets.map((o) => structuredClone(o));
    const after = targets.map((o) => ({ ...structuredClone(o), groupId: null }));
    replaceObjectsWithHistory('Ungroup objects', before, after);
  }

  function selectObjectWithGroup(id, additive = false) {
    const obj = document.value.objects.find((o) => o.id === id);
    if (!obj) return;
    const groupIds = obj.groupId
      ? document.value.objects.filter((o) => o.groupId === obj.groupId).map((o) => o.id)
      : [id];

    if (additive) {
      const next = new Set(selectedIds.value);
      for (const gid of groupIds) {
        if (next.has(gid)) next.delete(gid);
        else next.add(gid);
      }
      selectedIds.value = [...next];
    } else {
      selectedIds.value = groupIds;
    }
  }

  // --- Layer operations ---
  function addLayer(name) {
    const layer = createLayer(name || `Layer ${document.value.layers.length + 1}`);
    const prevActive = document.value.activeLayerId;
    history.execute({
      label: 'Add layer',
      redo: () => {
        document.value.layers.push(layer);
        document.value.activeLayerId = layer.id;
      },
      undo: () => {
        document.value.layers = document.value.layers.filter((l) => l.id !== layer.id);
        document.value.activeLayerId = prevActive;
      },
    });
    markDirty();
  }

  function renameLayer(layerId, name) {
    const layer = document.value.layers.find((l) => l.id === layerId);
    if (!layer || !name.trim()) return;
    const prev = layer.name;
    const next = name.trim();
    history.execute({
      label: 'Rename layer',
      redo: () => {
        layer.name = next;
      },
      undo: () => {
        layer.name = prev;
      },
    });
    markDirty();
  }

  function deleteLayer(layerId) {
    if (document.value.layers.length <= 1) return false;
    const idx = document.value.layers.findIndex((l) => l.id === layerId);
    if (idx === -1) return false;
    const removedLayer = structuredClone(document.value.layers[idx]);
    const removedObjects = document.value.objects
      .filter((o) => o.layerId === layerId)
      .map((o) => structuredClone(o));

    history.execute({
      label: 'Delete layer',
      redo: () => {
        document.value.layers = document.value.layers.filter((l) => l.id !== layerId);
        document.value.objects = document.value.objects.filter((o) => o.layerId !== layerId);
        if (document.value.activeLayerId === layerId) {
          document.value.activeLayerId = document.value.layers[0].id;
        }
        selectedIds.value = [];
      },
      undo: () => {
        document.value.layers.splice(idx, 0, structuredClone(removedLayer));
        document.value.objects.push(...removedObjects.map((o) => structuredClone(o)));
        document.value.activeLayerId = removedLayer.id;
      },
    });
    markDirty();
    return true;
  }

  function moveLayer(layerId, direction) {
    const idx = document.value.layers.findIndex((l) => l.id === layerId);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || targetIdx < 0 || targetIdx >= document.value.layers.length) return;
    const swap = (a, b) => {
      const arr = [...document.value.layers];
      [arr[a], arr[b]] = [arr[b], arr[a]];
      document.value.layers = arr;
    };
    history.execute({
      label: 'Reorder layer',
      redo: () => swap(idx, targetIdx),
      undo: () => swap(targetIdx, idx),
    });
    markDirty();
  }

  function toggleLayerProp(layerId, prop) {
    const layer = document.value.layers.find((l) => l.id === layerId);
    if (!layer) return;
    const prev = layer[prop];
    history.execute({
      label: `Toggle layer ${prop}`,
      redo: () => {
        layer[prop] = !prev;
      },
      undo: () => {
        layer[prop] = prev;
      },
    });
    markDirty();
  }

  function importSvgContent(svgText, scaleToMm = 1) {
    if (!activeLayer.value || activeLayer.value.locked) return 0;
    const objs = importSvgToObjects(svgText, {
      layerId: activeLayer.value.id,
      scaleToMm,
    });
    if (!objs.length) return 0;
    const ids = new Set(objs.map((o) => o.id));
    history.execute({
      label: 'Import SVG',
      redo: () => {
        document.value.objects.push(...objs.map((o) => structuredClone(o)));
        selectedIds.value = objs.map((o) => o.id);
      },
      undo: () => {
        document.value.objects = document.value.objects.filter((o) => !ids.has(o.id));
        selectedIds.value = [];
      },
    });
    markDirty();
    return objs.length;
  }

  function getExportSvg() {
    return exportDocumentToSvg(document.value);
  }

  function undo() {
    if (history.undo()) {
      isDirty.value = true;
      historyVersion.value++;
    }
  }

  function redo() {
    if (history.redo()) {
      isDirty.value = true;
      historyVersion.value++;
    }
  }

  function zoomIn() {
    viewport.value = zoomAroundPoint(viewport.value, viewport.value.zoom * 1.25, {
      x: canvasSize.value.width / 2,
      y: canvasSize.value.height / 2,
    });
  }

  function zoomOut() {
    viewport.value = zoomAroundPoint(viewport.value, viewport.value.zoom / 1.25, {
      x: canvasSize.value.width / 2,
      y: canvasSize.value.height / 2,
    });
  }

  function zoomToFit() {
    viewport.value = zoomToBounds(
      { x: 0, y: 0, width: document.value.widthMm, height: document.value.heightMm },
      canvasSize.value
    );
  }

  function zoomToSelection() {
    if (!selectionBounds.value) return;
    viewport.value = zoomToBounds(selectionBounds.value, canvasSize.value);
  }

  return {
    projectId,
    projectName,
    isDirty,
    lastSavedAt,
    autosaveEnabled,
    document,
    viewport,
    canvasSize,
    activeTool,
    selectedIds,
    selectedObjects,
    selectionBounds,
    activeLayer,
    cursorDocPos,
    gridEnabled,
    gridSpacingMm,
    snapToGrid,
    snapToObject,
    rulersEnabled,
    canUndo,
    canRedo,
    snapPoint,
    isObjectEditable,
    newDesign,
    openProject,
    saveProject,
    createProjectFromPattern,
    addObject,
    deleteSelected,
    duplicateSelected,
    commitObjectTransform,
    updateSelectedProperties,
    toggleObjectLock,
    alignSelected,
    distributeSelected,
    groupSelected,
    ungroupSelected,
    selectObjectWithGroup,
    addLayer,
    renameLayer,
    deleteLayer,
    moveLayer,
    toggleLayerProp,
    importSvgContent,
    getExportSvg,
    undo,
    redo,
    zoomIn,
    zoomOut,
    zoomToFit,
    zoomToSelection,
  };
});
