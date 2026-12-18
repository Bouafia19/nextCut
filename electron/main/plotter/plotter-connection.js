/**
 * @fileoverview Driver factory and connection lifecycle manager.
 */
import { SimulatedPlotterDriver } from './plotter-simulator.js';
import { SerialPlotterDriver } from './transports/serial-transport.js';
import { UsbPlotterDriver } from './transports/usb-transport.js';
import { NetworkPlotterDriver } from './transports/network-transport.js';

/**
 * Instantiates the appropriate driver for a normalized plotter profile.
 * @param {Record<string, any>} profile
 */
export function createPlotterDriver(profile) {
  const type = profile?.connectionType || 'sim';
  if (type === 'serial') return new SerialPlotterDriver(profile);
  if (type === 'usb') return new UsbPlotterDriver(profile);
  if (type === 'network') return new NetworkPlotterDriver(profile);
  return new SimulatedPlotterDriver(profile);
}
