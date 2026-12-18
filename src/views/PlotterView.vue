<template>
  <div class="d-flex flex-column" style="height: calc(100vh - 48px)">
    <!-- Top Toolbar -->
    <v-toolbar density="compact" border="b" flat class="px-2">
      <v-icon icon="mdi-printer-pos" color="secondary" class="me-2" />
      <span class="text-subtitle-2 font-weight-bold me-3">{{ t('plotter.title') }}</span>

      <div class="d-flex align-center ga-1 flex-wrap">
        <v-btn size="small" variant="tonal" color="secondary" prepend-icon="mdi-view-quilt-outline" @click="nestingDialog = true">
          {{ t('plotter.loadNestingJob') }}
        </v-btn>
        <v-btn size="small" variant="text" prepend-icon="mdi-radar" @click="handleDiscover">
          {{ t('plotter.discover') }}
        </v-btn>

        <v-divider vertical class="mx-1" />

        <v-btn
          v-if="!plotter.connectionStatus.connected"
          size="small"
          color="success"
          variant="tonal"
          prepend-icon="mdi-lan-connect"
          :disabled="!plotter.selectedProfile"
          @click="handleConnect"
        >
          {{ t('plotter.connect') }}
        </v-btn>
        <v-btn
          v-else
          size="small"
          color="warning"
          variant="tonal"
          prepend-icon="mdi-lan-disconnect"
          @click="handleDisconnect"
        >
          {{ t('plotter.disconnect') }}
        </v-btn>

        <v-divider vertical class="mx-1" />

        <v-btn
          size="small"
          variant="outlined"
          prepend-icon="mdi-code-braces"
          :disabled="plotter.extractedPaths.length === 0 || !plotter.selectedProfile"
          @click="handleGenerate"
        >
          {{ t('plotter.generateCommands') }}
        </v-btn>
        <v-btn
          size="small"
          variant="text"
          prepend-icon="mdi-download-outline"
          :disabled="!plotter.generatedResult?.commandText"
          @click="handleExport"
        >
          {{ t('plotter.exportProtocol') }}
        </v-btn>
        <v-btn
          size="small"
          color="primary"
          variant="flat"
          prepend-icon="mdi-play-circle-outline"
          :loading="plotter.isSending"
          :disabled="!canTransmit"
          @click="confirmSendDialog = true"
        >
          {{ t('plotter.sendJob') }}
        </v-btn>
      </div>

      <v-spacer />

      <v-chip
        size="x-small"
        :color="plotter.connectionStatus.connected ? 'success' : 'default'"
        variant="tonal"
        class="me-2"
      >
        {{ plotter.connectionStatus.connected ? t('plotter.connected') : t('plotter.disconnected') }}
      </v-chip>
      <v-chip
        v-if="plotter.selectedProfile"
        size="x-small"
        :color="verificationColor(plotter.selectedProfile.verification_status)"
        variant="tonal"
      >
        {{ verificationLabel(plotter.selectedProfile.verification_status) }}
      </v-chip>
    </v-toolbar>

    <!-- Main 3-Column Workspace -->
    <div class="d-flex flex-grow-1 overflow-hidden">
      <!-- Left Sidebar: Profiles & Capabilities -->
      <div class="border-e bg-surface d-flex flex-column" style="width: 290px; min-width: 260px">
        <div class="px-3 py-2 border-b d-flex align-center justify-space-between">
          <span class="text-subtitle-2 font-weight-bold">{{ t('plotter.profiles') }}</span>
          <v-btn icon="mdi-plus" size="x-small" variant="text" @click="openNewProfileDialog" />
        </div>

        <div class="flex-grow-1 overflow-y-auto pa-2">
          <v-card
            v-for="prof in plotter.profiles"
            :key="prof.id"
            :variant="prof.id === plotter.selectedProfileId ? 'tonal' : 'outlined'"
            :color="prof.id === plotter.selectedProfileId ? 'secondary' : undefined"
            density="compact"
            class="pa-2 mb-2 cursor-pointer"
            @click="selectProfile(prof.id)"
          >
            <div class="d-flex align-center justify-space-between">
              <span class="text-caption font-weight-bold text-truncate" style="max-width: 180px">
                {{ prof.name }}
              </span>
              <v-chip size="x-small" :color="verificationColor(prof.verification_status)" variant="flat">
                {{ prof.protocol.toUpperCase() }}
              </v-chip>
            </div>
            <div class="text-caption text-medium-emphasis">
              {{ prof.manufacturer }} {{ prof.model }} · {{ prof.connection_type.toUpperCase() }}
            </div>
            <div class="text-caption text-medium-emphasis">
              {{ t('plotter.maxWidth') }}: {{ prof.max_width_mm }} mm
            </div>
            <div class="d-flex align-center justify-end ga-1 mt-1">
              <v-btn
                v-if="!prof.is_default"
                size="x-small"
                variant="text"
                @click.stop="plotter.setDefaultProfile(prof.id)"
              >
                {{ t('plotter.setDefault') }}
              </v-btn>
              <v-chip v-else size="x-small" color="primary" variant="tonal">Default</v-chip>
              <v-btn
                v-if="prof.connection_type !== 'sim'"
                icon="mdi-delete-outline"
                size="x-small"
                variant="text"
                color="error"
                @click.stop="plotter.deleteProfile(prof.id)"
              />
            </div>
          </v-card>

          <v-divider class="my-2" />
          <div class="text-caption font-weight-bold mb-1">{{ t('plotter.discoveredDevices') }}</div>
          <div v-if="plotter.discoveredDevices.length === 0" class="text-caption text-medium-emphasis">
            {{ t('plotter.clickDiscover') }}
          </div>
          <div
            v-for="dev in plotter.discoveredDevices"
            :key="dev.id"
            class="text-caption pa-1 border rounded mb-1"
          >
            <div class="font-weight-medium">{{ dev.name }}</div>
            <div class="text-medium-emphasis">{{ dev.connectionType.toUpperCase() }} · {{ dev.verificationStatus }}</div>
          </div>
        </div>
      </div>

      <!-- Center: Machine-Oriented Preview (LTR) -->
      <div class="flex-grow-1 d-flex flex-column bg-background overflow-hidden">
        <v-alert
          :type="plotter.selectedProfile?.connection_type === 'sim' ? 'info' : 'warning'"
          variant="tonal"
          density="compact"
          class="ma-2 mb-0 text-caption"
        >
          {{
            plotter.selectedProfile?.connection_type === 'sim'
              ? t('plotter.simDisclaimer')
              : t('plotter.unverifiedHardwareWarning')
          }}
        </v-alert>

        <div
          v-if="plotter.extractedPaths.length === 0 && plotter.simulationLog.length === 0"
          class="flex-grow-1 d-flex flex-column align-center justify-center text-medium-emphasis pa-6 text-center"
        >
          <v-icon icon="mdi-printer-pos" size="52" class="mb-3 opacity-50" />
          <div class="text-h6 mb-1">{{ t('plotter.emptyTitle') }}</div>
          <div class="text-body-2 mb-4" style="max-width: 420px">{{ t('plotter.emptySubtitle') }}</div>
          <v-btn color="secondary" variant="tonal" @click="nestingDialog = true">
            {{ t('plotter.loadNestingJob') }}
          </v-btn>
        </div>

        <div v-else ref="previewBox" dir="ltr" class="flex-grow-1 overflow-hidden position-relative">
          <svg :width="boxSize.width" :height="boxSize.height" class="d-block">
            <g :transform="`translate(24, 24) scale(${previewScale})`">
              <!-- Machine Cutting Area -->
              <rect
                x="0"
                y="0"
                :width="previewWidthMm"
                :height="plotter.selectedProfile?.max_width_mm || 1524"
                fill="rgba(15, 23, 42, 0.7)"
                stroke="#475569"
                :stroke-width="1.5 / previewScale"
              />

              <!-- Pen-up travel moves -->
              <line
                v-for="(seg, i) in travelSegments"
                :key="`trv-${i}`"
                :x1="seg.x1"
                :y1="seg.y1"
                :x2="seg.x2"
                :y2="seg.y2"
                stroke="#FBBF24"
                :stroke-width="0.9 / previewScale"
                :stroke-dasharray="`${5 / previewScale} ${3 / previewScale}`"
              />

              <!-- Pen-down cutting paths -->
              <path
                v-for="p in plotter.extractedPaths"
                :key="p.id"
                :d="pointsToD(p.points, p.closed)"
                fill="none"
                stroke="#34D399"
                :stroke-width="1.6 / previewScale"
              />

              <!-- Simulated playback overlay -->
              <line
                v-for="(mv, idx) in plotter.simulationLog"
                :key="`sim-${idx}`"
                :x1="mv.from.x / 40"
                :y1="mv.from.y / 40"
                :x2="mv.to.x / 40"
                :y2="mv.to.y / 40"
                :stroke="mv.penDown ? '#38BDF8' : '#F59E0B'"
                :stroke-width="(mv.penDown ? 2 : 0.7) / previewScale"
                :stroke-dasharray="mv.penDown ? undefined : `${4 / previewScale} ${4 / previewScale}`"
              />
            </g>
          </svg>
        </div>
      </div>

      <!-- Right Sidebar: Commands, Calibration, Job History -->
      <div class="border-s bg-surface d-flex flex-column" style="width: 360px; min-width: 320px">
        <v-tabs v-model="rightTab" density="compact" color="secondary" grow>
          <v-tab value="job">{{ t('plotter.tabJob') }}</v-tab>
          <v-tab value="calibration">{{ t('plotter.tabCalibration') }}</v-tab>
          <v-tab value="history">{{ t('plotter.tabHistory') }}</v-tab>
        </v-tabs>
        <v-divider />

        <div class="flex-grow-1 overflow-y-auto pa-3">
          <!-- TAB 1: JOB & COMMANDS -->
          <div v-if="rightTab === 'job'">
            <div class="text-subtitle-2 mb-2">{{ t('plotter.machineControls') }}</div>
            <div class="d-flex ga-1 mb-3 flex-wrap">
              <v-btn
                size="x-small"
                variant="outlined"
                :disabled="!plotter.selectedCapabilities.supportsPause"
                @click="plotter.pauseJob()"
              >
                {{ t('plotter.pause') }}
              </v-btn>
              <v-btn
                size="x-small"
                variant="outlined"
                :disabled="!plotter.selectedCapabilities.supportsResume"
                @click="plotter.resumeJob()"
              >
                {{ t('plotter.resume') }}
              </v-btn>
              <v-btn
                size="x-small"
                variant="outlined"
                color="warning"
                :disabled="!plotter.selectedCapabilities.supportsCancel"
                @click="plotter.cancelJob()"
              >
                {{ t('plotter.cancel') }}
              </v-btn>
              <v-btn
                size="x-small"
                variant="flat"
                color="error"
                :disabled="!plotter.selectedCapabilities.supportsEmergencyStop"
                @click="plotter.emergencyStop()"
              >
                E-STOP
              </v-btn>
            </div>

            <div v-if="plotter.generatedResult?.errors?.length" class="mb-3">
              <v-alert
                v-for="(err, idx) in plotter.generatedResult.errors"
                :key="idx"
                type="error"
                variant="tonal"
                density="compact"
                class="text-caption mb-1"
              >
                {{ err }}
              </v-alert>
            </div>

            <v-card v-if="plotter.generatedResult?.stats" variant="outlined" density="compact" class="pa-2 mb-3 text-caption">
              <div class="d-flex justify-space-between">
                <span>{{ t('plotter.cutDistance') }}:</span>
                <strong>{{ plotter.generatedResult.stats.cutDistanceMm }} mm</strong>
              </div>
              <div class="d-flex justify-space-between">
                <span>{{ t('plotter.travelDistance') }}:</span>
                <strong>{{ plotter.generatedResult.stats.travelDistanceMm }} mm</strong>
              </div>
              <div class="d-flex justify-space-between">
                <span>{{ t('plotter.commandCount') }}:</span>
                <strong>{{ plotter.generatedResult.stats.commandCount }}</strong>
              </div>
            </v-card>

            <div v-if="plotter.generatedResult?.commandText" class="text-caption">
              <div class="font-weight-bold mb-1">{{ t('plotter.commandPreview') }}</div>
              <pre class="pa-2 rounded border bg-background overflow-auto" style="max-height: 260px; font-size: 11px">{{ plotter.generatedResult.commandText.slice(0, 4000) }}</pre>
            </div>
          </div>

          <!-- TAB 2: CALIBRATION -->
          <div v-if="rightTab === 'calibration'">
            <div class="text-subtitle-2 mb-2">{{ t('plotter.calibrationTitle') }}</div>
            <div class="d-flex ga-2 mb-2">
              <v-text-field v-model.number="calForm.scaleX" label="Scale X" type="number" step="0.001" density="compact" variant="outlined" hide-details />
              <v-text-field v-model.number="calForm.scaleY" label="Scale Y" type="number" step="0.001" density="compact" variant="outlined" hide-details />
            </div>
            <div class="d-flex ga-2 mb-2">
              <v-text-field v-model.number="calForm.originXMm" label="Origin X (mm)" type="number" density="compact" variant="outlined" hide-details />
              <v-text-field v-model.number="calForm.originYMm" label="Origin Y (mm)" type="number" density="compact" variant="outlined" hide-details />
            </div>
            <div class="d-flex ga-4 mb-2">
              <v-checkbox v-model="calForm.invertX" label="Invert X" density="compact" hide-details />
              <v-checkbox v-model="calForm.invertY" label="Invert Y" density="compact" hide-details />
            </div>
            <div class="d-flex ga-2 mb-3">
              <v-btn size="small" color="primary" variant="tonal" @click="saveCalibration">
                {{ t('plotter.saveCalibration') }}
              </v-btn>
              <v-btn
                size="small"
                variant="outlined"
                :disabled="!plotter.connectionStatus.connected"
                @click="plotter.runTestMove(100, 100)"
              >
                {{ t('plotter.testMove') }}
              </v-btn>
            </div>

            <v-divider class="my-2" />
            <div class="text-caption font-weight-bold mb-1">{{ t('plotter.scaleCalculator') }}</div>
            <div class="d-flex ga-2 mb-2">
              <v-text-field v-model.number="calcExpected" label="Expected (mm)" type="number" density="compact" variant="outlined" hide-details />
              <v-text-field v-model.number="calcMeasured" label="Measured (mm)" type="number" density="compact" variant="outlined" hide-details />
            </div>
            <v-btn size="x-small" variant="text" @click="applyCalculatedScale">
              {{ t('plotter.applyScale') }}
            </v-btn>
          </div>

          <!-- TAB 3: HISTORY -->
          <div v-if="rightTab === 'history'">
            <div class="d-flex align-center justify-space-between mb-2">
              <span class="text-subtitle-2">{{ t('plotter.jobHistory') }}</span>
              <v-btn icon="mdi-refresh" size="x-small" variant="text" @click="plotter.loadAll()" />
            </div>
            <v-list density="compact" class="pa-0">
              <v-list-item
                v-for="j in plotter.plotterJobs"
                :key="j.id"
                class="px-2 py-1 mb-1 rounded border"
              >
                <v-list-item-title class="text-caption font-weight-bold">
                  {{ j.job_name || `Job #${j.id}` }}
                  <v-chip v-if="j.is_simulated" size="x-small" color="info" variant="tonal" class="ms-1">SIM</v-chip>
                </v-list-item-title>
                <v-list-item-subtitle class="text-caption">
                  {{ j.profile_name }} · {{ j.transmission_state }} · {{ j.progress_percent }}%
                </v-list-item-subtitle>
              </v-list-item>
            </v-list>
          </div>
        </div>
      </div>
    </div>

    <!-- Load Nesting Job Dialog -->
    <v-dialog v-model="nestingDialog" max-width="500">
      <v-card>
        <v-card-title>{{ t('plotter.loadNestingJob') }}</v-card-title>
        <v-divider />
        <v-list density="compact" style="max-height: 320px; overflow-y: auto">
          <v-list-item
            v-for="nj in plotter.availableNestingJobs"
            :key="nj.id"
            :title="nj.name"
            :subtitle="`${nj.used_length_mm.toFixed(0)} mm · ${nj.placed_count} parts`"
            @click="selectNestingJob(nj.id)"
          />
        </v-list>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="nestingDialog = false">{{ t('common.cancel') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- New Profile Dialog -->
    <v-dialog v-model="profileDialog" max-width="480">
      <v-card>
        <v-card-title>{{ t('plotter.newProfile') }}</v-card-title>
        <v-card-text class="d-flex flex-column ga-2">
          <v-text-field v-model="newProf.name" label="Profile Name" density="compact" variant="outlined" />
          <div class="d-flex ga-2">
            <v-text-field v-model="newProf.manufacturer" label="Manufacturer" density="compact" variant="outlined" />
            <v-text-field v-model="newProf.model" label="Model" density="compact" variant="outlined" />
          </div>
          <div class="d-flex ga-2">
            <v-select v-model="newProf.protocol" :items="['hpgl', 'hpgl2', 'dmpl']" label="Protocol" density="compact" variant="outlined" />
            <v-select v-model="newProf.connection_type" :items="['sim', 'serial', 'usb', 'network']" label="Connection" density="compact" variant="outlined" />
          </div>
          <v-text-field v-if="newProf.connection_type === 'network'" v-model="newProf.host" label="Host / IP" density="compact" variant="outlined" />
          <v-text-field v-if="newProf.connection_type === 'network'" v-model.number="newProf.port" label="Port" type="number" density="compact" variant="outlined" />
          <v-text-field v-if="newProf.connection_type === 'serial' || newProf.connection_type === 'usb'" v-model="newProf.portPath" label="Port / Device Path" density="compact" variant="outlined" />
          <v-text-field v-model.number="newProf.max_width_mm" label="Max Cutting Width (mm)" type="number" density="compact" variant="outlined" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="profileDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" @click="saveNewProfile">{{ t('common.save') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Confirm Job Transmission -->
    <v-dialog v-model="confirmSendDialog" max-width="460">
      <v-card>
        <v-card-title>{{ t('plotter.confirmSendTitle') }}</v-card-title>
        <v-card-text>
          {{
            t('plotter.confirmSendBody', {
              device: plotter.selectedProfile?.name,
              count: plotter.generatedResult?.stats?.commandCount || 0,
            })
          }}
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="confirmSendDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" @click="executeSendJob">{{ t('common.confirm') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-snackbar v-model="snackbar.show" :color="snackbar.color" timeout="2800">
      {{ snackbar.text }}
    </v-snackbar>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePlotterStore } from '../stores/plotter.js';

const { t } = useI18n();
const plotter = usePlotterStore();

const rightTab = ref('job');
const nestingDialog = ref(false);
const profileDialog = ref(false);
const confirmSendDialog = ref(false);
const snackbar = ref({ show: false, text: '', color: 'success' });

const previewBox = ref(null);
const boxSize = ref({ width: 760, height: 540 });

const calForm = ref({ scaleX: 1, scaleY: 1, originXMm: 0, originYMm: 0, invertX: false, invertY: false });
const calcExpected = ref(100);
const calcMeasured = ref(100);

const newProf = ref({
  name: '',
  manufacturer: 'Generic',
  model: 'HPGL Plotter',
  protocol: 'hpgl',
  connection_type: 'network',
  host: '192.168.1.50',
  port: 9100,
  portPath: '/dev/ttyUSB0',
  max_width_mm: 1524,
});

const canTransmit = computed(
  () =>
    plotter.connectionStatus.connected &&
    Boolean(plotter.generatedResult?.commandText) &&
    (plotter.generatedResult?.errors?.length ?? 0) === 0
);

const previewWidthMm = computed(() => {
  let maxX = 1500;
  for (const p of plotter.extractedPaths) {
    for (const pt of p.points || []) {
      if (pt.x > maxX) maxX = pt.x + 100;
    }
  }
  return maxX;
});

const previewScale = computed(() => {
  const w = previewWidthMm.value;
  const h = plotter.selectedProfile?.max_width_mm || 1524;
  return Math.min(1.5, Math.max(0.05, Math.min((boxSize.value.width - 48) / w, (boxSize.value.height - 48) / h)));
});

const travelSegments = computed(() => {
  const segs = [];
  let cursor = { x: 0, y: 0 };
  for (const p of plotter.extractedPaths) {
    const pts = p.points || [];
    if (pts.length < 2) continue;
    segs.push({ x1: cursor.x, y1: cursor.y, x2: pts[0].x, y2: pts[0].y });
    cursor = p.closed ? pts[0] : pts[pts.length - 1];
  }
  return segs;
});

watch(
  () => plotter.selectedCalibration,
  (cal) => {
    calForm.value = {
      scaleX: cal.scaleX ?? 1,
      scaleY: cal.scaleY ?? 1,
      originXMm: cal.originXMm ?? 0,
      originYMm: cal.originYMm ?? 0,
      invertX: Boolean(cal.invertX),
      invertY: Boolean(cal.invertY),
    };
  },
  { immediate: true }
);

function pointsToD(points, closed) {
  if (!points || points.length < 2) return '';
  return `M ${points.map((pt) => `${pt.x} ${pt.y}`).join(' L ')}${closed ? ' Z' : ''}`;
}

function verificationColor(status) {
  if (status === 'hardware-tested-verified') return 'success';
  if (status === 'simulated') return 'info';
  return 'warning';
}

function verificationLabel(status) {
  if (status === 'hardware-tested-verified') return 'Hardware Verified';
  if (status === 'simulated') return 'Simulated';
  return 'Protocol Supported (Unverified)';
}

function notify(text, color = 'success') {
  snackbar.value = { show: true, text, color };
}

async function selectProfile(id) {
  plotter.selectedProfileId = id;
  await plotter.refreshStatus();
}

async function handleDiscover() {
  await plotter.discoverDevices();
  notify(t('plotter.discoveryComplete'));
}

async function handleConnect() {
  try {
    await plotter.connect();
    notify(t('plotter.connected'));
  } catch (err) {
    notify(err instanceof Error ? err.message : String(err), 'error');
  }
}

async function handleDisconnect() {
  await plotter.disconnect();
  notify(t('plotter.disconnected'));
}

async function selectNestingJob(id) {
  nestingDialog.value = false;
  await plotter.loadNestingJobById(id);
  if (plotter.selectedProfileId) await handleGenerate();
}

async function handleGenerate() {
  const res = await plotter.generateCommands();
  if (res?.errors?.length) notify(res.errors[0], 'error');
  else notify(t('plotter.commandsGenerated'));
}

async function handleExport() {
  const res = await plotter.exportProtocolFile();
  if (res && !res.canceled) notify(t('plotter.exported'));
}

async function executeSendJob() {
  confirmSendDialog.value = false;
  try {
    const res = await plotter.sendCurrentJob();
    if (res?.result?.transmissionState === 'completed' || res?.result?.transmissionState === 'transmitted') {
      notify(t('plotter.jobSent'));
    } else {
      notify(res?.result?.errors?.[0] || t('plotter.jobFailed'), 'error');
    }
  } catch (err) {
    notify(err instanceof Error ? err.message : String(err), 'error');
  }
}

function openNewProfileDialog() {
  newProf.value.name = '';
  profileDialog.value = true;
}

async function saveNewProfile() {
  if (!newProf.value.name.trim()) return;
  const cfg =
    newProf.value.connection_type === 'network'
      ? { host: newProf.value.host, port: newProf.value.port }
      : newProf.value.connection_type === 'serial'
        ? { port: newProf.value.portPath, baudRate: 9600 }
        : newProf.value.connection_type === 'usb'
          ? { devicePath: newProf.value.portPath }
          : {};
  await plotter.createProfile({
    name: newProf.value.name,
    manufacturer: newProf.value.manufacturer,
    model: newProf.value.model,
    protocol: newProf.value.protocol,
    connection_type: newProf.value.connection_type,
    connection_config: cfg,
    max_width_mm: newProf.value.max_width_mm,
  });
  profileDialog.value = false;
}

async function saveCalibration() {
  const p = plotter.selectedProfile;
  if (!p) return;
  await plotter.updateProfile(p.id, {
    name: p.name,
    manufacturer: p.manufacturer,
    model: p.model,
    protocol: p.protocol,
    connection_type: p.connection_type,
    connection_config: p.connection_config,
    max_width_mm: p.max_width_mm,
    max_length_mm: p.max_length_mm,
    blade_offset_mm: p.blade_offset_mm,
    default_speed: p.default_speed,
    default_pressure: p.default_pressure,
    calibration_json: { ...calForm.value, lastCalibratedAt: new Date().toISOString() },
  });
  notify(t('plotter.calibrationSaved'));
}

function applyCalculatedScale() {
  if (calcExpected.value > 0 && calcMeasured.value > 0) {
    const factor = (calcExpected.value / calcMeasured.value) * (calForm.value.scaleX || 1);
    calForm.value.scaleX = Number(factor.toFixed(6));
    calForm.value.scaleY = Number(factor.toFixed(6));
  }
}

let resizeObs = null;
onMounted(async () => {
  if (previewBox.value) {
    resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        boxSize.value = { width: entry.contentRect.width || 760, height: entry.contentRect.height || 540 };
      }
    });
    resizeObs.observe(previewBox.value);
  }
  await plotter.loadAll();
});

onBeforeUnmount(() => {
  if (resizeObs) resizeObs.disconnect();
});
</script>
