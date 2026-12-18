/**
 * @fileoverview Plotter device discovery across Simulated, Serial, USB, and Network transports.
 */
import { SimulatedPlotterDriver } from './plotter-simulator.js';
import { discoverSerialPorts } from './transports/serial-transport.js';
import { discoverUsbDeviceNodes } from './transports/usb-transport.js';

/**
 * Discovers available local/simulated plotter endpoints.
 * Note: Device discovery never implies physical cutting compatibility.
 */
export async function discoverAllPlotterDevices() {
  const sim = await new SimulatedPlotterDriver({}).discoverDevices();
  const serial = discoverSerialPorts().map((d) => ({
    id: `serial-${d.port}`,
    name: `Serial (${d.port})`,
    port: d.port,
    connectionType: 'serial',
    protocol: 'hpgl',
    verificationStatus: 'protocol-supported-unverified',
  }));
  const usb = discoverUsbDeviceNodes().map((d) => ({
    id: `usb-${d.devicePath}`,
    name: `USB (${d.devicePath})`,
    devicePath: d.devicePath,
    connectionType: 'usb',
    protocol: 'hpgl',
    verificationStatus: 'protocol-supported-unverified',
  }));
  return [...sim, ...serial, ...usb];
}
