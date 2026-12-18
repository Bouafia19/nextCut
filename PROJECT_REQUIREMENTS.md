# PROJECT REQUIREMENTS — nextCut

**Product:** nextCut — Precision Automotive Film Cutting Software  
**Target Users:** Automotive PPF (Paint Protection Film) and Window Tint installation businesses.

---

## 1. Functional Scope

### 1.1 Dashboard
- Real-time overview backed by SQLite (never fabricated stats):
  - Recent projects & recent cutting jobs
  - Available vehicle templates count
  - Materials inventory overview (film rolls/sheets)
  - Device & licensing status
  - Quick actions (New Project, Import Pattern, Open Vector Editor, Send to Plotter)
  - Application activity log

### 1.2 Vehicle Pattern Database
- Hierarchical vehicle taxonomy: Manufacturer → Model → Generation → Production Years → Body Type → Windows / Body Panels.
- Categories: **Window Tint** and **PPF Body Protection**.
- Client-supplied patterns: import (SVG, DXF; investigate PDF), organize, search/filter, preview, version management, model assignment, mm-accurate calibration, and editing/correction.

### 1.3 Vector Design Editor
- Precision SVG workspace with millimeter units.
- Zoom/pan, selection & multi-selection, move/rotate/scale/resize.
- Bézier path editing & basic vector drawing.
- Layers, object grouping, alignment, grid, rulers, snapping, measurement tools.
- Undo/redo stack, duplicate, import/export, offset paths, basic boolean/geometry ops.
- Save/reopen projects in SQLite.

### 1.4 Cutting Preparation Engine
- Convert designs into validated cutting paths (`src/core/cutting/`).
- Remove duplicate paths, detect open paths & invalid geometry (never send invalid geometry to a real plotter).
- Blade offset compensation (miter/bevel/round joins, inner/outer contour handling, inversion/self-intersection detection; not physically calibrated until tested on hardware), cutting direction & heuristic inside-first nearest-neighbor path optimization.
- Configurable machine-independent cutting parameters, cut preview, travel/cut length & time estimation, JSON/SVG cutting job export, and SQLite job persistence (`prepared_cutting_jobs`).

### 1.5 Material Optimization / Nesting
- Arrange multiple prepared cutting parts on a configurable film roll/sheet (`src/core/nesting/`): width, continuous/fixed length, edge margins, part spacing, rotation policies (`0°`, `0°/180°`, `0°/90°/180°/270°`, custom).
- Broad-phase AABB + exact narrow-phase polygon collision & spacing checks (concave polygons, holes, rotated parts), interactive locked/unlocked manual editing, waste breakdown, JSON/SVG export, SQLite persistence (`nesting_jobs`), and explicit transactional inventory consumption.
- Uses documented heuristic algorithms (`bottom-left-fill`, `best-fit-decreasing`, `skyline`, `auto-best`); never claims global optimality.

### 1.6 Plotter Integration
- Connection layers: USB, Serial/COM, Network (where supported), plus a **Simulated Plotter** clearly labeled as simulation.
- Protocols: HPGL / HPGL-2, DMPL (where supported), documented manufacturer extensions.
- Plotter discovery, profiles, calibration, safe test moves, cut preview, send/pause/resume/cancel, job status, error handling, cutting history.

### 1.7 Localization & UI/UX
- English, French, Arabic (with RTL layout support).
- Dark and Light themes using deep navy (`#030712`), primary blue (`#00366F`), cyan (`#38BDF8`), green (`#34D399`).
- Clean, precision desktop UX; no stock photos or generic admin-dashboard bloat.

---

## 2. Non-Functional & Technical Requirements

- **Language:** 100% JavaScript (ES2022+, ES Modules `.js`/`.mjs`/`.vue`) with JSDoc; **no TypeScript** in nextCut source.
- **Stack:** Electron, Vue 3, Vuetify 4, Vite, SQLite (`better-sqlite3`), ESLint.
- **Security:** `contextIsolation: true`, `nodeIntegration: false`, minimal `contextBridge` preload, runtime IPC validation, parameterized SQLite queries.
- **Licensing:** Offline-capable after activation; Ed25519 signed tokens (public key embedded, private key strictly excluded in a separate developer utility); device-bound; 30-day default; customer data preserved on expiration.
