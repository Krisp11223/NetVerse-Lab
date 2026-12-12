import type {
  CableType,
  Connection,
  ConnectionBendPoint,
  ConnectionStatus,
  Device,
  DeviceInterface,
  DevicePosition,
  InterfaceMedium,
} from '../../types';
import { DEVICE_NODE_HEIGHT, DEVICE_NODE_WIDTH } from './topologyOps';

export interface CableTypeDescriptor {
  id: CableType;
  label: string;
  shortLabel: string;
  category:
    | 'copper'
    | 'fiber'
    | 'serial'
    | 'console'
    | 'coaxial'
    | 'dsl'
    | 'wireless'
    | 'gpon';
  allowedMedia: InterfaceMedium[];
  defaultBandwidthMbps: number;
  defaultLatencyMs: number;
  defaultAttenuationDb?: number;
  description: string;
}

export const CABLE_TYPE_CATALOG: ReadonlyArray<CableTypeDescriptor> = [
  {
    id: 'ethernet-straight',
    label: 'Copper Straight-Through',
    shortLabel: 'Straight',
    category: 'copper',
    allowedMedia: ['copper', 'virtual'],
    defaultBandwidthMbps: 1000,
    defaultLatencyMs: 0.4,
    description: 'Standard Cat6 twisted-pair patch cable for unlike or Auto-MDIX Ethernet ports.',
  },
  {
    id: 'ethernet-crossover',
    label: 'Copper Crossover',
    shortLabel: 'Crossover',
    category: 'copper',
    allowedMedia: ['copper'],
    defaultBandwidthMbps: 1000,
    defaultLatencyMs: 0.4,
    description: 'Tx/Rx crossed twisted-pair Ethernet cable for direct peer-to-peer links.',
  },
  {
    id: 'fiber-single-mode',
    label: 'Fiber Optic (Single-Mode)',
    shortLabel: 'Fiber SMF',
    category: 'fiber',
    allowedMedia: ['fiber', 'virtual'],
    defaultBandwidthMbps: 10000,
    defaultLatencyMs: 0.2,
    defaultAttenuationDb: 0.35,
    description: 'OS2 9/125um single-mode optical fiber for long-reach 1G/10G/40G/100G trunks.',
  },
  {
    id: 'fiber-multi-mode',
    label: 'Fiber Optic (Multi-Mode)',
    shortLabel: 'Fiber MMF',
    category: 'fiber',
    allowedMedia: ['fiber'],
    defaultBandwidthMbps: 10000,
    defaultLatencyMs: 0.2,
    defaultAttenuationDb: 0.8,
    description: 'OM4 50/125um multi-mode optical fiber for short-reach rack and campus uplinks.',
  },
  {
    id: 'serial-dce',
    label: 'Serial (DCE/DTE)',
    shortLabel: 'Serial',
    category: 'serial',
    allowedMedia: ['serial'],
    defaultBandwidthMbps: 2,
    defaultLatencyMs: 4.5,
    description: 'Synchronous WAN serial cable linking router serial interfaces with clock rate.',
  },
  {
    id: 'serial-dte',
    label: 'Serial DTE',
    shortLabel: 'Serial DTE',
    category: 'serial',
    allowedMedia: ['serial'],
    defaultBandwidthMbps: 2,
    defaultLatencyMs: 4.5,
    description: 'DTE-terminated WAN serial cable for router-to-router serial links.',
  },
  {
    id: 'console',
    label: 'Console Rollover',
    shortLabel: 'Console',
    category: 'console',
    allowedMedia: ['console', 'copper'],
    defaultBandwidthMbps: 1,
    defaultLatencyMs: 0.5,
    description: 'RS-232/RJ45 rollover cable connecting an endpoint terminal to a device Console port.',
  },
  {
    id: 'coaxial',
    label: 'Coaxial RF',
    shortLabel: 'Coaxial',
    category: 'coaxial',
    allowedMedia: ['coaxial'],
    defaultBandwidthMbps: 2500,
    defaultLatencyMs: 1.8,
    description: 'RG-6 75-ohm coaxial cable for DOCSIS cable modem and HFC RF termination.',
  },
  {
    id: 'dsl',
    label: 'DSL Twisted-Pair',
    shortLabel: 'DSL',
    category: 'dsl',
    allowedMedia: ['dsl'],
    defaultBandwidthMbps: 300,
    defaultLatencyMs: 6.0,
    description: 'Subscriber twisted-pair copper loop for VDSL2/ADSL2+ broadband uplinks.',
  },
  {
    id: 'wireless',
    label: 'Wireless RF Link',
    shortLabel: 'Wireless',
    category: 'wireless',
    allowedMedia: ['wireless'],
    defaultBandwidthMbps: 1200,
    defaultLatencyMs: 2.2,
    description: 'Logical 802.11 / RF association between wireless infrastructure and client radios.',
  },
  {
    id: 'pon-feeder',
    label: 'GPON Feeder Fiber',
    shortLabel: 'PON Feeder',
    category: 'gpon',
    allowedMedia: ['pon', 'fiber'],
    defaultBandwidthMbps: 2488,
    defaultLatencyMs: 0.3,
    defaultAttenuationDb: 0.4,
    description: 'Optical feeder trunk linking OLT/ODF ports to primary optical splitters.',
  },
  {
    id: 'pon-distribution',
    label: 'GPON Distribution Fiber',
    shortLabel: 'PON Dist',
    category: 'gpon',
    allowedMedia: ['pon'],
    defaultBandwidthMbps: 2488,
    defaultLatencyMs: 0.3,
    defaultAttenuationDb: 0.4,
    description: 'ODN distribution fiber carrying split optical paths to FDB enclosures.',
  },
  {
    id: 'pon-drop',
    label: 'GPON Drop Cable',
    shortLabel: 'PON Drop',
    category: 'gpon',
    allowedMedia: ['pon'],
    defaultBandwidthMbps: 2488,
    defaultLatencyMs: 0.25,
    defaultAttenuationDb: 0.35,
    description: 'Last-mile optical drop cable terminating at subscriber FTP, ONU, or ONT ports.',
  },
];

export function getCableDescriptor(cableType: CableType): CableTypeDescriptor {
  return (
    CABLE_TYPE_CATALOG.find((item) => item.id === cableType) ?? CABLE_TYPE_CATALOG[0]
  );
}

export function getSupportedMediaForInterface(
  medium: InterfaceMedium,
  interfaceName: string,
): InterfaceMedium[] {
  if (medium === 'console' || interfaceName.toLowerCase().includes('console')) {
    return ['console'];
  }
  return [medium];
}

export function getSupportedCableTypesForInterface(
  medium: InterfaceMedium,
  interfaceName: string,
  mode?: DeviceInterface['mode'],
): CableType[] {
  if (medium === 'console' || interfaceName.toLowerCase().includes('console')) {
    return ['console'];
  }

  switch (medium) {
    case 'copper':
      return mode === 'management' || interfaceName.toLowerCase().startsWith('eth')
        ? ['ethernet-straight', 'ethernet-crossover', 'console']
        : ['ethernet-straight', 'ethernet-crossover'];
    case 'fiber':
      return ['fiber-single-mode', 'fiber-multi-mode', 'pon-feeder'];
    case 'serial':
      return ['serial-dce', 'serial-dte'];
    case 'coaxial':
      return ['coaxial'];
    case 'dsl':
      return ['dsl'];
    case 'wireless':
      return ['wireless'];
    case 'pon':
      return ['pon-feeder', 'pon-distribution', 'pon-drop'];
    case 'virtual':
      return ['ethernet-straight', 'fiber-single-mode'];
    default:
      return ['ethernet-straight'];
  }
}

export function deriveInterfaceTypeLabel(
  medium: InterfaceMedium,
  interfaceName: string,
): string {
  const lower = interfaceName.toLowerCase();
  if (medium === 'console' || lower.includes('console')) return 'RS-232 Console';
  if (lower.startsWith('fastethernet')) return '100BASE-TX FastEthernet';
  if (lower.startsWith('tengig') || lower.startsWith('sfp+')) return '10GBASE-R SFP+';
  if (lower.startsWith('fortygig') || lower.startsWith('qsfp')) return '40GBASE-SR4/LR4';
  if (lower.startsWith('hundredgig')) return '100GBASE-LR4';
  if (lower.startsWith('gigabit')) return medium === 'fiber' ? '1000BASE-X SFP' : '1000BASE-T Gigabit';
  if (medium === 'pon') return 'ITU-T G.984 GPON';
  if (medium === 'serial') return 'WAN Serial';
  if (medium === 'dsl') return 'VDSL2 Twisted-Pair';
  if (medium === 'coaxial') return 'DOCSIS 3.1 RF Coaxial';
  if (medium === 'wireless') return '802.11 Wireless Radio';
  if (medium === 'virtual') return 'Virtual NIC';
  if (medium === 'fiber') return 'Optical Fiber SFP';
  return 'Ethernet Copper';
}

export function isInterfaceOccupied(
  iface: DeviceInterface,
  ignoreConnectionId?: string | null,
): boolean {
  if (!iface.connectedConnectionId && !iface.connectedDeviceId) return false;
  if (ignoreConnectionId && iface.connectedConnectionId === ignoreConnectionId) {
    return false;
  }
  return true;
}

export interface ConnectionValidationResult {
  valid: boolean;
  code?:
    | 'same-device'
    | 'source-occupied'
    | 'target-occupied'
    | 'duplicate-connection'
    | 'unsupported-cable-source'
    | 'unsupported-cable-target'
    | 'incompatible-media'
    | 'incompatible-device-types';
  reason?: string;
}

function areMediaPairCompatible(
  sourceMedium: InterfaceMedium,
  targetMedium: InterfaceMedium,
  cableType: CableType,
): boolean {
  if (cableType === 'console') {
    const oneConsole = sourceMedium === 'console' || targetMedium === 'console';
    const bothConsole = sourceMedium === 'console' && targetMedium === 'console';
    const validPeer =
      (sourceMedium === 'console' && targetMedium === 'copper') ||
      (targetMedium === 'console' && sourceMedium === 'copper');
    return oneConsole && !bothConsole && validPeer;
  }

  if (cableType === 'pon-feeder') {
    return (
      (sourceMedium === 'pon' || sourceMedium === 'fiber') &&
      (targetMedium === 'pon' || targetMedium === 'fiber') &&
      (sourceMedium === 'pon' || targetMedium === 'pon')
    );
  }

  if (sourceMedium === targetMedium) return true;

  if (
    (sourceMedium === 'virtual' && (targetMedium === 'copper' || targetMedium === 'fiber')) ||
    (targetMedium === 'virtual' && (sourceMedium === 'copper' || sourceMedium === 'fiber'))
  ) {
    return true;
  }

  return false;
}

function checkDeviceTypeRules(
  sourceDevice: Device,
  sourceInterface: DeviceInterface,
  targetDevice: Device,
  targetInterface: DeviceInterface,
  cableType: CableType,
): string | null {
  if (cableType === 'console') {
    const sourceIsTerminal =
      sourceDevice.category === 'endpoint' && sourceInterface.medium !== 'console';
    const targetIsTerminal =
      targetDevice.category === 'endpoint' && targetInterface.medium !== 'console';
    if (!sourceIsTerminal && !targetIsTerminal) {
      return 'Console cable requires an endpoint terminal (PC, Laptop, or Workstation) connected to a Console port.';
    }
  }

  if (cableType === 'wireless') {
    const isWirelessInfra = (d: Device) =>
      d.category === 'wireless' ||
      d.modelId === 'rtr-wireless' ||
      d.modelId === 'rtr-residential-gateway' ||
      d.modelId === 'rtr-branch' ||
      d.modelId === 'gpon-ont' ||
      d.modelId === 'iot-gateway' ||
      d.modelId === 'iot-home-controller';
    if (!isWirelessInfra(sourceDevice) && !isWirelessInfra(targetDevice)) {
      return 'Wireless link requires at least one wireless AP, controller, gateway, or wireless router.';
    }
  }

  if (
    cableType === 'pon-feeder' ||
    cableType === 'pon-distribution' ||
    cableType === 'pon-drop'
  ) {
    if (
      sourceDevice.category !== 'isp-gpon' &&
      targetDevice.category !== 'isp-gpon'
    ) {
      return 'GPON optical cables require at least one GPON/ISP optical device.';
    }
    const bothSplitters =
      sourceDevice.modelId.includes('splitter') &&
      targetDevice.modelId.includes('splitter');
    if (
      bothSplitters &&
      sourceInterface.name.startsWith('IN') &&
      targetInterface.name.startsWith('IN')
    ) {
      return 'Cannot connect two optical splitter IN ports directly together.';
    }
  }

  return null;
}

export function validateConnectionAttempt(params: {
  sourceDevice: Device;
  sourceInterface: DeviceInterface;
  targetDevice: Device;
  targetInterface: DeviceInterface;
  cableType: CableType;
  existingConnections: Connection[];
  ignoreConnectionId?: string | null;
}): ConnectionValidationResult {
  const {
    sourceDevice,
    sourceInterface,
    targetDevice,
    targetInterface,
    cableType,
    existingConnections,
    ignoreConnectionId,
  } = params;

  if (sourceDevice.id === targetDevice.id) {
    return {
      valid: false,
      code: 'same-device',
      reason: 'Cannot connect a device to itself.',
    };
  }

  if (isInterfaceOccupied(sourceInterface, ignoreConnectionId)) {
    return {
      valid: false,
      code: 'source-occupied',
      reason: `Port ${sourceInterface.name} on ${sourceDevice.name} is already occupied.`,
    };
  }

  if (isInterfaceOccupied(targetInterface, ignoreConnectionId)) {
    return {
      valid: false,
      code: 'target-occupied',
      reason: `Port ${targetInterface.name} on ${targetDevice.name} is already occupied.`,
    };
  }

  const duplicate = existingConnections.some((conn) => {
    if (ignoreConnectionId && conn.id === ignoreConnectionId) return false;
    return (
      (conn.source.deviceId === sourceDevice.id &&
        conn.target.deviceId === targetDevice.id) ||
      (conn.source.deviceId === targetDevice.id &&
        conn.target.deviceId === sourceDevice.id)
    );
  });

  if (duplicate) {
    return {
      valid: false,
      code: 'duplicate-connection',
      reason: `Duplicate connection: ${sourceDevice.name} and ${targetDevice.name} are already linked.`,
    };
  }

  const cableMeta = getCableDescriptor(cableType);

  if (!sourceInterface.supportedCableTypes.includes(cableType)) {
    return {
      valid: false,
      code: 'unsupported-cable-source',
      reason: `${sourceDevice.name} (${sourceInterface.name}, ${sourceInterface.medium}) does not support ${cableMeta.label}.`,
    };
  }

  if (!targetInterface.supportedCableTypes.includes(cableType)) {
    return {
      valid: false,
      code: 'unsupported-cable-target',
      reason: `${targetDevice.name} (${targetInterface.name}, ${targetInterface.medium}) does not support ${cableMeta.label}.`,
    };
  }

  if (
    !areMediaPairCompatible(sourceInterface.medium, targetInterface.medium, cableType)
  ) {
    return {
      valid: false,
      code: 'incompatible-media',
      reason: `Incompatible media: ${sourceInterface.name} (${sourceInterface.medium}) cannot link to ${targetInterface.name} (${targetInterface.medium}) with ${cableMeta.label}.`,
    };
  }

  const deviceRuleError = checkDeviceTypeRules(
    sourceDevice,
    sourceInterface,
    targetDevice,
    targetInterface,
    cableType,
  );
  if (deviceRuleError) {
    return {
      valid: false,
      code: 'incompatible-device-types',
      reason: deviceRuleError,
    };
  }

  return { valid: true };
}

export type AutoConnectMatchResult =
  | {
      valid: true;
      sourceInterface: DeviceInterface;
      targetInterface: DeviceInterface;
      cableType: CableType;
    }
  | {
      valid: false;
      reason: string;
    };

export function findAutoConnectionMatch(
  sourceDevice: Device,
  targetDevice: Device,
  existingConnections: Connection[],
  preferredCableType?: CableType,
): AutoConnectMatchResult {
  if (sourceDevice.id === targetDevice.id) {
    return { valid: false, reason: 'Select two different devices to auto-connect.' };
  }

  const duplicate = existingConnections.some(
    (conn) =>
      (conn.source.deviceId === sourceDevice.id &&
        conn.target.deviceId === targetDevice.id) ||
      (conn.source.deviceId === targetDevice.id &&
        conn.target.deviceId === sourceDevice.id),
  );
  if (duplicate) {
    return {
      valid: false,
      reason: `Duplicate connection: ${sourceDevice.name} and ${targetDevice.name} are already connected.`,
    };
  }

  const candidateOrder: CableType[] = [
    ...(preferredCableType ? [preferredCableType] : []),
    'ethernet-straight',
    'fiber-single-mode',
    'pon-feeder',
    'pon-distribution',
    'pon-drop',
    'wireless',
    'serial-dce',
    'dsl',
    'coaxial',
    'console',
    'fiber-multi-mode',
    'ethernet-crossover',
    'serial-dte',
  ];

  const uniqueOrder = Array.from(new Set(candidateOrder));
  const freeSource = sourceDevice.interfaces.filter((i) => !isInterfaceOccupied(i));
  const freeTarget = targetDevice.interfaces.filter((i) => !isInterfaceOccupied(i));

  if (freeSource.length === 0) {
    return { valid: false, reason: `${sourceDevice.name} has no free interfaces.` };
  }
  if (freeTarget.length === 0) {
    return { valid: false, reason: `${targetDevice.name} has no free interfaces.` };
  }

  for (const cableType of uniqueOrder) {
    for (const sIface of freeSource) {
      for (const tIface of freeTarget) {
        const result = validateConnectionAttempt({
          sourceDevice,
          sourceInterface: sIface,
          targetDevice,
          targetInterface: tIface,
          cableType,
          existingConnections,
        });
        if (result.valid) {
          return {
            valid: true,
            sourceInterface: sIface,
            targetInterface: tIface,
            cableType,
          };
        }
      }
    }
  }

  return {
    valid: false,
    reason: `No compatible free interfaces found between ${sourceDevice.name} and ${targetDevice.name}.`,
  };
}

export function computeConnectionStatus(
  connection: Connection,
  sourceDevice: Device,
  targetDevice: Device,
  sourceInterface: DeviceInterface,
  targetInterface: DeviceInterface,
): ConnectionStatus {
  if (connection.manualStatus === 'fault' || (connection.manualStatus === undefined && connection.status === 'fault')) {
    return 'fault';
  }

  if (
    sourceDevice.powerState !== 'on' ||
    targetDevice.powerState !== 'on' ||
    sourceInterface.adminState === 'down' ||
    targetInterface.adminState === 'down'
  ) {
    return 'disconnected';
  }

  if (connection.manualStatus === 'disconnected') {
    return 'disconnected';
  }

  if (connection.manualStatus === 'negotiating' || connection.status === 'negotiating') {
    return 'negotiating';
  }

  return 'active';
}

export function getPortEdgeOffsetPoint(
  device: Device,
  otherDevicePosition: DevicePosition,
): DevicePosition {
  const dx = otherDevicePosition.x - device.position.x;
  const dy = otherDevicePosition.y - device.position.y;
  const halfW = DEVICE_NODE_WIDTH / 2 - 4;
  const halfH = DEVICE_NODE_HEIGHT / 2 - 4;

  if (dx === 0 && dy === 0) {
    return { x: device.position.x, y: device.position.y };
  }

  const scaleX = Math.abs(dx) > 0.001 ? halfW / Math.abs(dx) : Infinity;
  const scaleY = Math.abs(dy) > 0.001 ? halfH / Math.abs(dy) : Infinity;
  const t = Math.min(scaleX, scaleY, 1);

  return {
    x: Math.round(device.position.x + dx * t),
    y: Math.round(device.position.y + dy * t),
  };
}

export interface CablePathGeometry {
  path: string;
  start: DevicePosition;
  end: DevicePosition;
  labelPoint: DevicePosition;
  effectiveBendPoints: ConnectionBendPoint[];
}

export function computeCablePathGeometry(
  sourceDevice: Device,
  targetDevice: Device,
  connection: Connection,
): CablePathGeometry {
  const manualPoints = connection.bendPoints ?? [];
  const startTarget = manualPoints[0] ?? targetDevice.position;
  const endTarget =
    manualPoints.length > 0
      ? manualPoints[manualPoints.length - 1]
      : sourceDevice.position;

  const start = getPortEdgeOffsetPoint(sourceDevice, startTarget);
  const end = getPortEdgeOffsetPoint(targetDevice, endTarget);

  if (manualPoints.length > 0) {
    const allPts = [start, ...manualPoints, end];
    const path = allPts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
      .join(' ');
    const midIdx = Math.floor(allPts.length / 2);
    const pA = allPts[midIdx - 1];
    const pB = allPts[midIdx];
    return {
      path,
      start,
      end,
      labelPoint: {
        x: Math.round((pA.x + pB.x) / 2),
        y: Math.round((pA.y + pB.y) / 2),
      },
      effectiveBendPoints: manualPoints,
    };
  }

  const cableMeta = getCableDescriptor(connection.cableType);
  if (cableMeta.category === 'wireless') {
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const arcOffset = Math.min(36, Math.max(14, len * 0.14));
    const ctrlX = midX - (dy / len) * arcOffset;
    const ctrlY = midY + (dx / len) * arcOffset;
    return {
      path: `M ${start.x} ${start.y} Q ${Math.round(ctrlX)} ${Math.round(ctrlY)} ${end.x} ${end.y}`,
      start,
      end,
      labelPoint: {
        x: Math.round(0.25 * start.x + 0.5 * ctrlX + 0.25 * end.x),
        y: Math.round(0.25 * start.y + 0.5 * ctrlY + 0.25 * end.y),
      },
      effectiveBendPoints: [],
    };
  }

  // Automatic smart orthogonal bend for diagonal engineering runs or straight line when aligned
  const dx = Math.abs(end.x - start.x);
  const dy = Math.abs(end.y - start.y);
  if (dx > 50 && dy > 50 && cableMeta.category !== 'serial') {
    const midX = Math.round((start.x + end.x) / 2);
    return {
      path: `M ${start.x} ${start.y} L ${midX} ${start.y} L ${midX} ${end.y} L ${end.x} ${end.y}`,
      start,
      end,
      labelPoint: {
        x: midX,
        y: Math.round((start.y + end.y) / 2),
      },
      effectiveBendPoints: [],
    };
  }

  return {
    path: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
    start,
    end,
    labelPoint: {
      x: Math.round((start.x + end.x) / 2),
      y: Math.round((start.y + end.y) / 2),
    },
    effectiveBendPoints: [],
  };
}
