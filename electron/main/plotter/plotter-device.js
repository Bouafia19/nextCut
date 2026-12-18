/**
 * @fileoverview Machine-independent Plotter Driver contract and runtime capability validator.
 */

/**
 * Base class / contract for all Plotter drivers (Simulator, Serial, USB, Network).
 */
export class PlotterDeviceDriver {
  /**
   * @param {Record<string, any>} profile
   */
  constructor(profile) {
    this.profile = profile;
    this.connected = false;
    this.state = 'idle'; // 'idle' | 'running' | 'paused' | 'error'
  }

  getCapabilities() {
    return {
      protocol: this.profile.protocol,
      connectionType: this.profile.connectionType,
      verificationStatus: this.profile.verificationStatus,
      ...(this.profile.capabilities || {}),
    };
  }

  async discoverDevices() {
    return [];
  }

  async connect() {
    throw new Error('connect() must be implemented by driver.');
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

  async sendJob() {
    throw new Error('sendJob() must be implemented by driver.');
  }

  async pauseJob() {
    if (!this.getCapabilities().supportsPause) {
      throw new Error(`Device "${this.profile.name}" does not support software pause.`);
    }
    throw new Error('pauseJob() not implemented.');
  }

  async resumeJob() {
    if (!this.getCapabilities().supportsResume) {
      throw new Error(`Device "${this.profile.name}" does not support software resume.`);
    }
    throw new Error('resumeJob() not implemented.');
  }

  async cancelJob() {
    if (!this.getCapabilities().supportsCancel) {
      throw new Error(`Device "${this.profile.name}" does not support software job cancellation.`);
    }
    throw new Error('cancelJob() not implemented.');
  }

  async emergencyStop() {
    if (!this.getCapabilities().supportsEmergencyStop) {
      throw new Error(
        `Device "${this.profile.name}" does not have a documented software emergency-stop command. Use the physical E-STOP button on the machine.`
      );
    }
    throw new Error('emergencyStop() not implemented.');
  }
}
