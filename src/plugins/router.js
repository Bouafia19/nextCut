/**
 * @fileoverview Vue Router configuration for nextCut modules.
 */
import { createRouter, createWebHashHistory } from 'vue-router';
import DashboardView from '../views/DashboardView.vue';
import ProjectsView from '../views/ProjectsView.vue';
import MaterialsView from '../views/MaterialsView.vue';
import PatternsView from '../views/PatternsView.vue';
import EditorView from '../views/EditorView.vue';
import CuttingPrepView from '../views/CuttingPrepView.vue';
import NestingView from '../views/NestingView.vue';
import PlotterView from '../views/PlotterView.vue';
import SettingsView from '../views/SettingsView.vue';
import ModuleView from '../views/ModuleView.vue';

const routes = [
  { path: '/', name: 'dashboard', component: DashboardView },
  { path: '/projects', name: 'projects', component: ProjectsView },
  { path: '/materials', name: 'materials', component: MaterialsView },
  { path: '/patterns', name: 'patterns', component: PatternsView },
  { path: '/editor', name: 'editor', component: EditorView },
  { path: '/cutting', name: 'cutting', component: CuttingPrepView },
  { path: '/nesting', name: 'nesting', component: NestingView },
  { path: '/plotter', name: 'plotter', component: PlotterView },
  { path: '/settings', name: 'settings', component: SettingsView },
  { path: '/license', name: 'license', component: ModuleView, props: { moduleKey: 'license' } },
];

export const router = createRouter({
  history: createWebHashHistory(),
  routes,
});
