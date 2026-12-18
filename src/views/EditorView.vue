<template>
  <div class="d-flex flex-column" style="height: calc(100vh - 48px)">
    <EditorToolbarTop
      @new-design="confirmAction(() => editor.newDesign())"
      @open-project="openProjectPicker"
      @from-pattern="openPatternPicker"
      @save="handleSave"
      @import-svg="handleImportSvg"
      @export-svg="handleExportSvg"
      @prepare-cut="handlePrepareCut"
    />

    <div class="d-flex flex-grow-1 overflow-hidden">
      <EditorToolbarLeft />
      <EditorCanvas />
      <EditorSidebarRight />
    </div>

    <!-- Bottom Status Bar -->
    <div
      dir="ltr"
      class="border-t bg-surface px-4 py-1 d-flex align-center justify-space-between text-caption text-medium-emphasis"
      style="height: 28px"
    >
      <div class="d-flex align-center ga-4">
        <span class="font-weight-medium text-high-emphasis">{{ editor.projectName }}</span>
        <span v-if="editor.document.sourcePattern">
          Source: {{ editor.document.sourcePattern.patternName }} (v{{ editor.document.sourcePattern.versionNumber }})
        </span>
      </div>
      <div class="d-flex align-center ga-4">
        <span>X: {{ formatDimension(editor.cursorDocPos.x, store.units) }}</span>
        <span>Y: {{ formatDimension(editor.cursorDocPos.y, store.units) }}</span>
        <span>Zoom: {{ Math.round(editor.viewport.zoom * 100) }}%</span>
        <span>
          {{ formatDimension(editor.document.widthMm, store.units) }} ×
          {{ formatDimension(editor.document.heightMm, store.units) }}
        </span>
      </div>
    </div>

    <!-- Open Project Dialog -->
    <v-dialog v-model="projectDialog" max-width="480">
      <v-card>
        <v-card-title>{{ t('editor.openProject') }}</v-card-title>
        <v-divider />
        <v-list density="compact" style="max-height: 320px; overflow-y: auto">
          <v-list-item
            v-for="p in projectList"
            :key="p.id"
            :title="p.name"
            :subtitle="p.updated_at"
            @click="selectProjectToOpen(p.id)"
          />
        </v-list>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="projectDialog = false">{{ t('common.cancel') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Create Project From Pattern Dialog -->
    <v-dialog v-model="patternDialog" max-width="520">
      <v-card>
        <v-card-title>{{ t('editor.fromPattern') }}</v-card-title>
        <v-divider />
        <v-list density="compact" style="max-height: 340px; overflow-y: auto">
          <v-list-item
            v-for="pat in patternList"
            :key="pat.id"
            :title="pat.name"
            :subtitle="`${pat.category.toUpperCase()} · ${pat.width_mm ? `${pat.width_mm} × ${pat.height_mm} mm` : t('patterns.uncalibrated')}`"
            @click="selectPatternToOpen(pat.id)"
          />
        </v-list>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="patternDialog = false">{{ t('common.cancel') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Unsaved Changes Confirmation -->
    <v-dialog v-model="discardDialog" max-width="420">
      <v-card>
        <v-card-title>{{ t('editor.unsaved') }}</v-card-title>
        <v-card-text>{{ t('editor.discardConfirm') }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="cancelDiscard">{{ t('common.cancel') }}</v-btn>
          <v-btn color="warning" @click="proceedDiscard">{{ t('common.confirm') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useAppStore } from '../stores/app.js';
import { useEditorStore } from '../stores/editor.js';
import { formatDimension } from '../core/vector/units.js';
import EditorToolbarTop from '../components/editor/EditorToolbarTop.vue';
import EditorToolbarLeft from '../components/editor/EditorToolbarLeft.vue';
import EditorCanvas from '../components/editor/EditorCanvas.vue';
import EditorSidebarRight from '../components/editor/EditorSidebarRight.vue';

const { t } = useI18n();
const store = useAppStore();
const editor = useEditorStore();

const projectDialog = ref(false);
const projectList = ref([]);
const patternDialog = ref(false);
const patternList = ref([]);
const discardDialog = ref(false);
let pendingAction = null;
let autosaveTimer = null;

function confirmAction(fn) {
  if (!editor.isDirty) {
    fn();
    return;
  }
  pendingAction = fn;
  discardDialog.value = true;
}

function cancelDiscard() {
  discardDialog.value = false;
  pendingAction = null;
}

function proceedDiscard() {
  discardDialog.value = false;
  const fn = pendingAction;
  pendingAction = null;
  if (fn) fn();
}

async function openProjectPicker() {
  if (!window.nextCut) return;
  projectList.value = await window.nextCut.projects.list({ archived: false });
  projectDialog.value = true;
}

function selectProjectToOpen(id) {
  projectDialog.value = false;
  confirmAction(async () => {
    await editor.openProject(id);
  });
}

async function openPatternPicker() {
  if (!window.nextCut) return;
  patternList.value = await window.nextCut.patterns.list({});
  patternDialog.value = true;
}

function selectPatternToOpen(patternId) {
  patternDialog.value = false;
  confirmAction(async () => {
    await editor.createProjectFromPattern(patternId);
    store.notify(editor.projectName, 'success');
  });
}

async function handleSave() {
  try {
    await editor.saveProject();
    store.notify(t('editor.saved'), 'success');
  } catch (err) {
    store.notify(err instanceof Error ? err.message : String(err), 'error');
  }
}

async function handleImportSvg() {
  if (!window.nextCut) return;
  try {
    const res = await window.nextCut.editor.importSvgDialog();
    if (res.canceled) return;
    const count = editor.importSvgContent(res.sanitizedSvg, 1);
    store.notify(`Imported ${count} object(s) from ${res.filename}`, 'success');
  } catch (err) {
    store.notify(err instanceof Error ? err.message : String(err), 'error');
  }
}

async function handleExportSvg() {
  if (!window.nextCut) return;
  try {
    const svgContent = editor.getExportSvg();
    const res = await window.nextCut.editor.exportSvgDialog({
      svgContent,
      defaultName: editor.projectName,
    });
    if (!res.canceled) {
      store.notify(res.filePath, 'success');
    }
  } catch (err) {
    store.notify(err instanceof Error ? err.message : String(err), 'error');
  }
}

const router = useRouter();
async function handlePrepareCut() {
  const { useCuttingStore } = await import('../stores/cutting.js');
  const cutting = useCuttingStore();
  cutting.loadFromDocument({
    projectId: editor.projectId,
    projectName: editor.projectName,
    document: editor.document,
  });
  router.push('/cutting');
}

function onKeyDown(e) {
  if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) editor.redo();
    else editor.undo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    editor.redo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    handleSave();
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (editor.selectedIds.length) {
      e.preventDefault();
      editor.deleteSelected();
    }
  }
}

onBeforeRouteLeave((_to, _from, next) => {
  if (!editor.isDirty) {
    next();
    return;
  }
  const ok = window.confirm(t('editor.discardConfirm'));
  next(ok);
});

onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
  autosaveTimer = setInterval(() => {
    if (editor.autosaveEnabled && editor.isDirty && editor.projectId) {
      editor.saveProject().catch(() => {});
    }
  }, 30000);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown);
  if (autosaveTimer) clearInterval(autosaveTimer);
});
</script>
