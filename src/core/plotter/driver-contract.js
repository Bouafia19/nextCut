/**
 * @fileoverview Plotter Driver Contract, Registry, and Subsystem Types.
 * Defines the strict interface and runtime capability models for all plotter drivers
 * (Simulated, Serial, USB, Network) without hardware lock-in.
 */

export const SUPPORTED_PROTOCOLS = Object.freeze(['hpgl', 'hpgl2', 'dmpl']);
export const SUPPORTED_TRANSPORTS = Object.freeze(['sim', 'serial', 'usb', 'network']);

export const VERIFICATION_STATUSES = Object.freeze([
  'simulated',
  'protocol-supported-unverified',
  'hardware-tested-verified',
]);

export const TRANSMISSION_STATES = Object.freeze([
  'generated',
  'queued',
  'transmitted',
  'acknowledged',
  'completed',
  'failed',
  'cancelled',
  'unknown',
]);

/**
 * Standard Plotter Capability Contract.
 * Every driver must declare what it supports.
 */
export function createDefaultCapabilities(overrides = {}) {
  return {
    supportsPause: Boolean(overrides.supportsPause ?? false),
    supportsResume: Boolean(overrides.supportsResume ?? false),
    supportsCancel: Boolean(overrides.supportsCancel ?? true),
    supportsEmergencyStop: Boolean(overrides.supportsEmergencyStop ?? false),
    supportsStatusQuery: Boolean(overrides.supportsStatusQuery ?? false),
    supportsForce: Boolean(overrides.supportsForce ?? true),
    supportsSpeed: Boolean(overrides.supportsSpeed ?? true),
    stepsPerMm: Number(overrides.stepsPerMm) || 40,
    supportedCommands: overrides.supportedCommands || ['IN', 'SP', 'PA', 'PU', 'PD', 'VS', 'FS'],
    ...overrides,
  };
}

/**
 * Base abstract interface / contract for all Plotter Drivers.
 */
export class AbstractPlotterDriver {
  /**
   * @param {Record<string, any>} profile
   */
  constructor(profile) {
    if (new.target === AbstractPlotterDriver) {
      throw new TypeError('Cannot construct AbstractPlotterDriver instances directly.');
    }
    this.profile = profile || {};
    this.connected = false;
    this.state = 'idle'; // 'idle' | 'running' | 'paused' | 'error'
  }

  getCapabilities() {
    return createDefaultCapabilities(this.profile.capabilities);
  }

  async discoverDevices() {
    return [];
  }

  async connect() {
    throw new Error('connect() must be implemented by driver subclass.');
  }

  async disconnect() {
    this.connected = false;
    this.state = 'idle';
    return { connected: false };
  }

  async getStatus() {
    return {
      connected: this.connected,
      state: this.state,
      capabilities: this.getCapabilities(),
    };
  }

  async configure(nextProfile) {
    this.profile = { ...this.profile, ...nextProfile };
    return this.profile;
  }

  async sendJob(_job) {
    throw new Error('sendJob() must be implemented by driver subclass.');
  }

  async pauseJob() {
    if (!this.getCapabilities().supportsPause) {
      throw new Error(`Device "${this.profile.name}" does not support software pause.`);
    }
    throw new Error('pauseJob() not implemented by this driver.');
  }

  async resumeJob() {
    if (!this.getCapabilities().supportsResume) {
      throw new Error(`Device "${this.profile.name}" does not support software resume.`);
    }
    throw new Error('resumeJob() not implemented by this driver.');
  }

  async cancelJob() {
    if (!this.getCapabilities().supportsCancel) {
      throw new Error(`Device "${this.profile.name}" does not support software cancellation.`);
    }
    throw new Error('cancelJob() not implemented by this driver.');
  }

  async emergencyStop() {
    if (!this.getCapabilities().supportsEmergencyStop) {
      throw new Error(
        `Device "${this.profile.name}" does not support software E-stop. Use physical button.`
      );
    }
    throw new Error('emergencyStop() not implemented by this driver.');
  }
}

/**
 * In-memory registry mapping transport types to driver constructor factories.
 */
export class DriverRegistry {
  constructor() {
    /** @type {Map<string, (profile: Record<string, any>) => AbstractPlotterDriver>} */
    this.factories = new Map();
  }

  register(transportType, factory) {
    if (typeof factory !== 'function') {
      throw new TypeError(`Factory for transport "${transportType}" must be a function.`);
    }
    this.factories.set(transportType, factory);
  }

  createDriver(profile) {
    const type = profile?.connectionType || profile?.connection_type || 'sim';
    const factory = this.factories.get(type);
    if (!factory) {
      throw new Error(`No driver registered for transport "${type}".`);
    }
    return factory(profile);
  }

  has(transportType) {
    return this.factories.has(transportType);
  }
}

export const defaultDriverRegistry = new DriverRegistry();
