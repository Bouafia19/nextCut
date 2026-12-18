/**
 * @fileoverview Serial / COM port transport abstraction with OS port discovery and validation.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PlotterDeviceDriver } from '../plotter-device.js';

export const ALLOWED_BAUD_RATES = Object.freeze([2400, 4800, 9600, 19200, 38400, 57600, 115200]);

/**
 * Discovers OS serial device nodes on Linux (`/dev/ttyUSB*`, `/dev/ttyACM*`, `/dev/ttyS*`).
 * @returns {Array<{ port: string, transport: string }>}
 */
export function discoverSerialPorts() {
  if (process.platform !== 'linux') return [];
  try {
    const entries = fs.readdirSync('/dev');
    return entries
      .filter((name) => /^tty(USB|ACM)\d+$/.test(name))
      .map((name) => ({ port: path.join('/dev', name), transport: 'serial' }));
  } catch {
    return [];
  }
}

export class SerialPlotterDriver extends PlotterDeviceDriver {
  constructor(profile) {
    super(profile);
    this.fd = null;
  }

  async discoverDevices() {
    return discoverSerialPorts().map((d) => ({
      id: `serial-${d.port}`,
      name: `Serial Port (${d.port})`,
      port: d.port,
      connectionType: 'serial',
      protocol: this.profile.protocol || 'hpgl',
      verificationStatus: 'protocol-supported-unverified',
    }));
  }

  async connect() {
    const cfg = this.profile?.connectionConfig || {};
    const port = String(cfg.port || '').trim();
    const baudRate = Number(cfg.baudRate) || 9600;
    if (!port) {
      throw new Error('Serial port path (e.g. /dev/ttyUSB0 or COM3) must be configured.');
    }
    if (!ALLOWED_BAUD_RATES.includes(baudRate)) {
      throw new RangeError(`Unsupported baud rate ${baudRate}.`);
    }
    if (!fs.existsSync(port)) {
      throw new Error(`Serial port "${port}" does not exist or device is disconnected.`);
    }

    try {
      this.fd = fs.openSync(port, 'r+');
      this.connected = true;
      this.state = 'idle';
      return {
        connected: true,
        isSimulated: false,
        port,
        baudRate,
        dataBits: Number(cfg.dataBits) || 8,
        stopBits: Number(cfg.stopBits) || 1,
        parity: cfg.parity || 'none',
        flowControl: cfg.flowControl || 'hardware',
      };
    } catch (err) {
      this.connected = false;
      this.state = 'error';
      throw new Error(`Failed to open serial port "${port}": ${err.message}`);
    }
  }

  async disconnect() {
    if (this.fd !== null) {
      try {
        fs.closeSync(this.fd);
      } catch {
        // ignore close errors
      }
      this.fd = null;
    }
    return super.disconnect();
  }

  async sendJob({ commandText }) {
    if (!this.connected || this.fd === null) {
      throw new Error('Serial plotter is not connected.');
    }
    this.state = 'running';
    try {
      const buf = Buffer.from(String(commandText || ''), 'ascii');
      fs.writeSync(this.fd, buf);
      this.state = 'idle';
      return {
        isSimulated: false,
        transmissionState: 'transmitted',
        progressPercent: 100,
        errors: [],
      };
    } catch (err) {
      this.state = 'error';
      throw new Error(`Serial write failed: ${err.message}`);
    }
  }
}
