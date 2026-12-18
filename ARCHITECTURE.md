# ARCHITECTURE — nextCut

## 1. High-Level Process Architecture

nextCut follows Electron's multi-process security model with strict separation of concerns:

```
┌─────────────────────────────────────────────────────────────┐
│                    Renderer Process (Vue 3)                  │
│  Vuetify 4 UI · Pinia Stores · Vue Router · i18n (EN/FR/AR) │
│  SVG Vector Editor · Cut Preview · Nesting Preview          │
└──────────────────────────┬──────────────────────────────────┘
                           │ window.nextCut (contextBridge)
┌──────────────────────────▼──────────────────────────────────┐
│                     Preload Script (ESM/CJS)                │
│  Explicitly whitelisted IPC channels · Input validation     │
└──────────────────────────┬──────────────────────────────────┘
                           │ ipcMain.handle (validated)
┌──────────────────────────▼──────────────────────────────────┐
│                     Main Process (Node.js)                  │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────────┐ │
│  │ SQLite Layer │ │ File Service │ │ Licensing Verifier   │ │
│  │ (Migrations) │ │ (SVG/DXF/Bak)│ │ (Ed25519 Public Key) │ │
│  └──────────────┘ └──────────────┘ └──────────────────────┘ │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────────────┐ │
│  │ Cutting Eng. │ │ Nesting Eng. │ │ Plotter Abstraction  │ │
│  └──────────────┘ └──────────────┘ └──────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Directory Structure

```
nextCut/
├── electron/
│   ├── main/
│   │   ├── index.js              # Electron app lifecycle & BrowserWindow
│   │   ├── ipc/                  # Validated IPC handler registrations
│   │   ├── db/                   # SQLite connection, migrations, repositories
│   │   ├── licensing/            # Ed25519 verification & device binding
│   │   ├── plotter/              # Plotter manager, transports, HPGL/DMPL
│   │   └── services/             # File import/export, pattern sanitizer/DXF parser, backup/recovery
│   └── preload/
│       └── index.mjs             # contextBridge API (window.nextCut)
├── src/                          # Vue 3 Renderer
│   ├── main.js                   # App bootstrap (Vuetify 4, Pinia, Router, i18n)
│   ├── App.vue                   # Root layout shell
│   ├── plugins/                  # vuetify.js, i18n.js, router.js
│   ├── locales/                  # en.json, fr.json, ar.json
│   ├── stores/                   # Pinia stores (app, editor, cutting, nesting)
│   ├── views/                    # Dashboard, Projects, Materials, Patterns, Editor, CuttingPrep, Nesting, Settings
│   ├── components/               # Reusable UI & editor components (editor/*, PatternCalibrationDialog)
│   └── core/                     # Pure JS engines:
│       ├── vector/               # units, geometry, document, history
│       ├── cutting/              # validation, normalization, geometry-ops, duplicate-detection,
│       │                         # offset-engine, path-direction, path-optimization,
│       │                         # toolpath-generator, cutting-calculations, job-document
│       └── nesting/              # polygon-geometry, material-settings, part-normalization,
│                                 # collision-detection, placement-generator, nesting-algorithms,
│                                 # nesting-optimizer, material-calculations, nesting-validation,
│                                 # nesting-document, nesting-export
├── shared/
│   └── ipc-channels.js           # Shared IPC channel constants & validators
├── tests/                        # Vitest unit & integration tests
├── tools/                        # Developer-only utilities (excluded from build)
└── docs (*.md)                   # Project documentation
```

---

## 3. Security & IPC Contract Rules

1. `BrowserWindow` enforces `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` (where compatible with preload).
2. Renderer never accesses `fs`, `path`, `child_process`, or `better-sqlite3` directly.
3. Every `ipcMain.handle` validates payload types/ranges at runtime before touching DB, filesystem, or hardware.
4. All SQLite queries use prepared statements with bound parameters.
5. Private Ed25519 signing keys never enter `nextCut` source or distribution bundles.
