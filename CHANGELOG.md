# CHANGELOG — nextCut

All notable changes to this project are documented in this file.

## [0.7.0] - 2026-12-16 (Phase 10 Complete - Production Packaging)

### Added
- **Phase 10 Production Packaging Configuration:**
  - Windows NSIS installer configuration with `electron-builder.js` production hardening
  - `build/scripts/after-pack.js` - removes dev tools, source maps, test files from packaged app
  - `build/scripts/after-publish.js` - generates SHA256 checksums for release artifacts
  - `build/icon.ico` - valid 32x32 Windows ICO file with embedded PNG icon
  - Production-optimized build with maximum compression and asar packing
  - Native module unpacking for `better-sqlite3` and `node-pre-gyp` binaries

- **GitHub Actions CI/CD Workflow:** `.github/workflows/build.yml`
  - Cross-platform builds: Ubuntu, macOS, Windows
  - Automated testing before packaging
  - Artifact upload for verification
  - Release automation on git tags

### Build Infrastructure
- ESLint warnings resolved: removed unused imports and variables
- All 63 tests passing across 8 test files
- Lint clean with 0 errors, 0 warnings

### Prerequisites for Release Builds
- Windows: Code signing certificate required (for SmartScreen compatibility)
- Linux cross-compilation: Wine + NSIS required OR use GitHub Actions Windows runners
- Native Windows: Direct build supported with `npm run package:win`

## [0.6.0] - 2026-12-14 (Phase 7 Complete)
### Added
- **Phase 7 Material Nesting Engine (`src/core/nesting/`):** 11 pure JS millimeter modules (`polygon-geometry.js`, `material-settings.js`, `part-normalization.js`, `collision-detection.js`, `placement-generator.js`, `nesting-algorithms.js`, `nesting-optimizer.js`, `material-calculations.js`, `nesting-validation.js`, `nesting-document.js`, `nesting-export.js`).
- **SQLite & IPC:** Migration `005_phase7_nesting_jobs` (`nesting_jobs`), `repos.nestingJobs` CRUD/duplicate/rename/delete + transactional `consumeMaterial`, runtime-validated `nesting-job:*` IPC channels, and JSON/SVG export.
- **Nesting Workspace UI:** [NestingView.vue](file:///home/next/next%20projects/nextCut/src/views/NestingView.vue) and [nesting.js](file:///home/next/next%20projects/nextCut/src/stores/nesting.js) integrated with [CuttingPrepView.vue](file:///home/next/next%20projects/nextCut/src/views/CuttingPrepView.vue), supporting multi-job part loading, rigid hole-preserving placement, manual drag/rotate/lock/unlock with undo/redo, waste breakdown, and confirmed inventory deduction.
- **Tests:** Added [nesting-engine.test.js](file:///home/next/next%20projects/nextCut/tests/nesting-engine.test.js) and expanded [db.test.js](file:///home/next/next%20projects/nextCut/tests/db.test.js) and [ipc.test.js](file:///home/next/next%20projects/nextCut/tests/ipc.test.js).

## [0.5.0] - 2026-12-14 (Phase 6 Complete)
### Added
- **Phase 6 Cutting Preparation Engine (`src/core/cutting/`):** Pure JS millimeter geometry pipeline (`geometry-operations.js`, `path-normalization.js`, `validation.js`, `duplicate-detection.js`, `offset-engine.js`, `path-direction.js`, `path-optimization.js`, `cutting-calculations.js`, `toolpath-generator.js`, `job-document.js`).
- **SQLite & IPC:** Migration `004_phase6_cutting_jobs` (`prepared_cutting_jobs`), parameterized repository (`repos.preparedJobs`), runtime-validated IPC channels (`cutting-job:*`), and JSON/SVG export dialogs.
- **Cutting Preparation Workspace:** [CuttingPrepView.vue](file:///home/next/next%20projects/nextCut/src/views/CuttingPrepView.vue) and [cutting.js](file:///home/next/next%20projects/nextCut/src/stores/cutting.js) integrated with [EditorView.vue](file:///home/next/next%20projects/nextCut/src/views/EditorView.vue), featuring multi-layer SVG preview, validation report, duplicate cleanup with undoable editor deletion, miter/bevel/round blade offset compensation, direction policies & per-path reversal, inside-first nearest-neighbor path ordering, and saved job history.
- **Tests:** Comprehensive unit & integration tests in [cutting-engine.test.js](file:///home/next/next%20projects/nextCut/tests/cutting-engine.test.js), [db.test.js](file:///home/next/next%20projects/nextCut/tests/db.test.js), and [ipc.test.js](file:///home/next/next%20projects/nextCut/tests/ipc.test.js).

## [0.4.0] - 2026-12-13 (Phase 4.1 & Phase 5 Complete)
### Added
- **Phase 4.1:** Taxonomy Edit & Delete with dependency checks in [PatternsView.vue](file:///home/next/next%20projects/nextCut/src/views/PatternsView.vue) and [pattern-repository.js](file:///home/next/next%20projects/nextCut/electron/main/db/pattern-repository.js).
- **Phase 4.1:** Safe pattern file deletion moving managed files to `.trash` with symlink/path-traversal guards, plus complete application `.ncbak` backup & validated restore ([backup-service.js](file:///home/next/next%20projects/nextCut/electron/main/services/backup-service.js)).
- **Phase 5:** Modular Vector Engine ([src/core/vector/units.js](file:///home/next/next%20projects/nextCut/src/core/vector/units.js), [geometry.js](file:///home/next/next%20projects/nextCut/src/core/vector/geometry.js), [document.js](file:///home/next/next%20projects/nextCut/src/core/vector/document.js), [history.js](file:///home/next/next%20projects/nextCut/src/core/vector/history.js)) and [editor.js](file:///home/next/next%20projects/nextCut/src/stores/editor.js).
- **Phase 5:** Vector Design Editor workspace ([EditorView.vue](file:///home/next/next%20projects/nextCut/src/views/EditorView.vue), [EditorCanvas.vue](file:///home/next/next%20projects/nextCut/src/components/editor/EditorCanvas.vue), [EditorToolbarTop.vue](file:///home/next/next%20projects/nextCut/src/components/editor/EditorToolbarTop.vue), [EditorToolbarLeft.vue](file:///home/next/next%20projects/nextCut/src/components/editor/EditorToolbarLeft.vue), [EditorSidebarRight.vue](file:///home/next/next%20projects/nextCut/src/components/editor/EditorSidebarRight.vue)) with mm grid/rulers, pan/zoom, select/move/resize, drawing tools, node editing, layers, grouping, align/distribute, undo/redo, SVG import/export, autosave, and Pattern-to-Project copying.
- Comprehensive vector editor test suite ([tests/vector-editor.test.js](file:///home/next/next%20projects/nextCut/tests/vector-editor.test.js)).

## [0.3.0] - 2026-12-13 (Phase 4 Complete)
### Added
- SQLite migration `003_phase4_vehicle_patterns` with `manufacturers`, `vehicle_models`, `vehicle_generations`, `vehicle_components` (18 seeded PPF/Tint components), `pattern_calibrations`, and extended `patterns` / `pattern_versions`.
- Pattern service ([electron/main/services/pattern-service.js](file:///home/next/next%20projects/nextCut/electron/main/services/pattern-service.js)): SVG sanitization, ASCII DXF entity parser (`LINE`, `LWPOLYLINE`, `POLYLINE`, `CIRCLE`, `ARC`), UUID-based managed file storage (`userData/patterns/`), SHA-256 checksum deduplication, and 2-point millimeter calibration math.
- Vehicle Pattern Browser ([src/views/PatternsView.vue](file:///home/next/next%20projects/nextCut/src/views/PatternsView.vue)) and Calibration Dialog ([src/components/PatternCalibrationDialog.vue](file:///home/next/next%20projects/nextCut/src/components/PatternCalibrationDialog.vue)) with full EN/FR/AR localization.
- Comprehensive pattern & taxonomy test suite ([tests/patterns.test.js](file:///home/next/next%20projects/nextCut/tests/patterns.test.js)).

## [0.2.0] - 2026-12-13 (Phase 3 Complete)
### Added
- SQLite migration `002_phase3_projects_materials` adding project metadata/archiving, material supplier/unit/quantity/notes, and `activity_log`.
- Full Projects Management view (`ProjectsView.vue`): create, open, rename/edit, archive, restore, delete with confirmation, search, status filter, and sorting.
- Full Materials Inventory view (`MaterialsView.vue`): PPF, Window Tint, and Other categories with dimension/quantity validation and stock status.
- Full Application Settings view (`SettingsView.vue`): General, Appearance, Localization (EN/FR/AR with RTL), Data Management (SQLite backup/restore/export), and App Info.
- Dashboard integration with real SQLite counts (active/archived projects, materials, jobs) and recent activity log.
- Expanded unit/integration tests (`tests/db.test.js`, `tests/ipc.test.js`) and verified Electron 45.7.0 startup with `better-sqlite3`.

## [0.1.0] - 2026-12-13
### Added
- Initial project audit (`PROJECT_AUDIT.md`) and full architecture/planning documentation suite.
- Project foundation scaffolding (Electron, Vue 3, Vuetify 4, Vite, SQLite, ESLint, Vitest).
