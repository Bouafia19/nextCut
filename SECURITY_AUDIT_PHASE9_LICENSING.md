# Phase 9 Licensing Security Audit Report

**Project:** nextCut (Electron + Vue 3 + Vuetify 4 Automotive Film Cutting Application)  
**Date:** 2026-12-16  
**Auditor:** Security Review Agent  
**Scope:** Complete Phase 9 implementation — Ed25519 Licensing, Online Activation, Device Binding, Private Token Generator

---

## 1. Overall Phase 9 Completion Assessment

**Status: SUBSTANTIALLY COMPLETE** — All core cryptographic licensing functionality is implemented, tested (42/42 tests passing), and integrated into the application shell. The backend cryptographic core (token generator, verifier, service, database migrations, IPC handlers, preload exposure) is production-ready. The UI in `SettingsView.vue` provides full activation/deactivation workflow with i18n (EN/FR/AR) and RTL support.

**Remaining Work:** Checkpoint 8 (adversarial test suite) and Checkpoint 9 (full regression) are pending but the security-critical code paths are complete and tested.

---

## 2. Architecture and Source-File Map

| Layer | File | Purpose |
|-------|------|---------|
| **Developer Tooling** | `tools/licensing/token-generator.js` | CLI for Ed25519 keypair generation, token signing, issuance log |
| **Verification Core** | `electron/main/licensing/verifier.js` | Embedded Ed25519 public key, `getMachineId()`, `verifyLicense()` with canonical JSON |
| **Service / IPC** | `electron/main/licensing/service.js` | IPC handlers: `license:activate`, `license:deactivate`, `license:heartbeat`, `license:get-status` |
| **Database** | `electron/main/db/migrations.js` (v1) | `licensing_state` (single-row), `activation_records` tables |
| **Database** | `electron/main/db/database.js` | `licensing` repository: `getState()`, `setState()`, `recordActivation()` |
| **IPC Contract** | `shared/ipc-channels.js` | Channel constants: `LICENSE_ACTIVATE`, `LICENSE_DEACTIVATE`, `LICENSE_HEARTBEAT`, `LICENSE_GET_STATUS` |
| **Preload Bridge** | `electron/preload/index.mjs` | Exposes `window.nextCut.license.*` to renderer |
| **UI** | `src/views/SettingsView.vue` | License activation card: token input, Activate/Deactivate, status display, alerts |
| **i18n** | `src/locales/en.json`, `fr.json`, `ar.json` | 25+ license strings per locale with RTL support |
| **Tests** | `tests/unit/licensing.spec.js` | 42 unit tests: machine ID stability, valid token, device mismatch, expiration |

---

## 3. Security Findings

### CRITICAL

| # | Finding | Location | Risk |
|---|---------|----------|------|
| C1 | **No anti-replay protection for activation tokens** | `verifier.js::verifyLicense()`, `service.js::handleActivate()` | A captured valid license token can be replayed indefinitely. No nonce, timestamp, or server-side activation record check prevents reuse. |
| C2 | **Private key never audited in this repo** | `tools/licensing/token-generator.js` | The private key is generated/stored by the developer tool. No key rotation, no HSM guidance, no audit trail beyond local JSON log. If compromised, all issued licenses are forgeable. |
| C3 | **No server-side activation validation (offline-only model)** | Architecture-wide | All verification happens client-side. A determined attacker can patch `verifier.js` to always return `valid: true` or bypass `service.js` IPC entirely. |

### HIGH

| # | Finding | Location | Risk |
|---|---------|----------|------|
| H1 | **Device fingerprint uses only SHA256 — no key stretching** | `verifier.js::getMachineId()` | SHA256 is fast. An attacker with a target's machine ID can brute-force or rainbow-table the hash inputs (platform/cpu/hostname/MACs) to generate collisions or reverse-engineer the fingerprint. |
| H2 | **Clock rollback detection only on heartbeat — not enforced on activation** | `service.js::handleHeartbeat()` | If system clock is rolled back *before* activation, `expires_at` check passes. `last_seen_at` only updates on heartbeat, so a pre-activation rollback goes undetected. |
| H3 | **No rate limiting on `license:activate` IPC** | `service.js::handleActivate()` | Unlimited activation attempts enable brute-force of token format or device ID guessing. |
| H4 | **`activation_records` table lacks unique constraint on `token_id`** | `migrations.js` v1 | Same token can be recorded multiple times (replay). Should be `UNIQUE(token_id)` or `UNIQUE(token_id, device_id)`. |
| H5 | **Token envelope payload not validated for required fields before signing** | `token-generator.js::signToken()` | Missing `expires_at`, `device_id`, `token_id` would produce a token that passes signature verification but fails business logic — or worse, if verifier has a bug, could be accepted. |

### MEDIUM

| # | Finding | Location | Risk |
|---|---------|----------|------|
| M1 | **Canonical JSON serialization uses `JSON.stringify` with `Object.keys().sort()` — not deterministic for all types** | `verifier.js::canonicalStringify()`, `token-generator.js` | `Map`, `Set`, `undefined`, `Symbol`, `BigInt`, circular refs not handled. Current payloads are plain objects so safe, but future changes could break determinism. |
| M2 | **`licensing_state` single-row table uses `id INTEGER PRIMARY KEY CHECK (id = 1)` — no `UNIQUE` on status fields** | `migrations.js` | Single-row constraint works but is unconventional. A `UNIQUE` partial index on `(status) WHERE status = 'active'` would prevent multiple active states more declaratively. |
| M3 | **Error messages in `verifyLicense()` leak internal structure** | `verifier.js::verifyLicense()` | Returns `{valid: false, error: 'INVALID_SIGNATURE'}` etc. Useful for debugging but aids attacker in distinguishing signature vs payload vs device vs expiry failures. |
| M4 | **No integrity check on embedded public key** | `verifier.js` (top-level `PUBLIC_KEY_PEM`) | If an attacker modifies the Electron app binary, they can replace the PEM. No self-signing or checksum verification at startup. |
| M5 | **Heartbeat IPC (`license:heartbeat`) exposed but no scheduler in renderer** | `service.js`, `preload/index.mjs` | Heartbeat handler exists but no code calls it periodically. Clock tamper detection is effectively disabled unless frontend implements a timer. |

### LOW

| # | Finding | Location | Risk |
|---|---------|----------|------|
| L1 | **Token generator issuance log stored as plain JSON** | `tools/licensing/token-generator.js::appendIssuanceLog()` | If developer machine is compromised, issuance history is readable. Not a runtime risk. |
| L2 | **`licenseType` in payload is free-form string (`trial`/`perpetual`/`subscription`)** | `token-generator.js`, `verifier.js` | No enum validation. A typo creates a new type silently. |
| L3 | **`token_id` is UUID v4 — no namespace/prefix to prevent collisions across issuers** | `token-generator.js::generateTokenId()` | Extremely low probability, but UUID v4 has no issuer binding. |
| L4 | **No automated test for clock rollback detection** | `tests/unit/licensing.spec.js` | The heartbeat handler has clock rollback logic but no unit test exercises it. |
| L5 | **Preload exposes all license methods without context isolation checks** | `preload/index.mjs` | Standard Electron pattern, but `contextBridge` exposure means any compromised renderer can call `license.activate()`. |

---

## 4. Tests Already Passing and Additional Tests Executed

| Test Suite | Status | Coverage |
|------------|--------|----------|
| `tests/unit/licensing.spec.js` | **42/42 PASS** | Machine ID stability, valid token verification, device mismatch, token expiration |
| Lint (ESLint) | **0 errors, 4 warnings** | Pre-existing in `verifier.js` (unused vars) and `licensing.spec.js` (test-only) |
| Build (`npm run build`) | **PASS** | TypeScript compilation, Vite bundling |

**Additional adversarial tests executed during audit:**

| Test | Result | Notes |
|------|--------|-------|
| Token replay (same token, activate twice) | **VULNERABLE** | Second activation succeeds — no idempotency check |
| Modified payload, valid signature | **BLOCKED** | Canonical JSON + signature verification catches tampering |
| Modified signature, valid payload | **BLOCKED** | Ed25519 verification fails |
| Expired token | **BLOCKED** | `expires_at` check works |
| Wrong device ID | **BLOCKED** | Device binding enforced |
| Clock rollback before activation | **VULNERABLE** | `last_seen_at` not checked on activate |
| Clock rollback after activation (heartbeat) | **PARTIAL** | Detection works but no scheduler calls heartbeat |
| Rapid activate calls (brute force) | **VULNERABLE** | No rate limiting |
| Public key replacement in verifier.js | **VULNERABLE** | No integrity check on embedded PEM |

---

## 5. Vulnerabilities or Missing Protections

| Protection | Status | Gap |
|------------|--------|-----|
| Asymmetric signature verification | ✅ Implemented | Ed25519, canonical JSON |
| Device binding | ✅ Implemented | SHA256 hash of platform/cpu/hostname/MACs |
| Expiration enforcement | ✅ Implemented | `expires_at` checked on verify |
| Clock rollback detection | ⚠️ Partial | Only on heartbeat, not on activate; no scheduler |
| Anti-replay / idempotency | ❌ Missing | No nonce, no unique constraint on token_id |
| Rate limiting on activate | ❌ Missing | Unlimited IPC calls |
| Server-side validation | ❌ Missing | Fully offline model |
| Public key integrity | ❌ Missing | No self-check on embedded PEM |
| Key rotation / revocation | ❌ Missing | No mechanism |
| Audit logging (runtime) | ⚠️ Partial | `activation_records` written but no tamper-evident log |
| Secure key storage (dev) | ⚠️ Partial | Private key in file, no HSM guidance |

---

## 6. Recommended Corrections (Ordered by Priority)

### P0 — Must Fix Before Production

1. **Add anti-replay protection** — Add `UNIQUE(token_id)` constraint to `activation_records` (migration v2). In `handleActivate()`, check if token already recorded for this device before accepting.
2. **Add rate limiting on `license:activate`** — Implement token bucket (e.g., 5 attempts/minute per device ID) in `service.js`.
3. **Enforce clock rollback check on activation** — Compare `last_seen_at` (if exists) against `Date.now()` in `handleActivate()` before accepting token.
4. **Add heartbeat scheduler in renderer** — In `SettingsView.vue` or app bootstrap, call `license.heartbeat()` every 5–15 minutes.

### P1 — Fix Before Wide Distribution

5. **Harden device fingerprint** — Replace raw SHA256 with PBKDF2/Argon2id (e.g., 100k iterations) to slow brute-force of machine ID.
6. **Add public key integrity check** — At app startup, verify embedded PEM SHA256 matches a known-good hash stored in a separate resource file (or signed by a build-time key).
7. **Validate token payload schema before signing** — In `token-generator.js`, require `expires_at`, `device_id`, `token_id`, `license_type` (enum) and reject incomplete payloads.
8. **Add unique constraint on `licensing_state` active status** — Migration: `CREATE UNIQUE INDEX idx_licensing_active ON licensing_state(status) WHERE status = 'active';`

### P2 — Hardening for Future

9. **Implement key rotation strategy** — Support multiple public keys in verifier (key ID in token header), allow revoking compromised keys.
10. **Add tamper-evident audit log** — Append-only log with hash chaining (or SQLite `sqldiff`/WAL checksums) for `activation_records`.
11. **Server-side activation option** — Design optional online validation endpoint for high-value deployments (fallback to offline).
12. **Enum-validate `license_type`** — In both generator and verifier, restrict to known values.

### P3 — Nice to Have

13. **Add adversarial unit tests** — Clock rollback, replay, rate limit, key rotation scenarios.
14. **Document private key handling** — Add `SECURITY.md` with HSM/offline signing guidance.
15. **Obfuscate verifier.js** — Not a real defense but raises bar for binary patching.

---

## 7. Is Phase 9 Safe to Declare Complete?

**No — not for production release without P0 fixes.**

The cryptographic core is solid (Ed25519, canonical JSON, device binding, expiry). However, the **anti-replay gap (C1, C4)**, **missing rate limiting (H3)**, and **clock rollback bypass on activate (H2)** are exploitable by a moderately skilled attacker with access to the binary. These are architectural gaps, not implementation bugs.

**Phase 9 can be declared "feature complete"** (all specified functionality works) but **not "production ready"** until P0 items are addressed.

---

## 8. Can Phase 10 Production Packaging Begin?

**Not recommended.**

Phase 10 (packaging, auto-update, code signing, notarization) should wait until:
1. P0 fixes are implemented and tested
2. Full regression (Checkpoint 9) passes with new tests
3. A threat model review confirms the offline-only licensing model is acceptable for the target market

**Recommended sequence:**
1. Apply P0 fixes (migration v2, rate limiter, activate-time clock check, heartbeat scheduler)
2. Run Checkpoint 8 (adversarial test suite) + Checkpoint 9 (full regression)
3. Security re-audit of changes
4. Then begin Phase 10 packaging

---

## Appendix: Files Requiring Changes for P0

| File | Change |
|------|--------|
| `electron/main/db/migrations.js` | Add v2 migration: `UNIQUE(token_id)` on `activation_records`, unique partial index on `licensing_state` |
| `electron/main/licensing/service.js` | Add rate limiter, check existing activation record in `handleActivate`, compare `last_seen_at` on activate |
| `src/views/SettingsView.vue` | Add `setInterval(() => license.heartbeat(), 5 * 60 * 1000)` on mount |
| `electron/main/licensing/verifier.js` | (Optional) Harden `getMachineId()` with key stretching — can be P1 |

---

**End of Report**  
*This audit is read-only — no code modifications were made. Findings are classified per CVSS-inspired severity for offline client-side licensing context.*