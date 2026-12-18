/**
 * @fileoverview Licensing Activation Service (Main Process).
 * Handles online activation flow, offline verification, and state persistence.
 * Implements P0 security fixes: anti-replay, rate limiting, clock rollback protection.
 */
import { verifyLicense, getMachineId } from './verifier.js';
import { IPC_CHANNELS } from '../../../shared/ipc-channels.js';

/**
 * Token-bucket rate limiter for activation attempts.
 * In-memory only - resets on app restart (supplemental to DB constraint).
 * Max 5 attempts per minute per device ID.
 */
class ActivationRateLimiter {
  constructor() {
    /** @type {Map<string, { tokens: number, lastRefill: number }>} */
    this.buckets = new Map();
    this.capacity = 5;
    this.refillRate = 5 / 60000; // 5 tokens per minute (in tokens per ms)
    this.refillInterval = 60000; // 1 minute
  }

  /**
   * Get the device ID from the machine fingerprint (not from renderer).
   * @returns {string}
   */
  getDeviceId() {
    return getMachineId();
  }

  /**
   * Attempt to consume a token for the current device.
   * @returns {{ allowed: boolean, retryAfterMs?: number, remaining?: number }}
   */
  tryConsume() {
    const deviceId = this.getDeviceId();
    const now = Date.now();

    let bucket = this.buckets.get(deviceId);
    if (!bucket) {
      bucket = { tokens: this.capacity, lastRefill: now };
      this.buckets.set(deviceId, bucket);
    }

    // Refill tokens based on elapsed time
    const elapsed = now - bucket.lastRefill;
    const tokensToAdd = elapsed * this.refillRate;
    bucket.tokens = Math.min(this.capacity, bucket.tokens + tokensToAdd);
    bucket.lastRefill = now;

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return { allowed: true, remaining: Math.floor(bucket.tokens) };
    }

    // Calculate retry-after
    const tokensNeeded = 1 - bucket.tokens;
    const retryAfterMs = Math.ceil(tokensNeeded / this.refillRate);
    return { allowed: false, retryAfterMs, remaining: 0 };
  }

  /** Clear all buckets (for testing). */
  clear() {
    this.buckets.clear();
  }
}

const rateLimiter = new ActivationRateLimiter();

/**
 * Clock rollback tolerance in milliseconds.
 * Allows for minor clock skew (NTP adjustments, VM suspend/resume).
 * @constant {number}
 */
const CLOCK_ROLLBACK_TOLERANCE_MS = 5000; // 5 seconds

/**
 * Validates a timestamp string, returns Date or null if invalid.
 * @param {string|number|null|undefined} ts
 * @returns {Date|null}
 */
function parseTimestamp(ts) {
  if (ts === null || ts === undefined || ts === '') return null;
  const date = new Date(ts);
  return isNaN(date.getTime()) ? null : date;
}

/**
 * Checks if current time is suspiciously earlier than a persisted timestamp.
 * @param {Date|null} persisted
 * @param {Date} now
 * @returns {{ isRollback: boolean, toleranceExceeded: boolean }}
 */
function checkClockRollback(persisted, now) {
  if (!persisted) return { isRollback: false, toleranceExceeded: false };
  const diff = persisted.getTime() - now.getTime();
  return {
    isRollback: diff > 0,
    toleranceExceeded: diff > CLOCK_ROLLBACK_TOLERANCE_MS,
  };
}

export function registerLicensingIpcHandlers(ipcMain, repos) {
  const { licensing } = repos;

  // Get current license status
  ipcMain.handle(IPC_CHANNELS.LICENSE_GET_STATUS, async () => {
    const state = licensing.getState();
    return {
      status: state?.status || 'not_activated',
      deviceId: state?.device_id || getMachineId(),
      expiresAt: state?.expires_at || null,
      activatedAt: state?.activated_at || null,
    };
  });

  // Activate license with token (online activation flow)
  ipcMain.handle(IPC_CHANNELS.LICENSE_ACTIVATE, async (event, base64Envelope) => {
    // Rate limiting check (supplemental - DB constraint is authoritative)
    const rateLimit = rateLimiter.tryConsume();
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: 'rate_limited',
        retryAfterMs: rateLimit.retryAfterMs,
        message: `Too many activation attempts. Try again in ${Math.ceil(rateLimit.retryAfterMs / 1000)} seconds.`,
      };
    }

    const machineId = getMachineId();
    const result = verifyLicense(base64Envelope, machineId);

    if (!result.valid) {
      // Record failed activation
      licensing.recordActivation?.({
        token_id: result.payload?.tokenId || 'unknown',
        device_id: machineId,
        result: 'failed',
        details: JSON.stringify({ error: result.error }),
      });
      return { success: false, error: result.error };
    }

    const { payload } = result;
    const now = new Date();
    const nowIso = now.toISOString();

    // Clock rollback protection on activation
    const currentState = licensing.getState();
    if (currentState?.last_seen_at) {
      const persisted = parseTimestamp(currentState.last_seen_at);
      if (persisted) {
        const { toleranceExceeded } = checkClockRollback(persisted, now);
        if (toleranceExceeded) {
          // Record failed activation with clock tamper info
          licensing.recordActivation?.({
            token_id: payload.tokenId,
            device_id: machineId,
            result: 'failed',
            details: JSON.stringify({ error: 'clock_rollback_detected', persisted: persisted.toISOString(), current: nowIso }),
          });
          // Update state to clock_tamper_detected
          licensing.setState?.({
            ...currentState,
            status: 'clock_tamper_detected',
            last_seen_at: nowIso,
          });
          return {
            success: false,
            error: 'clock_rollback_detected',
            message: 'System clock appears to have been rolled back. Activation rejected.',
          };
        }
      }
    }

    // Atomic activation: attempt to insert activation record (DB constraint enforces uniqueness)
    // This is the authoritative anti-replay check
    try {
      licensing.recordActivation?.({
        token_id: payload.tokenId,
        device_id: machineId,
        result: 'success',
        details: JSON.stringify({ licenseType: payload.licenseType }),
      });
    } catch (err) {
      // SQLite UNIQUE constraint violation = token already used
      if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        return {
          success: false,
          error: 'token_already_used',
          message: 'This license token has already been activated.',
        };
      }
      throw err;
    }

    // Persist licensing state
    licensing.setState?.({
      status: 'active',
      token_id: payload.tokenId,
      device_id: machineId,
      activated_at: nowIso,
      expires_at: payload.expiresAt,
      last_seen_at: nowIso,
      raw_token: base64Envelope,
    });

    return { success: true, payload };
  });

  // Deactivate license (reset to not_activated)
  ipcMain.handle(IPC_CHANNELS.LICENSE_DEACTIVATE, async () => {
    licensing.setState?.({
      status: 'not_activated',
      token_id: null,
      device_id: null,
      activated_at: null,
      expires_at: null,
      last_seen_at: null,
      raw_token: null,
    });
    return { success: true };
  });

  // Check and update last_seen_at (for offline clock rollback detection)
  ipcMain.handle(IPC_CHANNELS.LICENSE_HEARTBEAT, async () => {
    const state = licensing.getState();
    if (state?.status === 'active') {
      const now = new Date();
      const nowIso = now.toISOString();
      // Clock rollback detection: if last_seen_at is in the future beyond tolerance, flag tampering
      if (state.last_seen_at) {
        const persisted = parseTimestamp(state.last_seen_at);
        if (persisted) {
          const { toleranceExceeded } = checkClockRollback(persisted, now);
          if (toleranceExceeded) {
            licensing.setState?.({
              ...state,
              status: 'clock_tamper_detected',
              last_seen_at: nowIso,
            });
            return { status: 'clock_tamper_detected', error: 'System clock rollback detected' };
          }
        }
      }
      licensing.setState?.({ ...state, last_seen_at: nowIso });
    }
    return { status: state?.status || 'not_activated' };
  });
}

// Export for testing
export { rateLimiter, CLOCK_ROLLBACK_TOLERANCE_MS, parseTimestamp, checkClockRollback };

/**
 * Heartbeat scheduler for active licenses.
 * Runs every 5 minutes to update last_seen_at and detect clock rollback.
 * Stops cleanly on app quit.
 * @param {Object} licensing - Licensing repository
 */
export function startHeartbeatScheduler(licensing) {
  const INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
  let timer = null;

  function runHeartbeat() {
    const state = licensing.getState?.();
    if (state?.status === 'active' && state.last_seen_at) {
      const now = new Date();
      const nowIso = now.toISOString();
      const persisted = new Date(state.last_seen_at);
      if (!isNaN(persisted.getTime())) {
        const diff = persisted.getTime() - now.getTime();
        // Allow 5 seconds tolerance for NTP adjustments
        if (diff > 5000) {
          licensing.setState?.({
            ...state,
            status: 'clock_tamper_detected',
            last_seen_at: nowIso,
          });
          return;
        }
      }
      // Normal update
      licensing.setState?.({ ...state, last_seen_at: nowIso });
    }
  }

  timer = setInterval(runHeartbeat, INTERVAL_MS);
  // Run once immediately on startup
  runHeartbeat();

  // Store timer reference for cleanup
  global.__nextCutHeartbeatTimer = timer;
}