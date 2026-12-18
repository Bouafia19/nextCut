<template>
  <v-container fluid class="pa-6">
    <div class="mb-6">
      <h1 class="text-h5 font-weight-bold">{{ t('settings.title') }}</h1>
      <p class="text-body-2 text-medium-emphasis mb-0">{{ t('settings.subtitle') }}</p>
    </div>

    <v-alert v-if="errorMsg" type="error" variant="tonal" class="mb-4" closable @click:close="errorMsg = ''">
      {{ errorMsg }}
    </v-alert>

    <v-row dense>
      <!-- General & Localization -->
      <v-col cols="12" md="6">
        <v-card variant="outlined" class="mb-4">
          <v-card-title class="text-subtitle-1 font-weight-medium">{{ t('settings.general') }}</v-card-title>
          <v-divider />
          <v-card-text class="d-flex flex-column ga-4">
            <v-select
              :model-value="store.units"
              :label="t('settings.units')"
              :items="[
                { title: 'Millimeters (mm)', value: 'mm' },
                { title: 'Centimeters (cm)', value: 'cm' },
                { title: 'Inches (in)', value: 'in' },
              ]"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="(v) => saveSetting('units', v)"
            />

            <v-select
              :model-value="store.startupView"
              :label="t('settings.startupView')"
              :items="[
                { title: t('nav.dashboard'), value: 'dashboard' },
                { title: t('nav.projects'), value: 'projects' },
                { title: t('nav.materials'), value: 'materials' },
                { title: t('nav.editor'), value: 'editor' },
              ]"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="(v) => saveSetting('startup_view', v)"
            />
          </v-card-text>
        </v-card>

        <v-card variant="outlined" class="mb-4">
          <v-card-title class="text-subtitle-1 font-weight-medium">{{ t('settings.localization') }}</v-card-title>
          <v-divider />
          <v-card-text>
            <v-select
              :model-value="store.locale"
              :label="t('settings.language')"
              :items="[
                { title: 'English (LTR)', value: 'en' },
                { title: 'Français (LTR)', value: 'fr' },
                { title: 'العربية (RTL)', value: 'ar' },
              ]"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="(v) => saveSetting('locale', v)"
            />
          </v-card-text>
        </v-card>

        <v-card variant="outlined">
          <v-card-title class="text-subtitle-1 font-weight-medium">{{ t('settings.appearance') }}</v-card-title>
          <v-divider />
          <v-card-text class="d-flex flex-column ga-4">
            <v-select
              :model-value="store.theme"
              :label="t('settings.theme')"
              :items="[
                { title: t('settings.dark'), value: 'dark' },
                { title: t('settings.light'), value: 'light' },
                { title: t('settings.system'), value: 'system' },
              ]"
              variant="outlined"
              density="compact"
              hide-details
              @update:model-value="(v) => saveSetting('theme', v)"
            />

            <v-switch
              :model-value="store.compactSidebar"
              :label="t('settings.compactSidebar')"
              color="secondary"
              density="compact"
              hide-details
              @update:model-value="(v) => saveSetting('compact_sidebar', Boolean(v))"
            />
          </v-card-text>
        </v-card>
      </v-col>

      <!-- Data Management, Application Info & Licensing -->
      <v-col cols="12" md="6">
        <v-card variant="outlined" class="mb-4">
          <v-card-title class="text-subtitle-1 font-weight-medium">{{ t('settings.dataManagement') }}</v-card-title>
          <v-divider />
          <v-card-text class="d-flex flex-column ga-3">
            <div>
              <div class="text-caption text-medium-emphasis">{{ t('settings.dbPath') }}</div>
              <div class="text-body-2 text-break">{{ dbInfo.dbPath || '—' }}</div>
            </div>
            <div v-if="dbInfo.patternsDir">
              <div class="text-caption text-medium-emphasis">{{ t('patterns.title') }} Storage</div>
              <div class="text-body-2 text-break">{{ dbInfo.patternsDir }}</div>
            </div>
            <v-alert type="info" variant="tonal" density="compact">
              SQLite backup saves database records only; imported pattern files are stored separately in the patterns directory.
            </v-alert>
            <div class="d-flex ga-6">
              <div>
                <div class="text-caption text-medium-emphasis">{{ t('settings.schemaVersion') }}</div>
                <div class="text-body-2">v{{ dbInfo.schemaVersion }}</div>
              </div>
              <div>
                <div class="text-caption text-medium-emphasis">{{ t('settings.dbSize') }}</div>
                <div class="text-body-2">{{ formatBytes(dbInfo.sizeBytes) }}</div>
              </div>
            </div>

            <div class="d-flex flex-wrap ga-2 mt-2">
              <v-btn color="secondary" prepend-icon="mdi-package-variant-closed" @click="handleFullBackup">
                Full Backup (.ncbak)
              </v-btn>
              <v-btn color="warning" variant="outlined" prepend-icon="mdi-package-up" @click="fullRestoreDialog = true">
                Restore Full (.ncbak)
              </v-btn>
              <v-btn color="secondary" variant="tonal" prepend-icon="mdi-database-export" @click="handleBackup">
                {{ t('settings.backupDb') }}
              </v-btn>
              <v-btn color="warning" variant="tonal" prepend-icon="mdi-database-import" @click="restoreDialog = true">
                {{ t('settings.restoreDb') }}
              </v-btn>
              <v-btn variant="outlined" prepend-icon="mdi-code-json" @click="handleExportSettings">
                {{ t('settings.exportSettings') }}
              </v-btn>
            </div>
          </v-card-text>
        </v-card>

        <!-- License Activation Card -->
        <v-card variant="outlined" class="mb-4">
          <v-card-title class="text-subtitle-1 font-weight-medium">{{ t('license.title') }}</v-card-title>
          <v-divider />
          <v-card-text class="d-flex flex-column ga-4">
            <v-alert v-if="licenseMsg" :type="licenseMsgType" variant="tonal" class="mb-2" closable @click:close="licenseMsg = ''">
              {{ licenseMsg }}
            </v-alert>

            <div v-if="licenseStatus.status === 'not_activated' || licenseStatus.status === 'expired' || licenseStatus.status === 'clock_tamper_detected'" class="d-flex flex-column ga-3">
              <p class="text-body-2 text-medium-emphasis">{{ t('license.subtitle') }}</p>
              <v-text-field
                v-model="licenseToken"
                :label="t('license.tokenLabel')"
                :placeholder="t('license.tokenPlaceholder')"
                variant="outlined"
                density="compact"
                hide-details
                counter="2000"
                rows="3"
              />
              <v-btn
                :loading="activating"
                color="primary"
                prepend-icon="mdi-key"
                @click="handleActivate"
              >
                {{ t(activating ? 'license.activating' : 'license.activate') }}
              </v-btn>
            </div>

            <div v-else class="d-flex flex-column ga-3">
              <v-chip :color="getStatusColor(licenseStatus.status)" size="small" class="align-self-start">
                {{ t(`license.${licenseStatus.status}`) }}
              </v-chip>
              <div class="d-flex flex-wrap ga-2" style="font-size: 0.875rem;">
                <div v-if="licenseStatus.deviceId">
                  <strong>{{ t('license.deviceId') }}:</strong> <code>{{ licenseStatus.deviceId }}</code>
                </div>
                <div v-if="licenseStatus.expiresAt">
                  <strong>{{ t('license.expiresAt') }}:</strong> {{ formatDate(licenseStatus.expiresAt) }}
                </div>
                <div v-if="licenseStatus.activatedAt">
                  <strong>{{ t('license.activatedAt') }}:</strong> {{ formatDate(licenseStatus.activatedAt) }}
                </div>
                <div v-if="licenseStatus.licenseType">
                  <strong>{{ t('license.licenseType') }}:</strong> {{ licenseStatus.licenseType }}
                </div>
                <div v-if="licenseStatus.tokenId">
                  <strong>{{ t('license.tokenId') }}:</strong> <code>{{ licenseStatus.tokenId }}</code>
                </div>
              </div>
              <v-btn
                v-if="licenseStatus.status === 'active'"
                :loading="deactivating"
                color="error"
                variant="outlined"
                prepend-icon="mdi-key-off"
                @click="handleDeactivate"
              >
                {{ t(deactivating ? 'license.deactivating' : 'license.deactivate') }}
              </v-btn>
            </div>
          </v-card-text>
        </v-card>

        <v-card variant="outlined">
          <v-card-title class="text-subtitle-1 font-weight-medium">{{ t('settings.appInfo') }}</v-card-title>
          <v-divider />
          <v-list density="compact">
            <v-list-item :title="t('settings.productName')" :subtitle="store.appInfo.name" />
            <v-list-item :title="t('settings.version')" :subtitle="`v${store.appInfo.version}`" />
            <v-list-item :title="t('settings.developer')" :subtitle="t('settings.developerName')" />
            <v-list-item
              :title="t('settings.licensingStatus')"
              :subtitle="`${t(`license.${store.summary.license.status}`)} — ${t('dashboard.licensePending')}`"
            />
          </v-list>
        </v-card>
      </v-col>
    </v-row>

    <v-dialog v-model="restoreDialog" max-width="440">
      <v-card>
        <v-card-title>{{ t('settings.restoreConfirmTitle') }}</v-card-title>
        <v-card-text>{{ t('settings.restoreConfirmText') }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="restoreDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="warning" @click="handleRestore">{{ t('common.confirm') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="fullRestoreDialog" max-width="460">
      <v-card>
        <v-card-title>{{ t('settings.restoreConfirmTitle') }} (.ncbak)</v-card-title>
        <v-card-text>
          This restores both the SQLite database and all managed pattern files after checksum validation. A recovery snapshot will be saved first. Continue?
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="fullRestoreDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="warning" @click="handleFullRestore">{{ t('common.confirm') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppStore } from '../stores/app.js';

const { t } = useI18n();
const store = useAppStore();

const dbInfo = ref({ dbPath: '', patternsDir: '', schemaVersion: 0, sizeBytes: 0 });
const errorMsg = ref('');
const restoreDialog = ref(false);
const fullRestoreDialog = ref(false);

// License activation state
const licenseStatus = ref({ status: 'not_activated', deviceId: '', expiresAt: '', activatedAt: '', licenseType: '', tokenId: '' });
const licenseToken = ref('');
const activating = ref(false);
const deactivating = ref(false);
const licenseMsg = ref('');
const licenseMsgType = ref('info');

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(isoString) {
  if (!isoString) return '—';
  try {
    return new Date(isoString).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return isoString;
  }
}

function getStatusColor(status) {
  switch (status) {
    case 'active': return 'success';
    case 'expired': return 'error';
    case 'clock_tamper_detected': return 'warning';
    default: return 'surface-variant';
  }
}

async function loadDbInfo() {
  if (!window.nextCut) return;
  dbInfo.value = await window.nextCut.system.getDbInfo();
}

async function loadLicenseStatus() {
  if (!window.nextCut) return;
  try {
    const status = await window.nextCut.license.getStatus();
    licenseStatus.value = status;
  } catch (err) {
    console.error('Failed to load license status:', err);
  }
}

async function saveSetting(key, value) {
  try {
    await store.setSetting(key, value);
    store.notify(t('common.save'), 'success');
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function handleActivate() {
  if (!licenseToken.value.trim()) {
    licenseMsg.value = t('license.invalidToken');
    licenseMsgType.value = 'error';
    return;
  }
  activating.value = true;
  licenseMsg.value = '';
  try {
    const res = await window.nextCut.license.activate(licenseToken.value.trim());
    if (res.success) {
      licenseMsg.value = t('license.activatedSuccess');
      licenseMsgType.value = 'success';
      licenseToken.value = '';
      await loadLicenseStatus();
      await store.initialize();
    } else {
      licenseMsg.value = t(`license.${res.error}`) || res.message || t('license.activationFailed');
      licenseMsgType.value = 'error';
    }
  } catch (err) {
    licenseMsg.value = err instanceof Error ? err.message : String(err);
    licenseMsgType.value = 'error';
  } finally {
    activating.value = false;
  }
}

async function handleDeactivate() {
  deactivating.value = true;
  licenseMsg.value = '';
  try {
    const res = await window.nextCut.license.deactivate();
    if (res.success) {
      licenseMsg.value = t('license.deactivatedSuccess');
      licenseMsgType.value = 'success';
      await loadLicenseStatus();
      await store.initialize();
    } else {
      licenseMsg.value = res.message || t('license.activationFailed');
      licenseMsgType.value = 'error';
    }
  } catch (err) {
    licenseMsg.value = err instanceof Error ? err.message : String(err);
    licenseMsgType.value = 'error';
  } finally {
    deactivating.value = false;
  }
}

async function handleBackup() {
  if (!window.nextCut) return;
  try {
    const res = await window.nextCut.system.backupDb();
    if (!res.canceled) {
      store.notify(res.filePath, 'success');
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function handleRestore() {
  restoreDialog.value = false;
  if (!window.nextCut) return;
  try {
    const res = await window.nextCut.system.restoreDb();
    if (!res.canceled) {
      await store.initialize();
      await loadDbInfo();
      store.notify(res.filePath, 'success');
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function handleFullBackup() {
  if (!window.nextCut) return;
  try {
    const res = await window.nextCut.system.backupFull();
    if (!res.canceled) {
      store.notify(`${res.destPath} (${res.patternCount} patterns)`, 'success');
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function handleFullRestore() {
  fullRestoreDialog.value = false;
  if (!window.nextCut) return;
  try {
    const res = await window.nextCut.system.restoreFull();
    if (!res.canceled) {
      await store.initialize();
      await loadDbInfo();
      store.notify(`Restored ${res.restoredPatterns} pattern file(s)`, 'success');
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function handleExportSettings() {
  if (!window.nextCut) return;
  try {
    const res = await window.nextCut.system.exportSettings();
    if (!res.canceled) {
      store.notify(res.filePath, 'success');
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

onMounted(async () => {
  await loadDbInfo();
  await loadLicenseStatus();
});
</script>
