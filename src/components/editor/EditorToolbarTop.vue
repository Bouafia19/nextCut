<template>
  <v-toolbar density="compact" border="b" flat class="px-2">
    <div class="d-flex align-center ga-1 flex-wrap">
      <v-btn size="small" variant="text" prepend-icon="mdi-file-plus-outline" @click="$emit('new-design')">
        {{ t('editor.newDesign') }}
      </v-btn>
      <v-btn size="small" variant="text" prepend-icon="mdi-folder-open-outline" @click="$emit('open-project')">
        {{ t('editor.openProject') }}
      </v-btn>
      <v-btn size="small" variant="text" prepend-icon="mdi-car-outline" @click="$emit('from-pattern')">
        {{ t('editor.fromPattern') }}
      </v-btn>
      <v-btn
        size="small"
        color="secondary"
        variant="tonal"
        prepend-icon="mdi-content-save-outline"
        @click="$emit('save')"
      >
        {{ t('editor.save') }}
      </v-btn>

      <v-divider vertical class="mx-1" />

      <v-btn size="small" variant="text" prepend-icon="mdi-import" @click="$emit('import-svg')">
        {{ t('editor.importSvg') }}
      </v-btn>
      <v-btn size="small" variant="text" prepend-icon="mdi-export" @click="$emit('export-svg')">
        {{ t('editor.exportSvg') }}
      </v-btn>

      <v-divider vertical class="mx-1" />

      <v-btn icon="mdi-undo" size="small" variant="text" :disabled="!editor.canUndo" :title="t('editor.undo')" @click="editor.undo()" />
      <v-btn icon="mdi-redo" size="small" variant="text" :disabled="!editor.canRedo" :title="t('editor.redo')" @click="editor.redo()" />

      <v-divider vertical class="mx-1" />

      <v-btn icon="mdi-magnify-minus-outline" size="small" variant="text" :title="t('editor.zoomOut')" @click="editor.zoomOut()" />
      <v-btn icon="mdi-magnify-plus-outline" size="small" variant="text" :title="t('editor.zoomIn')" @click="editor.zoomIn()" />
      <v-btn size="x-small" variant="text" @click="editor.zoomToFit()">{{ t('editor.zoomFit') }}</v-btn>
      <v-btn size="x-small" variant="text" :disabled="!editor.selectedIds.length" @click="editor.zoomToSelection()">
        {{ t('editor.zoomSelection') }}
      </v-btn>

      <v-divider vertical class="mx-1" />

      <v-btn
        :color="editor.gridEnabled ? 'secondary' : undefined"
        :variant="editor.gridEnabled ? 'tonal' : 'text'"
        icon="mdi-grid"
        size="small"
        :title="t('editor.grid')"
        @click="editor.gridEnabled = !editor.gridEnabled"
      />
      <v-btn
        :color="editor.rulersEnabled ? 'secondary' : undefined"
        :variant="editor.rulersEnabled ? 'tonal' : 'text'"
        icon="mdi-ruler"
        size="small"
        :title="t('editor.rulers')"
        @click="editor.rulersEnabled = !editor.rulersEnabled"
      />
      <v-btn
        :color="editor.snapToGrid ? 'secondary' : undefined"
        :variant="editor.snapToGrid ? 'tonal' : 'text'"
        icon="mdi-magnet"
        size="small"
        :title="t('editor.snapGrid')"
        @click="editor.snapToGrid = !editor.snapToGrid"
      />
      <v-btn
        :color="editor.snapToObject ? 'secondary' : undefined"
        :variant="editor.snapToObject ? 'tonal' : 'text'"
        icon="mdi-vector-point"
        size="small"
        :title="t('editor.snapObject')"
        @click="editor.snapToObject = !editor.snapToObject"
      />
    </div>

    <v-spacer />

    <v-btn
      size="small"
      color="primary"
      variant="tonal"
      prepend-icon="mdi-content-cut"
      class="me-2"
      @click="$emit('prepare-cut')"
    >
      {{ t('editor.prepareCut') }}
    </v-btn>

    <v-chip size="x-small" :color="editor.isDirty ? 'warning' : 'success'" variant="tonal" class="me-2">
      {{ editor.isDirty ? t('editor.unsaved') : t('editor.saved') }}
    </v-chip>
  </v-toolbar>
</template>

<script setup>
import { useI18n } from 'vue-i18n';
import { useEditorStore } from '../../stores/editor.js';

defineEmits(['new-design', 'open-project', 'from-pattern', 'save', 'import-svg', 'export-svg', 'prepare-cut']);
const { t } = useI18n();
const editor = useEditorStore();
</script>
