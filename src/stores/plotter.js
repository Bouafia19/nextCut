/**
 * @fileoverview Pinia store for Phase 8 Plotter Integration & Simulation.
 */
import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { extractFinalCuttingPaths } from '../core/nesting/nesting-export.js';

export const usePlotterStore = defineStore('plotter', () => {
  const discoveredDevices = ref([]);
  const profiles = ref([]);
  const selectedProfileId = ref(null);
  const connectionStatus = ref({ connected: false, state: 'idle', isSimulated: false });

  const availableNestingJobs = ref([]);
  const activeNestingJob = ref(null);
  const activeNestingJobId = ref(null);
  const extractedPaths = ref([]);

  const generatedResult = ref(null);
  const plotterJobs = ref([]);
  const simulationLog = ref([]);
  const isSending = ref(false);

  const selectedProfile = computed(
    () => profiles.value.find((p) => p.id === selectedProfileId.value) || null
  );

  const selectedCapabilities = computed(() => {
    const p = selectedProfile.value;
    if (!p) return {};
    try {
      return typeof p.capabilities_json === 'string'
        ? JSON.parse(p.capabilities_json)
        : p.capabilities_json || {};
    } catch {
      return {};
    }
  });

  const selectedCalibration = computed(() => {
    const p = selectedProfile.value;
    if (!p) return {};
    try {
      return typeof p.calibration_json === 'string'
        ? JSON.parse(p.calibration_json)
        : p.calibration_json || {};
    } catch {
      return {};
    }
  });

  async function loadAll() {
    if (!window.nextCut?.plotter) return;
    const [profs, jobs, nJobs] = await Promise.all([
      window.nextCut.plotter.listProfiles(),
      window.nextCut.plotter.listJobs(),
      window.nextCut.nesting.listJobs(),
    ]);
    profiles.value = profs;
    plotterJobs.value = jobs;
    availableNestingJobs.value = nJobs;

    if (!selectedProfileId.value && profs.length > 0) {
      const def = profs.find((p) => p.is_default) || profs[0];
      selectedProfileId.value = def.id;
    }
    if (selectedProfileId.value) {
      await refreshStatus();
    }
  }

  async function discoverDevices() {
    if (!window.nextCut?.plotter) return [];
    discoveredDevices.value = await window.nextCut.plotter.discover();
    return discoveredDevices.value;
  }

  async function refreshStatus() {
    if (!window.nextCut?.plotter || !selectedProfileId.value) return null;
    try {
      connectionStatus.value = await window.nextCut.plotter.getStatus(selectedProfileId.value);
    } catch {
      connectionStatus.value = { connected: false, state: 'idle' };
    }
    return connectionStatus.value;
  }

  async function connect() {
    if (!window.nextCut?.plotter || !selectedProfileId.value) return null;
    const res = await window.nextCut.plotter.connect(selectedProfileId.value);
    await refreshStatus();
    return res;
  }

  async function disconnect() {
    if (!window.nextCut?.plotter || !selectedProfileId.value) return null;
    const res = await window.nextCut.plotter.disconnect(selectedProfileId.value);
    await refreshStatus();
    return res;
  }

  async function createProfile(payload) {
    if (!window.nextCut?.plotter) return null;
    const created = await window.nextCut.plotter.createProfile(payload);
    await loadAll();
    selectedProfileId.value = created.id;
    return created;
  }

  async function updateProfile(id, payload) {
    if (!window.nextCut?.plotter) return null;
    const updated = await window.nextCut.plotter.updateProfile({ id, ...payload });
    await loadAll();
    return updated;
  }

  async function deleteProfile(id) {
    if (!window.nextCut?.plotter) return false;
    const ok = await window.nextCut.plotter.deleteProfile(id);
    if (ok && selectedProfileId.value === id) selectedProfileId.value = null;
    await loadAll();
    return ok;
  }

  async function setDefaultProfile(id) {
    if (!window.nextCut?.plotter) return null;
    const updated = await window.nextCut.plotter.setDefaultProfile(id);
    await loadAll();
    return updated;
  }

  function loadNestingDocument(nestingDoc, dbId = null) {
    activeNestingJob.value = nestingDoc;
    activeNestingJobId.value = dbId;
    extractedPaths.value = extractFinalCuttingPaths(nestingDoc);
    generatedResult.value = null;
    simulationLog.value = [];
  }

  async function loadNestingJobById(id) {
    if (!window.nextCut?.nesting) return null;
    const row = await window.nextCut.nesting.getJob(id);
    if (!row) return null;
    const doc = JSON.parse(row.job_json);
    loadNestingDocument(doc, row.id);
    return row;
  }

  async function generateCommands(jobParams = {}) {
    if (!window.nextCut?.plotter || !selectedProfileId.value) return null;
    const res = await window.nextCut.plotter.generateCommands({
      profileId: selectedProfileId.value,
      paths: extractedPaths.value,
      jobParams,
    });
    generatedResult.value = res;
    return res;
  }

  async function runTestMove(widthMm = 100, heightMm = 100) {
    if (!window.nextCut?.plotter || !selectedProfileId.value) return null;
    const res = await window.nextCut.plotter.testMove({
      profileId: selectedProfileId.value,
      widthMm,
      heightMm,
    });
    if (res?.movementHistory) simulationLog.value = res.movementHistory;
    await refreshStatus();
    return res;
  }

  async function sendCurrentJob() {
    if (!window.nextCut?.plotter || !selectedProfileId.value || !generatedResult.value?.commandText) {
      return null;
    }
    isSending.value = true;
    try {
      const token = `exec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const res = await window.nextCut.plotter.sendJob({
        profileId: selectedProfileId.value,
        nestingJobId: activeNestingJobId.value,
        jobName: activeNestingJob.value?.name || 'Plotter Job',
        commandText: generatedResult.value.commandText,
        executionToken: token,
        estimatedLengthMm: generatedResult.value.stats?.cutDistanceMm || 0,
      });
      if (res?.result?.movementHistory) {
        simulationLog.value = res.result.movementHistory;
      }
      await loadAll();
      return res;
    } finally {
      isSending.value = false;
    }
  }

  async function pauseJob() {
    if (!window.nextCut?.plotter || !selectedProfileId.value) return null;
    return window.nextCut.plotter.pauseJob(selectedProfileId.value);
  }

  async function resumeJob() {
    if (!window.nextCut?.plotter || !selectedProfileId.value) return null;
    return window.nextCut.plotter.resumeJob(selectedProfileId.value);
  }

  async function cancelJob() {
    if (!window.nextCut?.plotter || !selectedProfileId.value) return null;
    return window.nextCut.plotter.cancelJob(selectedProfileId.value);
  }

  async function emergencyStop() {
    if (!window.nextCut?.plotter || !selectedProfileId.value) return null;
    return window.nextCut.plotter.emergencyStop(selectedProfileId.value);
  }

  async function exportProtocolFile() {
    if (!window.nextCut?.plotter || !generatedResult.value?.commandText) return null;
    return window.nextCut.plotter.exportProtocol({
      commandText: generatedResult.value.commandText,
      protocol: selectedProfile.value?.protocol || 'hpgl',
      defaultName: activeNestingJob.value?.name || 'cut-job',
    });
  }

  return {
    discoveredDevices,
    profiles,
    selectedProfileId,
    selectedProfile,
    selectedCapabilities,
    selectedCalibration,
    connectionStatus,
    availableNestingJobs,
    activeNestingJob,
    activeNestingJobId,
    extractedPaths,
    generatedResult,
    plotterJobs,
    simulationLog,
    isSending,
    loadAll,
    discoverDevices,
    refreshStatus,
    connect,
    disconnect,
    createProfile,
    updateProfile,
    deleteProfile,
    setDefaultProfile,
    loadNestingDocument,
    loadNestingJobById,
    generateCommands,
    runTestMove,
    sendCurrentJob,
    pauseJob,
    resumeJob,
    cancelJob,
    emergencyStop,
    exportProtocolFile,
  };
});
