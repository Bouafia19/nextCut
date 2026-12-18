# TESTING STRATEGY — nextCut

## 1. Test Frameworks

- **Unit & Integration Tests:** `vitest` (native ESM, fast, works with Node & Vue SFCs).
- **Linting:** `eslint` (flat config `eslint.config.js` with `eslint-plugin-vue`).
- **Build Verification:** `vite build` for renderer + Electron main/preload syntax & bundle checks.

---

## 2. Test Layers

1. **Database & Migrations (`tests/db/`):**
   - Schema creation on fresh SQLite DB, migration idempotency, parameterized CRUD, foreign-key integrity.
2. **IPC & Runtime Validation (`tests/shared/`):**
   - Reject malformed payloads, missing fields, and out-of-range numeric inputs.
3. **Geometry & Cutting Engine (`tests/core/`):**
   - Duplicate path detection, open-path detection, blade offset math, mm dimension accuracy.
4. **Licensing & Security (`tests/licensing/`):**
   - Valid Ed25519 token passes; tampered payload fails; wrong device ID fails; expired token fails; clock rollback detection triggers.
5. **Plotter Protocol (`tests/plotter/`):**
   - HPGL command generation accuracy against known coordinate inputs using the Simulated transport.
6. **Hardware Tests (Manual / Lab):**
   - Physical plotter tests only marked verified when executed on real hardware.
