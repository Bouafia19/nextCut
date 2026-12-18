<template>
  <v-container fluid class="pa-6">
    <div class="d-flex align-center justify-space-between mb-6 flex-wrap ga-4">
      <div>
        <h1 class="text-h5 font-weight-bold">{{ t('projects.title') }}</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">{{ t('projects.subtitle') }}</p>
      </div>
      <v-btn color="secondary" prepend-icon="mdi-plus" @click="openCreateDialog">
        {{ t('projects.newProject') }}
      </v-btn>
    </div>

    <v-alert v-if="errorMsg" type="error" variant="tonal" class="mb-4" closable @click:close="errorMsg = ''">
      {{ errorMsg }}
    </v-alert>

    <v-card variant="outlined" class="mb-6">
      <v-tabs v-model="tab" color="secondary">
        <v-tab value="active">{{ t('projects.activeTab') }}</v-tab>
        <v-tab value="archived">{{ t('projects.archivedTab') }}</v-tab>
      </v-tabs>
      <v-divider />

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
          v-model="statusFilter"
          :label="t('projects.status')"
          :items="statusFilterItems"
          variant="outlined"
          density="compact"
          hide-details
          style="max-width: 180px"
        />

        <v-select
          v-model="sortBy"
          :label="t('projects.sortBy')"
          :items="[
            { title: t('projects.sortUpdated'), value: 'updated_at' },
            { title: t('projects.sortName'), value: 'name' },
          ]"
          variant="outlined"
          density="compact"
          hide-details
          style="max-width: 200px"
        />

        <v-btn
          :icon="sortDir === 'asc' ? 'mdi-sort-ascending' : 'mdi-sort-descending'"
          variant="outlined"
          size="small"
          @click="toggleSortDir"
        />
      </v-card-text>

      <v-progress-linear v-if="loading" indeterminate color="secondary" />

      <v-table v-if="projects.length" density="comfortable">
        <thead>
          <tr>
            <th>ID</th>
            <th>{{ t('projects.name') }}</th>
            <th>{{ t('projects.customerRef') }}</th>
            <th>{{ t('projects.status') }}</th>
            <th>{{ t('common.createdAt') }}</th>
            <th>{{ t('common.updatedAt') }}</th>
            <th class="text-end">{{ t('common.actions') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="proj in projects" :key="proj.id">
            <td class="text-caption text-medium-emphasis">#{{ proj.id }}</td>
            <td>
              <div class="font-weight-medium">{{ proj.name }}</div>
              <div v-if="proj.description" class="text-caption text-medium-emphasis">
                {{ proj.description }}
              </div>
            </td>
            <td>{{ proj.customer_ref || '—' }}</td>
            <td>
              <v-chip size="x-small" :color="statusColor(proj.status)" variant="tonal">
                {{ proj.status }}
              </v-chip>
            </td>
            <td class="text-caption">{{ proj.created_at }}</td>
            <td class="text-caption">{{ proj.updated_at }}</td>
            <td class="text-end">
              <v-btn
                size="x-small"
                variant="tonal"
                color="secondary"
                class="me-1"
                @click="handleOpenProject(proj.id)"
              >
                {{ t('projects.openProject') }}
              </v-btn>
              <v-btn
                icon="mdi-pencil-outline"
                size="x-small"
                variant="text"
                @click="openEditDialog(proj)"
              />
              <v-btn
                v-if="!proj.is_archived"
                icon="mdi-archive-arrow-down-outline"
                size="x-small"
                variant="text"
                :title="t('projects.archive')"
                @click="handleArchive(proj)"
              />
              <v-btn
                v-else
                icon="mdi-archive-arrow-up-outline"
                size="x-small"
                variant="text"
                color="success"
                :title="t('projects.restore')"
                @click="handleRestore(proj)"
              />
              <v-btn
                icon="mdi-delete-outline"
                size="x-small"
                variant="text"
                color="error"
                @click="confirmDelete(proj)"
              />
            </td>
          </tr>
        </tbody>
      </v-table>

      <v-card-text v-else-if="!loading" class="text-center py-8 text-medium-emphasis">
        {{ tab === 'archived' ? t('projects.emptyArchived') : t('projects.emptyActive') }}
      </v-card-text>
    </v-card>

    <!-- Opened Project Inspector -->
    <v-card v-if="store.activeProject" variant="outlined">
      <v-card-title class="d-flex align-center justify-space-between">
        <span>{{ t('projects.loadedTitle') }}: {{ store.activeProject.name }}</span>
        <v-btn icon="mdi-close" size="small" variant="text" @click="store.activeProject = null" />
      </v-card-title>
      <v-divider />
      <v-card-text>
        <v-row dense>
          <v-col cols="12" md="4">
            <div class="text-caption text-medium-emphasis">{{ t('projects.customerRef') }}</div>
            <div>{{ store.activeProject.customer_ref || '—' }}</div>
          </v-col>
          <v-col cols="12" md="4">
            <div class="text-caption text-medium-emphasis">{{ t('projects.status') }}</div>
            <div>{{ store.activeProject.status }}</div>
          </v-col>
          <v-col cols="12" md="4">
            <div class="text-caption text-medium-emphasis">{{ t('projects.documentObjects') }}</div>
            <div>{{ parsedDocObjectsCount }}</div>
          </v-col>
          <v-col v-if="store.activeProject.description" cols="12" class="mt-2">
            <div class="text-caption text-medium-emphasis">{{ t('projects.description') }}</div>
            <div>{{ store.activeProject.description }}</div>
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>

    <!-- Create / Edit Dialog -->
    <v-dialog v-model="formDialog" max-width="500">
      <v-card>
        <v-card-title>
          {{ editingId ? t('projects.editProject') : t('projects.newProject') }}
        </v-card-title>
        <v-card-text class="d-flex flex-column ga-3">
          <v-text-field
            v-model="form.name"
            :label="t('projects.name')"
            variant="outlined"
            density="comfortable"
            autofocus
          />
          <v-text-field
            v-model="form.customer_ref"
            :label="t('projects.customerRef')"
            variant="outlined"
            density="comfortable"
          />
          <v-select
            v-model="form.status"
            :label="t('projects.status')"
            :items="[
              { title: t('projects.statusDraft'), value: 'draft' },
              { title: t('projects.statusReady'), value: 'ready' },
              { title: t('projects.statusCompleted'), value: 'completed' },
            ]"
            variant="outlined"
            density="comfortable"
          />
          <v-textarea
            v-model="form.description"
            :label="t('projects.description')"
            variant="outlined"
            rows="3"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="formDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="secondary" :disabled="!form.name.trim()" @click="submitForm">
            {{ editingId ? t('common.save') : t('common.create') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Delete Confirmation Dialog -->
    <v-dialog v-model="deleteDialog" max-width="420">
      <v-card>
        <v-card-title>{{ t('projects.deleteConfirmTitle') }}</v-card-title>
        <v-card-text>
          {{ t('projects.deleteConfirmText', { name: deleteTarget?.name || '' }) }}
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
import { useEditorStore } from '../stores/editor.js';
import { useRouter } from 'vue-router';

const { t } = useI18n();
const router = useRouter();
const store = useAppStore();
const editorStore = useEditorStore();

const tab = ref('active');
const search = ref('');
const statusFilter = ref('all');
const sortBy = ref('updated_at');
const sortDir = ref('desc');

const projects = ref([]);
const loading = ref(false);
const errorMsg = ref('');

const formDialog = ref(false);
const editingId = ref(null);
const form = ref({ name: '', description: '', customer_ref: '', status: 'draft' });

const deleteDialog = ref(false);
const deleteTarget = ref(null);

const statusFilterItems = computed(() => [
  { title: t('common.all'), value: 'all' },
  { title: t('projects.statusDraft'), value: 'draft' },
  { title: t('projects.statusReady'), value: 'ready' },
  { title: t('projects.statusCompleted'), value: 'completed' },
]);

const parsedDocObjectsCount = computed(() => {
  if (!store.activeProject?.document_json) return 0;
  try {
    const parsed = JSON.parse(store.activeProject.document_json);
    return Array.isArray(parsed.objects) ? parsed.objects.length : 0;
  } catch {
    return 0;
  }
});

function statusColor(status) {
  if (status === 'completed') return 'success';
  if (status === 'ready') return 'secondary';
  return 'warning';
}

async function fetchProjects() {
  if (!window.nextCut) return;
  loading.value = true;
  errorMsg.value = '';
  try {
    projects.value = await window.nextCut.projects.list({
      search: search.value || '',
      status: statusFilter.value,
      archived: tab.value === 'archived',
      sortBy: sortBy.value,
      sortDir: sortDir.value,
    });
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  } finally {
    loading.value = false;
  }
}

function toggleSortDir() {
  sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc';
}

function openCreateDialog() {
  editingId.value = null;
  form.value = { name: '', description: '', customer_ref: '', status: 'draft' };
  formDialog.value = true;
}

function openEditDialog(proj) {
  editingId.value = proj.id;
  form.value = {
    name: proj.name,
    description: proj.description || '',
    customer_ref: proj.customer_ref || '',
    status: proj.status,
  };
  formDialog.value = true;
}

async function submitForm() {
  if (!window.nextCut || !form.value.name.trim()) return;
  try {
    if (editingId.value) {
      await window.nextCut.projects.update({
        id: editingId.value,
        ...form.value,
      });
      if (store.activeProject?.id === editingId.value) {
        await store.openProject(editingId.value);
      }
    } else {
      await store.createProject(form.value);
    }
    formDialog.value = false;
    await fetchProjects();
    await store.refreshDashboard();
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function handleOpenProject(id) {
  try {
    await store.openProject(id);
    await editorStore.openProject(id);
    router.push('/editor');
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : String(err);
  }
}

async function handleArchive(proj) {
  await window.nextCut.projects.archive(proj.id);
  if (store.activeProject?.id === proj.id) {
    store.activeProject = null;
  }
  await fetchProjects();
  await store.refreshDashboard();
}

async function handleRestore(proj) {
  await window.nextCut.projects.restore(proj.id);
  await fetchProjects();
  await store.refreshDashboard();
}

function confirmDelete(proj) {
  deleteTarget.value = proj;
  deleteDialog.value = true;
}

async function executeDelete() {
  if (!deleteTarget.value) return;
  const id = deleteTarget.value.id;
  await window.nextCut.projects.remove(id);
  if (store.activeProject?.id === id) {
    store.activeProject = null;
  }
  deleteDialog.value = false;
  deleteTarget.value = null;
  await fetchProjects();
  await store.refreshDashboard();
}

watch([tab, search, statusFilter, sortBy, sortDir], fetchProjects);
onMounted(fetchProjects);
</script>
