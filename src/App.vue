<template>
  <v-app>
    <v-navigation-drawer permanent :rail="store.compactSidebar" width="230">
      <div class="pa-4 d-flex align-center ga-2">
        <v-icon icon="mdi-scissors-cutting" color="secondary" size="26" />
        <div v-if="!store.compactSidebar">
          <div class="text-subtitle-1 font-weight-bold lh-1">{{ t('app.name') }}</div>
          <div class="text-caption text-medium-emphasis">v{{ store.appInfo.version }}</div>
        </div>
      </div>

      <v-divider />

      <v-list nav density="compact" class="mt-2">
        <v-list-item
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          :prepend-icon="item.icon"
          :title="t(item.label)"
          color="secondary"
        />
      </v-list>
    </v-navigation-drawer>

    <v-app-bar flat border="b" density="compact">
      <v-app-bar-title class="text-body-2 font-weight-medium">
        {{ t('app.tagline') }}
      </v-app-bar-title>

      <v-spacer />

      <v-chip
        v-if="store.activeProject"
        size="small"
        color="secondary"
        variant="tonal"
        class="me-3"
        prepend-icon="mdi-folder-open-outline"
        @click="router.push('/projects')"
      >
        {{ store.activeProject.name }}
      </v-chip>

      <v-btn-toggle
        :model-value="store.locale"
        density="compact"
        variant="outlined"
        mandatory
        class="me-3"
        @update:model-value="changeLocale"
      >
        <v-btn value="en" size="x-small">EN</v-btn>
        <v-btn value="fr" size="x-small">FR</v-btn>
        <v-btn value="ar" size="x-small">AR</v-btn>
      </v-btn-toggle>

      <v-btn
        :icon="store.theme === 'light' ? 'mdi-weather-night' : 'mdi-weather-sunny'"
        size="small"
        variant="text"
        @click="toggleTheme"
      />
    </v-app-bar>

    <v-main>
      <router-view />
    </v-main>

    <v-snackbar v-model="store.snackbar.show" :color="store.snackbar.color" timeout="3000" location="bottom end">
      {{ store.snackbar.text }}
    </v-snackbar>
  </v-app>
</template>

<script setup>
import { onMounted, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { useTheme, useLocale } from 'vuetify';
import { useAppStore } from './stores/app.js';

const { t, locale: i18nLocale } = useI18n();
const router = useRouter();
const vuetifyTheme = useTheme();
const vuetifyLocale = useLocale();
const store = useAppStore();

const navItems = [
  { to: '/', icon: 'mdi-view-dashboard-outline', label: 'nav.dashboard' },
  { to: '/projects', icon: 'mdi-folder-multiple-outline', label: 'nav.projects' },
  { to: '/materials', icon: 'mdi-layers-outline', label: 'nav.materials' },
  { to: '/patterns', icon: 'mdi-car-outline', label: 'nav.patterns' },
  { to: '/editor', icon: 'mdi-vector-polyline-edit', label: 'nav.editor' },
  { to: '/cutting', icon: 'mdi-content-cut', label: 'nav.cutting' },
  { to: '/nesting', icon: 'mdi-view-grid-outline', label: 'nav.nesting' },
  { to: '/plotter', icon: 'mdi-printer-3d-nozzle-outline', label: 'nav.plotter' },
  { to: '/license', icon: 'mdi-key-outline', label: 'nav.license' },
  { to: '/settings', icon: 'mdi-cog-outline', label: 'nav.settings' },
];

function applyTheme(mode) {
  if (mode === 'system') {
    const prefersDark =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    vuetifyTheme.global.name.value = prefersDark ? 'nextCutDark' : 'nextCutLight';
    return;
  }
  vuetifyTheme.global.name.value = mode === 'light' ? 'nextCutLight' : 'nextCutDark';
}

function applyLocale(lang) {
  i18nLocale.value = lang;
  vuetifyLocale.current.value = lang;
  if (typeof document !== 'undefined') {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }
}

async function toggleTheme() {
  const next = store.theme === 'light' ? 'dark' : 'light';
  await store.setTheme(next);
}

async function changeLocale(lang) {
  if (!lang) return;
  await store.setLocale(lang);
}

watch(() => store.theme, applyTheme, { immediate: true });
watch(() => store.locale, applyLocale, { immediate: true });

onMounted(async () => {
  await store.initialize();
  const targetMap = {
    dashboard: '/',
    projects: '/projects',
    materials: '/materials',
    editor: '/editor',
  };
  const target = targetMap[store.startupView];
  if (target && router.currentRoute.value.path === '/' && target !== '/') {
    router.replace(target);
  }
});
</script>
