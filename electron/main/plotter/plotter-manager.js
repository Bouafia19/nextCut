/**
 * @fileoverview Central Plotter Manager coordinating drivers, connections, safe test moves,
 * job transmission, duplicate-submission prevention, and status monitoring.
 */
import { createPlotterDriver } from './plotter-connection.js';
import { discoverAllPlotterDevices } from './plotter-discovery.js';
import { generateMachineJob } from './plotter-job-manager.js';
import {
  calculateScaleCorrection,
  generateSafeTestMovePaths,
  normalizePlotterProfile,
} from './plotter-profile.js';

export class PlotterManager {
  constructor() {
    /** @type {Map<number, import('./plotter-device.js').PlotterDeviceDriver>} */
    this.activeDrivers = new Map();
    /** @type {Set<string>} */
    this.submittedTokens = new Set();
  }

  async discover() {
    return discoverAllPlotterDevices();
  }

  getOrCreateDriver(profileRow) {
    const profile = normalizePlotterProfile(profileRow);
    const existing = this.activeDrivers.get(profile.id);
    if (existing && existing.profile.connectionType === profile.connectionType) {
      existing.profile = profile;
      return existing;
    }
    const driver = createPlotterDriver(profile);
    this.activeDrivers.set(profile.id, driver);
    return driver;
  }

  async connect(profileRow) {
    const driver = this.getOrCreateDriver(profileRow);
    return driver.connect();
  }

  async disconnect(profileId) {
    const driver = this.activeDrivers.get(profileId);
    if (!driver) return { connected: false };
    return driver.disconnect();
  }

  async getStatus(profileRow) {
    const driver = this.getOrCreateDriver(profileRow);
    return driver.getStatus();
  }

  generateCommands({ paths, profileRow, jobParams }) {
    const profile = normalizePlotterProfile(profileRow);
    return generateMachineJob({ paths, profile, jobParams });
  }

  async sendSafeTestMove({ profileRow, widthMm = 100, heightMm = 100 }) {
    const driver = this.getOrCreateDriver(profileRow);
    const status = await driver.getStatus();
    if (!status.connected) {
      throw new Error('Connect to the plotter before running a test movement.');
    }
    const paths = generateSafeTestMovePaths({ widthMm, heightMm });
    const gen = generateMachineJob({ paths, profile: driver.profile, jobParams: {} });
    if (gen.errors.length > 0) {
      throw new Error(gen.errors.join(' '));
    }
    return driver.sendJob({ commandText: gen.commandText, protocol: driver.profile.protocol });
  }

  async sendJob({ profileRow, commandText, executionToken }) {
    if (executionToken && this.submittedTokens.has(executionToken)) {
      throw new Error(`Duplicate job submission blocked (token "${executionToken}").`);
    }
    const driver = this.getOrCreateDriver(profileRow);
    const status = await driver.getStatus();
    if (!status.connected) {
      throw new Error('Plotter is not connected.');
    }
    if (executionToken) {
      this.submittedTokens.add(executionToken);
    }
    try {
      return await driver.sendJob({
        commandText,
        protocol: driver.profile.protocol,
      });
    } catch (err) {
      return {
        isSimulated: driver.profile.connectionType === 'sim',
        transmissionState: 'failed',
        progressPercent: 0,
        errors: [err instanceof Error ? err.message : String(err)],
      };
    }
  }

  async pause(profileId) {
    const driver = this.activeDrivers.get(profileId);
    if (!driver) throw new Error('No active plotter driver.');
    return driver.pauseJob();
  }

  async resume(profileId) {
    const driver = this.activeDrivers.get(profileId);
    if (!driver) throw new Error('No active plotter driver.');
    return driver.resumeJob();
  }

  async cancel(profileId) {
    const driver = this.activeDrivers.get(profileId);
    if (!driver) throw new Error('No active plotter driver.');
    return driver.cancelJob();
  }

  async emergencyStop(profileId) {
    const driver = this.activeDrivers.get(profileId);
    if (!driver) throw new Error('No active plotter driver.');
    return driver.emergencyStop();
  }

  calculateCalibrationScale(expectedMm, measuredMm, currentScale) {
    return calculateScaleCorrection(expectedMm, measuredMm, currentScale);
  }
}
