<template>
  <div class="d-flex flex-column" style="height: calc(100vh - 48px)">
    <!-- Top Toolbar -->
    <v-toolbar density="compact" border="b" flat class="px-2">
      <v-icon icon="mdi-view-quilt-outline" color="secondary" class="me-2" />
      <span class="text-subtitle-2 font-weight-bold me-3">{{ t('nesting.title') }}</span>

      <div class="d-flex align-center ga-1 flex-wrap">
        <v-btn size="small" variant="text" prepend-icon="mdi-file-plus-outline" @click="nesting.newNestingSession()">
          {{ t('nesting.newJob') }}
        </v-btn>
        <v-btn size="small" variant="tonal" color="secondary" prepend-icon="mdi-plus-box-multiple-outline" @click="openCuttingJobPicker">
          {{ t('nesting.addCuttingJobs') }}
        </v-btn>
        <v-btn size="small" variant="text" prepend-icon="mdi-layers-outline" @click="openMaterialPicker">
          {{ t('nesting.selectMaterial') }}
        </v-btn>

        <v-divider vertical class="mx-1" />

        <v-btn
          size="small"
          color="primary"
          variant="flat"
          prepend-icon="mdi-auto-fix"
          :loading="nesting.isOptimizing"
          :disabled="nesting.parts.length === 0"
          @click="handleOptimize"
        >
          {{ t('nesting.optimize') }}
        </v-btn>
        <v-btn
          v-if="nesting.isOptimizing"
          size="small"
          color="error"
          variant="text"
          @click="nesting.cancelOptimization()"
        >
          {{ t('common.cancel') }}
        </v-btn>

        <v-divider vertical class="mx-1" />

        <v-btn icon="mdi-undo" size="small" variant="text" :disabled="!nesting.canUndo" @click="nesting.undo()" />
        <v-btn icon="mdi-redo" size="small" variant="text" :disabled="!nesting.canRedo" @click="nesting.redo()" />

        <v-divider vertical class="mx-1" />

        <v-btn
          size="small"
          variant="tonal"
          color="success"
          prepend-icon="mdi-content-save-outline"
          :disabled="!nesting.validation.valid || nesting.placed.length === 0"
          @click="openSaveDialog"
        >
          {{ t('common.save') }}
        </v-btn>
        <v-btn size="small" variant="text" prepend-icon="mdi-code-json" :disabled="nesting.placed.length === 0" @click="handleExportJson">
          JSON
        </v-btn>
        <v-btn size="small" variant="text" prepend-icon="mdi-file-export-outline" :disabled="nesting.placed.length === 0" @click="handleExportSvg">
          SVG
        </v-btn>
        <v-btn
          size="small"
          color="secondary"
          variant="tonal"
          prepend-icon="mdi-printer-pos"
          :disabled="!nesting.validation.productionReady"
          @click="sendToPlotter"
        >
          {{ t('nesting.sendToPlotter') }}
        </v-btn>
        <v-btn
          v-if="nesting.material.materialId"
          size="small"
          color="warning"
          variant="tonal"
          prepend-icon="mdi-check-decagram-outline"
          :disabled="!nesting.validation.productionReady || Boolean(nesting.activeSavedJobRow?.is_consumed)"
          @click="consumeDialog = true"
        >
          {{ nesting.activeSavedJobRow?.is_consumed ? t('nesting.consumed') : t('nesting.finalizeConsume') }}
        </v-btn>
      </div>

      <v-spacer />

      <v-chip
        size="x-small"
        :color="nesting.validation.productionReady ? 'success' : nesting.validation.valid ? 'warning' : 'error'"
        variant="tonal"
      >
        {{
          nesting.validation.productionReady
            ? t('nesting.statusReady')
            : nesting.validation.valid
              ? t('nesting.statusIncomplete')
              : t('nesting.statusInvalid')
        }}
      </v-chip>
    </v-toolbar>

    <!-- Main 3-Column Workspace -->
    <div class="d-flex flex-grow-1 overflow-hidden">
      <!-- Left Sidebar: Parts & Unplaced -->
      <div class="border-e bg-surface d-flex flex-column" style="width: 280px; min-width: 250px">
        <div class="px-3 py-2 border-b d-flex align-center justify-space-between">
          <span class="text-subtitle-2 font-weight-bold">{{ t('nesting.partsList') }} ({{ nesting.parts.length }})</span>
          <v-btn icon="mdi-plus" size="x-small" variant="text" @click="openCuttingJobPicker" />
        </div>

        <div class="flex-grow-1 overflow-y-auto pa-2">
          <div v-if="nesting.parts.length === 0" class="text-caption text-medium-emphasis pa-2">
            {{ t('nesting.noParts') }}
          </div>

          <v-card
            v-for="part in nesting.parts"
            :key="part.partId"
            variant="outlined"
            density="compact"
            class="pa-2 mb-2"
          >
            <div class="d-flex align-center justify-space-between mb-1">
              <span class="text-caption font-weight-bold text-truncate" style="max-width: 170px">
                {{ part.name }}
              </span>
              <div class="d-flex ga-1">
                <v-btn icon="mdi-content-copy" size="x-small" variant="text" @click="nesting.duplicatePart(part.partId)" />
                <v-btn icon="mdi-close" size="x-small" variant="text" color="error" @click="nesting.removePart(part.partId)" />
              </div>
            </div>
            <div class="text-caption text-medium-emphasis mb-1">
              {{ part.widthMm.toFixed(1) }} × {{ part.heightMm.toFixed(1) }} mm ·
              {{ (part.areaMm2 / 10000).toFixed(2) }} dm²
            </div>
            <div class="d-flex align-center justify-space-between">
              <span class="text-caption">{{ t('nesting.quantity') }}:</span>
              <v-text-field
                :model-value="part.quantity"
                type="number"
                min="0"
                max="500"
                density="compact"
                variant="outlined"
                hide-details
                style="max-width: 78px"
                @update:model-value="(v) => nesting.setPartQuantity(part.partId, v)"
              />
            </div>
            <div v-if="part.invalid" class="text-caption text-error mt-1">
              {{ part.invalidReason }}
            </div>
          </v-card>

          <!-- Unplaced Parts -->
          <template v-if="nesting.unplaced.length > 0">
            <v-divider class="my-2" />
            <div class="text-caption font-weight-bold text-warning mb-1">
              {{ t('nesting.unplacedParts') }} ({{ nesting.unplaced.length }})
            </div>
            <v-card
              v-for="up in nesting.unplaced"
              :key="up.instanceId"
              variant="outlined"
              density="compact"
              class="pa-2 mb-1 border-warning"
            >
              <div class="d-flex align-center justify-space-between">
                <span class="text-caption font-weight-medium text-truncate" style="max-width: 150px">{{ up.name }}</span>
                <v-btn size="x-small" variant="text" color="secondary" @click="nesting.restoreUnplacedPart(up.instanceId)">
                  {{ t('nesting.restore') }}
                </v-btn>
              </div>
              <div class="text-caption text-medium-emphasis">{{ up.reason }}</div>
            </v-card>
          </template>
        </div>
      </div>

      <!-- Center: LTR Millimeter Roll Visualization -->
      <div class="flex-grow-1 d-flex flex-column bg-background overflow-hidden position-relative">
        <!-- Canvas Controls & Selected Part Quick Edit -->
        <div class="d-flex align-center justify-space-between px-3 py-1 border-b bg-surface text-caption flex-wrap ga-2">
          <div class="d-flex align-center ga-2">
            <span class="font-weight-medium">{{ nesting.material.name }}</span>
            <span class="text-medium-emphasis">({{ nesting.material.rollWidthMm }} mm)</span>
          </div>

          <div v-if="nesting.selectedPlacement" class="d-flex align-center ga-1">
            <v-chip size="x-small" color="secondary" variant="tonal">
              {{ nesting.selectedPlacement.part.name }} ({{ nesting.selectedPlacement.angleDeg }}°)
            </v-chip>
            <v-btn
              icon="mdi-rotate-right"
              size="x-small"
              variant="text"
              :title="t('nesting.rotatePart')"
              @click="rotateSelectedNext"
            />
            <v-btn
              :icon="nesting.selectedPlacement.locked ? 'mdi-lock' : 'mdi-lock-open-outline'"
              size="x-small"
              variant="text"
              :color="nesting.selectedPlacement.locked ? 'warning' : undefined"
              :title="nesting.selectedPlacement.locked ? t('nesting.unlock') : t('nesting.lock')"
              @click="nesting.toggleLockPlacement(nesting.selectedPlacement.instanceId)"
            />
            <v-btn
              icon="mdi-delete-outline"
              size="x-small"
              variant="text"
              color="error"
              :title="t('nesting.removeFromLayout')"
              @click="nesting.removePlacementFromLayout(nesting.selectedPlacement.instanceId)"
            />
          </div>

          <div class="d-flex align-center ga-1">
            <v-btn icon="mdi-magnify-minus-outline" size="x-small" variant="text" @click="zoomBy(0.8)" />
            <span class="px-1">{{ Math.round(zoom * 100) }}%</span>
            <v-btn icon="mdi-magnify-plus-outline" size="x-small" variant="text" @click="zoomBy(1.25)" />
            <v-btn size="x-small" variant="text" @click="fitRoll">{{ t('editor.zoomFit') }}</v-btn>
          </div>
        </div>

        <!-- SVG Roll Canvas (always LTR) -->
        <div
          ref="canvasBox"
          dir="ltr"
          class="flex-grow-1 overflow-hidden position-relative"
          style="cursor: default"
          @wheel.prevent="onWheel"
          @mousedown="onCanvasMouseDown"
          @mousemove="onCanvasMouseMove"
          @mouseup="onCanvasMouseUp"
          @mouseleave="onCanvasMouseUp"
        >
          <svg :width="boxSize.width" :height="boxSize.height" class="d-block">
            <g :transform="`translate(${pan.x}, ${pan.y}) scale(${zoom})`">
              <!-- Roll Background -->
              <rect
                x="0"
                y="0"
                :width="displayRollLength"
                :height="nesting.material.rollWidthMm"
                fill="rgba(15, 23, 42, 0.72)"
                stroke="#475569"
                :stroke-width="1.5 / zoom"
              />

              <!-- Usable Margin Box -->
              <rect
                :x="nesting.material.edgeMarginMm"
                :y="nesting.material.edgeMarginMm"
                :width="Math.max(0, displayRollLength - 2 * nesting.material.edgeMarginMm)"
                :height="Math.max(0, nesting.material.rollWidthMm - 2 * nesting.material.edgeMarginMm)"
                fill="none"
                stroke="#38BDF8"
                :stroke-width="0.8 / zoom"
                :stroke-dasharray="`${6 / zoom} ${4 / zoom}`"
                opacity="0.55"
              />

              <!-- Used Length Cutoff Marker -->
              <line
                v-if="nesting.calculations.usedLengthMm > 0"
                :x1="nesting.calculations.usedLengthMm"
                y1="0"
                :x2="nesting.calculations.usedLengthMm"
                :y2="nesting.material.rollWidthMm"
                stroke="#FBBF24"
                :stroke-width="1.5 / zoom"
                :stroke-dasharray="`${8 / zoom} ${4 / zoom}`"
              />

              <!-- Placed Parts -->
              <g
                v-for="pl in nesting.placed"
                :key="pl.instanceId"
                style="cursor: move"
                @mousedown.stop="startPartDrag($event, pl)"
              >
                <path
                  :d="polygonPathD(pl.geom.outer, pl.geom.holes)"
                  :fill="partFill(pl)"
                  fill-rule="evenodd"
                  :stroke="partStroke(pl)"
                  :stroke-width="(pl.instanceId === nesting.selectedInstanceId ? 2.2 : 1.3) / zoom"
                />
                <text
                  :x="pl.geom.bounds.minX + 6 / zoom"
                  :y="pl.geom.bounds.minY + 14 / zoom"
                  :font-size="11 / zoom"
                  fill="#F8FAFC"
                  pointer-events="none"
                >
                  {{ pl.part.name }} ({{ pl.angleDeg }}°){{ pl.locked ? ' 🔒' : '' }}
                </text>
              </g>
            </g>
          </svg>
        </div>
      </div>

      <!-- Right Sidebar: Settings, Metrics, Validation, Saved Jobs -->
      <div class="border-s bg-surface d-flex flex-column" style="width: 350px; min-width: 320px">
        <v-tabs v-model="rightTab" density="compact" color="secondary" grow>
          <v-tab value="settings">{{ t('nesting.tabSettings') }}</v-tab>
          <v-tab value="stats">
            {{ t('nesting.tabStats') }}
            <v-badge
              v-if="nesting.validation.errors.length > 0"
              :content="nesting.validation.errors.length"
              color="error"
              inline
              class="ms-1"
            />
          </v-tab>
          <v-tab value="jobs">{{ t('nesting.tabJobs') }}</v-tab>
        </v-tabs>
        <v-divider />

        <div class="flex-grow-1 overflow-y-auto pa-3">
          <!-- TAB 1: MATERIAL & RULES -->
          <div v-if="rightTab === 'settings'">
            <div class="text-subtitle-2 mb-2">{{ t('nesting.materialConfig') }}</div>
            <div class="d-flex ga-2 mb-2">
              <v-text-field
                :model-value="nesting.material.rollWidthMm"
                :label="t('nesting.rollWidth')"
                type="number"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="(v) => nesting.updateMaterialPolicy({ rollWidthMm: Number(v) })"
              />
              <v-text-field
                :model-value="nesting.material.availableLengthMm"
                :label="t('nesting.rollLength')"
                type="number"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="(v) => nesting.updateMaterialPolicy({ availableLengthMm: Number(v), maxNestingLengthMm: Number(v) })"
              />
            </div>

            <div class="d-flex ga-2 mb-2">
              <v-text-field
                :model-value="nesting.material.partSpacingMm"
                :label="t('nesting.partSpacing')"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="(v) => nesting.updateMaterialPolicy({ partSpacingMm: Number(v) })"
              />
              <v-text-field
                :model-value="nesting.material.edgeMarginMm"
                :label="t('nesting.edgeMargin')"
                type="number"
                min="0"
                step="1"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="(v) => nesting.updateMaterialPolicy({ edgeMarginMm: Number(v) })"
              />
            </div>

            <v-select
              :model-value="nesting.material.rotationPolicy"
              :label="t('nesting.rotationPolicy')"
              :items="rotationPolicyItems"
              density="compact"
              variant="outlined"
              class="mb-2"
              @update:model-value="(v) => nesting.updateMaterialPolicy({ rotationPolicy: v })"
            />

            <v-text-field
              :model-value="nesting.material.pricePerSqM"
              :label="t('nesting.pricePerSqM')"
              type="number"
              min="0"
              density="compact"
              variant="outlined"
              clearable
              class="mb-3"
              @update:model-value="(v) => nesting.updateMaterialPolicy({ pricePerSqM: v ? Number(v) : null })"
            />

            <v-divider class="my-2" />
            <div class="text-subtitle-2 mb-2">{{ t('nesting.strategyTitle') }}</div>
            <v-select
              v-model="nesting.strategy"
              :label="t('nesting.strategy')"
              :items="strategyItems"
              density="compact"
              variant="outlined"
              class="mb-2"
            />
            <div class="text-caption text-medium-emphasis">
              {{ t('nesting.heuristicDisclaimer') }}
            </div>
          </div>

          <!-- TAB 2: STATS & VALIDATION -->
          <div v-if="rightTab === 'stats'">
            <div class="text-subtitle-2 mb-2">{{ t('nesting.utilizationStats') }}</div>
            <v-card variant="outlined" density="compact" class="pa-2 mb-3 text-caption">
              <div class="d-flex justify-space-between mb-1">
                <span>{{ t('nesting.usedLength') }}:</span>
                <strong>{{ nesting.calculations.usedLengthMm }} mm</strong>
              </div>
              <div class="d-flex justify-space-between mb-1">
                <span>{{ t('nesting.remainingRoll') }}:</span>
                <strong>{{ nesting.calculations.remainingRollLengthMm }} mm</strong>
              </div>
              <div class="d-flex justify-space-between mb-1">
                <span>{{ t('nesting.utilization') }}:</span>
                <strong class="text-success">{{ nesting.calculations.utilizationPercent }}%</strong>
              </div>
              <div class="d-flex justify-space-between mb-1">
                <span>{{ t('nesting.wastePercent') }}:</span>
                <strong class="text-warning">{{ nesting.calculations.wastePercent }}%</strong>
              </div>
              <v-divider class="my-1" />
              <div class="d-flex justify-space-between">
                <span>{{ t('nesting.occupiedArea') }}:</span>
                <span>{{ (nesting.calculations.occupiedAreaMm2 / 1e6).toFixed(3) }} m²</span>
              </div>
              <div class="d-flex justify-space-between">
                <span>{{ t('nesting.geometricWaste') }}:</span>
                <span>{{ (nesting.calculations.geometricWasteMm2 / 1e6).toFixed(3) }} m²</span>
              </div>
              <div class="d-flex justify-space-between">
                <span>{{ t('nesting.marginWaste') }}:</span>
                <span>{{ (nesting.calculations.edgeMarginWasteMm2 / 1e6).toFixed(3) }} m²</span>
              </div>
              <div class="d-flex justify-space-between">
                <span>{{ t('nesting.spacingWaste') }}:</span>
                <span>{{ (nesting.calculations.spacingWasteMm2 / 1e6).toFixed(3) }} m²</span>
              </div>
              <div v-if="nesting.calculations.estimatedCost !== null" class="d-flex justify-space-between mt-1 font-weight-bold">
                <span>{{ t('nesting.estimatedCost') }}:</span>
                <span>{{ nesting.calculations.estimatedCost.toFixed(2) }}</span>
              </div>
            </v-card>

            <div class="text-subtitle-2 mb-2">{{ t('nesting.validationReport') }}</div>
            <v-alert
              v-if="nesting.validation.issues.length === 0"
              type="success"
              variant="tonal"
              density="compact"
              class="text-caption"
            >
              {{ t('nesting.noValidationIssues') }}
            </v-alert>
            <v-list v-else density="compact" class="pa-0">
              <v-list-item
                v-for="(iss, idx) in nesting.validation.issues"
                :key="idx"
                class="px-2 py-1 mb-1 rounded border"
              >
                <template #prepend>
                  <v-icon
                    :icon="iss.severity === 'error' ? 'mdi-alert-circle' : 'mdi-alert'"
                    :color="iss.severity === 'error' ? 'error' : 'warning'"
                    size="18"
                    class="me-2"
                  />
                </template>
                <v-list-item-title class="text-caption font-weight-bold">{{ iss.type }}</v-list-item-title>
                <v-list-item-subtitle class="text-caption text-wrap">{{ iss.message }}</v-list-item-subtitle>
              </v-list-item>
            </v-list>
          </div>

          <!-- TAB 3: SAVED NESTING JOBS -->
          <div v-if="rightTab === 'jobs'">
            <div class="d-flex align-center justify-space-between mb-2">
              <span class="text-subtitle-2">{{ t('nesting.savedJobs') }}</span>
              <v-btn icon="mdi-refresh" size="x-small" variant="text" @click="nesting.loadReferenceData()" />
            </div>

            <div v-if="nesting.savedJobs.length === 0" class="text-caption text-medium-emphasis">
              {{ t('nesting.noSavedJobs') }}
            </div>

            <v-list v-else density="compact" class="pa-0">
              <v-list-item
                v-for="job in nesting.savedJobs"
                :key="job.id"
                class="px-2 py-1 mb-2 rounded border"
                :active="nesting.activeSavedJobId === job.id"
              >
                <v-list-item-title class="text-caption font-weight-bold">
                  {{ job.name }}
                </v-list-item-title>
                <v-list-item-subtitle class="text-caption">
                  <div>{{ job.used_length_mm.toFixed(0) }} mm · {{ job.utilization_percent }}% · {{ job.status }}</div>
                </v-list-item-subtitle>
                <template #append>
                  <div class="d-flex ga-1">
                    <v-btn icon="mdi-folder-open-outline" size="x-small" variant="text" @click="nesting.openSavedJob(job.id)" />
                    <v-btn icon="mdi-content-duplicate" size="x-small" variant="text" @click="nesting.duplicateSavedJob(job.id)" />
                    <v-btn icon="mdi-delete-outline" size="x-small" variant="text" color="error" @click="confirmDelete(job)" />
                  </div>
                </template>
              </v-list-item>
            </v-list>
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom Status Bar -->
    <div class="border-t bg-surface px-4 py-1 d-flex align-center justify-space-between text-caption" style="height: 28px">
      <div class="d-flex align-center ga-4">
        <span><strong>{{ t('nesting.rollWidth') }}:</strong> {{ nesting.material.rollWidthMm }} mm</span>
        <span><strong>{{ t('nesting.usedLength') }}:</strong> {{ nesting.calculations.usedLengthMm }} mm</span>
        <span><strong>{{ t('nesting.utilization') }}:</strong> {{ nesting.calculations.utilizationPercent }}%</span>
        <span><strong>{{ t('nesting.wastePercent') }}:</strong> {{ nesting.calculations.wastePercent }}%</span>
      </div>
      <div class="d-flex align-center ga-4">
        <span>{{ t('nesting.placedCount') }}: {{ nesting.placed.length }}</span>
        <span>{{ t('nesting.unplacedCount') }}: {{ nesting.unplaced.length }}</span>
      </div>
    </div>

    <!-- Add Cutting Jobs Dialog -->
    <v-dialog v-model="cuttingJobDialog" max-width="520">
      <v-card>
        <v-card-title>{{ t('nesting.addCuttingJobs') }}</v-card-title>
        <v-divider />
        <v-list density="compact" style="max-height: 320px; overflow-y: auto">
          <v-list-item
            v-for="cj in nesting.availableCuttingJobs"
            :key="cj.id"
            :title="cj.name"
            :subtitle="`${cj.project_name || 'Untitled'} · ${Number(cj.total_cut_length_mm).toFixed(0)} mm`"
            @click="selectCuttingJob(cj.id)"
          />
        </v-list>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="cuttingJobDialog = false">{{ t('common.cancel') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Select Material Dialog -->
    <v-dialog v-model="materialDialog" max-width="520">
      <v-card>
        <v-card-title>{{ t('nesting.selectMaterial') }}</v-card-title>
        <v-divider />
        <v-list density="compact" style="max-height: 340px; overflow-y: auto">
          <v-list-subheader>{{ t('nesting.inventoryMaterials') }}</v-list-subheader>
          <v-list-item
            v-for="m in nesting.inventoryMaterials"
            :key="`inv-${m.id}`"
            :title="m.name"
            :subtitle="`${m.type.toUpperCase()} · ${m.roll_width_mm} mm × ${m.remaining_length_mm} mm`"
            @click="chooseInventoryMaterial(m)"
          />
          <v-divider />
          <v-list-subheader>{{ t('nesting.standardPresets') }}</v-list-subheader>
          <v-list-item
            v-for="preset in STANDARD_ROLL_PRESETS"
            :key="preset.id"
            :title="preset.name"
            :subtitle="`${preset.widthMm} × ${preset.lengthMm} mm`"
            @click="choosePreset(preset)"
          />
        </v-list>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="materialDialog = false">{{ t('common.cancel') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Save Dialog -->
    <v-dialog v-model="saveDialog" max-width="420">
      <v-card>
        <v-card-title>{{ t('nesting.saveJob') }}</v-card-title>
        <v-card-text>
          <v-text-field v-model="saveNameInput" :label="t('nesting.jobName')" variant="outlined" density="compact" autofocus />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="saveDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" @click="confirmSave">{{ t('common.save') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Consume Inventory Confirmation -->
    <v-dialog v-model="consumeDialog" max-width="460">
      <v-card>
        <v-card-title>{{ t('nesting.finalizeConsume') }}</v-card-title>
        <v-card-text>
          {{
            t('nesting.consumeConfirm', {
              length: nesting.calculations.usedLengthMm,
              material: nesting.material.name,
            })
          }}
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="consumeDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="warning" @click="confirmConsume">{{ t('common.confirm') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Delete Confirmation -->
    <v-dialog v-model="deleteDialog" max-width="400">
      <v-card>
        <v-card-title>{{ t('common.delete') }}</v-card-title>
        <v-card-text>{{ t('nesting.deleteConfirm', { name: jobToDelete?.name }) }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="deleteDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="error" @click="executeDelete">{{ t('common.delete') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-snackbar v-model="snackbar.show" :color="snackbar.color" timeout="2800">
      {{ snackbar.text }}
    </v-snackbar>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useNestingStore } from '../stores/nesting.js';
import { STANDARD_ROLL_PRESETS } from '../core/nesting/material-settings.js';

const { t } = useI18n();
const router = useRouter();
const nesting = useNestingStore();

const rightTab = ref('settings');
const canvasBox = ref(null);
const boxSize = ref({ width: 800, height: 600 });
const zoom = ref(0.28);
const pan = ref({ x: 24, y: 24 });

const cuttingJobDialog = ref(false);
const materialDialog = ref(false);
const saveDialog = ref(false);
const saveNameInput = ref('');
const consumeDialog = ref(false);
const deleteDialog = ref(false);
const jobToDelete = ref(null);
const snackbar = ref({ show: false, text: '', color: 'success' });

let dragMode = null; // 'pan' | 'part'
let dragStart = { x: 0, y: 0 };
let dragOrig = { x: 0, y: 0 };
let draggedInstanceId = null;

const displayRollLength = computed(() =>
  Math.max(nesting.calculations.usedLengthMm + 300, 2000)
);

const rotationPolicyItems = computed(() => [
  { title: '0° Only', value: '0' },
  { title: '0° / 180°', value: '0-180' },
  { title: '0° / 90° / 180° / 270°', value: '0-90-180-270' },
]);

const strategyItems = computed(() => [
  { title: t('nesting.strategyAuto'), value: 'auto-best' },
  { title: t('nesting.strategyBlf'), value: 'bottom-left-fill' },
  { title: t('nesting.strategyBfd'), value: 'best-fit-decreasing' },
  { title: t('nesting.strategySkyline'), value: 'skyline' },
]);

function notify(text, color = 'success') {
  snackbar.value = { show: true, text, color };
}

function polygonPathD(outer, holes = []) {
  const ring = (pts) => (pts?.length ? `M ${pts.map((p) => `${p.x} ${p.y}`).join(' L ')} Z` : '');
  return [ring(outer), ...(holes || []).map(ring)].filter(Boolean).join(' ');
}

function hasIssue(instanceId) {
  return nesting.validation.issues.some(
    (i) => i.instanceId === instanceId || i.otherInstanceId === instanceId
  );
}

function partFill(pl) {
  if (hasIssue(pl.instanceId)) return 'rgba(239, 68, 68, 0.25)';
  if (pl.instanceId === nesting.selectedInstanceId) return 'rgba(56, 189, 248, 0.28)';
  if (pl.locked) return 'rgba(251, 191, 36, 0.18)';
  return 'rgba(52, 211, 153, 0.20)';
}

function partStroke(pl) {
  if (hasIssue(pl.instanceId)) return '#EF4444';
  if (pl.instanceId === nesting.selectedInstanceId) return '#38BDF8';
  if (pl.locked) return '#FBBF24';
  return '#34D399';
}

async function openCuttingJobPicker() {
  await nesting.loadReferenceData();
  cuttingJobDialog.value = true;
}

async function selectCuttingJob(id) {
  cuttingJobDialog.value = false;
  await nesting.loadCuttingJobById(id);
  fitRoll();
}

async function openMaterialPicker() {
  await nesting.loadReferenceData();
  materialDialog.value = true;
}

function chooseInventoryMaterial(row) {
  materialDialog.value = false;
  nesting.selectInventoryMaterial(row);
  fitRoll();
}

function choosePreset(preset) {
  materialDialog.value = false;
  nesting.updateMaterialPolicy({
    materialId: null,
    name: preset.name,
    category: preset.category,
    rollWidthMm: preset.widthMm,
    availableLengthMm: preset.lengthMm,
    maxNestingLengthMm: preset.lengthMm,
    isContinuousRoll: preset.isContinuousRoll,
  });
  fitRoll();
}

function handleOptimize() {
  nesting.runOptimization();
  fitRoll();
}

function rotateSelectedNext() {
  const pl = nesting.selectedPlacement;
  if (!pl || pl.locked) return;
  const allowed = nesting.material.allowedAngles || [0];
  const idx = allowed.indexOf(pl.angleDeg);
  const nextAngle = allowed[(idx + 1) % allowed.length];
  nesting.rotatePlacement(pl.instanceId, nextAngle);
}

function openSaveDialog() {
  saveNameInput.value = nesting.jobName;
  saveDialog.value = true;
}

async function confirmSave() {
  saveDialog.value = false;
  await nesting.saveCurrentJob(saveNameInput.value);
  notify(t('nesting.jobSaved'));
}

async function confirmConsume() {
  consumeDialog.value = false;
  try {
    await nesting.finalizeAndConsumeMaterial();
    notify(t('nesting.materialConsumed'));
  } catch (err) {
    notify(err instanceof Error ? err.message : String(err), 'error');
  }
}

function confirmDelete(job) {
  jobToDelete.value = job;
  deleteDialog.value = true;
}

async function executeDelete() {
  if (!jobToDelete.value) return;
  await nesting.deleteSavedJob(jobToDelete.value.id);
  deleteDialog.value = false;
  jobToDelete.value = null;
}

async function handleExportJson() {
  const res = await nesting.exportJson();
  if (res && !res.canceled) notify(t('nesting.exportedJson'));
}

async function handleExportSvg() {
  const res = await nesting.exportSvg();
  if (res && !res.canceled) notify(t('nesting.exportedSvg'));
}

async function sendToPlotter() {
  const { usePlotterStore } = await import('../stores/plotter.js');
  const { createNestingJobDocument } = await import('../core/nesting/nesting-document.js');
  const plotter = usePlotterStore();
  const doc = createNestingJobDocument({
    name: nesting.jobName,
    material: nesting.material,
    strategy: nesting.strategy,
    strategyUsed: nesting.strategyUsed,
    parts: nesting.parts,
    placed: nesting.placed,
    unplaced: nesting.unplaced,
    calculations: nesting.calculations,
    validation: nesting.validation,
  });
  plotter.loadNestingDocument(doc, nesting.activeSavedJobId);
  router.push('/plotter');
}

function fitRoll() {
  const w = displayRollLength.value;
  const h = nesting.material.rollWidthMm || 1524;
  const cw = Math.max(boxSize.value.width - 48, 200);
  const ch = Math.max(boxSize.value.height - 48, 200);
  const z = Math.min(2, Math.max(0.05, Math.min(cw / w, ch / h)));
  zoom.value = z;
  pan.value = { x: 24, y: (boxSize.value.height - h * z) / 2 };
}

function zoomBy(f) {
  zoom.value = Math.min(5, Math.max(0.04, zoom.value * f));
}

function onWheel(e) {
  zoomBy(e.deltaY < 0 ? 1.12 : 0.89);
}

function onCanvasMouseDown(e) {
  nesting.selectedInstanceId = null;
  dragMode = 'pan';
  dragStart = { x: e.clientX, y: e.clientY };
  dragOrig = { x: pan.value.x, y: pan.value.y };
}

function startPartDrag(e, pl) {
  nesting.selectedInstanceId = pl.instanceId;
  if (pl.locked) return;
  dragMode = 'part';
  draggedInstanceId = pl.instanceId;
  dragStart = { x: e.clientX, y: e.clientY };
  dragOrig = { x: pl.x, y: pl.y };
}

function onCanvasMouseMove(e) {
  if (!dragMode) return;
  const dx = e.clientX - dragStart.x;
  const dy = e.clientY - dragStart.y;
  if (dragMode === 'pan') {
    pan.value = { x: dragOrig.x + dx, y: dragOrig.y + dy };
  } else if (dragMode === 'part' && draggedInstanceId) {
    nesting.movePlacement(
      draggedInstanceId,
      dragOrig.x + dx / zoom.value,
      dragOrig.y + dy / zoom.value,
      false
    );
  }
}

function onCanvasMouseUp() {
  if (dragMode === 'part' && draggedInstanceId) {
    const pl = nesting.placed.find((p) => p.instanceId === draggedInstanceId);
    if (pl) nesting.movePlacement(pl.instanceId, pl.x, pl.y, true);
  }
  dragMode = null;
  draggedInstanceId = null;
}

let resizeObs = null;
onMounted(async () => {
  if (canvasBox.value) {
    resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        boxSize.value = {
          width: entry.contentRect.width || 800,
          height: entry.contentRect.height || 600,
        };
      }
    });
    resizeObs.observe(canvasBox.value);
  }
  await nesting.loadReferenceData();
  fitRoll();
});

onBeforeUnmount(() => {
  if (resizeObs) resizeObs.disconnect();
});
</script>
