<template>
  <div class="d-flex flex-column align-center py-2 px-1 border-e bg-surface" style="width: 52px">
    <v-btn
      v-for="tool in tools"
      :key="tool.id"
      :icon="tool.icon"
      :color="editor.activeTool === tool.id ? 'secondary' : undefined"
      :variant="editor.activeTool === tool.id ? 'tonal' : 'text'"
      size="small"
      :title="tool.label"
      class="mb-1"
      @click="editor.activeTool = tool.id"
    />

    <v-divider class="w-75 my-2" />

    <v-btn
      icon="mdi-content-duplicate"
      size="small"
      variant="text"
      :disabled="!editor.selectedIds.length"
      :title="t('editor.duplicate')"
      class="mb-1"
      @click="editor.duplicateSelected()"
    />
    <v-btn
      icon="mdi-group"
      size="small"
      variant="text"
      :disabled="editor.selectedIds.length < 2"
      :title="t('editor.group')"
      class="mb-1"
      @click="editor.groupSelected()"
    />
    <v-btn
      icon="mdi-ungroup"
      size="small"
      variant="text"
      :disabled="!hasGroupedSelection"
      :title="t('editor.ungroup')"
      class="mb-1"
      @click="editor.ungroupSelected()"
    />
    <v-btn
      icon="mdi-delete-outline"
      size="small"
      variant="text"
      color="error"
      :disabled="!editor.selectedIds.length"
      :title="t('common.delete')"
      @click="editor.deleteSelected()"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useEditorStore } from '../../stores/editor.js';

const { t } = useI18n();
const editor = useEditorStore();

const tools = [
  { id: 'select', icon: 'mdi-cursor-default-outline', label: 'Select' },
  { id: 'node', icon: 'mdi-vector-polyline-edit', label: 'Node Edit' },
  { id: 'rect', icon: 'mdi-rectangle-outline', label: 'Rectangle' },
  { id: 'ellipse', icon: 'mdi-ellipse-outline', label: 'Ellipse' },
  { id: 'line', icon: 'mdi-minus', label: 'Line' },
  { id: 'polyline', icon: 'mdi-vector-polyline', label: 'Polyline (Double-click to finish)' },
  { id: 'bezier', icon: 'mdi-vector-curve', label: 'Bézier Path (Double-click to finish)' },
  { id: 'freehand', icon: 'mdi-draw', label: 'Freehand' },
];

const hasGroupedSelection = computed(() =>
  editor.selectedObjects.some((o) => Boolean(o.groupId))
);
</script>
