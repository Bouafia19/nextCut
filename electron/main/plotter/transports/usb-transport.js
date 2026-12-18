/**
 * @fileoverview USB transport abstraction.
 * Supports documented USB-to-Serial / OS character-device endpoints without assuming
 * undocumented raw vendor USB bulk endpoints.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PlotterDeviceDriver } from '../plotter-device.js';

/**
 * Discovers OS USB printer/plotter character device nodes on Linux (`/dev/usb/lp*`).
 */
export function discoverUsbDeviceNodes() {
  if (process.platform !== 'linux') return [];
  try {
    const dir = '/dev/usb';
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((n) => /^lp\d+$/.test(n))
      .map((n) => ({ devicePath: path.join(dir, n), transport: 'usb' }));
  } catch {
    return [];
  }
}

export class UsbPlotterDriver extends PlotterDeviceDriver {
  constructor(profile) {
    super(profile);
    this.fd = null;
  }

  async discoverDevices() {
    return discoverUsbDeviceNodes().map((d) => ({
      id: `usb-${d.devicePath}`,
      name: `USB Plotter Device (${d.devicePath})`,
      devicePath: d.devicePath,
      connectionType: 'usb',
      protocol: this.profile.protocol || 'hpgl',
      verificationStatus: 'protocol-supported-unverified',
    }));
  }

  async connect() {
    const cfg = this.profile?.connectionConfig || {};
    const devicePath = String(cfg.devicePath || cfg.port || '').trim();
    if (!devicePath) {
      throw new Error(
        'USB device path must be configured. Plotters using proprietary vendor USB endpoints without OS serial/printer drivers are not supported.'
      );
    }
    if (!fs.existsSync(devicePath)) {
      throw new Error(`USB device "${devicePath}" not found.`);
    }
    try {
      this.fd = fs.openSync(devicePath, 'w');
      this.connected = true;
      this.state = 'idle';
      return { connected: true, isSimulated: false, devicePath };
    } catch (err) {
      this.connected = false;
      this.state = 'error';
      throw new Error(`Failed to open USB device "${devicePath}": ${err.message}`);
    }
  }

  async disconnect() {
    if (this.fd !== null) {
      try {
        fs.closeSync(this.fd);
      } catch {
        // ignore
      }
      this.fd = null;
    }
    return super.disconnect();
  }

  async sendJob({ commandText }) {
    if (!this.connected || this.fd === null) {
      throw new Error('USB plotter is not connected.');
    }
    this.state = 'running';
    try {
      fs.writeSync(this.fd, Buffer.from(String(commandText || ''), 'ascii'));
      this.state = 'idle';
      return {
        isSimulated: false,
        transmissionState: 'transmitted',
        progressPercent: 100,
        errors: [],
      };
    } catch (err) {
      this.state = 'error';
      throw new Error(`USB write failed: ${err.message}`);
    }
  }
}
