# TODO — nextCut

## Phase 1: Audit & Architecture
- [x] Inspect working directory, Git status, and host toolchain
- [x] Create `PROJECT_AUDIT.md` and core planning documents

## Phase 2: Project Foundation (Completed Baseline)
- [x] Initialize `package.json` (ESM, JavaScript-only) and Git repository
- [x] Install Electron, Vue 3, Vuetify 4, Vite, `better-sqlite3`, `pinia`, `vue-router`, `vue-i18n`, `eslint`, `vitest`
- [x] Configure ESLint (`eslint.config.js`) and Vite (`vite.config.mjs`)
- [x] Implement SQLite database manager and initial schema migration (`electron/main/db/`)
- [x] Implement secure Electron main + preload (`contextIsolation: true`, `nodeIntegration: false`) + validated IPC
- [x] Build Vuetify 4 application shell (Dark/Light theme, EN/FR/AR with RTL, navigation rail, Dashboard view)
- [x] Verify lint, unit tests, and production renderer build

## Phase 3: Main Application Interface (Completed)
- [x] SQLite migration `002_phase3_projects_materials` and parameterized repositories
- [x] Full Projects Management (CRUD, open, archive/restore, search, filter, sort)
- [x] Full Materials Inventory (CRUD, category filter, dimension/quantity validation)
- [x] Application Settings (General, Appearance, Localization EN/FR/AR + RTL, DB Backup/Restore, App Info)
- [x] Dashboard integration with real SQLite statistics & activity log
- [x] Comprehensive DB/IPC tests, ESLint, Vite build, and Electron runtime verification

## Phase 4: Vehicle Pattern Database (Completed)
- [x] SQLite migration `003_phase4_vehicle_patterns` (manufacturers, models, generations, components, patterns, versions, calibrations)
- [x] SVG sanitization, ASCII DXF parser, managed pattern storage (`userData/patterns/`), and SHA-256 checksums
- [x] Vehicle Pattern Browser UI (Manufacturer → Model → Generation → Component → Pattern)
- [x] Pattern version history, activation, and 2-point millimeter calibration UI
- [x] Comprehensive pattern/taxonomy tests, lint, build, and Electron runtime verification

## Phase 5: Vector Design Editor (Completed)
- [x] Modular vector engine (`units.js`, `geometry.js`, `document.js`, `history.js`)
- [x] 5-zone Vector Editor UI (top/left toolbars, LTR mm SVG canvas with grid/rulers, right properties/layers sidebar, status bar)
- [x] Selection, move/resize, drawing tools, node editing, align/distribute, group/ungroup, undo/redo
- [x] Project `document_json` persistence, autosave, unsaved-change guard, SVG import/export, Pattern-to-Project copy
- [x] Phase 4.1 taxonomy edit/delete, `.trash` safe deletion, `.ncbak` full app backup/restore

## Phase 6: Cutting Preparation Engine (Completed)
- [x] Pure JS millimeter cutting engine under `src/core/cutting/` (no external geometry dependencies)
- [x] Geometry validation (empty, invalid SVG, open contours, duplicate paths/segments, zero/short segments, self-intersections, negative dimensions, out-of-bounds, invalid coords, unsupported types)
- [x] Path normalization (rect, circle, ellipse, line, polyline, polygon, Bézier paths, SVG `d`, unit conversion, rotation/scale)
- [x] Duplicate detection & undoable cleanup, blade offset compensation (miter/bevel/round + inversion/self-intersection guards), direction policies, heuristic inside-first nearest-neighbor optimization
- [x] SQLite migration `004_phase6_cutting_jobs`, validated IPC, JSON/SVG export, and `CuttingPrepView.vue` workspace

## Phase 7: Material Nesting Engine (Completed)
- [x] Modular nesting engine under `src/core/nesting/` (polygon geometry, rigid part/hole grouping, AABB + exact collision/spacing, BLF/BFD/Skyline/Auto-Best heuristics)
- [x] Roll/sheet configuration, rotation policies, utilization & waste breakdown, structured validation, JSON/SVG export without re-applying blade offset
- [x] SQLite migration `005_phase7_nesting_jobs`, validated IPC, transactional inventory consumption, and `NestingView.vue` workspace

## Phase 8: Professional Plotter Integration (Completed)
- [x] Driver Contract (`AbstractPlotterDriver`) and Registry
- [x] Device Drivers (Simulated, Serial, USB, Network) & Protocol Encoders (HPGL/HPGL-2/DMPL)
- [x] PlotterView UI (3-column, SVG preview, simulation playback, history/calibration drawers)
- [x] Job Transmission Guard & SQLite execution history persistence
- [x] Settings integration & translations

## Phase 9: Upcoming
- [ ] Ed25519 Licensing & Private Token Generator
