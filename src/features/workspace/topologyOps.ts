import type { Connection, Device, DevicePosition } from '../../types';
import { createId } from '../../utilities';
import { WORKSPACE_WORLD_BOUNDS, type CanvasPoint } from './coordinates';

export const DEVICE_NODE_WIDTH = 152;
export const DEVICE_NODE_HEIGHT = 116;

export interface AlignmentGuide {
  orientation: 'vertical' | 'horizontal';
  coordinate: number;
  start: number;
  end: number;
}

export interface TopologyBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

export function clampWorldPosition(point: CanvasPoint): CanvasPoint {
  const halfW = DEVICE_NODE_WIDTH / 2;
  const halfH = DEVICE_NODE_HEIGHT / 2;
  return {
    x: Math.round(
      Math.max(
        WORKSPACE_WORLD_BOUNDS.minX + halfW,
        Math.min(WORKSPACE_WORLD_BOUNDS.maxX - halfW, point.x),
      ),
    ),
    y: Math.round(
      Math.max(
        WORKSPACE_WORLD_BOUNDS.minY + halfH,
        Math.min(WORKSPACE_WORLD_BOUNDS.maxY - halfH, point.y),
      ),
    ),
  };
}

export function snapPointToGrid(point: CanvasPoint, gridSizePx: number): CanvasPoint {
  const step = Math.max(4, gridSizePx);
  return {
    x: Math.round(point.x / step) * step,
    y: Math.round(point.y / step) * step,
  };
}

export function computeAlignmentGuides(
  movingPositions: Array<{ id: string; position: CanvasPoint }>,
  staticDevices: Device[],
  tolerance = 6,
): { guides: AlignmentGuide[]; snapOffset: CanvasPoint } {
  if (movingPositions.length === 0 || staticDevices.length === 0) {
    return { guides: [], snapOffset: { x: 0, y: 0 } };
  }

  let bestDx: number | null = null;
  let bestVerticalTarget: number | null = null;

  let bestDy: number | null = null;
  let bestHorizontalTarget: number | null = null;

  for (const moving of movingPositions) {
    for (const target of staticDevices) {
      const dx = target.position.x - moving.position.x;
      if (Math.abs(dx) <= tolerance) {
        if (bestDx === null || Math.abs(dx) < Math.abs(bestDx)) {
          bestDx = dx;
          bestVerticalTarget = target.position.x;
        }
      }

      const dy = target.position.y - moving.position.y;
      if (Math.abs(dy) <= tolerance) {
        if (bestDy === null || Math.abs(dy) < Math.abs(bestDy)) {
          bestDy = dy;
          bestHorizontalTarget = target.position.y;
        }
      }
    }
  }

  const guides: AlignmentGuide[] = [];
  const snapOffset: CanvasPoint = {
    x: bestDx ?? 0,
    y: bestDy ?? 0,
  };

  if (bestVerticalTarget !== null) {
    const alignedYs: number[] = [];
    for (const moving of movingPositions) {
      if (Math.abs(moving.position.x + snapOffset.x - bestVerticalTarget) <= 1) {
        alignedYs.push(moving.position.y + snapOffset.y);
      }
    }
    for (const target of staticDevices) {
      if (Math.abs(target.position.x - bestVerticalTarget) <= 1) {
        alignedYs.push(target.position.y);
      }
    }
    if (alignedYs.length >= 2) {
      guides.push({
        orientation: 'vertical',
        coordinate: bestVerticalTarget,
        start: Math.min(...alignedYs) - DEVICE_NODE_HEIGHT * 0.65,
        end: Math.max(...alignedYs) + DEVICE_NODE_HEIGHT * 0.65,
      });
    }
  }

  if (bestHorizontalTarget !== null) {
    const alignedXs: number[] = [];
    for (const moving of movingPositions) {
      if (Math.abs(moving.position.y + snapOffset.y - bestHorizontalTarget) <= 1) {
        alignedXs.push(moving.position.x + snapOffset.x);
      }
    }
    for (const target of staticDevices) {
      if (Math.abs(target.position.y - bestHorizontalTarget) <= 1) {
        alignedXs.push(target.position.x);
      }
    }
    if (alignedXs.length >= 2) {
      guides.push({
        orientation: 'horizontal',
        coordinate: bestHorizontalTarget,
        start: Math.min(...alignedXs) - DEVICE_NODE_WIDTH * 0.65,
        end: Math.max(...alignedXs) + DEVICE_NODE_WIDTH * 0.65,
      });
    }
  }

  return { guides, snapOffset };
}

export function computeTopologyBounds(devices: Device[]): TopologyBounds | null {
  if (devices.length === 0) return null;

  const halfW = DEVICE_NODE_WIDTH / 2;
  const halfH = DEVICE_NODE_HEIGHT / 2;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const device of devices) {
    minX = Math.min(minX, device.position.x - halfW);
    maxX = Math.max(maxX, device.position.x + halfW);
    minY = Math.min(minY, device.position.y - halfH);
    maxY = Math.max(maxY, device.position.y + halfH);
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

/**
 * Connected-device movement readiness: resolves live anchor points from current
 * device coordinates so cable endpoints stay synchronized as devices move.
 */
export function getDeviceAnchorWorld(device: Device): DevicePosition {
  return { x: device.position.x, y: device.position.y };
}

export function getConnectionWorldSegment(
  connection: Connection,
  devices: Device[],
): { source: DevicePosition; target: DevicePosition } | null {
  const sourceDevice = devices.find((d) => d.id === connection.source.deviceId);
  const targetDevice = devices.find((d) => d.id === connection.target.deviceId);
  if (!sourceDevice || !targetDevice) return null;

  return {
    source: getDeviceAnchorWorld(sourceDevice),
    target: getDeviceAnchorWorld(targetDevice),
  };
}

export interface TopologySnapshot {
  devices: Device[];
  connections: Connection[];
}

export function cloneDevicesSnapshot(devices: Device[]): Device[] {
  return devices.map((device) => ({
    ...device,
    position: { ...device.position },
    vlans: device.vlans ? device.vlans.map((v) => ({ ...v })) : undefined,
    staticRoutes: device.staticRoutes
      ? device.staticRoutes.map((r) => ({ ...r }))
      : undefined,
    services: device.services
      ? (JSON.parse(JSON.stringify(device.services)) as Device['services'])
      : undefined,
    logs: device.logs ? device.logs.map((l) => ({ ...l })) : undefined,
    startupConfig: device.startupConfig
      ? (JSON.parse(JSON.stringify(device.startupConfig)) as Device['startupConfig'])
      : undefined,
    installedModules: device.installedModules
      ? { ...device.installedModules }
      : undefined,
    interfaces: device.interfaces.map((iface) => ({
      ...iface,
      supportedMedia: [...iface.supportedMedia],
      supportedCableTypes: [...iface.supportedCableTypes],
      trunkAllowedVlans: iface.trunkAllowedVlans
        ? [...iface.trunkAllowedVlans]
        : undefined,
    })),
    config: device.config ? { ...device.config } : undefined,
    metadata: device.metadata ? { ...device.metadata } : undefined,
  }));
}

export function cloneConnectionsSnapshot(connections: Connection[]): Connection[] {
  return connections.map((conn) => ({
    ...conn,
    source: { ...conn.source },
    target: { ...conn.target },
    bendPoints: conn.bendPoints ? conn.bendPoints.map((pt) => ({ ...pt })) : undefined,
  }));
}

function buildCopyName(sourceName: string, usedNames: Set<string>): string {
  const stripped = sourceName.replace(/-\d+$/, '');
  let index = 1;
  while (usedNames.has(`${stripped}-${index}`.toLowerCase())) {
    index += 1;
  }
  const next = `${stripped}-${index}`;
  usedNames.add(next.toLowerCase());
  return next;
}

export function cloneDevicesForPaste(
  sourceDevices: Device[],
  existingDevices: Device[],
  offset: CanvasPoint,
): Device[] {
  const usedNames = new Set(
    existingDevices.flatMap((d) => [d.name.toLowerCase(), d.hostname.toLowerCase()]),
  );

  return sourceDevices.map((source) => {
    const nextName = buildCopyName(source.name, usedNames);
    const nextHostname = nextName.replace(/\s+/g, '-');
    const nextPos = clampWorldPosition({
      x: source.position.x + offset.x,
      y: source.position.y + offset.y,
    });

    return {
      ...source,
      id: createId('dev'),
      name: nextName,
      hostname: nextHostname,
      position: nextPos,
      locked: false,
      vlans: source.vlans ? source.vlans.map((v) => ({ ...v })) : undefined,
      staticRoutes: source.staticRoutes
        ? source.staticRoutes.map((r) => ({ ...r }))
        : undefined,
      services: source.services
        ? (JSON.parse(JSON.stringify(source.services)) as Device['services'])
        : undefined,
      logs: source.logs ? source.logs.map((l) => ({ ...l })) : undefined,
      startupConfig: source.startupConfig
        ? (JSON.parse(JSON.stringify(source.startupConfig)) as Device['startupConfig'])
        : undefined,
      installedModules: source.installedModules
        ? { ...source.installedModules }
        : undefined,
      interfaces: source.interfaces.map((iface) => ({
        ...iface,
        id: createId('if'),
        supportedMedia: [...iface.supportedMedia],
        supportedCableTypes: [...iface.supportedCableTypes],
        trunkAllowedVlans: iface.trunkAllowedVlans
          ? [...iface.trunkAllowedVlans]
          : undefined,
        operationalState: 'down',
        connectionState: 'disconnected',
        status: iface.adminState === 'down' ? 'admin-down' : 'down',
        connectedConnectionId: null,
        connectedDeviceId: null,
        connectedInterfaceId: null,
      })),
      config: source.config
        ? {
            ...source.config,
            hostname: nextHostname,
          }
        : {
            hostname: nextHostname,
          },
      metadata: source.metadata ? { ...source.metadata } : undefined,
    };
  });
}
