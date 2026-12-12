import {
  createDefaultModulesForModel,
  createDefaultServicesForModel,
  createDefaultVlansForModel,
  createDeviceLog,
} from './deviceConfig';
import {
  deriveInterfaceTypeLabel,
  getSupportedCableTypesForInterface,
  getSupportedMediaForInterface,
} from '../workspace';
import type {
  Device,
  DeviceInterface,
  DeviceModel,
  DevicePosition,
} from '../../types';
import { createId } from '../../utilities';

function buildUniqueDeviceName(baseName: string, existingDevices: Device[]): string {
  const existingNames = new Set(
    existingDevices.flatMap((d) => [d.name.toLowerCase(), d.hostname.toLowerCase()]),
  );

  const sanitizedBase = baseName.trim() || 'Device';
  let index = 1;
  while (existingNames.has(`${sanitizedBase}-${index}`.toLowerCase())) {
    index += 1;
  }
  return `${sanitizedBase}-${index}`;
}

function hashString32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function generateLocalMacAddress(deviceKey: string, seedIndex: number): string {
  const hex = (value: number) => value.toString(16).padStart(2, '0').toUpperCase();
  const h1 = hashString32(`${deviceKey}:${seedIndex}`);
  const h2 = hashString32(`mac:${seedIndex}:${deviceKey}`);
  const byte2 = (h1 >>> 16) & 0xff;
  const byte3 = (h1 >>> 8) & 0xff;
  const byte4 = h1 & 0xff;
  const byte5 = (h2 ^ (seedIndex * 37)) & 0xff;
  return `02:4E:${hex(byte2)}:${hex(byte3)}:${hex(byte4)}:${hex(byte5)}`;
}

export function buildInterfacesFromModel(
  model: DeviceModel,
  deviceKey: string = createId('mac'),
): DeviceInterface[] {
  const interfaces: DeviceInterface[] = [];
  let portSeed = 1;

  for (const template of model.interfaceTemplates) {
    const startIdx = template.startIndex ?? 0;
    for (let i = 0; i < template.count; i += 1) {
      const portIndex = startIdx + i;
      const portName =
        template.count === 1 && !template.namePrefix.endsWith('/')
          ? template.namePrefix
          : `${template.namePrefix}${portIndex}`;

      const isSwitchport =
        model.category === 'switch' &&
        template.medium !== 'console' &&
        template.defaultMode !== 'management';

      interfaces.push({
        id: createId('if'),
        name: portName,
        label: portName,
        interfaceType: deriveInterfaceTypeLabel(template.medium, portName),
        medium: template.medium,
        supportedMedia: getSupportedMediaForInterface(template.medium, portName),
        supportedCableTypes: getSupportedCableTypesForInterface(
          template.medium,
          portName,
          template.defaultMode,
        ),
        speedMbps: template.speedMbps,
        adminState: 'up',
        operationalState: 'down',
        connectionState: 'disconnected',
        status: 'down',
        mode: template.defaultMode,
        vlanId: isSwitchport ? 1 : undefined,
        switchportMode:
          isSwitchport && (template.defaultMode === 'trunk' || template.defaultMode === 'access')
            ? template.defaultMode
            : undefined,
        duplex: template.medium === 'copper' || template.medium === 'fiber' ? 'auto' : undefined,
        mtu: 1500,
        macAddress:
          template.medium === 'copper' ||
          template.medium === 'fiber' ||
          template.medium === 'wireless' ||
          template.medium === 'virtual'
            ? generateLocalMacAddress(deviceKey, portSeed)
            : undefined,
        connectedConnectionId: null,
        connectedDeviceId: null,
        connectedInterfaceId: null,
      });

      portSeed += 1;
    }
  }

  return interfaces;
}

export function instantiateDeviceFromModel(
  model: DeviceModel,
  position: DevicePosition,
  existingDevices: Device[],
): Device {
  const defaultHost =
    typeof model.defaultConfig?.hostname === 'string' && model.defaultConfig.hostname.trim()
      ? model.defaultConfig.hostname.trim()
      : model.modelName;

  const uniqueName = buildUniqueDeviceName(defaultHost, existingDevices);
  const safeHostname = uniqueName.replace(/\s+/g, '-');
  const deviceId = createId('dev');

  return {
    id: deviceId,
    name: uniqueName,
    hostname: safeHostname,
    modelId: model.id,
    category: model.category,
    position: {
      x: Math.round(position.x),
      y: Math.round(position.y),
    },
    powerState: 'on',
    locked: false,
    ipRouting:
      model.category === 'router' ||
      model.category === 'security' ||
      Boolean(model.defaultConfig?.ipRouting),
    domainName: 'netverse.local',
    vlans: createDefaultVlansForModel(model),
    staticRoutes: [],
    services: createDefaultServicesForModel(model),
    installedModules: createDefaultModulesForModel(model),
    logs: [
      createDeviceLog(
        'system',
        'info',
        `${model.name} (${model.modelName}) initialized with ${safeHostname} baseline state.`,
      ),
    ],
    interfaces: buildInterfacesFromModel(model, deviceId),
    config: model.defaultConfig
      ? {
          ...model.defaultConfig,
          hostname: safeHostname,
        }
      : {
          hostname: safeHostname,
        },
  };
}
