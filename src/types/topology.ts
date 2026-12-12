export type CableType =
  | 'ethernet-straight'
  | 'ethernet-crossover'
  | 'fiber-single-mode'
  | 'fiber-multi-mode'
  | 'serial-dce'
  | 'serial-dte'
  | 'console'
  | 'coaxial'
  | 'dsl'
  | 'wireless'
  | 'pon-feeder'
  | 'pon-distribution'
  | 'pon-drop';

export type ConnectionStatus =
  | 'active'
  | 'disconnected'
  | 'negotiating'
  | 'fault';

export interface ConnectionEndpoint {
  deviceId: string;
  interfaceId: string;
}

export interface ConnectionBendPoint {
  x: number;
  y: number;
}

export interface Connection {
  id: string;
  source: ConnectionEndpoint;
  target: ConnectionEndpoint;
  cableType: CableType;
  status: ConnectionStatus;
  manualStatus?: ConnectionStatus;
  bandwidthMbps?: number;
  latencyMs?: number;
  attenuationDb?: number;
  lengthMeters?: number;
  label?: string;
  bendPoints?: ConnectionBendPoint[];
  routingMode?: 'auto' | 'manual';
}
