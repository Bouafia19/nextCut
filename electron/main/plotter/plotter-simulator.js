/**
 * @fileoverview Complete Simulated Plotter driver.
 * Parses & validates HPGL/HPGL-2/DMPL streams, tracks pen-up/pen-down states,
 * simulates progress, supports pause/resume/cancel/emergencyStop, and records movement history.
 * Clearly marks all output as `isSimulated: true`.
 */
import { PlotterDeviceDriver } from './plotter-device.js';
import { parseAndValidateHpgl } from './protocols/hpgl.js';
import { parseAndValidateDmpl } from './protocols/dmpl.js';

export class SimulatedPlotterDriver extends PlotterDeviceDriver {
  constructor(profile) {
    super({
      ...profile,
      connectionType: 'sim',
      verificationStatus: 'simulated',
      capabilities: {
        supportsPause: true,
        supportsResume: true,
        supportsCancel: true,
        supportsEmergencyStop: true,
        supportsStatusQuery: true,
        supportsForce: true,
        supportsSpeed: true,
        ...(profile?.capabilities || {}),
      },
    });
    this.cursorUnits = { x: 0, y: 0 };
    this.penDown = false;
    this.progressPercent = 0;
    this.movementHistory = [];
    this.activeCommands = [];
    this.cursorIndex = 0;
  }

  async discoverDevices() {
    return [
      {
        id: 'sim-default',
        name: 'Simulated Film Plotter (Virtual)',
        connectionType: 'sim',
        protocol: this.profile.protocol || 'hpgl',
        verificationStatus: 'simulated',
      },
    ];
  }

  async connect() {
    this.connected = true;
    this.state = 'idle';
    this.cursorUnits = { x: 0, y: 0 };
    this.penDown = false;
    return { connected: true, isSimulated: true, state: this.state };
  }

  async getStatus() {
    return {
      connected: this.connected,
      isSimulated: true,
      state: this.state,
      cursorUnits: { ...this.cursorUnits },
      penDown: this.penDown,
      progressPercent: this.progressPercent,
      capabilities: this.getCapabilities(),
    };
  }

  /**
   * Validates and executes a command stream in the simulator.
   * @param {{ commandText: string, protocol?: string, stepDelayMs?: number }} job
   */
  async sendJob(job) {
    if (!this.connected) {
      throw new Error('Simulated plotter is not connected.');
    }
    if (this.state === 'running' || this.state === 'paused') {
      throw new Error(`Unsafe state transition: cannot start job while simulator is "${this.state}".`);
    }

    const proto = job.protocol || this.profile.protocol || 'hpgl';
    const stepsPerMm = Number(this.profile.stepsPerMm) || 40;
    const limits = {
      maxXUnits: (Number(this.profile.maxLengthMm) || 50000) * stepsPerMm,
      maxYUnits: (Number(this.profile.maxWidthMm) || 1524) * stepsPerMm,
    };

    const parsedRes =
      proto === 'dmpl'
        ? parseAndValidateDmpl(job.commandText, limits)
        : parseAndValidateHpgl(job.commandText, limits);

    if (!parsedRes.valid) {
      this.state = 'error';
      return {
        isSimulated: true,
        transmissionState: 'failed',
        errors: parsedRes.errors,
        movementHistory: [],
      };
    }

    this.state = 'running';
    this.progressPercent = 0;
    this.movementHistory = [];
    this.activeCommands = parsedRes.parsed;
    this.cursorIndex = 0;

    for (let i = 0; i < this.activeCommands.length; i++) {
      if (this.state === 'idle') {
        // Cancelled or emergency-stopped
        return {
          isSimulated: true,
          transmissionState: 'cancelled',
          progressPercent: this.progressPercent,
          movementHistory: this.movementHistory,
          errors: [],
        };
      }
      while (this.state === 'paused') {
        await new Promise((r) => setTimeout(r, 20));
      }

      const cmd = this.activeCommands[i];
      if (cmd.op === 'IN' || cmd.op === 'H') {
        this.penDown = false;
        this.cursorUnits = { x: 0, y: 0 };
      } else if (cmd.points && cmd.points.length > 0) {
        const nextDown = Boolean(cmd.penDown);
        for (const pt of cmd.points) {
          this.movementHistory.push({
            from: { ...this.cursorUnits },
            to: { ...pt },
            penDown: nextDown,
            op: cmd.op,
          });
          this.cursorUnits = { ...pt };
          this.penDown = nextDown;
        }
      }
      this.cursorIndex = i + 1;
      this.progressPercent = Math.round(((i + 1) / Math.max(1, this.activeCommands.length)) * 100);
      if (job.stepDelayMs > 0) {
        await new Promise((r) => setTimeout(r, job.stepDelayMs));
      }
    }

    this.state = 'idle';
    this.penDown = false;
    return {
      isSimulated: true,
      transmissionState: 'completed',
      progressPercent: 100,
      movementHistory: this.movementHistory,
      errors: [],
    };
  }

  async pauseJob() {
    if (this.state !== 'running') {
      throw new Error('Cannot pause: simulator is not running.');
    }
    this.state = 'paused';
    return { state: this.state, isSimulated: true };
  }

  async resumeJob() {
    if (this.state !== 'paused') {
      throw new Error('Cannot resume: simulator is not paused.');
    }
    this.state = 'running';
    return { state: this.state, isSimulated: true };
  }

  async cancelJob() {
    this.state = 'idle';
    this.penDown = false;
    return { state: this.state, cancelledAtIndex: this.cursorIndex, isSimulated: true };
  }

  async emergencyStop() {
    this.state = 'idle';
    this.penDown = false;
    return { state: 'idle', emergencyStopped: true, isSimulated: true };
  }
}
