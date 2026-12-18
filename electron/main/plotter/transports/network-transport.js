/**
 * @fileoverview Network (TCP/IP Raw Socket) transport for Ethernet-enabled plotters.
 * Never connects to arbitrary addresses without explicit user configuration.
 */
import net from 'node:net';
import { PlotterDeviceDriver } from '../plotter-device.js';

export class NetworkPlotterDriver extends PlotterDeviceDriver {
  constructor(profile) {
    super(profile);
    this.socket = null;
  }

  async discoverDevices() {
    const host = this.profile?.connectionConfig?.host;
    const port = Number(this.profile?.connectionConfig?.port) || 9100;
    if (!host) return [];
    return [
      {
        id: `net-${host}:${port}`,
        name: `${this.profile.name} (${host}:${port})`,
        connectionType: 'network',
        protocol: this.profile.protocol || 'hpgl',
        verificationStatus: this.profile.verificationStatus || 'protocol-supported-unverified',
      },
    ];
  }

  async connect() {
    const cfg = this.profile?.connectionConfig || {};
    const host = String(cfg.host || '').trim();
    const port = Number(cfg.port) || 9100;
    const timeoutMs = Math.max(500, Math.min(30000, Number(cfg.timeoutMs) || 5000));

    if (!host) {
      throw new Error('Network plotter host/IP address must be explicitly configured.');
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new RangeError('Network port must be between 1 and 65535.');
    }

    await this.disconnect();

    return new Promise((resolve, reject) => {
      const sock = new net.Socket();
      let settled = false;
      sock.setTimeout(timeoutMs);

      const fail = (err) => {
        if (settled) return;
        settled = true;
        sock.destroy();
        this.connected = false;
        this.state = 'error';
        reject(err);
      };

      sock.once('connect', () => {
        if (settled) return;
        settled = true;
        sock.setTimeout(0);
        this.socket = sock;
        this.connected = true;
        this.state = 'idle';
        resolve({ connected: true, isSimulated: false, host, port });
      });

      sock.once('timeout', () => fail(new Error(`Connection timed out to ${host}:${port} after ${timeoutMs} ms.`)));
      sock.once('error', (err) => fail(new Error(`Network error (${host}:${port}): ${err.message}`)));
      sock.once('close', () => {
        this.connected = false;
        this.socket = null;
      });

      sock.connect(port, host);
    });
  }

  async disconnect() {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
    return super.disconnect();
  }

  async sendJob({ commandText }) {
    if (!this.connected || !this.socket || this.socket.destroyed) {
      throw new Error('Network plotter is not connected.');
    }
    this.state = 'running';
    return new Promise((resolve, reject) => {
      this.socket.write(commandText, 'ascii', (err) => {
        if (err) {
          this.state = 'error';
          reject(new Error(`Socket write failed: ${err.message}`));
          return;
        }
        this.state = 'idle';
        // Socket write confirms transmission only, not physical cut completion
        resolve({
          isSimulated: false,
          transmissionState: 'transmitted',
          progressPercent: 100,
          errors: [],
        });
      });
    });
  }
}
