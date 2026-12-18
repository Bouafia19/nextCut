<template>
  <v-container fluid class="pa-6">
    <v-card variant="outlined" class="pa-6">
      <div class="d-flex align-center ga-3 mb-2">
        <v-icon icon="mdi-wrench-outline" color="secondary" />
        <h1 class="text-h6 font-weight-bold">{{ t(`nav.${moduleKey}`) }}</h1>
      </div>
      <p class="text-body-2 text-medium-emphasis mb-0">
        Module scheduled in the nextCut development roadmap. Core architecture and SQLite schema are ready.
      </p>
    </v-card>
  </v-container>
</template>

<script setup>
import { useI18n } from 'vue-i18n';

defineProps({
  moduleKey: {
    type: String,
    required: true,
  },
});

const { t } = useI18n();
</script>
