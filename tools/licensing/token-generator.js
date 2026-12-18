/**
 * @fileoverview Ed25519 Token Generator CLI & Core Signing Utility.
 * Runs in developer environment only (not included in client app build).
 * Generates keypairs, signs license payloads, and manages issuance logs.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const KEYS_DIR = path.resolve(process.cwd(), 'keys');
const PRIVATE_KEY_PATH = path.join(KEYS_DIR, 'private.key');
const PUBLIC_KEY_PATH = path.join(KEYS_DIR, 'public.key');
const ISSUANCE_LOG_PATH = path.join(KEYS_DIR, 'issuance_log.json');

/**
 * Ensures keys directory exists.
 */
function ensureKeysDir() {
  if (!fs.existsSync(KEYS_DIR)) {
    fs.mkdirSync(KEYS_DIR, { recursive: true });
  }
}

/**
 * Generates an Ed25519 keypair and saves private and public PEM files.
 */
function generateKeypair() {
  ensureKeysDir();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  fs.writeFileSync(PRIVATE_KEY_PATH, privateKey, 'utf8');
  fs.writeFileSync(PUBLIC_KEY_PATH, publicKey, 'utf8');
  console.log(`[TokenGenerator] Keypair generated successfully.`);
  console.log(`- Private key: ${PRIVATE_KEY_PATH}`);
  console.log(`- Public key: ${PUBLIC_KEY_PATH}`);
}

/**
 * Loads the private key (developer only).
 */
function loadPrivateKey() {
  if (!fs.existsSync(PRIVATE_KEY_PATH)) {
    throw new Error(`Private key not found at ${PRIVATE_KEY_PATH}. Run "node tools/licensing/token-generator.js generate-keys" first.`);
  }
  return fs.readFileSync(PRIVATE_KEY_PATH, 'utf8');
}

/**
 * Loads issuance log.
 */
function loadIssuanceLog() {
  if (!fs.existsSync(ISSUANCE_LOG_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(ISSUANCE_LOG_PATH, 'utf8'));
  } catch {
    return [];
  }
}

/**
 * Saves issuance record.
 */
function saveIssuanceRecord(record) {
  ensureKeysDir();
  const log = loadIssuanceLog();
  log.push(record);
  fs.writeFileSync(ISSUANCE_LOG_PATH, JSON.stringify(log, null, 2), 'utf8');
}

/**
 * Signs a license payload using Ed25519 private key.
 * @param {object} options
 */
function signToken(options) {
  const privateKeyPem = loadPrivateKey();

  const tokenId = options.tokenId || `tok_${crypto.randomBytes(8).toString('hex')}`;
  const keyId = options.keyId || 'nextcut-dev-key-1';
  const productName = options.productName || 'nextCut Pro';
  const licenseType = options.licenseType || 'commercial';
  const issuedAt = options.issuedAt || new Date().toISOString();
  const expiresAt = options.expiresAt || new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
  const deviceId = options.deviceId || null;
  const features = options.features || ['nesting', 'cutting', 'all-models'];

  const payload = {
    productName,
    tokenId,
    keyId,
    issuedAt,
    expiresAt,
    deviceId,
    licenseType,
    features,
  };

  // Canonical JSON stringification (sorted keys or deterministic serialization)
  const canonicalString = JSON.stringify(payload, Object.keys(payload).sort());
  const signatureBuffer = crypto.sign(null, Buffer.from(canonicalString, 'utf8'), crypto.createPrivateKey(privateKeyPem));
  const signatureHex = signatureBuffer.toString('hex');

  const signedToken = {
    payload,
    signature: signatureHex,
  };

  // Encode as base64 envelope
  const envelope = Buffer.from(JSON.stringify(signedToken), 'utf8').toString('base64');

  const record = {
    tokenId,
    productName,
    licenseType,
    deviceId,
    issuedAt,
    expiresAt,
    envelopeLength: envelope.length,
    createdAt: new Date().toISOString(),
  };

  saveIssuanceRecord(record);

  console.log(`[TokenGenerator] License token generated successfully:`);
  console.log(`Token ID: ${tokenId}`);
  console.log(`Device ID constraint: ${deviceId || 'Unbound (binds on first activation)'}`);
  console.log(`Expires At: ${expiresAt}`);
  console.log(`\nBase64 Signed License Envelope:\n`);
  console.log(envelope);
  console.log(`\nSaved to issuance log: ${ISSUANCE_LOG_PATH}`);
  return envelope;
}

// CLI handler
const args = process.argv.slice(2);
const command = args[0];

if (command === 'generate-keys') {
  generateKeypair();
} else if (command === 'sign') {
  const opts = {};
  for (let i = 1; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--tokenId' && args[i + 1]) opts.tokenId = args[++i];
    if (arg === '--deviceId' && args[i + 1]) opts.deviceId = args[++i];
    if (arg === '--expiresAt' && args[i + 1]) opts.expiresAt = args[++i];
    if (arg === '--licenseType' && args[i + 1]) opts.licenseType = args[++i];
  }
  signToken(opts);
} else {
  console.log('Usage:');
  console.log('  node tools/licensing/token-generator.js generate-keys');
  console.log('  node tools/licensing/token-generator.js sign [--tokenId <id>] [--deviceId <hwid>] [--expiresAt <iso>] [--licenseType <type>]');
}
