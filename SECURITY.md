# nextCut Security Documentation

## Overview

nextCut uses Ed25519 asymmetric cryptography for license verification. This document covers security architecture, key management, and incident response procedures.

## Cryptography

### License Verification
- **Algorithm**: Ed25519 (Edwards-curve Digital Signature Algorithm)
- **Signature Scheme**: EdDSA with SHA-512
- **Key Size**: 256-bit private key, 256-bit public key

### How It Works

1. **License Generation** (on license server):
   - Private key signs license token
   - Creates signature bound to device fingerprint
   - Token includes expiration and permissions

2. **License Verification** (in installed app):
   - Public key embedded in app (NOT the private key)
   - App verifies signature matches expected data
   - App checks device fingerprint matches tokenized device ID
   - Rate limiting prevents brute-force attacks

### Device Fingerprinting
```
Fingerprint = SHA256(platform + cpuModel + hostname + MAC addresses)
Truncated to 32 hex characters (16 bytes)
```

## Key Management

### Private Key Storage

**NEVER** store the private key in source code or distributed builds.

#### Safe Storage Locations
1. **Environment Variable** (development/testing):
   ```bash
   export NEXTCUT_LICENSE_PRIVATE_KEY="$(cat license.key)"
   ```

2. **Secret Management System**:
   - AWS Secrets Manager
   - HashiCorp Vault
   - Azure Key Vault
   - GCP Secret Manager

3. **Hardware Security Module (HSM)**:
   - AWS CloudHSM
   - Azure Dedicated HSM
   - On-premise PKCS#11 tokens

### Key Backup and Recovery

#### Primary Backup Strategy
1. **Encrypted Offline Storage**:
   - AES-256 encrypted USB drive
   - Stored in secure physical location
   - Access logged and audited

2. **Split Key Storage** (Shamir's Secret Sharing):
   - Split key into 5 shares
   - Require 3 shares to reconstruct
   - Distribute to different custodians

3. **Key Rotation Schedule**:
   - Primary key: 2-year rotation
   - Backup keys: stored and tested annually
   - Reissue licenses during rotation

#### Recovery Procedure

1. **Verify backup integrity**:
   ```bash
   openssl dgst -sha256 license.key.backup
   # Compare with recorded hash
   ```

2. **Decrypt backup**:
   ```bash
   openssl enc -d -aes-256-cbc -in license.key.backup.enc -out license.key -k <password>
   ```

3. **Test key validity**:
   ```bash
   openssl pkey -in license.key -check -pubout -out pubkey.pem
   ```

4. **Verify signature capability**:
   - Generate test license
   - Verify with embedded public key

### Key Rotation

#### When to Rotate
- Annual scheduled rotation (recommended)
- Upon suspected compromise
- Upon key custodian departure
- After 2 years of key age

#### Rotation Process

1. **Generate new key pair**:
   ```bash
   openssl genpkey -algorithm Ed25519 -out new-license.key
   openssl pkey -in new-license.key -pubout -out new-pubkey.pem
   ```

2. **Update verification code**:
   - Update embedded public key in `src/licensing/public-key.ts`
   - Rebuild and redistribute app

3. **Deploy new key to license server**:
   - Update license generation to use new private key
   - Configure dual-verification period (both keys accepted)

4. **Transition period** (2 weeks):
   - Accept licenses signed with either old or new key
   - Notify customers of update

5. **Revoke old key**:
   - Remove support after transition period
   - Update verification to new key only

## Security Controls in nextCut

### Rate Limiting
- **Configuration**: 5 license attempts per minute per device
- **Implementation**: Token bucket algorithm in memory
- **Recovery**: Automatic after 1 minute cooldown

```
Token bucket:
- Capacity: 5 tokens
- Refill rate: 1 token per 12 seconds
- On failed attempt: consume token
- On success: reset bucket
```

### Clock Rollback Detection
- **Protection**: 5-second tolerance window
- **Mechanism**: Compare system time with previous timestamp
- **Action**: Reject if rollback exceeds tolerance

```
if (currentTime < lastTime - 5 seconds):
    rejectLicense()
```

### Installation Limits
- **Default**: Unlimited devices per license
- **Configurable**: Via license metadata
- **Detection**: Device fingerprint comparison

### Network Security
- **Offline Capable**: No required online verification
- **Heartbeat**: Optional, for reporting (disabled by default)
- **Data Exfiltration**: None - app operates offline

## Known Limitations & Residual Risks

### Documented in SECURITY_AUDIT_PHASE9_REPORT.md

**Important**: Do NOT claim that a client-side offline licensing mechanism is impossible to bypass.

#### Residual Risk 1: Offline License Bypass
A determined attacker with full local access could potentially:
1. Extract and reuse the raw license token
2. Modify device fingerprint generation logic
3. Bypass clock checks by manipulating system time

**Mitigation layers in place:**
- Ed25519 signature verification uses embedded public key (private key never on client)
- Device binding cryptographically verified against computed machine ID
- Activation requires online verification (current implementation)
- Multiple security controls, not a single point of failure
- Rate limiter prevents unlimited retries
- Database UNIQUE constraint prevents replay attacks

**See Phase 9 Report:** Section "Client-Side Offline Licensing Risk" (page 4)

#### Residual Risk 2: Rate Limiter Persistence
Rate limiter is in-memory only; restarts clear it (mitigated by database constraint).

**Impact**: Low - Rate limiting is UX protection, not security boundary. SQL UNIQUE constraint on `token_id` is authoritative anti-replay.

**See Phase 9 Report:** Section "Rate Limiter Bucket Persistence Across Restarts" (page 3)

#### Residual Risk 3: Backend Trust of Device ID
**Verified Secure:** The backend does NOT trust customer-supplied license status. Machine ID is derived in main process from system properties, not from renderer input.

**See Phase 9 Report:** Section "Backend Does Not Trust Customer-Supplied License Status" (page 3)

#### Additional Residual Risks

##### 1. Device Fingerprint Spoofing
**Risk**: MAC address/hostname could be changed
**Mitigation**:
- Multiple fingerprint components required
- Rate limiting makes brute-force impractical
- License tied to specific device combination

##### 2. Reverse Engineering
**Risk**: App code can be analyzed offline
**Mitigation**:
- Source maps not distributed in production build
- Core verification logic structured for security review
- Asar packing adds friction (not encryption)

## Incident Response

### License Key Compromise

#### Immediate Response (0-1 hours)
1. **Confirm compromise**: Review access logs
2. **Stop license generation**: Disable signing service
3. **Assess scope**: Count generated licenses
4. **Alert team**: Notify security and development

#### Short-term (1-24 hours)
1. **Generate new key pair**
2. **Update verification code** with new public key
3. **Build new installer** (code-signed)
4. **Update license generation service**

#### Long-term (1-7 days)
1. **Customer notification**: Inform affected users
2. **Migration plan**: Transition existing licenses
3. **Post-mortem**: Document incident and lessons

### Emergency Rollback

If critical security issue found in deployed version:

1. **Revoke distribution**: Remove installers from all locations
2. **Disable license generation**: Stop creating new licenses
3. **Emergency patch**: Fix issue, rebuild, retest
4. **Security review**: Audit for related vulnerabilities

## Security Audit Trail

### Required Logging

The following events must be logged (locally, never transmitted):

```
- License verification attempted
- License verification succeeded/failed
- Rate limit exceeded
- Clock rollback detected
- Unknown device fingerprint
```

### Log Retention
- Local storage only
- Deleted on app uninstallation
- No customer data transmitted

## Compliance

### GDPR Considerations
- Device fingerprint is pseudonymized data
- No personal data in license token
- Users control device identity via hostname

### Export Control
- Ed25519 is not subject to US export restrictions
- ECC algorithms may have country-specific limitations
- Consult legal team for international distribution

### Industry Standards
- NIST FIPS 186-4 compliant signature scheme
- RFC 8032 compliant Ed25519 implementation

## Contact

For security concerns:
- Email: security@nextcut.com
- PGP Key: [To be provided]

---
**Last Updated**: Security Audit Phase 9
**Next Review**: Before Phase 10 release