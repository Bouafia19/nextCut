<template>
  <v-dialog :model-value="modelValue" max-width="860" @update:model-value="$emit('update:modelValue', $event)">
    <v-card v-if="pattern">
      <v-card-title class="d-flex align-center justify-space-between">
        <span>{{ t('patterns.calibrationTitle') }} — {{ pattern.name }}</span>
        <v-btn icon="mdi-close" size="small" variant="text" @click="$emit('update:modelValue', false)" />
      </v-card-title>
      <v-divider />

      <v-card-text>
        <p class="text-body-2 text-medium-emphasis mb-3">
          {{ t('patterns.calibrationHelp') }}
        </p>

        <div
          class="border rounded bg-surface-variant d-flex justify-center align-center pa-3 mb-4"
          style="height: 360px; overflow: hidden; cursor: crosshair"
        >
          <svg
            ref="svgRef"
            :viewBox="parsed.viewBox"
            style="width: 100%; height: 100%; max-height: 336px"
            @click="handleSvgClick"
          >
            <!-- eslint-disable-next-line vue/no-v-html -->
            <g v-html="parsed.innerSvg" />
            <line
              v-if="p1 && p2"
              :x1="p1.x"
              :y1="p1.y"
              :x2="p2.x"
              :y2="p2.y"
              stroke="#38BDF8"
              stroke-width="2"
              vector-effect="non-scaling-stroke"
            />
            <circle
              v-if="p1"
              :cx="p1.x"
              :cy="p1.y"
              r="5"
              fill="#34D399"
              vector-effect="non-scaling-stroke"
            />
            <circle
              v-if="p2"
              :cx="p2.x"
              :cy="p2.y"
              r="5"
              fill="#38BDF8"
              vector-effect="non-scaling-stroke"
            />
          </svg>
        </div>

        <v-row dense align="center">
          <v-col cols="12" sm="3">
            <div class="text-caption text-medium-emphasis">{{ t('patterns.point1') }}</div>
            <div class="text-body-2">{{ p1 ? `${p1.x.toFixed(1)}, ${p1.y.toFixed(1)}` : '—' }}</div>
          </v-col>
          <v-col cols="12" sm="3">
            <div class="text-caption text-medium-emphasis">{{ t('patterns.point2') }}</div>
            <div class="text-body-2">{{ p2 ? `${p2.x.toFixed(1)}, ${p2.y.toFixed(1)}` : '—' }}</div>
          </v-col>
          <v-col cols="12" sm="4">
            <v-text-field
              v-model.number="referenceMm"
              :label="t('patterns.referenceMm')"
              type="number"
              min="0.1"
              step="1"
              variant="outlined"
              density="compact"
              hide-details
            />
          </v-col>
          <v-col cols="12" sm="2" class="text-end">
            <v-btn size="small" variant="text" @click="clearPoints">
              {{ t('patterns.clearPoints') }}
            </v-btn>
          </v-col>
        </v-row>

        <v-alert v-if="previewDimensions" type="info" variant="tonal" density="compact" class="mt-3">
          {{ t('patterns.dimensions') }}: {{ previewDimensions.w }} × {{ previewDimensions.h }} mm
        </v-alert>
      </v-card-text>

      <v-card-actions>
        <v-btn
          v-if="pattern.calibration_status === 'calibrated'"
          color="warning"
          variant="text"
          @click="$emit('reset', pattern.id)"
        >
          {{ t('patterns.resetCalibration') }}
        </v-btn>
        <v-spacer />
        <v-btn variant="text" @click="$emit('update:modelValue', false)">{{ t('common.cancel') }}</v-btn>
        <v-btn
          color="secondary"
          :disabled="!canApply"
          @click="apply"
        >
          {{ t('patterns.applyCalibration') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  modelValue: { type: Boolean, required: true },
  pattern: { type: Object, default: null },
});

const emit = defineEmits(['update:modelValue', 'apply', 'reset']);
const { t } = useI18n();

const svgRef = ref(null);
const p1 = ref(null);
const p2 = ref(null);
const referenceMm = ref(1000);

const parsed = computed(() => {
  const raw = props.pattern?.activeVersion?.svg_content || '';
  const vbMatch = raw.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
  const wMatch = raw.match(/\bwidth\s*=\s*["']([0-9.]+)/i);
  const hMatch = raw.match(/\bheight\s*=\s*["']([0-9.]+)/i);
  let viewBox = '0 0 1000 1000';
  let rawW = 1000;
  let rawH = 1000;
  if (vbMatch) {
    viewBox = vbMatch[1];
    const parts = viewBox.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      rawW = parts[2];
      rawH = parts[3];
    }
  } else if (wMatch && hMatch) {
    rawW = Number(wMatch[1]) || 1000;
    rawH = Number(hMatch[1]) || 1000;
    viewBox = `0 0 ${rawW} ${rawH}`;
  }
  const innerSvg = raw.replace(/^[\s\S]*?<svg[^>]*>/i, '').replace(/<\/svg\s*>[\s\S]*$/i, '');
  return { viewBox, rawW, rawH, innerSvg };
});

const pixelDistance = computed(() => {
  if (!p1.value || !p2.value) return 0;
  return Math.hypot(p2.value.x - p1.value.x, p2.value.y - p1.value.y);
});

const canApply = computed(() => pixelDistance.value > 0 && Number(referenceMm.value) > 0);

const previewDimensions = computed(() => {
  if (!canApply.value) return null;
  const scale = Number(referenceMm.value) / pixelDistance.value;
  return {
    w: (parsed.value.rawW * scale).toFixed(1),
    h: (parsed.value.rawH * scale).toFixed(1),
  };
});

function handleSvgClick(event) {
  const svgEl = svgRef.value;
  if (!svgEl) return;
  const ctm = svgEl.getScreenCTM();
  if (!ctm) return;
  const pt = svgEl.createSVGPoint();
  pt.x = event.clientX;
  pt.y = event.clientY;
  const transformed = pt.matrixTransform(ctm.inverse());
  const point = { x: transformed.x, y: transformed.y };

  if (!p1.value || (p1.value && p2.value)) {
    p1.value = point;
    p2.value = null;
  } else {
    p2.value = point;
  }
}

function clearPoints() {
  p1.value = null;
  p2.value = null;
}

function apply() {
  if (!canApply.value || !props.pattern) return;
  emit('apply', {
    patternId: props.pattern.id,
    p1: p1.value,
    p2: p2.value,
    referenceMm: Number(referenceMm.value),
  });
}

watch(() => props.modelValue, (open) => {
  if (open) clearPoints();
});
</script>
