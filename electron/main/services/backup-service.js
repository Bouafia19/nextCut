/**
 * @fileoverview Complete application backup and restore service (SQLite DB + managed pattern files).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BACKUP_FORMAT = 'nextcut-backup-v1';

/**
 * Computes SHA-256 hex digest of a Buffer.
 * @param {Buffer} buf
 * @returns {string}
 */
function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Creates a complete application backup (.ncbak) containing a consistent SQLite snapshot and all managed pattern files.
 * @param {{ db: import('better-sqlite3').Database, patternsDir: string, destPath: string }} params
 */
export async function createFullBackup({ db, patternsDir, destPath }) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nextcut-bak-'));
  const tmpDbPath = path.join(tmpDir, 'snapshot.db');
  try {
    await db.backup(tmpDbPath);
    const dbBuffer = fs.readFileSync(tmpDbPath);

    const patterns = [];
    if (patternsDir && fs.existsSync(patternsDir)) {
      const entries = fs.readdirSync(patternsDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || entry.name.startsWith('.')) continue;
        const fullPath = path.join(patternsDir, entry.name);
        const lstat = fs.lstatSync(fullPath);
        if (lstat.isSymbolicLink()) continue;
        const buf = fs.readFileSync(fullPath);
        patterns.push({
          filename: entry.name,
          sha256: sha256(buf),
          dataBase64: buf.toString('base64'),
        });
      }
    }

    const bundle = {
      format: BACKUP_FORMAT,
      createdAt: new Date().toISOString(),
      dbSha256: sha256(dbBuffer),
      dbBase64: dbBuffer.toString('base64'),
      patterns,
    };

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, JSON.stringify(bundle), 'utf8');
    return { destPath, patternCount: patterns.length };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Validates a `.ncbak` full backup file before any restore operation touches existing data.
 * @param {string} srcPath
 * @returns {{ dbBuffer: Buffer, patterns: Array<{ filename: string, buffer: Buffer }> }}
 */
export function validateFullBackup(srcPath) {
  if (!fs.existsSync(srcPath)) {
    throw new Error('Backup file does not exist.');
  }
  const raw = fs.readFileSync(srcPath, 'utf8');
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Invalid backup file: malformed JSON.');
  }

  if (!parsed || parsed.format !== BACKUP_FORMAT) {
    throw new Error('Unsupported backup format.');
  }
  if (typeof parsed.dbBase64 !== 'string' || typeof parsed.dbSha256 !== 'string') {
    throw new Error('Backup is missing database payload.');
  }

  const dbBuffer = Buffer.from(parsed.dbBase64, 'base64');
  if (sha256(dbBuffer) !== parsed.dbSha256) {
    throw new Error('Backup database checksum mismatch.');
  }
  if (dbBuffer.subarray(0, 16).toString('utf8') !== 'SQLite format 3\0') {
    throw new Error('Backup database payload is not a valid SQLite 3 file.');
  }

  if (!Array.isArray(parsed.patterns)) {
    throw new Error('Backup patterns manifest is invalid.');
  }

  const patterns = [];
  for (const item of parsed.patterns) {
    if (!item || typeof item.filename !== 'string' || typeof item.dataBase64 !== 'string' || typeof item.sha256 !== 'string') {
      throw new Error('Malformed pattern entry in backup.');
    }
    const base = path.basename(item.filename);
    if (base !== item.filename || base.includes('..') || base.startsWith('.')) {
      throw new Error(`Unsafe pattern filename in backup: ${item.filename}`);
    }
    const buf = Buffer.from(item.dataBase64, 'base64');
    if (sha256(buf) !== item.sha256) {
      throw new Error(`Pattern file checksum mismatch: ${item.filename}`);
    }
    patterns.push({ filename: base, buffer: buf });
  }

  return { dbBuffer, patterns };
}

/**
 * Restores a validated `.ncbak` full backup with pre-restore recovery snapshot and rollback on failure.
 * @param {{
 *   srcPath: string,
 *   activeDbPath: string,
 *   patternsDir: string,
 *   closeDb: () => void,
 *   reopenDb: () => void
 * }} params
 */
export function restoreFullBackup({ srcPath, activeDbPath, patternsDir, closeDb, reopenDb }) {
  const { dbBuffer, patterns } = validateFullBackup(srcPath);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const recoveryDir = path.join(path.dirname(activeDbPath), 'recovery', stamp);
  const recoveryPatternsDir = path.join(recoveryDir, 'patterns');
  fs.mkdirSync(recoveryPatternsDir, { recursive: true });

  closeDb();

  // Save recovery snapshot of current DB and patterns
  if (fs.existsSync(activeDbPath)) {
    fs.copyFileSync(activeDbPath, path.join(recoveryDir, 'nextcut.db'));
  }
  if (patternsDir && fs.existsSync(patternsDir)) {
    for (const entry of fs.readdirSync(patternsDir, { withFileTypes: true })) {
      if (entry.isFile() && !entry.name.startsWith('.')) {
        fs.copyFileSync(path.join(patternsDir, entry.name), path.join(recoveryPatternsDir, entry.name));
      }
    }
  }

  try {
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(`${activeDbPath}${suffix}`)) {
        fs.rmSync(`${activeDbPath}${suffix}`, { force: true });
      }
    }
    fs.writeFileSync(activeDbPath, dbBuffer);

    fs.mkdirSync(patternsDir, { recursive: true });
    for (const entry of fs.readdirSync(patternsDir, { withFileTypes: true })) {
      if (entry.isFile() && !entry.name.startsWith('.')) {
        fs.rmSync(path.join(patternsDir, entry.name), { force: true });
      }
    }
    for (const pat of patterns) {
      fs.writeFileSync(path.join(patternsDir, pat.filename), pat.buffer);
    }

    reopenDb();
    return { restoredPatterns: patterns.length, recoveryDir };
  } catch (err) {
    // Rollback from recovery snapshot
    const recDb = path.join(recoveryDir, 'nextcut.db');
    if (fs.existsSync(recDb)) {
      fs.copyFileSync(recDb, activeDbPath);
    }
    if (fs.existsSync(recoveryPatternsDir)) {
      for (const entry of fs.readdirSync(recoveryPatternsDir, { withFileTypes: true })) {
        if (entry.isFile()) {
          fs.copyFileSync(path.join(recoveryPatternsDir, entry.name), path.join(patternsDir, entry.name));
        }
      }
    }
    reopenDb();
    throw err;
  }
}
