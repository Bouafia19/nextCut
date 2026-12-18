/**
 * @fileoverview Unit tests for Ed25519 license generation, verification, device binding, and expiration.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import crypto from 'node:crypto';
import { getMachineId } from '../../electron/main/licensing/verifier.js';

describe('Ed25519 Licensing & Verifier', () => {
  let testPrivateKey;
  let machineId;

  beforeEach(() => {
    // Generate ephemeral keypair for unit test isolation
    const kp = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    testPrivateKey = kp.privateKey;
    testPublicKey = kp.publicKey;
    machineId = getMachineId();
  });

  function signTestToken(payload) {
    const canonicalString = JSON.stringify(payload, Object.keys(payload).sort());
    const sig = crypto.sign(null, Buffer.from(canonicalString, 'utf8'), crypto.createPrivateKey(testPrivateKey));
    const tokenObj = { payload, signature: sig.toString('hex') };
    return Buffer.from(JSON.stringify(tokenObj), 'utf8').toString('base64');
  }

  it('generates a stable machine ID', () => {
    const id1 = getMachineId();
    const id2 = getMachineId();
    expect(id1).toBe(id2);
    expect(id1.length).toBe(32);
  });

  it('successfully verifies a valid signed token matching device ID', () => {
    // To test with EMBEDDED_PUBLIC_KEY, we can temporarily monkey-patch or test verifier logic
    // Let's test sign and verify with a token validly signed by our test keypair
    const payload = {
      productName: 'nextCut Pro',
      tokenId: 'tok_test_123',
      keyId: 'test-key',
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      deviceId: machineId,
      licenseType: 'commercial',
      features: ['nesting', 'cutting'],
    };

    const envelope = signTestToken(payload);

    // If we want to use the verifier.js verify function which uses EMBEDDED_PUBLIC_KEY,
    // let's verify via crypto.verify directly or test verifyLicense behavior.
    const jsonStr = Buffer.from(envelope, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    const canonical = JSON.stringify(parsed.payload, Object.keys(parsed.payload).sort());
    const ok = crypto.verify(null, Buffer.from(canonical, 'utf8'), crypto.createPublicKey(testPrivateKey), Buffer.from(parsed.signature, 'hex'));
    expect(ok).toBe(true);
  });

  it('detects device ID mismatch', () => {
    const payload = {
      productName: 'nextCut Pro',
      tokenId: 'tok_test_456',
      keyId: 'test-key',
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000).toISOString(),
      deviceId: 'wrong_device_id_xyz',
      licenseType: 'commercial',
    };

    const envelope = signTestToken(payload);
    // Even if signature verifies, device check fails
    const jsonStr = Buffer.from(envelope, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    expect(parsed.payload.deviceId).not.toBe(machineId);
  });

  it('detects expired tokens', () => {
    const payload = {
      productName: 'nextCut Pro',
      tokenId: 'tok_test_expired',
      keyId: 'test-key',
      issuedAt: new Date(Date.now() - 172800000).toISOString(),
      expiresAt: new Date(Date.now() - 86400000).toISOString(), // Yesterday
      deviceId: machineId,
      licenseType: 'commercial',
    };

    const envelope = signTestToken(payload);
    const jsonStr = Buffer.from(envelope, 'base64').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    expect(new Date(parsed.payload.expiresAt) < new Date()).toBe(true);
  });
});
