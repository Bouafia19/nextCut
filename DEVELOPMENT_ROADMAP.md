# DEVELOPMENT ROADMAP — nextCut

## MVP vs. Advanced Features

**MVP (Phases 1–5 + Core 6/8):**
- Secure Electron + Vue 3 + Vuetify 4 + SQLite foundation
- Dashboard with real DB data, Settings, EN/FR/AR (RTL) localization
- Vehicle Pattern Database (SVG/DXF import, calibration, versioning)
- Core SVG Vector Editor (pan/zoom, select, transform, layers, mm grid/rulers, undo/redo)
- Basic Cutting Prep (path validation, duplicate removal, HPGL export + Simulated Plotter)
- Ed25519 Offline Licensing & Private Token Generator

**Advanced (Phases 6–9):**
- Full Bézier path node editing & boolean geometry operations
- Automated multi-part Roll Nesting optimizer
- Hardware Serial/USB/Network Plotter drivers & calibration
- Packaging, installer (`.exe` / `.AppImage`), and hardware-verified test suite

---

## Phased Plan

| Phase | Scope | Dependencies | Complexity | Acceptance Criteria |
|---|---|---|---|---|
| **1. Audit & Architecture** | Inspect repo, audit, docs, roadmap | None | Low | All 10 docs created; risks documented *(Done)* |
| **2. Project Foundation** | Electron, Vue 3, Vuetify 4, Vite, SQLite, IPC, ESLint, App Shell | Phase 1 | Medium | `npm run build`, `npm run lint`, `npm test` pass; Electron window launches securely *(Done)* |
| **3. Main App Interface** | Dashboard, Navigation, Settings, Projects CRUD, Materials CRUD, EN/FR/AR i18n | Phase 2 | Medium | Real SQLite data on Dashboard; Projects/Materials/Settings persisted; RTL switches cleanly *(Done)* |
| **4. Vehicle Pattern DB** | Manufacturers/Models/Generations/Components, SVG & ASCII DXF import, versioning, 2-point mm calibration | Phase 2–3 | Medium | Import & sanitize SVG/DXF, preserve versions, calibrate mm scale *(Done)* |
| **5. Vector Editor** | Modular SVG canvas, zoom/pan, transform, drawing, node edit, layers, mm rulers, undo/redo, pattern-to-project | Phase 3–4 | High | Create/edit/save/reopen vector projects in SQLite; export/import SVG *(Done)* |
| **6. Cutting Preparation Engine** | Validation, normalization, duplicate cleanup, blade offset, direction, heuristic ordering, job persistence | Phase 4–5 | High | Invalid paths blocked; offset & metrics accurate; JSON/SVG export & SQLite jobs work *(Done)* |
| **7. Material Nesting** | Roll/sheet placement, part spacing, rotation, waste metrics, transactional inventory consumption | Phase 6 | High | Multi-part placement within roll bounds; accurate material usage & collision checks *(Done)* |
| **8. Plotter Integration** | Plotter abstraction, HPGL/DMPL, Serial/TCP, Simulated driver | Phase 6–7 | High | Simulated cut works; hardware drivers tested on real devices |
| **9. Licensing System** | Ed25519 verification, device binding, clock guard, Token Generator | Phase 2 | Medium | Forged/expired/wrong-device tokens rejected; offline activation works |
| **10. Testing & Packaging** | Unit/integration/security tests, electron-builder EXE/installer | All | Medium | Clean installer build; all test suites pass |
