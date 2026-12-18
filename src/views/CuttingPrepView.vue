<template>
  <div class="d-flex flex-column" style="height: calc(100vh - 48px)">
    <!-- Top Toolbar -->
    <v-toolbar density="compact" border="b" flat class="px-2">
      <v-icon icon="mdi-content-cut" color="secondary" class="me-2" />
      <span class="text-subtitle-2 font-weight-bold me-4">{{ t('cutting.title') }}</span>

      <div class="d-flex align-center ga-1 flex-wrap">
        <v-btn
          size="small"
          variant="tonal"
          color="secondary"
          prepend-icon="mdi-vector-square"
          @click="loadFromActiveEditor"
        >
          {{ t('cutting.loadFromEditor') }}
        </v-btn>
        <v-btn
          size="small"
          variant="text"
          prepend-icon="mdi-folder-open-outline"
          @click="openProjectPicker"
        >
          {{ t('cutting.loadProject') }}
        </v-btn>
        <v-divider vertical class="mx-1" />
        <v-btn
          size="small"
          color="primary"
          variant="flat"
          prepend-icon="mdi-content-save-outline"
          :disabled="!cutting.preparedJob"
          @click="openSaveDialog"
        >
          {{ t('cutting.saveJob') }}
        </v-btn>
        <v-btn
          size="small"
          variant="text"
          prepend-icon="mdi-code-json"
          :disabled="!cutting.preparedJob"
          @click="handleExportJson"
        >
          {{ t('cutting.exportJson') }}
        </v-btn>
        <v-btn
          size="small"
          variant="text"
          prepend-icon="mdi-file-export-outline"
          :disabled="!cutting.preparedJob"
          @click="handleExportSvg"
        >
          {{ t('cutting.exportSvg') }}
        </v-btn>
        <v-btn
          size="small"
          color="secondary"
          variant="tonal"
          prepend-icon="mdi-view-quilt-outline"
          :disabled="!cutting.preparedJob || !cutting.preparedJob.validation.valid"
          @click="sendToNesting"
        >
          {{ t('cutting.sendToNesting') }}
        </v-btn>
      </div>

      <v-spacer />

      <v-chip
        v-if="cutting.preparedJob"
        size="small"
        :color="cutting.preparedJob.validation.valid ? 'success' : 'error'"
        variant="tonal"
        class="me-2"
      >
        {{
          cutting.preparedJob.validation.valid
            ? t('cutting.statusReady')
            : t('cutting.statusBlocked')
        }}
      </v-chip>
    </v-toolbar>

    <!-- Main Split Workspace -->
    <div class="d-flex flex-grow-1 overflow-hidden">
      <!-- Left: SVG Cutting Preview -->
      <div class="flex-grow-1 d-flex flex-column position-relative bg-background overflow-hidden">
        <!-- Preview Controls & Legend Bar -->
        <div class="d-flex align-center justify-space-between px-3 py-1 border-b bg-surface text-caption">
          <div class="d-flex align-center ga-3 flex-wrap">
            <v-checkbox
              v-model="showOriginal"
              :label="t('cutting.layerOriginal')"
              density="compact"
              hide-details
              color="info"
            />
            <v-checkbox
              v-model="showCutting"
              :label="t('cutting.layerCutPaths')"
              density="compact"
              hide-details
              color="success"
            />
            <v-checkbox
              v-model="showTravel"
              :label="t('cutting.layerTravel')"
              density="compact"
              hide-details
              color="warning"
            />
            <v-checkbox
              v-model="showArrows"
              :label="t('cutting.layerArrows')"
              density="compact"
              hide-details
              color="secondary"
            />
          </div>
          <div class="d-flex align-center ga-1">
            <v-btn icon="mdi-magnify-minus-outline" size="x-small" variant="text" @click="zoomBy(0.8)" />
            <span class="px-1">{{ Math.round(previewZoom * 100) }}%</span>
            <v-btn icon="mdi-magnify-plus-outline" size="x-small" variant="text" @click="zoomBy(1.25)" />
            <v-btn size="x-small" variant="text" @click="resetPreviewView">{{ t('editor.zoomFit') }}</v-btn>
          </div>
        </div>

        <!-- Disclaimer Banner -->
        <v-alert
          type="info"
          variant="tonal"
          density="compact"
          class="ma-2 mb-0 text-caption"
          icon="mdi-information-outline"
        >
          {{ t('cutting.previewDisclaimer') }}
        </v-alert>

        <!-- Empty State -->
        <div
          v-if="!cutting.preparedJob"
          class="flex-grow-1 d-flex flex-column align-center justify-center text-medium-emphasis pa-8 text-center"
        >
          <v-icon icon="mdi-content-cut" size="56" class="mb-3 opacity-50" />
          <div class="text-h6 mb-1">{{ t('cutting.emptyTitle') }}</div>
          <div class="text-body-2 mb-4" style="max-width: 440px">
            {{ t('cutting.emptySubtitle') }}
          </div>
          <div class="d-flex ga-2">
            <v-btn color="secondary" variant="tonal" @click="loadFromActiveEditor">
              {{ t('cutting.loadFromEditor') }}
            </v-btn>
            <v-btn variant="outlined" @click="openProjectPicker">
              {{ t('cutting.loadProject') }}
            </v-btn>
          </div>
        </div>

        <!-- LTR Millimeter SVG Preview -->
        <div
          v-else
          ref="previewContainer"
          dir="ltr"
          class="flex-grow-1 overflow-hidden position-relative"
          style="cursor: grab"
          @wheel.prevent="onWheel"
          @mousedown="startPan"
          @mousemove="onPan"
          @mouseup="endPan"
          @mouseleave="endPan"
        >
          <svg
            :width="containerSize.width"
            :height="containerSize.height"
            class="d-block"
          >
            <defs>
              <marker
                id="cut-arrow"
                viewBox="0 0 10 10"
                refX="7"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#38BDF8" />
              </marker>
            </defs>
            <g :transform="`translate(${previewPan.x}, ${previewPan.y}) scale(${previewZoom})`">
              <!-- Sheet boundary -->
              <rect
                x="0"
                y="0"
                :width="cutting.preparedJob.dimensionsMm.width"
                :height="cutting.preparedJob.dimensionsMm.height"
                fill="rgba(15, 23, 42, 0.55)"
                stroke="#475569"
                :stroke-width="1.5 / previewZoom"
              />

              <!-- Start Point Origin Marker -->
              <circle
                :cx="cutting.parameters.startPoint.x"
                :cy="cutting.parameters.startPoint.y"
                :r="5 / previewZoom"
                fill="#FBBF24"
              />

              <!-- Original Geometry -->
              <g v-if="showOriginal">
                <path
                  v-for="p in cutting.preparedJob.originalPaths"
                  :key="`orig-${p.id}`"
                  :d="pointsToSvgD(p.points, p.closed)"
                  fill="none"
                  :stroke="issueColorForObject(p.sourceObjectId) || '#94A3B8'"
                  :stroke-width="(issueColorForObject(p.sourceObjectId) ? 2 : 1) / previewZoom"
                  :stroke-dasharray="`${4 / previewZoom} ${3 / previewZoom}`"
                />
              </g>

              <!-- Travel Moves -->
              <g v-if="showTravel">
                <line
                  v-for="(seg, idx) in travelSegments"
                  :key="`trv-${idx}`"
                  :x1="seg.x1"
                  :y1="seg.y1"
                  :x2="seg.x2"
                  :y2="seg.y2"
                  stroke="#FBBF24"
                  :stroke-width="1 / previewZoom"
                  :stroke-dasharray="`${5 / previewZoom} ${4 / previewZoom}`"
                  opacity="0.85"
                />
              </g>

              <!-- Compensated Cutting Paths -->
              <g v-if="showCutting">
                <path
                  v-for="p in cutting.preparedJob.cuttingPaths"
                  :key="`cut-${p.id}`"
                  :d="pointsToSvgD(p.points, p.closed)"
                  fill="none"
                  :stroke="p.offsetFailed ? '#EF4444' : '#34D399'"
                  :stroke-width="1.8 / previewZoom"
                />
              </g>

              <!-- Direction Arrows -->
              <g v-if="showArrows">
                <line
                  v-for="(arr, idx) in directionArrows"
                  :key="`arr-${idx}`"
                  :x1="arr.x1"
                  :y1="arr.y1"
                  :x2="arr.x2"
                  :y2="arr.y2"
                  stroke="#38BDF8"
                  :stroke-width="1.6 / previewZoom"
                  marker-end="url(#cut-arrow)"
                />
              </g>
            </g>
          </svg>
        </div>

        <!-- Bottom Metrics Strip -->
        <div
          v-if="cutting.preparedJob"
          class="border-t bg-surface px-4 py-2 d-flex align-center justify-space-between text-caption flex-wrap ga-3"
        >
          <div class="d-flex align-center ga-4 flex-wrap">
            <span>
              <strong>{{ t('cutting.source') }}:</strong> {{ cutting.sourceProjectName }}
            </span>
            <span>
              <strong>{{ t('cutting.dimensions') }}:</strong>
              {{ cutting.preparedJob.dimensionsMm.width }} × {{ cutting.preparedJob.dimensionsMm.height }} mm
            </span>
            <span>
              <strong>{{ t('cutting.cutLength') }}:</strong>
              {{ cutting.preparedJob.metrics.totalCutLengthMm.toFixed(1) }} mm
            </span>
            <span>
              <strong>{{ t('cutting.travelDistance') }}:</strong>
              {{ cutting.preparedJob.metrics.totalTravelMm.toFixed(1) }} mm
              <span v-if="cutting.preparedJob.optimization.savedTravelMm > 0" class="text-success">
                (-{{ cutting.preparedJob.optimization.savedTravelMm.toFixed(1) }} mm)
              </span>
            </span>
            <span v-if="cutting.preparedJob.metrics.estimatedTimeSec !== null">
              <strong>{{ t('cutting.estimatedTime') }}:</strong>
              {{ cutting.preparedJob.metrics.estimatedTimeSec }} s
            </span>
          </div>
          <div class="text-medium-emphasis">
            {{ cutting.preparedJob.metrics.pathCount }} {{ t('cutting.pathsCount') }}
          </div>
        </div>
      </div>

      <!-- Right: Preparation Controls & Inspection -->
      <div class="border-s bg-surface d-flex flex-column" style="width: 390px; min-width: 350px">
        <v-tabs v-model="activeTab" density="compact" color="secondary" grow>
          <v-tab value="validation">
            {{ t('cutting.tabValidation') }}
            <v-badge
              v-if="totalIssuesCount > 0"
              :content="totalIssuesCount"
              :color="errorCount > 0 ? 'error' : 'warning'"
              inline
              class="ms-1"
            />
          </v-tab>
          <v-tab value="offset">{{ t('cutting.tabOffset') }}</v-tab>
          <v-tab value="params">{{ t('cutting.tabParams') }}</v-tab>
          <v-tab value="jobs">{{ t('cutting.tabJobs') }}</v-tab>
        </v-tabs>

        <v-divider />

        <div class="flex-grow-1 overflow-y-auto pa-3">
          <!-- TAB 1: VALIDATION & DUPLICATE CLEANUP -->
          <div v-if="activeTab === 'validation'">
            <div v-if="!cutting.preparedJob" class="text-caption text-medium-emphasis">
              {{ t('cutting.noSourceLoaded') }}
            </div>
            <template v-else>
              <div class="d-flex align-center justify-space-between mb-2">
                <span class="text-subtitle-2">{{ t('cutting.validationReport') }}</span>
                <div class="d-flex ga-1">
                  <v-chip size="x-small" color="error" variant="tonal">
                    {{ errorCount }} {{ t('cutting.errors') }}
                  </v-chip>
                  <v-chip size="x-small" color="warning" variant="tonal">
                    {{ warningCount }} {{ t('cutting.warnings') }}
                  </v-chip>
                </div>
              </div>

              <v-alert
                v-if="cutting.preparedJob.validation.issues.length === 0"
                type="success"
                variant="tonal"
                density="compact"
                class="mb-3 text-caption"
              >
                {{ t('cutting.noIssues') }}
              </v-alert>

              <v-list v-else density="compact" class="pa-0 mb-3">
                <v-list-item
                  v-for="(issue, idx) in cutting.preparedJob.validation.issues"
                  :key="idx"
                  class="px-2 py-1 mb-1 rounded border"
                >
                  <template #prepend>
                    <v-icon
                      :icon="issue.severity === 'error' ? 'mdi-alert-circle' : 'mdi-alert'"
                      :color="issue.severity === 'error' ? 'error' : 'warning'"
                      size="18"
                      class="me-2"
                    />
                  </template>
                  <v-list-item-title class="text-caption font-weight-bold">
                    {{ issue.type }} ({{ issue.objectId }})
                  </v-list-item-title>
                  <v-list-item-subtitle class="text-caption text-wrap">
                    <div>{{ issue.message }}</div>
                    <div class="text-info mt-1">{{ issue.suggestion }}</div>
                  </v-list-item-subtitle>
                </v-list-item>
              </v-list>

              <!-- Duplicate Cleanup Section -->
              <v-divider class="my-3" />
              <div class="d-flex align-center justify-space-between mb-2">
                <span class="text-subtitle-2">{{ t('cutting.duplicateCleanup') }}</span>
                <v-btn
                  v-if="cutting.preparedJob.duplicates.duplicateIds.length > 0"
                  size="x-small"
                  color="warning"
                  variant="tonal"
                  @click="cutting.excludeAllDetectedDuplicates()"
                >
                  {{ t('cutting.excludeAllDuplicates') }}
                </v-btn>
              </div>

              <div
                v-if="cutting.preparedJob.duplicates.groups.length === 0"
                class="text-caption text-medium-emphasis"
              >
                {{ t('cutting.noDuplicates') }}
              </div>

              <div v-else class="d-flex flex-column ga-2">
                <v-card
                  v-for="(grp, idx) in cutting.preparedJob.duplicates.groups"
                  :key="idx"
                  variant="outlined"
                  density="compact"
                  class="pa-2"
                >
                  <div class="text-caption font-weight-medium mb-1">
                    {{ t('cutting.keepObject') }}: <code>{{ grp.keepId }}</code>
                  </div>
                  <div
                    v-for="dupId in grp.duplicateIds"
                    :key="dupId"
                    class="d-flex align-center justify-space-between text-caption"
                  >
                    <code>{{ dupId }}</code>
                    <div class="d-flex ga-1">
                      <v-btn
                        size="x-small"
                        variant="text"
                        color="warning"
                        @click="cutting.toggleDuplicateExclusion(dupId)"
                      >
                        {{ t('cutting.excludeFromJob') }}
                      </v-btn>
                    </div>
                  </div>
                </v-card>

                <v-btn
                  v-if="canRemoveDuplicatesFromEditor"
                  size="small"
                  color="error"
                  variant="tonal"
                  prepend-icon="mdi-delete-sweep-outline"
                  @click="removeDuplicatesFromEditor"
                >
                  {{ t('cutting.deleteDuplicatesInEditor') }}
                </v-btn>
              </div>
            </template>
          </div>

          <!-- TAB 2: OFFSET & DIRECTION -->
          <div v-if="activeTab === 'offset'">
            <v-switch
              v-model="cutting.parameters.bladeOffsetEnabled"
              :label="t('cutting.enableOffset')"
              color="secondary"
              density="compact"
              hide-details
              class="mb-2"
              @update:model-value="cutting.regenerate()"
            />

            <v-text-field
              v-model.number="cutting.parameters.bladeOffsetMm"
              :label="t('cutting.bladeOffsetMm')"
              type="number"
              step="0.05"
              min="0"
              max="5"
              density="compact"
              variant="outlined"
              :disabled="!cutting.parameters.bladeOffsetEnabled"
              class="mb-2"
              @update:model-value="cutting.regenerate()"
            />

            <v-select
              v-model="cutting.parameters.joinStyle"
              :label="t('cutting.joinStyle')"
              :items="joinStyleItems"
              density="compact"
              variant="outlined"
              :disabled="!cutting.parameters.bladeOffsetEnabled"
              class="mb-2"
              @update:model-value="cutting.regenerate()"
            />

            <v-alert type="warning" variant="tonal" density="compact" class="text-caption mb-3">
              {{ t('cutting.offsetDisclaimer') }}
            </v-alert>

            <div v-if="cutting.preparedJob?.offsetFailures?.length" class="mb-3">
              <v-alert
                v-for="(fail, idx) in cutting.preparedJob.offsetFailures"
                :key="idx"
                type="error"
                variant="tonal"
                density="compact"
                class="text-caption mb-1"
              >
                <strong>{{ fail.name }}:</strong> {{ fail.error }}
              </v-alert>
            </div>

            <v-divider class="my-3" />

            <div class="text-subtitle-2 mb-2">{{ t('cutting.directionControl') }}</div>
            <v-select
              v-model="cutting.parameters.directionPolicy"
              :label="t('cutting.directionPolicy')"
              :items="directionPolicyItems"
              density="compact"
              variant="outlined"
              class="mb-3"
              @update:model-value="cutting.regenerate()"
            />

            <div v-if="cutting.preparedJob?.cuttingPaths?.length" class="d-flex flex-column ga-1">
              <div
                v-for="(p, idx) in cutting.preparedJob.cuttingPaths"
                :key="p.id"
                class="d-flex align-center justify-space-between px-2 py-1 border rounded text-caption"
              >
                <div class="text-truncate" style="max-width: 210px">
                  <span class="text-medium-emphasis me-1">#{{ idx + 1 }}</span>
                  <span>{{ p.name }}</span>
                </div>
                <div class="d-flex align-center ga-1">
                  <v-chip size="x-small" variant="tonal" color="info">
                    {{ (p.winding || 'open').toUpperCase() }}
                  </v-chip>
                  <v-btn
                    icon="mdi-swap-horizontal"
                    size="x-small"
                    variant="text"
                    :title="t('cutting.reversePath')"
                    @click="cutting.toggleReversePath(p.sourceObjectId)"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- TAB 3: OPTIMIZATION & PARAMETERS -->
          <div v-if="activeTab === 'params'">
            <div class="text-subtitle-2 mb-2">{{ t('cutting.optimizationTitle') }}</div>
            <v-switch
              v-model="cutting.parameters.optimizeOrder"
              :label="t('cutting.enableOptimization')"
              color="secondary"
              density="compact"
              hide-details
              class="mb-1"
              @update:model-value="cutting.regenerate()"
            />
            <v-switch
              v-model="cutting.parameters.insideFirst"
              :label="t('cutting.insideFirst')"
              color="secondary"
              density="compact"
              hide-details
              :disabled="!cutting.parameters.optimizeOrder"
              class="mb-2"
              @update:model-value="cutting.regenerate()"
            />

            <div class="d-flex ga-2 mb-2">
              <v-text-field
                v-model.number="cutting.parameters.startPoint.x"
                :label="t('cutting.startX')"
                type="number"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="cutting.regenerate()"
              />
              <v-text-field
                v-model.number="cutting.parameters.startPoint.y"
                :label="t('cutting.startY')"
                type="number"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="cutting.regenerate()"
              />
            </div>

            <div v-if="cutting.preparedJob?.optimization" class="text-caption text-medium-emphasis mb-3">
              {{ t('cutting.beforeTravel') }}: {{ cutting.preparedJob.optimization.beforeTravelMm }} mm →
              {{ t('cutting.afterTravel') }}: {{ cutting.preparedJob.optimization.afterTravelMm }} mm
            </div>

            <v-divider class="my-3" />
            <div class="text-subtitle-2 mb-2">{{ t('cutting.machineIndependentParams') }}</div>

            <div class="d-flex ga-2 mb-2">
              <v-text-field
                v-model.number="cutting.parameters.cuttingSpeedMmPerSec"
                :label="t('cutting.cutSpeed')"
                type="number"
                min="1"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="cutting.regenerate()"
              />
              <v-text-field
                v-model.number="cutting.parameters.travelSpeedMmPerSec"
                :label="t('cutting.travelSpeed')"
                type="number"
                min="1"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="cutting.regenerate()"
              />
            </div>

            <div class="d-flex ga-2 mb-2">
              <v-text-field
                v-model.number="cutting.parameters.cuttingForce"
                :label="t('cutting.cuttingForce')"
                type="number"
                min="1"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="cutting.regenerate()"
              />
              <v-text-field
                v-model.number="cutting.parameters.passes"
                :label="t('cutting.passes')"
                type="number"
                min="1"
                max="10"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="cutting.regenerate()"
              />
            </div>

            <div class="d-flex ga-2 mb-2">
              <v-text-field
                v-model.number="cutting.parameters.curveToleranceMm"
                :label="t('cutting.curveTolerance')"
                type="number"
                step="0.05"
                min="0.01"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="cutting.regenerate()"
              />
              <v-text-field
                v-model.number="cutting.parameters.minSegmentMm"
                :label="t('cutting.minSegment')"
                type="number"
                step="0.05"
                min="0.01"
                density="compact"
                variant="outlined"
                hide-details
                @update:model-value="cutting.regenerate()"
              />
            </div>

            <v-switch
              v-model="cutting.parameters.requireClosed"
              :label="t('cutting.requireClosed')"
              color="secondary"
              density="compact"
              hide-details
              class="mb-2"
              @update:model-value="cutting.regenerate()"
            />

            <v-btn size="small" variant="text" prepend-icon="mdi-restore" @click="cutting.resetParameters()">
              {{ t('cutting.resetDefaults') }}
            </v-btn>
          </div>

          <!-- TAB 4: SAVED JOBS -->
          <div v-if="activeTab === 'jobs'">
            <div class="d-flex align-center justify-space-between mb-2">
              <span class="text-subtitle-2">{{ t('cutting.savedJobs') }}</span>
              <v-btn icon="mdi-refresh" size="x-small" variant="text" @click="cutting.loadSavedJobs()" />
            </div>

            <div v-if="cutting.savedJobs.length === 0" class="text-caption text-medium-emphasis">
              {{ t('cutting.noSavedJobs') }}
            </div>

            <v-list v-else density="compact" class="pa-0">
              <v-list-item
                v-for="job in cutting.savedJobs"
                :key="job.id"
                class="px-2 py-1 mb-2 rounded border"
                :active="cutting.activeSavedJob?.id === job.id"
              >
                <v-list-item-title class="text-caption font-weight-bold">
                  {{ job.name }}
                </v-list-item-title>
                <v-list-item-subtitle class="text-caption">
                  <div>{{ job.project_name || t('cutting.standaloneJob') }}</div>
                  <div>
                    {{ Number(job.total_cut_length_mm).toFixed(1) }} mm cut ·
                    {{ Number(job.total_travel_mm).toFixed(1) }} mm travel
                  </div>
                </v-list-item-subtitle>
                <template #append>
                  <div class="d-flex ga-1">
                    <v-btn
                      icon="mdi-eye-outline"
                      size="x-small"
                      variant="text"
                      :title="t('cutting.reopenJob')"
                      @click="cutting.openSavedJob(job.id)"
                    />
                    <v-btn
                      v-if="job.project_id"
                      icon="mdi-vector-square"
                      size="x-small"
                      variant="text"
                      :title="t('cutting.openSourceProject')"
                      @click="openSourceProject(job.project_id)"
                    />
                    <v-btn
                      icon="mdi-delete-outline"
                      size="x-small"
                      variant="text"
                      color="error"
                      :title="t('common.delete')"
                      @click="confirmDeleteJob(job)"
                    />
                  </div>
                </template>
              </v-list-item>
            </v-list>
          </div>
        </div>
      </div>
    </div>

    <!-- Load Project Dialog -->
    <v-dialog v-model="projectDialog" max-width="480">
      <v-card>
        <v-card-title>{{ t('cutting.loadProject') }}</v-card-title>
        <v-divider />
        <v-list density="compact" style="max-height: 320px; overflow-y: auto">
          <v-list-item
            v-for="p in projectList"
            :key="p.id"
            :title="p.name"
            :subtitle="p.updated_at"
            @click="selectProject(p.id)"
          />
        </v-list>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="projectDialog = false">{{ t('common.cancel') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Save Job Dialog -->
    <v-dialog v-model="saveDialog" max-width="440">
      <v-card>
        <v-card-title>{{ t('cutting.saveJob') }}</v-card-title>
        <v-card-text>
          <v-text-field
            v-model="jobNameInput"
            :label="t('cutting.jobName')"
            variant="outlined"
            density="compact"
            autofocus
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="saveDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="primary" @click="confirmSaveJob">{{ t('common.save') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Delete Job Confirmation -->
    <v-dialog v-model="deleteDialog" max-width="400">
      <v-card>
        <v-card-title>{{ t('cutting.deleteJobTitle') }}</v-card-title>
        <v-card-text>{{ t('cutting.deleteJobConfirm', { name: jobToDelete?.name }) }}</v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn variant="text" @click="deleteDialog = false">{{ t('common.cancel') }}</v-btn>
          <v-btn color="error" @click="executeDeleteJob">{{ t('common.delete') }}</v-btn>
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
import { useCuttingStore } from '../stores/cutting.js';
import { useEditorStore } from '../stores/editor.js';

const { t } = useI18n();
const router = useRouter();
const cutting = useCuttingStore();
const editor = useEditorStore();

const activeTab = ref('validation');
const showOriginal = ref(true);
const showCutting = ref(true);
const showTravel = ref(true);
const showArrows = ref(true);

const previewContainer = ref(null);
const containerSize = ref({ width: 800, height: 600 });
const previewZoom = ref(0.45);
const previewPan = ref({ x: 32, y: 32 });
let panning = false;
let panStart = { x: 0, y: 0 };

const projectDialog = ref(false);
const projectList = ref([]);
const saveDialog = ref(false);
const jobNameInput = ref('');
const deleteDialog = ref(false);
const jobToDelete = ref(null);
const snackbar = ref({ show: false, text: '', color: 'success' });

const joinStyleItems = computed(() => [
  { title: 'Miter', value: 'miter' },
  { title: 'Bevel', value: 'bevel' },
  { title: 'Round', value: 'round' },
]);

const directionPolicyItems = computed(() => [
  { title: t('cutting.policyOuterCcwInnerCw'), value: 'outer-ccw-inner-cw' },
  { title: t('cutting.policyOuterCwInnerCcw'), value: 'outer-cw-inner-ccw' },
  { title: t('cutting.policyAllCcw'), value: 'all-ccw' },
  { title: t('cutting.policyAllCw'), value: 'all-cw' },
  { title: t('cutting.policyPreserve'), value: 'preserve' },
]);

const errorCount = computed(() => cutting.preparedJob?.validation?.errors?.length ?? 0);
const warningCount = computed(() => cutting.preparedJob?.validation?.warnings?.length ?? 0);
const totalIssuesCount = computed(() => errorCount.value + warningCount.value);

const canRemoveDuplicatesFromEditor = computed(() => {
  const dups = cutting.preparedJob?.duplicates?.duplicateIds || [];
  if (dups.length === 0) return false;
  return dups.some((id) => editor.document.objects.some((o) => o.id === id));
});

const travelSegments = computed(() => {
  const job = cutting.preparedJob;
  if (!job) return [];
  const start = job.parameters?.startPoint || { x: 0, y: 0 };
  let cursor = { x: start.x, y: start.y };
  const segs = [];
  for (const p of job.cuttingPaths || []) {
    const pts = p.points || [];
    if (pts.length < 2) continue;
    segs.push({ x1: cursor.x, y1: cursor.y, x2: pts[0].x, y2: pts[0].y });
    cursor = p.closed ? pts[0] : pts[pts.length - 1];
  }
  return segs;
});

const directionArrows = computed(() => {
  const job = cutting.preparedJob;
  if (!job) return [];
  const arrows = [];
  for (const p of job.cuttingPaths || []) {
    const pts = p.points || [];
    if (pts.length < 2) continue;
    const a = pts[0];
    const b = pts[1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const arrowLen = Math.min(len * 0.5, 24 / Math.max(previewZoom.value, 0.1));
    arrows.push({
      x1: a.x,
      y1: a.y,
      x2: a.x + (dx / len) * arrowLen,
      y2: a.y + (dy / len) * arrowLen,
    });
  }
  return arrows;
});

function pointsToSvgD(points, closed) {
  if (!points || points.length < 2) return '';
  return `M ${points.map((pt) => `${pt.x} ${pt.y}`).join(' L ')}${closed ? ' Z' : ''}`;
}

function issueColorForObject(objectId) {
  const issues = cutting.preparedJob?.validation?.issues || [];
  const match = issues.find((i) => i.objectId === objectId);
  if (!match) return null;
  return match.severity === 'error' ? '#EF4444' : '#FBBF24';
}

function notify(text, color = 'success') {
  snackbar.value = { show: true, text, color };
}

function loadFromActiveEditor() {
  cutting.loadFromDocument({
    projectId: editor.projectId,
    projectName: editor.projectName,
    document: editor.document,
  });
  resetPreviewView();
}

async function openProjectPicker() {
  if (!window.nextCut?.projects) return;
  projectList.value = await window.nextCut.projects.list({ archived: false });
  projectDialog.value = true;
}

async function selectProject(id) {
  projectDialog.value = false;
  await cutting.loadFromProject(id);
  resetPreviewView();
}

function removeDuplicatesFromEditor() {
  const dups = cutting.preparedJob?.duplicates?.duplicateIds || [];
  if (dups.length === 0) return;
  const dupSet = new Set(dups);
  editor.selectedIds = editor.document.objects.filter((o) => dupSet.has(o.id)).map((o) => o.id);
  if (editor.selectedIds.length > 0) {
    editor.deleteSelected();
    loadFromActiveEditor();
    notify(t('cutting.duplicatesRemoved'));
  }
}

function openSaveDialog() {
  jobNameInput.value = `${cutting.sourceProjectName || 'Untitled'} — Cut Job`;
  saveDialog.value = true;
}

async function confirmSaveJob() {
  saveDialog.value = false;
  await cutting.saveCurrentJob(jobNameInput.value);
  notify(t('cutting.jobSaved'));
}

async function handleExportJson() {
  const res = await cutting.exportJobJson();
  if (res && !res.canceled) notify(t('cutting.exportedJson'));
}

async function handleExportSvg() {
  const res = await cutting.exportJobSvg();
  if (res && !res.canceled) notify(t('cutting.exportedSvg'));
}

async function sendToNesting() {
  if (!cutting.preparedJob) return;
  const { useNestingStore } = await import('../stores/nesting.js');
  const nestingStore = useNestingStore();
  nestingStore.addCuttingJob(cutting.preparedJob);
  router.push('/nesting');
}

async function openSourceProject(projectId) {
  if (!window.nextCut?.projects) return;
  const proj = await window.nextCut.projects.get(projectId);
  if (proj) {
    editor.loadProject(proj);
    router.push('/editor');
  }
}

function confirmDeleteJob(job) {
  jobToDelete.value = job;
  deleteDialog.value = true;
}

async function executeDeleteJob() {
  if (!jobToDelete.value) return;
  await cutting.deleteSavedJob(jobToDelete.value.id);
  deleteDialog.value = false;
  jobToDelete.value = null;
  notify(t('cutting.jobDeleted'));
}

function resetPreviewView() {
  const w = cutting.preparedJob?.dimensionsMm?.width || 1524;
  const h = cutting.preparedJob?.dimensionsMm?.height || 1000;
  const cw = Math.max(containerSize.value.width - 48, 200);
  const ch = Math.max(containerSize.value.height - 48, 200);
  const zoom = Math.min(4, Math.max(0.1, Math.min(cw / w, ch / h)));
  previewZoom.value = zoom;
  previewPan.value = {
    x: (containerSize.value.width - w * zoom) / 2,
    y: (containerSize.value.height - h * zoom) / 2,
  };
}

function zoomBy(factor) {
  previewZoom.value = Math.min(10, Math.max(0.05, previewZoom.value * factor));
}

function onWheel(e) {
  const factor = e.deltaY < 0 ? 1.12 : 0.89;
  zoomBy(factor);
}

function startPan(e) {
  panning = true;
  panStart = { x: e.clientX - previewPan.value.x, y: e.clientY - previewPan.value.y };
}

function onPan(e) {
  if (!panning) return;
  previewPan.value = { x: e.clientX - panStart.x, y: e.clientY - panStart.y };
}

function endPan() {
  panning = false;
}

let resizeObs = null;
onMounted(async () => {
  if (previewContainer.value) {
    resizeObs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        containerSize.value = {
          width: entry.contentRect.width || 800,
          height: entry.contentRect.height || 600,
        };
      }
    });
    resizeObs.observe(previewContainer.value);
  }
  await cutting.loadSavedJobs();
  if (!cutting.hasSource && editor.document.objects.length > 0) {
    loadFromActiveEditor();
  }
});

onBeforeUnmount(() => {
  if (resizeObs) resizeObs.disconnect();
});
</script>
