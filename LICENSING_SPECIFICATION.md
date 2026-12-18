# LICENSING SPECIFICATION — nextCut

## 1. Business & Security Model

- **Default Term:** 30 days per token (configurable by developer in private generator).
- **Binding:** 1 token = 1 device.
- **Cryptography:** Asymmetric **Ed25519** signatures (Node `crypto` built-in).
  - **Public key:** Embedded in `nextCut` desktop app for offline verification.
  - **Private key:** Held exclusively by the developer in a separate private utility (`Private Developer Token Generator`), never shipped in the EXE or committed to the app repo.
- **Offline Operation:** Internet required only when activating a new token (or optional online check if configured); once activated, the app operates fully offline.
- **Data Preservation:** Expiration locks cutting/licensed production features while preserving access to user projects and backups.

---

## 2. Token Payload Format

Signed token string: `<base64url(payload_json)>.<base64url(ed25519_signature)>`

Payload fields:
- `tid`: Unique token ID (UUID v4)
- `ver`: Schema version (`1`)
- `did`: Bound Device ID hash (SHA-256 of hardware/OS machine identifiers)
- `iat`: Issued-at timestamp (ISO-8601 / Unix epoch)
- `exp`: Expiration timestamp
- `dur`: Duration in days (default `30`)
- `plan`: License tier/type identifier

---

## 3. Licensing States

- `not_activated`
- `activation_pending`
- `active`
- `expiring_soon` (e.g., <= 5 days remaining)
- `expired`
- `invalid_token`
- `device_mismatch`

---

## 4. Clock-Tampering & Offline Limitations

- **Safeguard:** Store a monotonic `last_seen_at` timestamp in SQLite and update it on app launch and periodic intervals. If `Date.now() < last_seen_at - tolerance`, flag clock rollback.
- **Honest Limitation:** Fully offline software on a user-controlled PC cannot prevent determined OS-level clock manipulation before first launch or binary reverse engineering. Practical cryptographic + monotonic safeguards deter casual bypass without breaking legitimate offline workflows.
