<template>
  <div
    ref="containerRef"
    dir="ltr"
    class="flex-grow-1 position-relative overflow-hidden select-none"
    style="background: #0b1220; user-select: none"
    @wheel.prevent="onWheel"
  >
    <!-- Top Ruler -->
    <svg
      v-if="editor.rulersEnabled"
      class="position-absolute"
      style="top: 0; left: 22px; right: 0; height: 22px; width: calc(100% - 22px); background: #030712; border-bottom: 1px solid #1e293b; z-index: 2"
    >
      <g v-for="tick in xTicks" :key="tick.mm">
        <line :x1="tick.px" y1="14" :x2="tick.px" y2="22" stroke="#64748b" stroke-width="1" />
        <text :x="tick.px + 3" y="12" fill="#94a3b8" font-size="9">{{ tick.mm }}</text>
      </g>
    </svg>

    <!-- Left Ruler -->
    <svg
      v-if="editor.rulersEnabled"
      class="position-absolute"
      style="top: 22px; left: 0; bottom: 0; width: 22px; height: calc(100% - 22px); background: #030712; border-right: 1px solid #1e293b; z-index: 2"
    >
      <g v-for="tick in yTicks" :key="tick.mm">
        <line x1="14" :y1="tick.px" x2="22" :y2="tick.px" stroke="#64748b" stroke-width="1" />
        <text x="2" :y="tick.px + 10" fill="#94a3b8" font-size="8">{{ tick.mm }}</text>
      </g>
    </svg>

    <!-- Main Interactive SVG Canvas -->
    <svg
      ref="svgRef"
      class="w-100 h-100"
      :style="{ cursor: canvasCursor }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @dblclick="onDoubleClick"
    >
      <defs>
        <pattern
          id="nc-grid-pattern"
          :width="editor.gridSpacingMm"
          :height="editor.gridSpacingMm"
          patternUnits="userSpaceOnUse"
        >
          <path
            :d="`M ${editor.gridSpacingMm} 0 L 0 0 0 ${editor.gridSpacingMm}`"
            fill="none"
            stroke="#1e293b"
            :stroke-width="1 / editor.viewport.zoom"
          />
        </pattern>
      </defs>

      <g :transform="`translate(${editor.viewport.panX}, ${editor.viewport.panY}) scale(${editor.viewport.zoom})`">
        <!-- Document Sheet -->
        <rect
          x="0"
          y="0"
          :width="editor.document.widthMm"
          :height="editor.document.heightMm"
          fill="#030712"
          stroke="#334155"
          :stroke-width="1.5 / editor.viewport.zoom"
        />

        <!-- Millimeter Grid -->
        <rect
          v-if="editor.gridEnabled"
          x="0"
          y="0"
          :width="editor.document.widthMm"
          :height="editor.document.heightMm"
          fill="url(#nc-grid-pattern)"
          pointer-events="none"
        />

        <!-- Rendered Objects by Layer Order -->
        <template v-for="layer in visibleLayers" :key="layer.id">
          <g v-for="obj in objectsForLayer(layer.id)" :key="obj.id">
            <rect
              v-if="obj.type === 'rect'"
              :x="obj.x"
              :y="obj.y"
              :width="obj.width"
              :height="obj.height"
              :fill="obj.fill"
              :stroke="obj.stroke"
              :stroke-width="obj.strokeWidth"
              :transform="objectTransform(obj)"
              @pointerdown.stop="onObjectPointerDown($event, obj)"
            />
            <ellipse
              v-else-if="obj.type === 'ellipse'"
              :cx="obj.x + obj.width / 2"
              :cy="obj.y + obj.height / 2"
              :rx="obj.width / 2"
              :ry="obj.height / 2"
              :fill="obj.fill"
              :stroke="obj.stroke"
              :stroke-width="obj.strokeWidth"
              :transform="objectTransform(obj)"
              @pointerdown.stop="onObjectPointerDown($event, obj)"
            />
            <line
              v-else-if="obj.type === 'line'"
              :x1="obj.x1"
              :y1="obj.y1"
              :x2="obj.x2"
              :y2="obj.y2"
              :stroke="obj.stroke"
              :stroke-width="obj.strokeWidth"
              :transform="objectTransform(obj)"
              @pointerdown.stop="onObjectPointerDown($event, obj)"
            />
            <path
              v-else
              :d="buildSvgPathD(obj)"
              :fill="obj.fill"
              :stroke="obj.stroke"
              :stroke-width="obj.strokeWidth"
              :transform="objectTransform(obj)"
              @pointerdown.stop="onObjectPointerDown($event, obj)"
            />
          </g>
        </template>

        <!-- Live Drawing Draft -->
        <rect
          v-if="draft && draft.type === 'rect'"
          :x="draft.x"
          :y="draft.y"
          :width="draft.width"
          :height="draft.height"
          fill="none"
          stroke="#34D399"
          :stroke-width="1.5 / editor.viewport.zoom"
          stroke-dasharray="4 4"
        />
        <ellipse
          v-else-if="draft && draft.type === 'ellipse'"
          :cx="draft.x + draft.width / 2"
          :cy="draft.y + draft.height / 2"
          :rx="draft.width / 2"
          :ry="draft.height / 2"
          fill="none"
          stroke="#34D399"
          :stroke-width="1.5 / editor.viewport.zoom"
          stroke-dasharray="4 4"
        />
        <line
          v-else-if="draft && draft.type === 'line'"
          :x1="draft.x1"
          :y1="draft.y1"
          :x2="draft.x2"
          :y2="draft.y2"
          stroke="#34D399"
          :stroke-width="1.5 / editor.viewport.zoom"
        />
        <path
          v-else-if="draft && draft.points"
          :d="buildSvgPathD(draft)"
          fill="none"
          stroke="#34D399"
          :stroke-width="1.5 / editor.viewport.zoom"
        />

        <!-- Marquee Selection Box -->
        <rect
          v-if="marquee"
          :x="marquee.x"
          :y="marquee.y"
          :width="marquee.width"
          :height="marquee.height"
          fill="rgba(56, 189, 248, 0.12)"
          stroke="#38BDF8"
          :stroke-width="1 / editor.viewport.zoom"
        />

        <!-- Selection Bounding Box & Handles -->
        <g v-if="editor.selectionBounds && editor.activeTool === 'select'">
          <rect
            :x="editor.selectionBounds.x"
            :y="editor.selectionBounds.y"
            :width="editor.selectionBounds.width"
            :height="editor.selectionBounds.height"
            fill="none"
            stroke="#38BDF8"
            :stroke-width="1.2 / editor.viewport.zoom"
            stroke-dasharray="4 2"
            pointer-events="none"
          />
          <rect
            v-for="h in resizeHandles"
            :key="h.id"
            :x="h.x - 4 / editor.viewport.zoom"
            :y="h.y - 4 / editor.viewport.zoom"
            :width="8 / editor.viewport.zoom"
            :height="8 / editor.viewport.zoom"
            fill="#030712"
            stroke="#38BDF8"
            :stroke-width="1.5 / editor.viewport.zoom"
            style="cursor: nwse-resize"
            @pointerdown.stop="onResizeHandleDown($event, h.id)"
          />
        </g>

        <!-- Node Editing Handles -->
        <g v-if="editor.activeTool === 'node' && nodeEditableObj">
          <circle
            v-for="(pt, idx) in nodeEditableObj.points || []"
            :key="idx"
            :cx="pt.x"
            :cy="pt.y"
            :r="4.5 / editor.viewport.zoom"
            fill="#34D399"
            stroke="#030712"
            :stroke-width="1.2 / editor.viewport.zoom"
            style="cursor: move"
            @pointerdown.stop="onNodeHandleDown($event, nodeEditableObj, idx)"
          />
        </g>
      </g>
    </svg>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useEditorStore } from '../../stores/editor.js';
import {
  boxesIntersect,
  buildSvgPathD,
  getObjectBounds,
  resizeObjectToBounds,
  translateObject,
} from '../../core/vector/geometry.js';
import { screenToDoc, zoomAroundPoint } from '../../core/vector/units.js';

const editor = useEditorStore();
const containerRef = ref(null);
const svgRef = ref(null);

const draft = ref(null);
const marquee = ref(null);
const interaction = ref(null);
const spacePressed = ref(false);

const visibleLayers = computed(() => editor.document.layers.filter((l) => l.visible));

function objectsForLayer(layerId) {
  return editor.document.objects.filter((o) => o.visible && o.layerId === layerId);
}

const nodeEditableObj = computed(() => {
  const obj = editor.selectedObjects[0];
  if (!obj || !['polyline', 'path', 'freehand'].includes(obj.type)) return null;
  return obj;
});

const resizeHandles = computed(() => {
  const b = editor.selectionBounds;
  if (!b) return [];
  return [
    { id: 'nw', x: b.x, y: b.y },
    { id: 'ne', x: b.x + b.width, y: b.y },
    { id: 'se', x: b.x + b.width, y: b.y + b.height },
    { id: 'sw', x: b.x, y: b.y + b.height },
  ];
});

const canvasCursor = computed(() => {
  if (spacePressed.value || interaction.value?.mode === 'pan') return 'grabbing';
  if (editor.activeTool === 'select') return 'default';
  return 'crosshair';
});

const xTicks = computed(() => {
  const ticks = [];
  const step = editor.gridSpacingMm >= 20 ? editor.gridSpacingMm : 50;
  const maxW = Math.max(editor.document.widthMm, 2000);
  for (let mm = 0; mm <= maxW; mm += step) {
    const px = mm * editor.viewport.zoom + editor.viewport.panX - 22;
    if (px >= 0 && px <= editor.canvasSize.width) ticks.push({ mm, px });
  }
  return ticks;
});

const yTicks = computed(() => {
  const ticks = [];
  const step = editor.gridSpacingMm >= 20 ? editor.gridSpacingMm : 50;
  const maxH = Math.max(editor.document.heightMm, 2000);
  for (let mm = 0; mm <= maxH; mm += step) {
    const px = mm * editor.viewport.zoom + editor.viewport.panY - 22;
    if (px >= 0 && px <= editor.canvasSize.height) ticks.push({ mm, px });
  }
  return ticks;
});

function objectTransform(obj) {
  if (!obj.rotation) return undefined;
  const b = getObjectBounds(obj);
  return `rotate(${obj.rotation} ${b.x + b.width / 2} ${b.y + b.height / 2})`;
}

function getLocalPt(event) {
  const rect = svgRef.value.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function onWheel(event) {
  const screenPt = getLocalPt(event);
  const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
  editor.viewport = zoomAroundPoint(editor.viewport, editor.viewport.zoom * factor, screenPt);
}

function onObjectPointerDown(event, obj) {
  if (editor.activeTool !== 'select' && editor.activeTool !== 'node') return;
  if (spacePressed.value || event.button === 1) return;

  if (!editor.selectedIds.includes(obj.id)) {
    editor.selectObjectWithGroup(obj.id, event.shiftKey);
  }
  if (editor.activeTool !== 'select') return;

  const editable = editor.selectedObjects.filter(editor.isObjectEditable);
  if (!editable.length) return;
  const docPt = screenToDoc(getLocalPt(event), editor.viewport);
  interaction.value = {
    mode: 'move',
    startDoc: docPt,
    before: editable.map((o) => structuredClone(o)),
  };
}

function onResizeHandleDown(event, handleId) {
  const editable = editor.selectedObjects.filter(editor.isObjectEditable);
  if (!editable.length || !editor.selectionBounds) return;
  const docPt = screenToDoc(getLocalPt(event), editor.viewport);
  interaction.value = {
    mode: 'resize',
    handleId,
    startDoc: docPt,
    startBounds: { ...editor.selectionBounds },
    before: editable.map((o) => structuredClone(o)),
  };
}

function onNodeHandleDown(event, obj, nodeIndex) {
  if (!editor.isObjectEditable(obj)) return;
  const docPt = screenToDoc(getLocalPt(event), editor.viewport);
  interaction.value = {
    mode: 'node',
    objId: obj.id,
    nodeIndex,
    startDoc: docPt,
    before: [structuredClone(obj)],
  };
}

function onPointerDown(event) {
  const screenPt = getLocalPt(event);
  const rawDoc = screenToDoc(screenPt, editor.viewport);
  const docPt = editor.snapPoint(rawDoc);

  if (spacePressed.value || event.button === 1) {
    interaction.value = {
      mode: 'pan',
      startScreen: screenPt,
      startPanX: editor.viewport.panX,
      startPanY: editor.viewport.panY,
    };
    return;
  }

  const tool = editor.activeTool;
  if (tool === 'select') {
    if (!event.shiftKey) editor.selectedIds = [];
    interaction.value = { mode: 'marquee', startDoc: rawDoc };
    marquee.value = { x: rawDoc.x, y: rawDoc.y, width: 0, height: 0 };
    return;
  }

  if (tool === 'rect' || tool === 'ellipse') {
    interaction.value = { mode: 'draw-shape', tool, startDoc: docPt };
    draft.value = { type: tool, x: docPt.x, y: docPt.y, width: 0, height: 0 };
  } else if (tool === 'line') {
    interaction.value = { mode: 'draw-line', startDoc: docPt };
    draft.value = { type: 'line', x1: docPt.x, y1: docPt.y, x2: docPt.x, y2: docPt.y };
  } else if (tool === 'polyline' || tool === 'bezier') {
    if (!draft.value || draft.value.type !== tool) {
      draft.value = { type: tool, points: [docPt], closed: false };
    } else {
      const prev = draft.value.points[draft.value.points.length - 1];
      if (tool === 'bezier') {
        const mx = (prev.x + docPt.x) / 2;
        draft.value.points.push({
          cx1: mx,
          cy1: prev.y,
          cx2: mx,
          cy2: docPt.y,
          x: docPt.x,
          y: docPt.y,
        });
      } else {
        draft.value.points.push(docPt);
      }
    }
  } else if (tool === 'freehand') {
    interaction.value = { mode: 'draw-freehand' };
    draft.value = { type: 'freehand', points: [rawDoc], closed: false };
  }
}

function onPointerMove(event) {
  const screenPt = getLocalPt(event);
  const rawDoc = screenToDoc(screenPt, editor.viewport);
  editor.cursorDocPos = rawDoc;

  if (!interaction.value) return;
  const st = interaction.value;

  if (st.mode === 'pan') {
    editor.viewport.panX = st.startPanX + (screenPt.x - st.startScreen.x);
    editor.viewport.panY = st.startPanY + (screenPt.y - st.startScreen.y);
    return;
  }

  if (st.mode === 'marquee') {
    marquee.value = {
      x: Math.min(st.startDoc.x, rawDoc.x),
      y: Math.min(st.startDoc.y, rawDoc.y),
      width: Math.abs(rawDoc.x - st.startDoc.x),
      height: Math.abs(rawDoc.y - st.startDoc.y),
    };
    return;
  }

  if (st.mode === 'move') {
    const snapped = editor.snapPoint(rawDoc, st.before.map((o) => o.id));
    const dx = snapped.x - st.startDoc.x;
    const dy = snapped.y - st.startDoc.y;
    const beforeMap = new Map(st.before.map((o) => [o.id, o]));
    editor.document.objects = editor.document.objects.map((o) =>
      beforeMap.has(o.id) ? translateObject(beforeMap.get(o.id), dx, dy) : o
    );
    return;
  }

  if (st.mode === 'resize') {
    const snapped = editor.snapPoint(rawDoc, st.before.map((o) => o.id));
    const b = { ...st.startBounds };
    if (st.handleId.includes('e')) b.width = Math.max(1, snapped.x - b.x);
    if (st.handleId.includes('s')) b.height = Math.max(1, snapped.y - b.y);
    if (st.handleId.includes('w')) {
      const right = b.x + b.width;
      b.x = Math.min(snapped.x, right - 1);
      b.width = right - b.x;
    }
    if (st.handleId.includes('n')) {
      const bottom = b.y + b.height;
      b.y = Math.min(snapped.y, bottom - 1);
      b.height = bottom - b.y;
    }
    const beforeMap = new Map(st.before.map((o) => [o.id, o]));
    editor.document.objects = editor.document.objects.map((o) => {
      if (!beforeMap.has(o.id)) return o;
      const orig = beforeMap.get(o.id);
      const ob = getObjectBounds(orig);
      const relX = st.startBounds.width > 0 ? (ob.x - st.startBounds.x) / st.startBounds.width : 0;
      const relY = st.startBounds.height > 0 ? (ob.y - st.startBounds.y) / st.startBounds.height : 0;
      const relW = st.startBounds.width > 0 ? ob.width / st.startBounds.width : 1;
      const relH = st.startBounds.height > 0 ? ob.height / st.startBounds.height : 1;
      return resizeObjectToBounds(orig, {
        x: b.x + relX * b.width,
        y: b.y + relY * b.height,
        width: Math.max(0.5, relW * b.width),
        height: Math.max(0.5, relH * b.height),
      });
    });
    return;
  }

  if (st.mode === 'node') {
    const snapped = editor.snapPoint(rawDoc, [st.objId]);
    const obj = editor.document.objects.find((o) => o.id === st.objId);
    if (obj && obj.points?.[st.nodeIndex]) {
      obj.points[st.nodeIndex].x = snapped.x;
      obj.points[st.nodeIndex].y = snapped.y;
    }
    return;
  }

  const docPt = editor.snapPoint(rawDoc);
  if (st.mode === 'draw-shape' && draft.value) {
    draft.value = {
      type: st.tool,
      x: Math.min(st.startDoc.x, docPt.x),
      y: Math.min(st.startDoc.y, docPt.y),
      width: Math.abs(docPt.x - st.startDoc.x),
      height: Math.abs(docPt.y - st.startDoc.y),
    };
  } else if (st.mode === 'draw-line' && draft.value) {
    draft.value.x2 = docPt.x;
    draft.value.y2 = docPt.y;
  } else if (st.mode === 'draw-freehand' && draft.value) {
    const last = draft.value.points[draft.value.points.length - 1];
    if (Math.hypot(rawDoc.x - last.x, rawDoc.y - last.y) >= 2) {
      draft.value.points.push(rawDoc);
    }
  }
}

function onPointerUp() {
  if (!interaction.value) return;
  const st = interaction.value;
  interaction.value = null;

  if (st.mode === 'marquee' && marquee.value) {
    const box = marquee.value;
    marquee.value = null;
    if (box.width > 1 || box.height > 1) {
      const visibleLayerIds = new Set(visibleLayers.value.map((l) => l.id));
      const hits = editor.document.objects
        .filter((o) => o.visible && visibleLayerIds.has(o.layerId) && boxesIntersect(box, getObjectBounds(o)))
        .map((o) => o.id);
      editor.selectedIds = [...new Set([...editor.selectedIds, ...hits])];
    }
    return;
  }

  if (st.mode === 'move' || st.mode === 'resize' || st.mode === 'node') {
    editor.commitObjectTransform(st.mode, st.before);
    return;
  }

  if (st.mode === 'draw-shape' && draft.value) {
    if (draft.value.width >= 1 && draft.value.height >= 1) {
      editor.addObject(draft.value);
    }
    draft.value = null;
    editor.activeTool = 'select';
  } else if (st.mode === 'draw-line' && draft.value) {
    if (Math.hypot(draft.value.x2 - draft.value.x1, draft.value.y2 - draft.value.y1) >= 1) {
      editor.addObject(draft.value);
    }
    draft.value = null;
    editor.activeTool = 'select';
  } else if (st.mode === 'draw-freehand' && draft.value) {
    if (draft.value.points.length >= 2) {
      editor.addObject(draft.value);
    }
    draft.value = null;
    editor.activeTool = 'select';
  }
}

function onDoubleClick() {
  if (draft.value && (draft.value.type === 'polyline' || draft.value.type === 'bezier')) {
    if (draft.value.points.length >= 2) {
      editor.addObject(draft.value);
    }
    draft.value = null;
    editor.activeTool = 'select';
  }
}

function updateCanvasSize() {
  if (!containerRef.value) return;
  editor.canvasSize = {
    width: containerRef.value.clientWidth || 900,
    height: containerRef.value.clientHeight || 600,
  };
}

function onKeyDown(e) {
  if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) {
    spacePressed.value = true;
  }
}
function onKeyUp(e) {
  if (e.code === 'Space') spacePressed.value = false;
}

onMounted(() => {
  updateCanvasSize();
  window.addEventListener('resize', updateCanvasSize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateCanvasSize);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
});
</script>
