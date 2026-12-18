/**
 * @fileoverview Pinia store for the Phase 7 Professional Material Nesting Engine.
 */
import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { createHistoryManager } from '../core/vector/history.js';
import {
  createMaterialConfig,
  fromInventoryMaterial,
  resolveAllowedAngles,
} from '../core/nesting/material-settings.js';
import { extractPartsFromCuttingJob } from '../core/nesting/part-normalization.js';
import { getTransformedPartGeometry } from '../core/nesting/collision-detection.js';
import { optimizeNesting } from '../core/nesting/nesting-optimizer.js';
import { calculateMaterialMetrics } from '../core/nesting/material-calculations.js';
import { validateNestingLayout } from '../core/nesting/nesting-validation.js';
import { createNestingJobDocument } from '../core/nesting/nesting-document.js';
import {
  exportNestingJobToJson,
  exportNestingJobToSvg,
} from '../core/nesting/nesting-export.js';

export const useNestingStore = defineStore('nesting', () => {
  const jobName = ref('Untitled Nesting Job');
  const activeSavedJobId = ref(null);
  const activeSavedJobRow = ref(null);

  const material = ref(createMaterialConfig());
  const inventoryMaterials = ref([]);
  const availableCuttingJobs = ref([]);
  const savedJobs = ref([]);

  const parts = ref([]);
  const placed = ref([]);
  const unplaced = ref([]);
  const strategy = ref('auto-best');
  const strategyUsed = ref('auto-best');
  const selectedInstanceId = ref(null);

  const isOptimizing = ref(false);
  const progressPct = ref(0);
  const cancelRequested = ref(false);

  const history = createHistoryManager({ maxEntries: 80 });
  const historyVer = ref(0);

  const canUndo = computed(() => {
    void historyVer.value;
    return history.canUndo;
  });
  const canRedo = computed(() => {
    void historyVer.value;
    return history.canRedo;
  });

  const calculations = computed(() => calculateMaterialMetrics(placed.value, material.value));

  const validation = computed(() =>
    validateNestingLayout({
      placed: placed.value,
      unplaced: unplaced.value,
      material: material.value,
    })
  );

  const selectedPlacement = computed(
    () => placed.value.find((p) => p.instanceId === selectedInstanceId.value) || null
  );

  function snapshotPlacementState() {
    return JSON.stringify(
      placed.value.map((p) => ({
        instanceId: p.instanceId,
        partId: p.partId,
        x: p.x,
        y: p.y,
        angleDeg: p.angleDeg,
        mirrorX: Boolean(p.mirrorX),
        locked: Boolean(p.locked),
      }))
    );
  }

  function pushHistory() {
    history.push(snapshotPlacementState());
    historyVer.value++;
  }

  function restorePlacementSnapshot(raw) {
    const arr = JSON.parse(raw);
    const partMap = new Map(parts.value.map((p) => [p.partId, p]));
    const nextPlaced = [];
    for (const item of arr) {
      const part = partMap.get(item.partId);
      if (!part) continue;
      const geom = getTransformedPartGeometry(part, item);
      nextPlaced.push({ ...item, part, geom });
    }
    placed.value = nextPlaced;
    recomputeUnplacedFromParts();
  }

  function undo() {
    const snap = history.undo();
    if (!snap) return;
    restorePlacementSnapshot(snap);
    historyVer.value++;
  }

  function redo() {
    const snap = history.redo();
    if (!snap) return;
    restorePlacementSnapshot(snap);
    historyVer.value++;
  }

  function recomputeUnplacedFromParts() {
    const placedIds = new Set(placed.value.map((p) => p.instanceId));
    const nextUnplaced = [];
    for (const part of parts.value) {
      const qty = Math.max(0, Math.floor(Number(part.quantity) || 0));
      for (let q = 1; q <= qty; q++) {
        const instanceId = `${part.partId}__#${q}`;
        if (!placedIds.has(instanceId)) {
          nextUnplaced.push({
            instanceId,
            partId: part.partId,
            name: part.name,
            reason: part.invalid ? part.invalidReason : 'Not yet placed on material.',
          });
        }
      }
    }
    unplaced.value = nextUnplaced;
  }

  function newNestingSession() {
    jobName.value = 'Untitled Nesting Job';
    activeSavedJobId.value = null;
    activeSavedJobRow.value = null;
    parts.value = [];
    placed.value = [];
    unplaced.value = [];
    selectedInstanceId.value = null;
    history.clear();
    history.push(snapshotPlacementState());
    historyVer.value++;
  }

  function addCuttingJob(cuttingJob, opts = {}) {
    const extracted = extractPartsFromCuttingJob(cuttingJob, opts);
    const existingIds = new Set(parts.value.map((p) => p.partId));
    const suffix = Date.now().toString(36).slice(-4);
    for (const p of extracted) {
      const uniquePart = existingIds.has(p.partId)
        ? { ...p, partId: `${p.partId}_${suffix}` }
        : p;
      existingIds.add(uniquePart.partId);
      parts.value.push(uniquePart);
    }
    recomputeUnplacedFromParts();
  }

  function setPartQuantity(partId, quantity) {
    const p = parts.value.find((x) => x.partId === partId);
    if (!p) return;
    p.quantity = Math.max(0, Math.min(500, Math.floor(Number(quantity) || 0)));
    // Remove excess placed instances if quantity decreased
    const allowedIds = new Set();
    for (let q = 1; q <= p.quantity; q++) allowedIds.add(`${p.partId}__#${q}`);
    placed.value = placed.value.filter((pl) => pl.partId !== partId || allowedIds.has(pl.instanceId));
    recomputeUnplacedFromParts();
  }

  function duplicatePart(partId) {
    const p = parts.value.find((x) => x.partId === partId);
    if (!p) return;
    setPartQuantity(partId, (Number(p.quantity) || 1) + 1);
  }

  function removePart(partId) {
    parts.value = parts.value.filter((x) => x.partId !== partId);
    placed.value = placed.value.filter((pl) => pl.partId !== partId);
    if (selectedPlacement.value?.partId === partId) selectedInstanceId.value = null;
    recomputeUnplacedFromParts();
  }

  function updateMaterialPolicy(patch) {
    const merged = { ...material.value, ...patch };
    merged.allowedAngles = resolveAllowedAngles(merged.rotationPolicy, merged.customAngles);
    material.value = createMaterialConfig(merged);
  }

  function selectInventoryMaterial(row) {
    material.value = fromInventoryMaterial(row, {
      edgeMarginMm: material.value.edgeMarginMm,
      partSpacingMm: material.value.partSpacingMm,
      rotationPolicy: material.value.rotationPolicy,
      customAngles: material.value.customAngles,
      pricePerSqM: material.value.pricePerSqM,
    });
  }

  function runOptimization() {
    isOptimizing.value = true;
    progressPct.value = 0;
    cancelRequested.value = false;

    try {
      const lockedPlacements = placed.value.filter((p) => p.locked);
      const res = optimizeNesting({
        parts: parts.value,
        material: material.value,
        strategy: strategy.value,
        lockedPlacements,
        onProgress: (pct) => {
          progressPct.value = pct;
        },
        isCancelled: () => cancelRequested.value,
      });

      placed.value = res.placed;
      unplaced.value = res.unplaced;
      strategyUsed.value = res.strategyUsed;
      pushHistory();
      return res;
    } finally {
      isOptimizing.value = false;
      progressPct.value = 100;
    }
  }

  function cancelOptimization() {
    cancelRequested.value = true;
  }

  function movePlacement(instanceId, x, y, recordHistory = true) {
    const idx = placed.value.findIndex((p) => p.instanceId === instanceId);
    if (idx === -1) return;
    const item = placed.value[idx];
    const nextX = Number(Number(x).toFixed(2));
    const nextY = Number(Number(y).toFixed(2));
    const geom = getTransformedPartGeometry(item.part, {
      x: nextX,
      y: nextY,
      angleDeg: item.angleDeg,
      mirrorX: item.mirrorX,
    });
    placed.value[idx] = { ...item, x: nextX, y: nextY, geom };
    if (recordHistory) pushHistory();
  }

  function rotatePlacement(instanceId, angleDeg) {
    const idx = placed.value.findIndex((p) => p.instanceId === instanceId);
    if (idx === -1) return;
    const item = placed.value[idx];
    const norm = ((Number(angleDeg) || 0) % 360 + 360) % 360;
    const geom = getTransformedPartGeometry(item.part, {
      x: item.x,
      y: item.y,
      angleDeg: norm,
      mirrorX: item.mirrorX,
    });
    placed.value[idx] = { ...item, angleDeg: norm, geom };
    pushHistory();
  }

  function toggleLockPlacement(instanceId) {
    const idx = placed.value.findIndex((p) => p.instanceId === instanceId);
    if (idx === -1) return;
    placed.value[idx] = { ...placed.value[idx], locked: !placed.value[idx].locked };
    pushHistory();
  }

  function removePlacementFromLayout(instanceId) {
    placed.value = placed.value.filter((p) => p.instanceId !== instanceId);
    if (selectedInstanceId.value === instanceId) selectedInstanceId.value = null;
    recomputeUnplacedFromParts();
    pushHistory();
  }

  function restoreUnplacedPart(instanceId) {
    const up = unplaced.value.find((u) => u.instanceId === instanceId);
    if (!up) return;
    const part = parts.value.find((p) => p.partId === up.partId);
    if (!part || part.invalid) return;
    const margin = Number(material.value.edgeMarginMm) || 0;
    const x = Number((calculations.value.usedLengthMm || margin).toFixed(2));
    const y = margin;
    const geom = getTransformedPartGeometry(part, { x, y, angleDeg: 0 });
    placed.value.push({
      instanceId,
      partId: part.partId,
      part,
      x,
      y,
      angleDeg: 0,
      mirrorX: false,
      locked: false,
      geom,
    });
    recomputeUnplacedFromParts();
    pushHistory();
  }

  function buildNestingDocument() {
    return createNestingJobDocument({
      nestingJobId: activeSavedJobRow.value?.id ? `nest_db_${activeSavedJobRow.value.id}` : undefined,
      name: jobName.value,
      material: material.value,
      strategy: strategy.value,
      strategyUsed: strategyUsed.value,
      parts: parts.value,
      placed: placed.value,
      unplaced: unplaced.value,
      calculations: calculations.value,
      validation: validation.value,
    });
  }

  async function loadReferenceData() {
    if (!window.nextCut) return;
    const [mats, cJobs, nJobs] = await Promise.all([
      window.nextCut.materials.list({}),
      window.nextCut.cutting.listJobs(),
      window.nextCut.nesting.listJobs(),
    ]);
    inventoryMaterials.value = mats;
    availableCuttingJobs.value = cJobs;
    savedJobs.value = nJobs;
  }

  async function loadCuttingJobById(id) {
    if (!window.nextCut?.cutting) return null;
    const row = await window.nextCut.cutting.getJob(id);
    if (!row) return null;
    const parsed = JSON.parse(row.job_json);
    addCuttingJob(parsed, { jobRefId: `cut_${row.id}` });
    return row;
  }

  async function saveCurrentJob(customName = '') {
    if (!window.nextCut?.nesting) return null;
    if (customName.trim()) jobName.value = customName.trim();
    const doc = buildNestingDocument();
    const payload = {
      name: jobName.value,
      format_version: doc.formatVersion,
      material_id: material.value.materialId ?? null,
      used_length_mm: calculations.value.usedLengthMm,
      utilization_percent: calculations.value.utilizationPercent,
      placed_count: placed.value.length,
      unplaced_count: unplaced.value.length,
      job_json: exportNestingJobToJson(doc),
    };

    let saved;
    if (activeSavedJobId.value) {
      saved = await window.nextCut.nesting.updateJob({ id: activeSavedJobId.value, ...payload });
    } else {
      saved = await window.nextCut.nesting.saveJob(payload);
    }
    activeSavedJobId.value = saved.id;
    activeSavedJobRow.value = saved;
    savedJobs.value = await window.nextCut.nesting.listJobs();
    return saved;
  }

  async function openSavedJob(id) {
    if (!window.nextCut?.nesting) return null;
    const row = await window.nextCut.nesting.getJob(id);
    if (!row) return null;
    const doc = JSON.parse(row.job_json);
    activeSavedJobId.value = row.id;
    activeSavedJobRow.value = row;
    jobName.value = row.name;
    material.value = createMaterialConfig(doc.material || {});
    strategy.value = doc.strategy || 'auto-best';
    strategyUsed.value = doc.strategyUsed || strategy.value;
    parts.value = doc.parts || [];

    const partMap = new Map(parts.value.map((p) => [p.partId, p]));
    placed.value = (doc.placements || [])
      .map((pl) => {
        const part = partMap.get(pl.partId);
        if (!part) return null;
        const geom = getTransformedPartGeometry(part, pl);
        return { ...pl, part, geom };
      })
      .filter(Boolean);
    unplaced.value = doc.unplaced || [];
    selectedInstanceId.value = null;
    history.clear();
    history.push(snapshotPlacementState());
    historyVer.value++;
    return row;
  }

  async function duplicateSavedJob(id) {
    if (!window.nextCut?.nesting) return null;
    const copy = await window.nextCut.nesting.duplicateJob({ id });
    savedJobs.value = await window.nextCut.nesting.listJobs();
    return copy;
  }

  async function renameSavedJob(id, newName) {
    if (!window.nextCut?.nesting) return null;
    const existing = await window.nextCut.nesting.getJob(id);
    if (!existing) return null;
    const updated = await window.nextCut.nesting.updateJob({
      id,
      name: newName,
      format_version: existing.format_version,
      material_id: existing.material_id,
      used_length_mm: existing.used_length_mm,
      utilization_percent: existing.utilization_percent,
      placed_count: existing.placed_count,
      unplaced_count: existing.unplaced_count,
      job_json: existing.job_json,
    });
    if (activeSavedJobId.value === id) {
      jobName.value = updated.name;
      activeSavedJobRow.value = updated;
    }
    savedJobs.value = await window.nextCut.nesting.listJobs();
    return updated;
  }

  async function deleteSavedJob(id) {
    if (!window.nextCut?.nesting) return false;
    const ok = await window.nextCut.nesting.deleteJob(id);
    if (ok) {
      if (activeSavedJobId.value === id) {
        activeSavedJobId.value = null;
        activeSavedJobRow.value = null;
      }
      savedJobs.value = await window.nextCut.nesting.listJobs();
    }
    return ok;
  }

  async function finalizeAndConsumeMaterial() {
    if (!window.nextCut?.nesting) return null;
    if (!activeSavedJobId.value) {
      await saveCurrentJob();
    }
    const res = await window.nextCut.nesting.consumeMaterial({
      nestingJobId: activeSavedJobId.value,
      materialId: material.value.materialId,
      lengthMm: calculations.value.usedLengthMm,
    });
    activeSavedJobRow.value = res.nestingJob;
    await loadReferenceData();
    return res;
  }

  async function exportJson() {
    if (!window.nextCut?.nesting) return null;
    const doc = buildNestingDocument();
    return window.nextCut.nesting.exportJson({
      jobJson: exportNestingJobToJson(doc),
      defaultName: `${jobName.value || 'nesting-job'}.json`,
    });
  }

  async function exportSvg() {
    if (!window.nextCut?.nesting) return null;
    const doc = buildNestingDocument();
    return window.nextCut.nesting.exportSvg({
      svgContent: exportNestingJobToSvg(doc),
      defaultName: `${jobName.value || 'nesting-layout'}.svg`,
    });
  }

  return {
    jobName,
    activeSavedJobId,
    activeSavedJobRow,
    material,
    inventoryMaterials,
    availableCuttingJobs,
    savedJobs,
    parts,
    placed,
    unplaced,
    strategy,
    strategyUsed,
    selectedInstanceId,
    selectedPlacement,
    isOptimizing,
    progressPct,
    canUndo,
    canRedo,
    calculations,
    validation,
    undo,
    redo,
    newNestingSession,
    addCuttingJob,
    setPartQuantity,
    duplicatePart,
    removePart,
    updateMaterialPolicy,
    selectInventoryMaterial,
    runOptimization,
    cancelOptimization,
    movePlacement,
    rotatePlacement,
    toggleLockPlacement,
    removePlacementFromLayout,
    restoreUnplacedPart,
    loadReferenceData,
    loadCuttingJobById,
    saveCurrentJob,
    openSavedJob,
    duplicateSavedJob,
    renameSavedJob,
    deleteSavedJob,
    finalizeAndConsumeMaterial,
    exportJson,
    exportSvg,
  };
});
