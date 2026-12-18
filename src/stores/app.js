/**
 * @fileoverview Main Pinia application store managing settings, active project, and dashboard summary.
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useAppStore = defineStore('app', () => {
  const theme = ref('dark');
  const locale = ref('en');
  const units = ref('mm');
  const startupView = ref('dashboard');
  const compactSidebar = ref(false);

  const appInfo = ref({
    name: 'nextCut',
    version: '0.1.0',
    platform: 'linux',
    arch: 'x64',
    electronVersion: '',
    systemDark: true,
  });

  const summary = ref({
    counts: { projects: 0, archivedProjects: 0, patterns: 0, materials: 0, cuttingJobs: 0 },
    recentProjects: [],
    recentJobs: [],
    recentActivity: [],
    license: { status: 'not_activated', expires_at: null, device_id: null },
  });

  const activeProject = ref(null);
  const loading = ref(false);
  const error = ref(null);
  const snackbar = ref({ show: false, text: '', color: 'success' });

  /**
   * Shows a brief status notification.
   * @param {string} text
   * @param {'success' | 'error' | 'info' | 'warning'} [color='success']
   */
  function notify(text, color = 'success') {
    snackbar.value = { show: true, text, color };
  }

  /**
   * Loads initial settings, app info, and dashboard summary from Electron main process.
   */
  async function initialize() {
    if (!window.nextCut) return;
    loading.value = true;
    error.value = null;
    try {
      const [info, settings, dash] = await Promise.all([
        window.nextCut.app.getInfo(),
        window.nextCut.settings.getAll(),
        window.nextCut.dashboard.getSummary(),
      ]);
      appInfo.value = info;
      if (['dark', 'light', 'system'].includes(settings.theme)) {
        theme.value = settings.theme;
      }
      if (['en', 'fr', 'ar'].includes(settings.locale)) {
        locale.value = settings.locale;
      }
      if (['mm', 'cm', 'in'].includes(settings.units)) {
        units.value = settings.units;
      }
      if (['dashboard', 'projects', 'materials', 'editor'].includes(settings.startup_view)) {
        startupView.value = settings.startup_view;
      }
      if (typeof settings.compact_sidebar === 'boolean') {
        compactSidebar.value = settings.compact_sidebar;
      }
      summary.value = dash;
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err);
    } finally {
      loading.value = false;
    }
  }

  /**
   * Refreshes dashboard summary from SQLite.
   */
  async function refreshDashboard() {
    if (!window.nextCut) return;
    loading.value = true;
    error.value = null;
    try {
      summary.value = await window.nextCut.dashboard.getSummary();
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err);
    } finally {
      loading.value = false;
    }
  }

  /**
   * Creates a new project in SQLite and refreshes the dashboard.
   * @param {{ name: string, description?: string, customer_ref?: string, status?: string }} payload
   */
  async function createProject(payload) {
    if (!window.nextCut) return null;
    const data = typeof payload === 'string' ? { name: payload, status: 'draft' } : payload;
    const created = await window.nextCut.projects.create(data);
    await refreshDashboard();
    return created;
  }

  /**
   * Opens a project by loading its full saved data from SQLite.
   * @param {number} id
   */
  async function openProject(id) {
    if (!window.nextCut) return null;
    const loaded = await window.nextCut.projects.get(id);
    activeProject.value = loaded;
    return loaded;
  }

  /**
   * Persists a single setting key to SQLite.
   * @param {string} key
   * @param {unknown} value
   */
  async function setSetting(key, value) {
    if (key === 'theme') theme.value = value;
    if (key === 'locale') locale.value = value;
    if (key === 'units') units.value = value;
    if (key === 'startup_view') startupView.value = value;
    if (key === 'compact_sidebar') compactSidebar.value = value;

    if (window.nextCut) {
      await window.nextCut.settings.set(key, value);
    }
  }

  return {
    theme,
    locale,
    units,
    startupView,
    compactSidebar,
    appInfo,
    summary,
    activeProject,
    loading,
    error,
    snackbar,
    notify,
    initialize,
    refreshDashboard,
    createProject,
    openProject,
    setSetting,
    setTheme: (v) => setSetting('theme', v),
    setLocale: (v) => setSetting('locale', v),
  };
});
