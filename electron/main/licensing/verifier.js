/**
 * @fileoverview Ed25519 Cryptographic License Verifier & Device Fingerprinting.
 * Runs in Electron main process. Public key embedded directly in code.
 */
import crypto from 'node:crypto';
import os from 'node:os';

/**
 * Embedded Ed25519 Public Key (PEM format).
 * This is the only part of the cryptographic chain that lives in the client.
 */
export const EMBEDDED_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAx9vJ2iv8HJLTfRJba0LcgvCVqTrXCKCttv8zu+TbacI=
-----END PUBLIC KEY-----`;

/**
 * Generates a stable machine identifier based on hardware fingerprints.
 * Privacy-conscious: avoids serial numbers where possible, uses platform/cpu/mac hashes.
 * @returns {string}
 */
export function getMachineId() {
  const interfaces = os.networkInterfaces();
  const macs = [];

  // Collect stable MAC addresses (avoid virtual/dynamic ones)
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (!iface.internal && iface.mac !== '00:00:00:00:00:00') {
        macs.push(iface.mac);
      }
    }
  }

  const cpuModel = os.cpus()[0]?.model || 'unknown-cpu';
  const platform = os.platform();
  const hostname = os.hostname();

  // Combine factors and hash for privacy (don't leak raw MACs in logs/DB)
  const seed = `${platform}:${cpuModel}:${hostname}:${macs.sort().join(',')}`;
  return crypto.createHash('sha256').update(seed).digest('hex').substring(0, 32);
}

/**
 * Verifies a signed license envelope.
 * @param {string} base64Envelope
 * @param {string} expectedDeviceId
 * @returns {{ valid: boolean, payload?: object, error?: string }}
 */
export function verifyLicense(base64Envelope, expectedDeviceId) {
  if (!base64Envelope) return { valid: false, error: 'empty_token' };

  try {
    const jsonStr = Buffer.from(base64Envelope, 'base64').toString('utf8');
    const { payload, signature } = JSON.parse(jsonStr);

    if (!payload || !signature) return { valid: false, error: 'invalid_format' };

    // Canonical serialization for verification (must match generator)
    const canonicalString = JSON.stringify(payload, Object.keys(payload).sort());

    const isVerified = crypto.verify(
      null,
      Buffer.from(canonicalString, 'utf8'),
      crypto.createPublicKey(EMBEDDED_PUBLIC_KEY),
      Buffer.from(signature, 'hex')
    );

    if (!isVerified) return { valid: false, error: 'invalid_signature' };

    // Check device binding
    if (payload.deviceId && payload.deviceId !== expectedDeviceId) {
      return { valid: false, error: 'device_mismatch', payload };
    }

    // Check expiration
    const now = new Date();
    if (payload.expiresAt && new Date(payload.expiresAt) < now) {
      return { valid: false, error: 'expired', payload };
    }

    return { valid: true, payload };
  } catch {
    // Error swallowed for security - don't leak verification failure details
    return { valid: false, error: 'malformed_data' };
  }
}
