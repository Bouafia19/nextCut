<template>
  <div class="border-s bg-surface d-flex flex-column" style="width: 280px; overflow-y: auto">
    <v-tabs v-model="tab" density="compact" color="secondary" grow>
      <v-tab value="props">{{ t('editor.properties') }}</v-tab>
      <v-tab value="layers">{{ t('editor.layers') }}</v-tab>
    </v-tabs>
    <v-divider />

    <!-- Properties Tab -->
    <div v-if="tab === 'props'" class="pa-3 d-flex flex-column ga-3">
      <template v-if="primaryObj && selBounds">
        <v-text-field
          :model-value="primaryObj.name"
          :label="t('patterns.name')"
          variant="outlined"
          density="compact"
          hide-details
          @change="(e) => editor.updateSelectedProperties({ name: e.target.value })"
        />

        <v-row dense>
          <v-col cols="6">
            <v-text-field
              :model-value="round1(selBounds.x)"
              label="X (mm)"
              type="number"
              variant="outlined"
              density="compact"
              hide-details
              @change="(e) => editor.updateSelectedProperties({ x: Number(e.target.value) })"
            />
          </v-col>
          <v-col cols="6">
            <v-text-field
              :model-value="round1(selBounds.y)"
              label="Y (mm)"
              type="number"
              variant="outlined"
              density="compact"
              hide-details
              @change="(e) => editor.updateSelectedProperties({ y: Number(e.target.value) })"
            />
          </v-col>
          <v-col cols="6">
            <v-text-field
              :model-value="round1(selBounds.width)"
              label="W (mm)"
              type="number"
              min="0.5"
              variant="outlined"
              density="compact"
              hide-details
              @change="(e) => onWidthChange(Number(e.target.value))"
            />
          </v-col>
          <v-col cols="6">
            <v-text-field
              :model-value="round1(selBounds.height)"
              label="H (mm)"
              type="number"
              min="0.5"
              variant="outlined"
              density="compact"
              hide-details
              @change="(e) => onHeightChange(Number(e.target.value))"
            />
          </v-col>
        </v-row>

        <v-checkbox
          v-model="lockAspect"
          :label="t('editor.aspectLock')"
          density="compact"
          hide-details
        />

        <v-text-field
          :model-value="primaryObj.rotation || 0"
          :label="t('editor.rotation')"
          type="number"
          variant="outlined"
          density="compact"
          hide-details
          @change="(e) => editor.updateSelectedProperties({ rotation: Number(e.target.value) })"
        />

        <v-row dense>
          <v-col cols="6">
            <v-text-field
              :model-value="primaryObj.stroke"
              :label="t('editor.stroke')"
              variant="outlined"
              density="compact"
              hide-details
              @change="(e) => editor.updateSelectedProperties({ stroke: e.target.value })"
            />
          </v-col>
          <v-col cols="6">
            <v-text-field
              :model-value="primaryObj.strokeWidth"
              :label="t('editor.strokeWidth')"
              type="number"
              min="0.1"
              step="0.5"
              variant="outlined"
              density="compact"
              hide-details
              @change="(e) => editor.updateSelectedProperties({ strokeWidth: Number(e.target.value) })"
            />
          </v-col>
          <v-col cols="12">
            <v-text-field
              :model-value="primaryObj.fill"
              :label="t('editor.fill')"
              variant="outlined"
              density="compact"
              hide-details
              @change="(e) => editor.updateSelectedProperties({ fill: e.target.value })"
            />
          </v-col>
        </v-row>

        <v-switch
          v-if="['polyline', 'path', 'freehand'].includes(primaryObj.type)"
          :model-value="Boolean(primaryObj.closed)"
          :label="t('editor.closePath')"
          color="secondary"
          density="compact"
          hide-details
          @update:model-value="(v) => editor.updateSelectedProperties({ closed: Boolean(v) })"
        />

        <v-switch
          :model-value="Boolean(primaryObj.locked)"
          label="Lock Object"
          color="warning"
          density="compact"
          hide-details
          @update:model-value="() => editor.toggleObjectLock(primaryObj.id)"
        />

        <v-select
          :model-value="primaryObj.layerId"
          :label="t('editor.layers')"
          :items="editor.document.layers"
          item-title="name"
          item-value="id"
          variant="outlined"
          density="compact"
          hide-details
          @update:model-value="(lid) => editor.updateSelectedProperties({ layerId: lid })"
        />

        <template v-if="editor.selectedIds.length >= 2">
          <v-divider />
          <div class="text-caption text-medium-emphasis">Align & Distribute</div>
          <div class="d-flex flex-wrap ga-1">
            <v-btn icon="mdi-align-horizontal-left" size="x-small" variant="tonal" @click="editor.alignSelected('left')" />
            <v-btn icon="mdi-align-horizontal-center" size="x-small" variant="tonal" @click="editor.alignSelected('centerX')" />
            <v-btn icon="mdi-align-horizontal-right" size="x-small" variant="tonal" @click="editor.alignSelected('right')" />
            <v-btn icon="mdi-align-vertical-top" size="x-small" variant="tonal" @click="editor.alignSelected('top')" />
            <v-btn icon="mdi-align-vertical-center" size="x-small" variant="tonal" @click="editor.alignSelected('centerY')" />
            <v-btn icon="mdi-align-vertical-bottom" size="x-small" variant="tonal" @click="editor.alignSelected('bottom')" />
            <v-btn
              v-if="editor.selectedIds.length >= 3"
              icon="mdi-distribute-horizontal-center"
              size="x-small"
              variant="tonal"
              @click="editor.distributeSelected('horizontal')"
            />
            <v-btn
              v-if="editor.selectedIds.length >= 3"
              icon="mdi-distribute-vertical-center"
              size="x-small"
              variant="tonal"
              @click="editor.distributeSelected('vertical')"
            />
          </div>
        </template>
      </template>

      <div v-else class="text-body-2 text-medium-emphasis">
        <div>Document: {{ editor.document.widthMm }} × {{ editor.document.heightMm }} mm</div>
        <div class="mt-2">Grid Spacing (mm):</div>
        <v-text-field
          v-model.number="editor.gridSpacingMm"
          type="number"
          min="5"
          max="500"
          variant="outlined"
          density="compact"
          hide-details
          class="mt-1"
        />
      </div>
    </div>

    <!-- Layers Tab -->
    <div v-else class="pa-3 d-flex flex-column ga-2">
      <v-btn size="small" color="secondary" variant="tonal" prepend-icon="mdi-plus" @click="editor.addLayer()">
        {{ t('editor.addLayer') }}
      </v-btn>

      <v-list density="compact" border rounded>
        <v-list-item
          v-for="(layer, idx) in editor.document.layers"
          :key="layer.id"
          :active="editor.document.activeLayerId === layer.id"
          color="secondary"
          @click="editor.document.activeLayerId = layer.id"
        >
          <v-list-item-title class="text-body-2 font-weight-medium">{{ layer.name }}</v-list-item-title>
          <template #append>
            <v-btn
              icon="mdi-pencil-outline"
              size="x-small"
              variant="text"
              @click.stop="openRenameLayer(layer)"
            />
            <v-btn
              :icon="layer.visible ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
              size="x-small"
              variant="text"
              @click.stop="editor.toggleLayerProp(layer.id, 'visible')"
            />
            <v-btn
              :icon="layer.locked ? 'mdi-lock-outline' : 'mdi-lock-open-outline'"
              size="x-small"
              variant="text"
              @click.stop="editor.toggleLayerProp(layer.id, 'locked')"
            />
            <v-btn
              icon="mdi-arrow-up"
              size="x-small"
              variant="text"
              :disabled="idx === 0"
              @click.stop="editor.moveLayer(layer.id, 'up')"
            />
            <v-btn
              icon="mdi-arrow-down"
              size="x-small"
              variant="text"
              :disabled="idx === editor.document.layers.length - 1"
              @click.stop="editor.moveLayer(layer.id, 'down')"
            />
            <v-btn
              icon="mdi-delete-outline"
              size="x-small"
              variant="text"
              color="error"
              :disabled="editor.document.layers.length <= 1"
              @click.stop="editor.deleteLayer(layer.id)"
            />
          </template>
        </v-list-item>
      </v-list>

      <div class="text-caption text-medium-emphasis mt-2">{{ t('editor.objects') }} ({{ editor.document.objects.length }})</div>
      <v-list density="compact" border rounded style="max-height: 240px; overflow-y: auto">
        <v-list-item
          v-for="obj in editor.document.objects"
          :key="obj.id"
          :active="editor.selectedIds.includes(obj.id)"
          color="secondary"
          @click="editor.selectObjectWithGroup(obj.id, false)"
        >
          <v-list-item-title class="text-caption">{{ obj.name }}</v-list-item-title>
          <template #append>
            <v-btn
              :icon="obj.visible ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
              size="x-small"
              variant="text"
              @click.stop="obj.visible = !obj.visible"
            />
            <v-btn
              :icon="obj.locked ? 'mdi-lock-outline' : 'mdi-lock-open-outline'"
              size="x-small"
              variant="text"
              @click.stop="editor.toggleObjectLock(obj.id)"
            />
          </template>
        </v-list-item>
      </v-list>
    </div>

    <v-dialog v-model="renameDialog" max-width="360">
      <v-card>
        <v-card-title>{{ t('editor.layers') }}</v-card-title>
        <v-card-text>
          <v-text-field v-model="renameName" variant="outlined" density="compact" autofocus />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="renameDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="secondary" @click="confirmRenameLayer">{{ t('common.save') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useEditorStore } from '../../stores/editor.js';

const { t } = useI18n();
const editor = useEditorStore();

const tab = ref('props');
const lockAspect = ref(true);
const renameDialog = ref(false);
const renameLayerId = ref(null);
const renameName = ref('');

const primaryObj = computed(() => editor.selectedObjects[0] || null);
const selBounds = computed(() => editor.selectionBounds);

function round1(val) {
  return Number((Number(val) || 0).toFixed(1));
}

function onWidthChange(w) {
  if (!selBounds.value || w <= 0) return;
  if (lockAspect.value && selBounds.value.width > 0) {
    const ratio = selBounds.value.height / selBounds.value.width;
    editor.updateSelectedProperties({ width: w, height: Math.max(0.5, w * ratio) });
  } else {
    editor.updateSelectedProperties({ width: w });
  }
}

function onHeightChange(h) {
  if (!selBounds.value || h <= 0) return;
  if (lockAspect.value && selBounds.value.height > 0) {
    const ratio = selBounds.value.width / selBounds.value.height;
    editor.updateSelectedProperties({ width: Math.max(0.5, h * ratio), height: h });
  } else {
    editor.updateSelectedProperties({ height: h });
  }
}

function openRenameLayer(layer) {
  renameLayerId.value = layer.id;
  renameName.value = layer.name;
  renameDialog.value = true;
}

function confirmRenameLayer() {
  if (renameLayerId.value && renameName.value.trim()) {
    editor.renameLayer(renameLayerId.value, renameName.value);
  }
  renameDialog.value = false;
}
</script>
