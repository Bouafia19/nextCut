<template>
  <v-container fluid class="pa-6">
    <div class="d-flex align-center justify-space-between mb-6 flex-wrap ga-4">
      <div>
        <h1 class="text-h5 font-weight-bold">{{ t('patterns.title') }}</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">{{ t('patterns.subtitle') }}</p>
      </div>
      <div class="d-flex flex-wrap ga-2">
        <v-btn variant="outlined" prepend-icon="mdi-factory" @click="mfgDialog = true">
          {{ t('patterns.addManufacturer') }}
        </v-btn>
        <v-btn
          variant="outlined"
          prepend-icon="mdi-car-side"
          :disabled="!manufacturers.length"
          @click="modelDialog = true"
        >
          {{ t('patterns.addModel') }}
        </v-btn>
        <v-btn
          variant="outlined"
          prepend-icon="mdi-calendar-range"
          :disabled="!models.length"
          @click="genDialog = true"
        >
          {{ t('patterns.addGeneration') }}
        </v-btn>
        <v-btn color="secondary" prepend-icon="mdi-file-import-outline" @click="openImportDialog">
          {{ t('patterns.importPattern') }}
        </v-btn>
      </div>
    </div>

    <v-alert v-if="errorMsg" type="error" variant="tonal" class="mb-4" closable @click:close="errorMsg = ''">
      {{ errorMsg }}
    </v-alert>

    <!-- Hierarchy & Search Filters -->
    <v-card variant="outlined" class="mb-4">
      <v-card-text>
        <v-row dense align="center">
          <v-col cols="12" sm="6" md="3">
            <v-text-field
              v-model="search"
              :label="t('common.search')"
              prepend-inner-icon="mdi-magnify"
              variant="outlined"
              density="compact"
              hide-details
              clearable
            />
          </v-col>
          <v-col cols="12" sm="6" md="2">
            <div class="d-flex align-center ga-1">
              <v-select
                v-model="selectedMfgId"
                :label="t('patterns.manufacturers')"
                :items="[{ id: null, name: t('common.all') }, ...manufacturers]"
                item-title="name"
                item-value="id"
                variant="outlined"
                density="compact"
                hide-details
              />
              <v-btn
                v-if="selectedMfgId"
                icon="mdi-pencil-outline"
                size="x-small"
                variant="text"
                @click="openEditManufacturer"
              />
              <v-btn
                v-if="selectedMfgId"
                icon="mdi-delete-outline"
                size="x-small"
                variant="text"
                color="error"
                @click="confirmTaxDelete('manufacturer', selectedMfgId)"
              />
            </div>
          </v-col>
          <v-col cols="12" sm="6" md="2">
            <div class="d-flex align-center ga-1">
              <v-select
                v-model="selectedModelId"
                :label="t('patterns.models')"
                :items="[{ id: null, name: t('common.all') }, ...filteredModels]"
                item-title="name"
                item-value="id"
                variant="outlined"
                density="compact"
                hide-details
              />
              <v-btn
                v-if="selectedModelId"
                icon="mdi-pencil-outline"
                size="x-small"
                variant="text"
                @click="openEditModel"
              />
              <v-btn
                v-if="selectedModelId"
                icon="mdi-delete-outline"
                size="x-small"
                variant="text"
                color="error"
                @click="confirmTaxDelete('model', selectedModelId)"
              />
            </div>
          </v-col>
          <v-col cols="12" sm="6" md="2">
            <div class="d-flex align-center ga-1">
              <v-select
                v-model="selectedGenId"
                :label="t('patterns.generations')"
                :items="[{ id: null, name: t('common.all') }, ...filteredGenerations]"
                item-title="name"
                item-value="id"
                variant="outlined"
                density="compact"
                hide-details
              />
              <v-btn
                v-if="selectedGenId"
                icon="mdi-pencil-outline"
                size="x-small"
                variant="text"
                @click="openEditGeneration"
              />
              <v-btn
                v-if="selectedGenId"
                icon="mdi-delete-outline"
                size="x-small"
                variant="text"
                color="error"
                @click="confirmTaxDelete('generation', selectedGenId)"
              />
            </div>
          </v-col>
          <v-col cols="12" sm="6" md="2">
            <v-select
              v-model="categoryFilter"
              :label="t('patterns.patternCategory')"
              :items="[
                { title: t('common.all'), value: 'all' },
                { title: t('patterns.ppf'), value: 'ppf' },
                { title: t('patterns.tint'), value: 'tint' },
              ]"
              variant="outlined"
              density="compact"
              hide-details
            />
          </v-col>
          <v-col cols="12" sm="6" md="1" class="text-end">
            <v-btn icon="mdi-plus-box-outline" variant="text" :title="t('patterns.addComponent')" @click="compDialog = true" />
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>

    <v-row dense>
      <!-- Pattern List -->
      <v-col cols="12" md="6">
        <v-card variant="outlined">
          <v-card-title class="text-subtitle-1 font-weight-medium d-flex align-center justify-space-between">
            <span>{{ t('patterns.patternsList') }} ({{ patterns.length }})</span>
            <v-select
              v-model="selectedCompId"
              :label="t('patterns.components')"
              :items="[{ id: null, name: t('common.all') }, ...components]"
              item-title="name"
              item-value="id"
              variant="outlined"
              density="compact"
              hide-details
              style="max-width: 210px"
            />
          </v-card-title>
          <v-divider />
          <v-progress-linear v-if="loading" indeterminate color="secondary" />

          <v-list v-if="patterns.length" density="compact" lines="two">
            <v-list-item
              v-for="pat in patterns"
              :key="pat.id"
              :active="selectedPattern?.id === pat.id"
              color="secondary"
              @click="selectPattern(pat.id)"
            >
              <v-list-item-title class="font-weight-medium">{{ pat.name }}</v-list-item-title>
              <v-list-item-subtitle>
                {{ [pat.manufacturer_name, pat.model_name, pat.generation_name, pat.component_name].filter(Boolean).join(' · ') || pat.active_filename }}
              </v-list-item-subtitle>
              <template #append>
                <div class="d-flex align-center ga-1">
                  <v-chip size="x-small" color="secondary" variant="tonal">
                    {{ pat.category.toUpperCase() }}
                  </v-chip>
                  <v-chip
                    size="x-small"
                    :color="pat.calibration_status === 'calibrated' ? 'success' : 'warning'"
                    variant="tonal"
                  >
                    {{ pat.calibration_status === 'calibrated' ? t('patterns.calibrated') : t('patterns.uncalibrated') }}
                  </v-chip>
                </div>
              </template>
            </v-list-item>
          </v-list>

          <v-card-text v-else-if="!loading" class="text-center py-8 text-medium-emphasis">
            {{ t('patterns.noPatterns') }}
          </v-card-text>
        </v-card>
      </v-col>

      <!-- Pattern Detail / Preview / Versions / Calibration -->
      <v-col cols="12" md="6">
        <v-card v-if="selectedPattern" variant="outlined">
          <v-card-title class="d-flex align-center justify-space-between">
            <span>{{ selectedPattern.name }}</span>
            <div class="d-flex ga-1">
              <v-btn size="small" color="secondary" prepend-icon="mdi-vector-polyline-edit" @click="openInEditor">
                {{ t('editor.openInEditor') }}
              </v-btn>
              <v-btn size="small" variant="tonal" color="secondary" @click="calibDialog = true">
                {{ t('patterns.calibrate') }}
              </v-btn>
              <v-btn size="small" variant="outlined" @click="handleImportNewVersion">
                {{ t('patterns.importNewVersion') }}
              </v-btn>
              <v-btn icon="mdi-delete-outline" size="small" variant="text" color="error" @click="deleteDialog = true" />
            </div>
          </v-card-title>
          <v-divider />

          <v-card-text>
            <div
              class="border rounded bg-surface-variant d-flex justify-center align-center pa-3 mb-4"
              style="height: 240px; overflow: hidden"
            >
              <div
                v-if="selectedPattern.activeVersion?.svg_content"
                class="w-100 h-100 d-flex justify-center align-center pattern-svg-preview"
              >
                <!-- eslint-disable-next-line vue/no-v-html -->
                <div class="w-100 h-100" v-html="selectedPattern.activeVersion.svg_content" />
              </div>
            </div>

            <v-row dense class="mb-4">
              <v-col cols="6">
                <div class="text-caption text-medium-emphasis">{{ t('patterns.dimensions') }}</div>
                <div class="text-body-2 font-weight-medium">
                  {{
                    selectedPattern.width_mm && selectedPattern.height_mm
                      ? `${selectedPattern.width_mm} × ${selectedPattern.height_mm} mm`
                      : t('patterns.uncalibrated')
                  }}
                </div>
              </v-col>
              <v-col cols="6">
                <div class="text-caption text-medium-emphasis">{{ t('patterns.activeVersion') }}</div>
                <div class="text-body-2">
                  v{{ selectedPattern.activeVersion?.version_number || 1 }}
                  ({{ selectedPattern.activeVersion?.file_format?.toUpperCase() }})
                </div>
              </v-col>
            </v-row>

            <div class="text-subtitle-2 mb-2">{{ t('patterns.versionHistory') }}</div>
            <v-list density="compact" border rounded>
              <v-list-item
                v-for="ver in selectedPattern.versions"
                :key="ver.id"
                :title="`v${ver.version_number} — ${ver.original_filename}`"
                :subtitle="`${ver.created_at} · ${(ver.file_size / 1024).toFixed(1)} KB · ${ver.checksum.slice(0, 12)}…`"
              >
                <template #append>
                  <v-chip v-if="ver.id === selectedPattern.active_version_id" size="x-small" color="success">
                    {{ t('patterns.activeVersion') }}
                  </v-chip>
                  <v-btn
                    v-else
                    size="x-small"
                    variant="text"
                    color="secondary"
                    @click="activateVer(ver.id)"
                  >
                    {{ t('patterns.activateVersion') }}
                  </v-btn>
                </template>
              </v-list-item>
            </v-list>
          </v-card-text>
        </v-card>

        <v-card v-else variant="outlined" class="pa-8 text-center text-medium-emphasis">
          {{ t('patterns.selectPattern') }}
        </v-card>
      </v-col>
    </v-row>

    <!-- Manufacturer Dialog -->
    <v-dialog v-model="mfgDialog" max-width="440">
      <v-card>
        <v-card-title>{{ editingMfgId ? t('common.edit') : t('patterns.addManufacturer') }}</v-card-title>
        <v-card-text class="d-flex flex-column ga-3">
          <v-text-field v-model="mfgForm.name" :label="t('patterns.name')" variant="outlined" density="compact" />
          <v-text-field v-model="mfgForm.country" :label="t('patterns.country')" variant="outlined" density="compact" />
          <v-textarea v-model="mfgForm.notes" :label="t('patterns.notes')" variant="outlined" rows="2" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="closeMfgDialog">{{ t('common.cancel') }}</v-btn>
          <v-btn color="secondary" :disabled="!mfgForm.name.trim()" @click="saveManufacturer">
            {{ editingMfgId ? t('common.save') : t('common.create') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Model Dialog -->
    <v-dialog v-model="modelDialog" max-width="480">
      <v-card>
        <v-card-title>{{ editingModelId ? t('common.edit') : t('patterns.addModel') }}</v-card-title>
        <v-card-text class="d-flex flex-column ga-3">
          <v-select
            v-model="modelForm.manufacturer_id"
            :label="t('patterns.manufacturers')"
            :items="manufacturers"
            item-title="name"
            item-value="id"
            variant="outlined"
            density="compact"
          />
          <v-text-field v-model="modelForm.name" :label="t('patterns.name')" variant="outlined" density="compact" />
          <v-text-field v-model="modelForm.code" :label="t('patterns.code')" variant="outlined" density="compact" />
          <v-select
            v-model="modelForm.category"
            :label="t('patterns.vehicleCategory')"
            :items="['sedan', 'hatchback', 'suv', 'coupe', 'convertible', 'wagon', 'pickup', 'van']"
            variant="outlined"
            density="compact"
          />
          <v-text-field v-model="modelForm.body_type" :label="t('patterns.bodyType')" variant="outlined" density="compact" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="closeModelDialog">{{ t('common.cancel') }}</v-btn>
          <v-btn
            color="secondary"
            :disabled="!modelForm.manufacturer_id || !modelForm.name.trim()"
            @click="saveModel"
          >
            {{ editingModelId ? t('common.save') : t('common.create') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Generation Dialog -->
    <v-dialog v-model="genDialog" max-width="480">
      <v-card>
        <v-card-title>{{ editingGenId ? t('common.edit') : t('patterns.addGeneration') }}</v-card-title>
        <v-card-text class="d-flex flex-column ga-3">
          <v-select
            v-model="genForm.model_id"
            :label="t('patterns.models')"
            :items="models"
            item-title="name"
            item-value="id"
            variant="outlined"
            density="compact"
          />
          <v-text-field v-model="genForm.name" :label="t('patterns.name')" variant="outlined" density="compact" />
          <div class="d-flex ga-2">
            <v-text-field v-model.number="genForm.start_year" :label="t('patterns.startYear')" type="number" variant="outlined" density="compact" />
            <v-text-field v-model.number="genForm.end_year" :label="t('patterns.endYear')" type="number" variant="outlined" density="compact" />
          </div>
          <v-text-field v-model="genForm.facelift_info" :label="t('patterns.facelift')" variant="outlined" density="compact" />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="closeGenDialog">{{ t('common.cancel') }}</v-btn>
          <v-btn color="secondary" :disabled="!genForm.model_id || !genForm.name.trim()" @click="saveGeneration">
            {{ editingGenId ? t('common.save') : t('common.create') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Custom Component Dialog -->
    <v-dialog v-model="compDialog" max-width="420">
      <v-card>
        <v-card-title>{{ t('patterns.addComponent') }}</v-card-title>
        <v-card-text class="d-flex flex-column ga-3">
          <v-text-field v-model="compForm.name" :label="t('patterns.name')" variant="outlined" density="compact" />
          <v-select
            v-model="compForm.category"
            :label="t('patterns.patternCategory')"
            :items="[
              { title: t('patterns.ppf'), value: 'ppf' },
              { title: t('patterns.tint'), value: 'tint' },
              { title: t('patterns.custom'), value: 'custom' },
            ]"
            variant="outlined"
            density="compact"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="compDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="secondary" :disabled="!compForm.name.trim()" @click="saveComponent">{{ t('common.create') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Import Pattern Metadata Dialog -->
    <v-dialog v-model="importDialog" max-width="480">
      <v-card>
        <v-card-title>{{ t('patterns.importPattern') }}</v-card-title>
        <v-card-text class="d-flex flex-column ga-3">
          <v-select
            v-model="importForm.generationId"
            :label="t('patterns.generations')"
            :items="[{ id: null, name: '—' }, ...generations]"
            item-title="name"
            item-value="id"
            variant="outlined"
            density="compact"
          />
          <v-select
            v-model="importForm.componentId"
            :label="t('patterns.components')"
            :items="[{ id: null, name: '—' }, ...components]"
            item-title="name"
            item-value="id"
            variant="outlined"
            density="compact"
          />
          <v-select
            v-model="importForm.category"
            :label="t('patterns.patternCategory')"
            :items="[
              { title: t('patterns.ppf'), value: 'ppf' },
              { title: t('patterns.tint'), value: 'tint' },
            ]"
            variant="outlined"
            density="compact"
          />
          <v-text-field v-model="importForm.notes" :label="t('patterns.notes')" variant="outlined" density="compact" />
          <v-checkbox
            v-model="importForm.allowDuplicates"
            :label="t('patterns.allowDuplicates')"
            density="compact"
            hide-details
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="importDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="secondary" @click="runImport">{{ t('patterns.importPattern') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Delete Confirmation -->
    <v-dialog v-model="deleteDialog" max-width="420">
      <v-card>
        <v-card-title>{{ t('common.delete') }}</v-card-title>
        <v-card-text>
          {{ t('patterns.deleteConfirm', { name: selectedPattern?.name || '' }) }}
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="deleteDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="error" @click="executeDelete">{{ t('common.delete') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Taxonomy Delete Confirmation -->
    <v-dialog v-model="taxDeleteDialog" max-width="440">
      <v-card>
        <v-card-title>{{ t('common.delete') }}</v-card-title>
        <v-card-text>
          {{ t('common.delete') }} "{{ taxDeleteTarget?.name }}"?
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="taxDeleteDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="error" @click="executeTaxDelete">{{ t('common.delete') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <PatternCalibrationDialog
      v-model="calibDialog"
      :pattern="selectedPattern"
      @apply="applyCalibration"
      @reset="resetCalibration"
    />
  </v-container>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';
import { useEditorStore } from '../stores/editor.js';
import PatternCalibrationDialog from '../components/PatternCalibrationDialog.vue';

const { t } = useI18n();
const router = useRouter();
const store = useAppStore();
const editorStore = useEditorStore();

const manufacturers = ref([]);
const models = ref([]);
const generations = ref([]);
const components = ref([]);
const patterns = ref([]);
const selectedPattern = ref(null);

const search = ref('');
const selectedMfgId = ref(null);
const selectedModelId = ref(null);
const selectedGenId = ref(null);
const selectedCompId = ref(null);
const categoryFilter = ref('all');
const loading = ref(false);
const errorMsg = ref('');

const mfgDialog = ref(false);
const editingMfgId = ref(null);
const mfgForm = ref({ name: '', country: '', notes: '' });
const modelDialog = ref(false);
const editingModelId = ref(null);
const modelForm = ref({ manufacturer_id: null, name: '', code: '', category: 'sedan', body_type: '' });
const genDialog = ref(false);
const editingGenId = ref(null);
const genForm = ref({ model_id: null, name: '', start_year: null, end_year: null, facelift_info: '' });
const compDialog = ref(false);
const compForm = ref({ name: '', category: 'custom' });
const importDialog = ref(false);
const importForm = ref({ generationId: null, componentId: null, category: 'ppf', notes: '', allowDuplicates: false });
const deleteDialog = ref(false);
const taxDeleteDialog = ref(false);
const taxDeleteTarget = ref(null);
const calibDialog = ref(false);

const filteredModels = computed(() =>
  selectedMfgId.value ? models.value.filter((m) => m.manufacturer_id === selectedMfgId.value) : models.value
);
const filteredGenerations = computed(() =>
  selectedModelId.value ? generations.value.filter((g) => g.model_id === selectedModelId.value) : generations.value
);

async function loadTaxonomy() {
  if (!window.nextCut) return;
  const [mfgs, mods, gens, comps] = await Promise.all([
    window.nextCut.vehicles.listManufacturers(),
    window.nextCut.vehicles.listModels(),
    window.nextCut.vehicles.listGenerations(),
    window.nextCut.vehicles.listComponents(),
  ]);
  manufacturers.value = mfgs;
  models.value = mods;
  generations.value = gens;
  components.value = comps;
}

async function fetchPatterns() {
  if (!window.nextCut) return;
  loading.value = true;
  try {
    patterns.value = await window.nextCut.patterns.list({
      manufacturerId: selectedMfgId.value,
      modelId: selectedModelId.value,
      generationId: selectedGenId.value,
      componentId: selectedCompId.value,
      category: categoryFilter.value,
      search: search.value || '',
    });
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  } finally {
    loading.value = false;
  }
}

async function selectPattern(id) {
  selectedPattern.value = await window.nextCut.patterns.get(id);
}

function closeMfgDialog() {
  mfgDialog.value = false;
  editingMfgId.value = null;
  mfgForm.value = { name: '', country: '', notes: '' };
}

function openEditManufacturer() {
  const m = manufacturers.value.find((x) => x.id === selectedMfgId.value);
  if (!m) return;
  editingMfgId.value = m.id;
  mfgForm.value = { name: m.name, country: m.country || '', notes: m.notes || '' };
  mfgDialog.value = true;
}

async function saveManufacturer() {
  try {
    if (editingMfgId.value) {
      await window.nextCut.vehicles.updateManufacturer({ id: editingMfgId.value, ...mfgForm.value });
      closeMfgDialog();
      await loadTaxonomy();
      await fetchPatterns();
    } else {
      const created = await window.nextCut.vehicles.createManufacturer({ ...mfgForm.value });
      closeMfgDialog();
      await loadTaxonomy();
      selectedMfgId.value = created.id;
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

function closeModelDialog() {
  modelDialog.value = false;
  editingModelId.value = null;
  modelForm.value = { manufacturer_id: null, name: '', code: '', category: 'sedan', body_type: '' };
}

function openEditModel() {
  const m = models.value.find((x) => x.id === selectedModelId.value);
  if (!m) return;
  editingModelId.value = m.id;
  modelForm.value = {
    manufacturer_id: m.manufacturer_id,
    name: m.name,
    code: m.code || '',
    category: m.category || 'sedan',
    body_type: m.body_type || '',
  };
  modelDialog.value = true;
}

async function saveModel() {
  try {
    if (editingModelId.value) {
      await window.nextCut.vehicles.updateModel({ id: editingModelId.value, ...modelForm.value });
      closeModelDialog();
      await loadTaxonomy();
      await fetchPatterns();
    } else {
      const created = await window.nextCut.vehicles.createModel({ ...modelForm.value });
      closeModelDialog();
      await loadTaxonomy();
      selectedModelId.value = created.id;
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

function closeGenDialog() {
  genDialog.value = false;
  editingGenId.value = null;
  genForm.value = { model_id: null, name: '', start_year: null, end_year: null, facelift_info: '' };
}

function openEditGeneration() {
  const g = generations.value.find((x) => x.id === selectedGenId.value);
  if (!g) return;
  editingGenId.value = g.id;
  genForm.value = {
    model_id: g.model_id,
    name: g.name,
    start_year: g.start_year,
    end_year: g.end_year,
    facelift_info: g.facelift_info || '',
  };
  genDialog.value = true;
}

async function saveGeneration() {
  try {
    if (editingGenId.value) {
      await window.nextCut.vehicles.updateGeneration({ id: editingGenId.value, ...genForm.value });
      closeGenDialog();
      await loadTaxonomy();
      await fetchPatterns();
    } else {
      const created = await window.nextCut.vehicles.createGeneration({ ...genForm.value });
      closeGenDialog();
      await loadTaxonomy();
      selectedGenId.value = created.id;
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

function confirmTaxDelete(type, id) {
  let item = null;
  if (type === 'manufacturer') item = manufacturers.value.find((x) => x.id === id);
  if (type === 'model') item = models.value.find((x) => x.id === id);
  if (type === 'generation') item = generations.value.find((x) => x.id === id);
  if (!item) return;
  taxDeleteTarget.value = { type, id, name: item.name };
  taxDeleteDialog.value = true;
}

async function executeTaxDelete() {
  if (!taxDeleteTarget.value) return;
  const { type, id } = taxDeleteTarget.value;
  taxDeleteDialog.value = false;
  try {
    if (type === 'manufacturer') {
      await window.nextCut.vehicles.deleteManufacturer(id);
      selectedMfgId.value = null;
    } else if (type === 'model') {
      await window.nextCut.vehicles.deleteModel(id);
      selectedModelId.value = null;
    } else if (type === 'generation') {
      await window.nextCut.vehicles.deleteGeneration(id);
      selectedGenId.value = null;
    }
    await loadTaxonomy();
    await fetchPatterns();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  } finally {
    taxDeleteTarget.value = null;
  }
}

async function saveComponent() {
  try {
    await window.nextCut.vehicles.createComponent({ ...compForm.value });
    compDialog.value = false;
    compForm.value = { name: '', category: 'custom' };
    await loadTaxonomy();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

function openImportDialog() {
  importForm.value.generationId = selectedGenId.value;
  importForm.value.componentId = selectedCompId.value;
  importDialog.value = true;
}

async function runImport() {
  importDialog.value = false;
  try {
    const res = await window.nextCut.patterns.importDialog({ ...importForm.value });
    if (res.canceled) return;
    if (res.errors?.length) {
      errorMsg.value = res.errors.map((e) => `${e.filename}: ${e.message}`).join(' | ');
    }
    if (res.duplicates?.length) {
      store.notify(`Skipped ${res.duplicates.length} duplicate file(s)`, 'warning');
    }
    if (res.imported?.length) {
      store.notify(`Imported ${res.imported.length} pattern(s)`, 'success');
      await fetchPatterns();
      await selectPattern(res.imported[0].id);
      await store.refreshDashboard();
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function handleImportNewVersion() {
  if (!selectedPattern.value) return;
  try {
    const res = await window.nextCut.patterns.importVersionDialog({
      patternId: selectedPattern.value.id,
      notes: '',
    });
    if (!res.canceled && res.pattern) {
      selectedPattern.value = res.pattern;
      await fetchPatterns();
      store.notify(`Imported v${res.pattern.activeVersion?.version_number}`, 'success');
    }
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function activateVer(versionId) {
  if (!selectedPattern.value) return;
  selectedPattern.value = await window.nextCut.patterns.activateVersion({
    patternId: selectedPattern.value.id,
    versionId,
  });
  await fetchPatterns();
}

async function applyCalibration(payload) {
  try {
    selectedPattern.value = await window.nextCut.patterns.calibrate(payload);
    calibDialog.value = false;
    await fetchPatterns();
    store.notify(t('patterns.calibrated'), 'success');
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function openInEditor() {
  if (!selectedPattern.value) return;
  try {
    await editorStore.createProjectFromPattern(selectedPattern.value.id);
    router.push('/editor');
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function resetCalibration(patternId) {
  selectedPattern.value = await window.nextCut.patterns.resetCalibration(patternId);
  calibDialog.value = false;
  await fetchPatterns();
}

async function executeDelete() {
  if (!selectedPattern.value) return;
  await window.nextCut.patterns.remove(selectedPattern.value.id);
  selectedPattern.value = null;
  deleteDialog.value = false;
  await fetchPatterns();
  await store.refreshDashboard();
}

watch(selectedMfgId, () => {
  selectedModelId.value = null;
  selectedGenId.value = null;
});
watch(selectedModelId, () => {
  selectedGenId.value = null;
});
watch([search, selectedMfgId, selectedModelId, selectedGenId, selectedCompId, categoryFilter], fetchPatterns);

onMounted(async () => {
  await loadTaxonomy();
  await fetchPatterns();
});
</script>

<style scoped>
.pattern-svg-preview :deep(svg) {
  width: 100%;
  height: 100%;
  max-height: 216px;
}
</style>
