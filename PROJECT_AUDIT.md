# PROJECT AUDIT — nextCut

**Audit Date:** 2026-12-13  
**Working Directory:** `/home/next/next projects/nextCut`  
**Status:** Greenfield / Empty Directory  

---

## 1. Current Folder Structure

The workspace directory `/home/next/next projects/nextCut` is currently empty (contains only `.` and `..`).  
No `.git` repository, `package.json`, lockfile, source code, or configuration files exist yet.

---

## 2. Existing Technology & Dependencies

- **Existing Codebase:** None.
- **Package Manager:** None initialized (defaulting to `npm` as specified in project requirements).
- **Available Host Environment:**
  - **OS:** Linux
  - **Node.js:** `v24.11.1`
  - **npm:** `11.6.2`
  - **Python:** `3.14.4` (available for native addon builds such as `node-gyp` if needed)
  - **Build Tools:** `git`, `gcc`, `g++`, `make` at `/usr/bin/*`

---

## 3. Reusable Implementation

- None (greenfield project). All modules, Electron main/preload/renderer layers, SQLite database layer, vector engine, cutting engine, plotter abstraction, and licensing module must be built from scratch.

---

## 4. Problems & Missing Components

1. **Missing Project Initialization:** No `package.json`, `.gitignore`, ESLint config, Vite config, or Electron builder config.
2. **Native Module ABI Compatibility:** `better-sqlite3` and `serialport` (for future plotter COM/USB serial communication) are native C++ Node addons that must be compiled against Electron's Node ABI (`@electron/rebuild` or prebuilt binaries).
3. **Vuetify 4 Compatibility:** Vuetify 4 is a major release; we must verify its exact npm version, Vite plugin (`vite-plugin-vuetify`), and Vue 3 compatibility during dependency installation.
4. **Vector & Geometry Complexity:** SVG path parsing, boolean operations, path offsetting (for blade kerf/offset and PPF wrap margins), and nesting require dedicated, well-tested geometry libraries or custom algorithms.
5. **Hardware Plotter Verification:** No physical plotter hardware is attached to this development environment. All plotter drivers must be separated into protocol encoders, transport layers, and a simulated transport for testing without claiming real hardware verification.
6. **Offline Licensing Security:** Offline software on a user-controlled OS cannot prevent all clock-tampering or binary patching; practical safeguards (Ed25519 signature verification, monotonic timestamp tracking, device fingerprint binding) must be implemented and their limitations documented honestly.

---

## 5. Recommended Architecture

A modular JavaScript (ES Modules) Electron + Vue 3 + Vuetify 4 architecture with strict process isolation:

- **Main Process (`electron/main/`):** App lifecycle, window management, SQLite database service, file I/O dialogs, licensing verification, plotter transport, and validated IPC handlers.
- **Preload (`electron/preload/`):** Minimal `contextBridge` API (`window.nextCut`) with `contextIsolation: true` and `nodeIntegration: false`.
- **Renderer (`src/`):** Vue 3 Composition API + Vuetify 4 UI, Pinia state management, Vue Router, Vue I18n (EN/FR/AR with RTL support), and modular feature views (Dashboard, Pattern Database, Vector Editor, Cutting Prep, Nesting, Plotter, Settings, Licensing).
- **Shared/Core Engines (`src/core/` or `shared/`):** Pure JavaScript modules for SVG/DXF parsing, geometry validation, blade offset, nesting, HPGL/DMPL encoding, and IPC schema validation.
- **Private Developer Utility (`tools/token-generator/` or separate repo):** Kept strictly outside the distributed desktop build; holds Ed25519 private key generation/signing logic for developer-only use.

---

## 6. Development Environment Requirements

- Node.js >= 20 LTS (host has `v24.11.1`)
- npm >= 10 (host has `11.6.2`)
- C++ build toolchain (`gcc`, `g++`, `make`, `python3`) for native SQLite/serialport compilation
- Git (should be initialized with `git init` and a proper `.gitignore` excluding `node_modules/`, `dist/`, `dist-electron/`, `.env`, and any private keys)

---

## 7. Existing Configuration to Preserve

- None exists yet. All new configuration files (`package.json`, `package-lock.json`, `eslint.config.js`, `vite.config.mjs`) will establish the baseline.
