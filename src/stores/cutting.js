/**
 * @fileoverview Pinia store for the Phase 6 Cutting Preparation Engine workspace.
 */
import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { migrateDocument } from '../core/vector/document.js';
import {
  createDefaultCuttingParameters,
  generateCuttingJob,
} from '../core/cutting/toolpath-generator.js';
import { exportCuttingJobToSvg } from '../core/cutting/job-document.js';

export const useCuttingStore = defineStore('cutting', () => {
  const sourceProjectId = ref(null);
  const sourceProjectName = ref('Untitled Design');
  const sourceDocument = ref(null);
  const parameters = ref(createDefaultCuttingParameters());
  const preparedJob = ref(null);
  const isGenerating = ref(false);

  const savedJobs = ref([]);
  const activeSavedJob = ref(null);

  const hasSource = computed(() => Boolean(sourceDocument.value));

  function regenerate() {
    if (!sourceDocument.value) {
      preparedJob.value = null;
      return null;
    }
    isGenerating.value = true;
    try {
      const job = generateCuttingJob({
        projectId: sourceProjectId.value,
        projectName: sourceProjectName.value,
        document: sourceDocument.value,
        parameters: parameters.value,
      });
      preparedJob.value = job;
      return job;
    } finally {
      isGenerating.value = false;
    }
  }

  function loadFromDocument({ projectId = null, projectName = 'Untitled Design', document }) {
    sourceProjectId.value = projectId;
    sourceProjectName.value = projectName || 'Untitled Design';
    sourceDocument.value = JSON.parse(JSON.stringify(migrateDocument(document)));
    activeSavedJob.value = null;
    parameters.value = {
      ...createDefaultCuttingParameters(),
      excludeDuplicateIds: [],
      reversedObjectIds: [],
    };
    return regenerate();
  }

  async function loadFromProject(projectId) {
    if (!window.nextCut?.projects) return null;
    const proj = await window.nextCut.projects.get(projectId);
    if (!proj) return null;
    return loadFromDocument({
      projectId: proj.id,
      projectName: proj.name,
      document: proj.document_json,
    });
  }

  function toggleDuplicateExclusion(objectId) {
    const cur = new Set(parameters.value.excludeDuplicateIds || []);
    if (cur.has(objectId)) cur.delete(objectId);
    else cur.add(objectId);
    parameters.value.excludeDuplicateIds = Array.from(cur);
    return regenerate();
  }

  function excludeAllDetectedDuplicates() {
    const dups = preparedJob.value?.duplicates?.duplicateIds || [];
    const cur = new Set(parameters.value.excludeDuplicateIds || []);
    for (const id of dups) cur.add(id);
    parameters.value.excludeDuplicateIds = Array.from(cur);
    return regenerate();
  }

  function toggleReversePath(objectId) {
    const cur = new Set(parameters.value.reversedObjectIds || []);
    if (cur.has(objectId)) cur.delete(objectId);
    else cur.add(objectId);
    parameters.value.reversedObjectIds = Array.from(cur);
    return regenerate();
  }

  function resetParameters() {
    parameters.value = createDefaultCuttingParameters();
    return regenerate();
  }

  async function loadSavedJobs(projectId = null) {
    if (!window.nextCut?.cutting) return [];
    savedJobs.value = await window.nextCut.cutting.listJobs(projectId);
    return savedJobs.value;
  }

  async function saveCurrentJob(customName = '') {
    if (!preparedJob.value || !window.nextCut?.cutting) return null;
    const job = preparedJob.value;
    const name =
      customName.trim() || `${sourceProjectName.value} — Cut Job`;
    const payload = {
      project_id: sourceProjectId.value,
      name,
      format_version: job.formatVersion,
      parameters_json: JSON.stringify(parameters.value),
      job_json: JSON.stringify(job),
      total_cut_length_mm: job.metrics?.totalCutLengthMm ?? 0,
      total_travel_mm: job.metrics?.totalTravelMm ?? 0,
      estimated_time_sec: job.metrics?.estimatedTimeSec ?? null,
      warning_count: job.validation?.warnings?.length ?? 0,
      error_count: job.validation?.errors?.length ?? 0,
    };
    const saved = await window.nextCut.cutting.saveJob(payload);
    await loadSavedJobs();
    activeSavedJob.value = saved;
    return saved;
  }

  async function openSavedJob(id) {
    if (!window.nextCut?.cutting) return null;
    const row = await window.nextCut.cutting.getJob(id);
    if (!row) return null;
    activeSavedJob.value = row;
    sourceProjectId.value = row.project_id ?? null;
    try {
      const parsedParams = JSON.parse(row.parameters_json);
      parameters.value = { ...createDefaultCuttingParameters(), ...parsedParams };
    } catch {
      parameters.value = createDefaultCuttingParameters();
    }
    try {
      const parsedJob = JSON.parse(row.job_json);
      sourceProjectName.value = parsedJob.sourceProjectName || row.name;
      preparedJob.value = parsedJob;
      // Reconstruct a minimal sourceDocument from originalPaths if project isn't loaded
      if (!sourceDocument.value && Array.isArray(parsedJob.originalPaths)) {
        sourceDocument.value = {
          schemaVersion: parsedJob.sourceDocumentVersion || 1,
          widthMm: parsedJob.dimensionsMm?.width || 1524,
          heightMm: parsedJob.dimensionsMm?.height || 1000,
          layers: [{ id: 'layer_1', name: 'Layer 1', visible: true, locked: false }],
          objects: parsedJob.originalPaths.map((p) => ({
            id: p.sourceObjectId,
            name: p.name,
            layerId: 'layer_1',
            type: 'polyline',
            closed: p.closed,
            points: p.points,
            visible: true,
          })),
        };
      }
    } catch {
      preparedJob.value = null;
    }
    return row;
  }

  async function deleteSavedJob(id) {
    if (!window.nextCut?.cutting) return false;
    const ok = await window.nextCut.cutting.deleteJob(id);
    if (ok) {
      if (activeSavedJob.value?.id === id) activeSavedJob.value = null;
      await loadSavedJobs();
    }
    return ok;
  }

  async function exportJobJson() {
    if (!preparedJob.value || !window.nextCut?.cutting) return null;
    return window.nextCut.cutting.exportJson({
      jobJson: JSON.stringify(preparedJob.value, null, 2),
      defaultName: `${sourceProjectName.value || 'cutting-job'}.json`,
    });
  }

  async function exportJobSvg() {
    if (!preparedJob.value || !window.nextCut?.cutting) return null;
    const svgContent = exportCuttingJobToSvg(preparedJob.value);
    return window.nextCut.cutting.exportSvg({
      svgContent,
      defaultName: `${sourceProjectName.value || 'cutting-paths'}.svg`,
    });
  }

  return {
    sourceProjectId,
    sourceProjectName,
    sourceDocument,
    parameters,
    preparedJob,
    isGenerating,
    savedJobs,
    activeSavedJob,
    hasSource,
    regenerate,
    loadFromDocument,
    loadFromProject,
    toggleDuplicateExclusion,
    excludeAllDetectedDuplicates,
    toggleReversePath,
    resetParameters,
    loadSavedJobs,
    saveCurrentJob,
    openSavedJob,
    deleteSavedJob,
    exportJobJson,
    exportJobSvg,
  };
});
