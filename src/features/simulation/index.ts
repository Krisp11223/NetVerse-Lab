import type { Packet, SimulationEvent, SimulationResult } from '../../types';

export const SIMULATION_FEATURE_ID = 'simulation' as const;

export interface SimulationEngineContract {
  readonly id: string;
  createPacket?: (packet: Packet) => void;
  getEvents?: () => SimulationEvent[];
  getResult?: () => SimulationResult | null;
}

export * from './ipUtils';
export * from './topologyGraph';
export * from './engine';
export * from './faults';
export * from './scenarios';
