<template>
  <v-container fluid class="pa-6">
    <div class="d-flex align-center justify-space-between mb-6 flex-wrap ga-4">
      <div>
        <h1 class="text-h5 font-weight-bold">{{ t('dashboard.title') }}</h1>
        <p class="text-body-2 text-medium-emphasis mb-0">{{ t('app.tagline') }}</p>
      </div>
      <v-btn color="secondary" prepend-icon="mdi-plus" @click="dialog = true">
        {{ t('dashboard.newProject') }}
      </v-btn>
    </div>

    <v-progress-linear v-if="store.loading" indeterminate color="secondary" class="mb-4" />

    <v-alert v-if="store.error" type="error" variant="tonal" class="mb-4">
      {{ store.error }}
    </v-alert>

    <v-row dense class="mb-6">
      <v-col v-for="stat in statCards" :key="stat.label" cols="12" sm="6" md="3">
        <v-card variant="outlined" class="pa-4">
          <div class="d-flex align-center justify-space-between">
            <span class="text-body-2 text-medium-emphasis">{{ stat.label }}</span>
            <v-icon :icon="stat.icon" color="secondary" size="20" />
          </div>
          <div class="text-h4 font-weight-bold mt-2">{{ stat.value }}</div>
        </v-card>
      </v-col>
    </v-row>

    <v-row dense>
      <v-col cols="12" md="7">
        <v-card variant="outlined" class="mb-4">
          <v-card-title class="text-subtitle-1 font-weight-medium d-flex align-center justify-space-between">
            <span>{{ t('dashboard.recentProjects') }}</span>
            <v-btn size="x-small" variant="text" color="secondary" to="/projects">
              {{ t('nav.projects') }}
            </v-btn>
          </v-card-title>
          <v-divider />
          <v-list v-if="store.summary.recentProjects.length" density="compact">
            <v-list-item
              v-for="proj in store.summary.recentProjects"
              :key="proj.id"
              :title="proj.name"
              :subtitle="`${proj.customer_ref ? proj.customer_ref + ' · ' : ''}${proj.updated_at}`"
              @click="openAndNavigate(proj.id)"
            >
              <template #append>
                <v-chip size="x-small" color="secondary" variant="tonal">
                  {{ proj.status }}
                </v-chip>
              </template>
            </v-list-item>
          </v-list>
          <v-card-text v-else class="text-body-2 text-medium-emphasis">
            {{ t('dashboard.noProjects') }}
          </v-card-text>
        </v-card>

        <v-card variant="outlined">
          <v-card-title class="text-subtitle-1 font-weight-medium">
            {{ t('dashboard.recentActivity') }}
          </v-card-title>
          <v-divider />
          <v-list v-if="store.summary.recentActivity.length" density="compact">
            <v-list-item
              v-for="act in store.summary.recentActivity"
              :key="act.id"
              :title="act.summary"
              :subtitle="act.created_at"
            >
              <template #append>
                <v-chip size="x-small" variant="tonal">{{ act.action }}</v-chip>
              </template>
            </v-list-item>
          </v-list>
          <v-card-text v-else class="text-body-2 text-medium-emphasis">
            {{ t('dashboard.noActivity') }}
          </v-card-text>
        </v-card>
      </v-col>

      <v-col cols="12" md="5">
        <v-card variant="outlined" class="mb-4">
          <v-card-title class="text-subtitle-1 font-weight-medium">
            {{ t('dashboard.licenseStatus') }}
          </v-card-title>
          <v-divider />
          <v-card-text>
            <div class="d-flex align-center justify-space-between mb-1">
              <span>{{ t(`license.${store.summary.license.status}`) }}</span>
              <v-chip
                size="small"
                :color="store.summary.license.status === 'active' ? 'success' : 'warning'"
                variant="tonal"
              >
                {{ store.summary.license.status }}
              </v-chip>
            </div>
            <div class="text-caption text-medium-emphasis">
              {{ t('dashboard.licensePending') }}
            </div>
          </v-card-text>
        </v-card>

        <v-card variant="outlined">
          <v-card-title class="text-subtitle-1 font-weight-medium">
            {{ t('dashboard.recentJobs') }}
          </v-card-title>
          <v-divider />
          <v-list v-if="store.summary.recentJobs.length" density="compact">
            <v-list-item
              v-for="job in store.summary.recentJobs"
              :key="job.id"
              :title="`Job #${job.id}`"
              :subtitle="job.created_at"
            >
              <template #append>
                <v-chip v-if="job.is_simulated" size="x-small" color="info" class="me-2">
                  SIMULATED
                </v-chip>
                <v-chip size="x-small" variant="tonal">{{ job.status }}</v-chip>
              </template>
            </v-list-item>
          </v-list>
          <v-card-text v-else class="text-body-2 text-medium-emphasis">
            {{ t('dashboard.noJobs') }}
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <v-dialog v-model="dialog" max-width="440">
      <v-card>
        <v-card-title>{{ t('dashboard.newProject') }}</v-card-title>
        <v-card-text class="d-flex flex-column ga-3">
          <v-text-field
            v-model="newProjectName"
            :label="t('projects.name')"
            variant="outlined"
            density="comfortable"
            autofocus
            @keyup.enter="submitProject"
          />
          <v-text-field
            v-model="newProjectCustomerRef"
            :label="t('projects.customerRef')"
            variant="outlined"
            density="comfortable"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="dialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn
            color="secondary"
            :disabled="!newProjectName.trim()"
            @click="submitProject"
          >
            {{ t('common.create') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useAppStore } from '../stores/app.js';

const { t } = useI18n();
const router = useRouter();
const store = useAppStore();

const dialog = ref(false);
const newProjectName = ref('');
const newProjectCustomerRef = ref('');

const statCards = computed(() => [
  { label: t('dashboard.projects'), value: store.summary.counts.projects, icon: 'mdi-folder-outline' },
  { label: t('dashboard.archivedProjects'), value: store.summary.counts.archivedProjects, icon: 'mdi-archive-outline' },
  { label: t('dashboard.materials'), value: store.summary.counts.materials, icon: 'mdi-layers-outline' },
  { label: t('dashboard.jobs'), value: store.summary.counts.cuttingJobs, icon: 'mdi-content-cut' },
]);

async function submitProject() {
  const trimmed = newProjectName.value.trim();
  if (!trimmed) return;
  await store.createProject({
    name: trimmed,
    customer_ref: newProjectCustomerRef.value.trim(),
    status: 'draft',
  });
  newProjectName.value = '';
  newProjectCustomerRef.value = '';
  dialog.value = false;
}

async function openAndNavigate(id) {
  await store.openProject(id);
  router.push('/projects');
}

onMounted(() => {
  store.refreshDashboard();
});
</script>
