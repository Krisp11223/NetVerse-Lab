import type { CliMode, CliOutputLine } from '../../store/cliStore';
import type {
  Connection,
  Device,
  DeviceInterface,
  DeviceModel,
  SimulationNetworkStateSnapshot,
  SimulationResult,
} from '../../types';

export interface CliCommandSpec {
  syntax: string;
  description: string;
  modes: CliMode[];
  keywords: string[];
}

export interface CliExecutionContext {
  device: Device;
  allDevices: Device[];
  connections?: Connection[];
  simulationNetworkState?: SimulationNetworkStateSnapshot;
  model?: DeviceModel;
  mode: CliMode;
  activeInterfaceId: string | null;
}

export interface CliExecutionResult {
  nextMode: CliMode;
  nextInterfaceId: string | null;
  outputLines: Array<{ kind: CliOutputLine['kind']; text: string }>;
  updatedDevice?: Device;
  simulationResult?: SimulationResult;
  clearTerminal?: boolean;
}

export interface CliCompletionResult {
  completed: string;
  suggestions: string[];
}

export function getModeLabel(mode: CliMode): string {
  switch (mode) {
    case 'user-exec':
      return 'User EXEC';
    case 'priv-exec':
      return 'Privileged EXEC';
    case 'global-config':
      return 'Global Config';
    case 'interface-config':
      return 'Interface Config';
  }
}

export function formatInterfaceShortLabel(iface: DeviceInterface | undefined): string {
  if (!iface) return 'if';
  return iface.name;
}

export function formatCliPrompt(
  hostname: string,
  mode: CliMode,
  activeInterface?: DeviceInterface,
): string {
  const host = hostname?.trim() || 'Device';
  switch (mode) {
    case 'user-exec':
      return `${host}>`;
    case 'priv-exec':
      return `${host}#`;
    case 'global-config':
      return `${host}(config)#`;
    case 'interface-config':
      return `${host}(config-if:${activeInterface?.name ?? 'if'})#`;
  }
}
