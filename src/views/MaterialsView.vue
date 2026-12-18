<template>
  <v-container fluid class="pa-6">
    <div class="d-flex align-center justify-space-between mb-6 flex-wrap ga-4">
      <div>
        <h1 class="text-h5 font-weight-bold">{{ t('materials.title') }}</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">{{ t('materials.subtitle') }}</p>
      </div>
      <v-btn color="secondary" prepend-icon="mdi-plus" @click="openCreateDialog">
        {{ t('materials.addMaterial') }}
      </v-btn>
    </div>

    <v-alert v-if="errorMsg" type="error" variant="tonal" class="mb-4" closable @click:close="errorMsg = ''">
      {{ errorMsg }}
    </v-alert>

    <v-card variant="outlined">
      <v-card-text class="d-flex flex-wrap ga-3 align-center">
        <v-text-field
          v-model="search"
          :label="t('common.search')"
          prepend-inner-icon="mdi-magnify"
          variant="outlined"
          density="compact"
          hide-details
          clearable
          style="min-width: 220px; max-width: 340px"
        />

        <v-select
          v-model="typeFilter"
          :label="t('materials.category')"
          :items="categoryFilterItems"
          variant="outlined"
          density="compact"
          hide-details
          style="max-width: 220px"
        />
      </v-card-text>

      <v-progress-linear v-if="loading" indeterminate color="secondary" />

      <v-table v-if="materials.length" density="comfortable">
        <thead>
          <tr>
            <th>{{ t('materials.name') }}</th>
            <th>{{ t('materials.category') }}</th>
            <th>{{ t('materials.brand') }} / {{ t('materials.supplier') }}</th>
            <th>{{ t('materials.widthMm') }} × {{ t('materials.lengthMm') }}</th>
            <th>{{ t('materials.remainingMm') }}</th>
            <th>{{ t('materials.quantity') }}</th>
            <th>{{ t('materials.stockStatus') }}</th>
            <th class="text-end">{{ t('common.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="mat in materials" :key="mat.id">
            <td>
              <div class="font-weight-medium">{{ mat.name }}</div>
              <div v-if="mat.thickness_mil" class="text-caption text-medium-emphasis">
                {{ mat.thickness_mil }} mil
              </div>
            </td>
            <td>
              <v-chip size="x-small" color="secondary" variant="tonal">
                {{ categoryLabel(mat.type) }}
              </v-chip>
            </td>
            <td>
              <div>{{ mat.brand || '—' }}</div>
              <div v-if="mat.supplier" class="text-caption text-medium-emphasis">{{ mat.supplier }}</div>
            </td>
            <td>{{ mat.roll_width_mm }} × {{ mat.roll_length_mm }} {{ mat.unit }}</td>
            <td>{{ mat.remaining_length_mm }} {{ mat.unit }}</td>
            <td>{{ mat.quantity }}</td>
            <td>
              <v-chip size="x-small" :color="stockStatus(mat).color" variant="tonal">
                {{ stockStatus(mat).label }}
              </v-chip>
            </td>
            <td class="text-end">
              <v-btn
                icon="mdi-pencil-outline"
                size="x-small"
                variant="text"
                @click="openEditDialog(mat)"
              />
              <v-btn
                icon="mdi-delete-outline"
                size="x-small"
                variant="text"
                color="error"
                @click="confirmDelete(mat)"
              />
            </td>
          </tr>
        </tbody>
      </v-table>

      <v-card-text v-else-if="!loading" class="text-center py-8 text-medium-emphasis">
        {{ t('materials.empty') }}
      </v-card-text>
    </v-card>

    <!-- Create / Edit Dialog -->
    <v-dialog v-model="formDialog" max-width="600">
      <v-card>
        <v-card-title>
          {{ editingId ? t('materials.editMaterial') : t('materials.addMaterial') }}
        </v-card-title>
        <v-card-text>
          <v-row dense>
            <v-col cols="12" sm="7">
              <v-text-field v-model="form.name" :label="t('materials.name')" variant="outlined" density="compact" />
            </v-col>
            <v-col cols="12" sm="5">
              <v-select
                v-model="form.type"
                :label="t('materials.category')"
                :items="categoryItems"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="form.brand" :label="t('materials.brand')" variant="outlined" density="compact" />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field v-model="form.supplier" :label="t('materials.supplier')" variant="outlined" density="compact" />
            </v-col>
            <v-col cols="6" sm="4">
              <v-text-field
                v-model.number="form.roll_width_mm"
                :label="t('materials.widthMm')"
                type="number"
                min="1"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col cols="6" sm="4">
              <v-text-field
                v-model.number="form.roll_length_mm"
                :label="t('materials.lengthMm')"
                type="number"
                min="1"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col cols="12" sm="4">
              <v-text-field
                v-model.number="form.remaining_length_mm"
                :label="t('materials.remainingMm')"
                type="number"
                min="0"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col cols="4">
              <v-text-field
                v-model.number="form.quantity"
                :label="t('materials.quantity')"
                type="number"
                min="0"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col cols="4">
              <v-select
                v-model="form.unit"
                :label="t('materials.unit')"
                :items="['mm', 'cm', 'm', 'in', 'ft']"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col cols="4">
              <v-text-field
                v-model.number="form.thickness_mil"
                :label="t('materials.thicknessMil')"
                type="number"
                min="0.1"
                step="0.5"
                variant="outlined"
                density="compact"
              />
            </v-col>
            <v-col cols="12">
              <v-textarea v-model="form.notes" :label="t('materials.notes')" variant="outlined" rows="2" />
            </v-col>
          </v-row>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="formDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="secondary" :disabled="!isFormValid" @click="submitForm">
            {{ editingId ? t('common.save') : t('common.create') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Delete Confirmation -->
    <v-dialog v-model="deleteDialog" max-width="420">
      <v-card>
        <v-card-title>{{ t('materials.deleteConfirmTitle') }}</v-card-title>
        <v-card-text>
          {{ t('materials.deleteConfirmText', { name: deleteTarget?.name || '' }) }}
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="deleteDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="error" @click="executeDelete">{{ t('common.delete') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAppStore } from '../stores/app.js';

const { t } = useI18n();
const store = useAppStore();

const search = ref('');
const typeFilter = ref('all');
const materials = ref([]);
const loading = ref(false);
const errorMsg = ref('');

const formDialog = ref(false);
const editingId = ref(null);
const form = ref(defaultForm());

const deleteDialog = ref(false);
const deleteTarget = ref(null);

function defaultForm() {
  return {
    name: '',
    type: 'ppf',
    brand: '',
    supplier: '',
    unit: 'mm',
    quantity: 1,
    roll_width_mm: 1524,
    roll_length_mm: 15000,
    remaining_length_mm: 15000,
    thickness_mil: 8,
    notes: '',
  };
}

const categoryItems = computed(() => [
  { title: t('materials.typePpf'), value: 'ppf' },
  { title: t('materials.typeTint'), value: 'tint' },
  { title: t('materials.typeOther'), value: 'other' },
]);

const categoryFilterItems = computed(() => [
  { title: t('common.all'), value: 'all' },
  ...categoryItems.value,
]);

const isFormValid = computed(() => {
  return (
    form.value.name.trim().length > 0 &&
    Number(form.value.roll_width_mm) > 0 &&
    Number(form.value.roll_length_mm) > 0 &&
    Number(form.value.remaining_length_mm) >= 0 &&
    Number(form.value.remaining_length_mm) <= Number(form.value.roll_length_mm) &&
    Number(form.value.quantity) >= 0
  );
});

function categoryLabel(type) {
  if (type === 'ppf') return t('materials.typePpf');
  if (type === 'tint') return t('materials.typeTint');
  return t('materials.typeOther');
}

function stockStatus(mat) {
  if (mat.quantity <= 0 || mat.remaining_length_mm <= 0) {
    return { label: t('materials.outOfStock'), color: 'error' };
  }
  if (mat.remaining_length_mm < mat.roll_length_mm * 0.2) {
    return { label: t('materials.lowStock'), color: 'warning' };
  }
  return { label: t('materials.inStock'), color: 'success' };
}

async function fetchMaterials() {
  if (!window.nextCut) return;
  loading.value = true;
  errorMsg.value = '';
  try {
    materials.value = await window.nextCut.materials.list({
      search: search.value || '',
      type: typeFilter.value,
    });
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  } finally {
    loading.value = false;
  }
}

function openCreateDialog() {
  editingId.value = null;
  form.value = defaultForm();
  formDialog.value = true;
}

function openEditDialog(mat) {
  editingId.value = mat.id;
  form.value = {
    name: mat.name,
    type: mat.type,
    brand: mat.brand || '',
    supplier: mat.supplier || '',
    unit: mat.unit || 'mm',
    quantity: mat.quantity,
    roll_width_mm: mat.roll_width_mm,
    roll_length_mm: mat.roll_length_mm,
    remaining_length_mm: mat.remaining_length_mm,
    thickness_mil: mat.thickness_mil ?? '',
    notes: mat.notes || '',
  };
  formDialog.value = true;
}

async function submitForm() {
  if (!window.nextCut || !isFormValid.value) return;
  try {
    const payload = {
      ...form.value,
      thickness_mil: form.value.thickness_mil === '' ? null : Number(form.value.thickness_mil),
    };
    if (editingId.value) {
      await window.nextCut.materials.update({ id: editingId.value, ...payload });
    } else {
      await window.nextCut.materials.create(payload);
    }
    formDialog.value = false;
    await fetchMaterials();
    await store.refreshDashboard();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

function confirmDelete(mat) {
  deleteTarget.value = mat;
  deleteDialog.value = true;
}

async function executeDelete() {
  if (!deleteTarget.value) return;
  await window.nextCut.materials.remove(deleteTarget.value.id);
  deleteDialog.value = false;
  deleteTarget.value = null;
  await fetchMaterials();
  await store.refreshDashboard();
}

watch([search, typeFilter], fetchMaterials);
onMounted(fetchMaterials);
</script>
