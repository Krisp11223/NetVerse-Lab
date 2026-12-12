import { normalizeDeviceVlans } from '../devices/deviceConfig';
import type {
  Connection,
  Device,
  DeviceInterface,
  SimulationFailureReason,
} from '../../types';

export interface PeerLink {
  connection: Connection;
  peerDevice: Device;
  peerInterface: DeviceInterface;
}

export interface LinkCheckResult {
  ok: boolean;
  failureReason?: SimulationFailureReason;
  reason?: string;
}

export function isL2SwitchingDevice(device: Device): boolean {
  return (
    device.category === 'switch' ||
    device.category === 'wireless' ||
    device.modelId === 'iot-gateway' ||
    device.modelId.startsWith('gpon-') ||
    device.modelId === 'isp-media-converter'
  );
}

export function isL2Switchport(device: Device, iface: DeviceInterface): boolean {
  if (!isL2SwitchingDevice(device)) return false;
  if (iface.medium === 'console' || iface.medium === 'virtual') return false;
  if (iface.ipAddress && iface.mode === 'routed') return false;
  if (iface.ipAddress && !iface.switchportMode) return false;
  return true;
}

export function getPortAccessVlan(iface: DeviceInterface): number {
  return iface.vlanId ?? 1;
}

export function isVlanActiveOnDevice(device: Device, vlanId: number): boolean {
  if (vlanId === 1) return true;
  const vlans = normalizeDeviceVlans(device);
  const entry = vlans.find((v) => v.id === vlanId);
  return Boolean(entry && entry.status === 'active');
}

export function isVlanAllowedOnPort(
  device: Device,
  iface: DeviceInterface,
  vlanId: number,
): { allowed: boolean; reason?: string } {
  if (isL2SwitchingDevice(device) && !isVlanActiveOnDevice(device, vlanId)) {
    return {
      allowed: false,
      reason: `VLAN ${vlanId} is missing or suspended on ${device.hostname}.`,
    };
  }

  if (iface.switchportMode === 'trunk') {
    if (iface.trunkAllowedVlans && iface.trunkAllowedVlans.length > 0) {
      if (!iface.trunkAllowedVlans.includes(vlanId)) {
        return {
          allowed: false,
          reason: `VLAN ${vlanId} is not allowed on trunk port ${device.hostname} ${iface.name}.`,
        };
      }
    }
    return { allowed: true };
  }

  // Access or default port
  const portVlan = getPortAccessVlan(iface);
  if (portVlan !== vlanId) {
    return {
      allowed: false,
      reason: `Port ${device.hostname} ${iface.name} is in access VLAN ${portVlan}, rejecting VLAN ${vlanId}.`,
    };
  }

  return { allowed: true };
}

export function findPeerLink(
  deviceId: string,
  interfaceId: string,
  deviceMap: Map<string, Device>,
  connections: Connection[],
): PeerLink | null {
  for (const conn of connections) {
    if (conn.source.deviceId === deviceId && conn.source.interfaceId === interfaceId) {
      const peerDevice = deviceMap.get(conn.target.deviceId);
      const peerInterface = peerDevice?.interfaces.find(
        (i) => i.id === conn.target.interfaceId,
      );
      if (peerDevice && peerInterface) {
        return { connection: conn, peerDevice, peerInterface };
      }
    }
    if (conn.target.deviceId === deviceId && conn.target.interfaceId === interfaceId) {
      const peerDevice = deviceMap.get(conn.source.deviceId);
      const peerInterface = peerDevice?.interfaces.find(
        (i) => i.id === conn.source.interfaceId,
      );
      if (peerDevice && peerInterface) {
        return { connection: conn, peerDevice, peerInterface };
      }
    }
  }
  return null;
}

export function validatePhysicalLinkTraversal(
  srcDev: Device,
  srcIface: DeviceInterface,
  peerLink: PeerLink | null,
  vlanId?: number,
  frameTagged?: boolean,
): LinkCheckResult {
  if (srcDev.powerState !== 'on') {
    return {
      ok: false,
      failureReason: 'INTERFACE_DOWN',
      reason: `Device ${srcDev.hostname} is powered off.`,
    };
  }

  if (srcIface.adminState !== 'up') {
    return {
      ok: false,
      failureReason: 'INTERFACE_DOWN',
      reason: `Interface ${srcDev.hostname} ${srcIface.name} is administratively shut down.`,
    };
  }

  if (!peerLink) {
    return {
      ok: false,
      failureReason: 'LINK_DOWN',
      reason: `No physical cable connected to ${srcDev.hostname} ${srcIface.name}.`,
    };
  }

  const { connection, peerDevice, peerInterface } = peerLink;

  if (connection.status !== 'active') {
    return {
      ok: false,
      failureReason: 'LINK_DOWN',
      reason: `Cable ${srcDev.hostname}:${srcIface.name} ↔ ${peerDevice.hostname}:${peerInterface.name} is ${connection.status}.`,
    };
  }

  if (peerDevice.powerState !== 'on') {
    return {
      ok: false,
      failureReason: 'INTERFACE_DOWN',
      reason: `Peer device ${peerDevice.hostname} is powered off.`,
    };
  }

  if (peerInterface.adminState !== 'up') {
    return {
      ok: false,
      failureReason: 'INTERFACE_DOWN',
      reason: `Peer interface ${peerDevice.hostname} ${peerInterface.name} is administratively down.`,
    };
  }

  // Check native/access VLAN mismatch when both ends are L2 switchports in access mode
  if (
    isL2Switchport(srcDev, srcIface) &&
    isL2Switchport(peerDevice, peerInterface) &&
    srcIface.switchportMode !== 'trunk' &&
    peerInterface.switchportMode !== 'trunk'
  ) {
    const srcVlan = getPortAccessVlan(srcIface);
    const dstVlan = getPortAccessVlan(peerInterface);
    if (srcVlan !== dstVlan) {
      return {
        ok: false,
        failureReason: 'VLAN_MISMATCH',
        reason: `Native/access VLAN mismatch between ${srcDev.hostname}:${srcIface.name} (VLAN ${srcVlan}) and ${peerDevice.hostname}:${peerInterface.name} (VLAN ${dstVlan}).`,
      };
    }
  }

  if (
    vlanId !== undefined &&
    isL2Switchport(peerDevice, peerInterface) &&
    frameTagged &&
    peerInterface.switchportMode !== 'trunk'
  ) {
    const dstVlan = getPortAccessVlan(peerInterface);
    if (dstVlan !== vlanId) {
      return {
        ok: false,
        failureReason: 'VLAN_MISMATCH',
        reason: `Tagged VLAN ${vlanId} frame rejected by access port ${peerDevice.hostname} ${peerInterface.name} (VLAN ${dstVlan}).`,
      };
    }
  }

  if (
    vlanId !== undefined &&
    isL2Switchport(peerDevice, peerInterface) &&
    (frameTagged ||
      isL2Switchport(srcDev, srcIface) ||
      peerInterface.switchportMode === 'trunk')
  ) {
    const allowedCheck = isVlanAllowedOnPort(peerDevice, peerInterface, vlanId);
    if (!allowedCheck.allowed) {
      return {
        ok: false,
        failureReason: 'VLAN_MISMATCH',
        reason: allowedCheck.reason,
      };
    }
  }

  return { ok: true };
}

export function getLinkLatencyMs(connection: Connection): number {
  if (typeof connection.latencyMs === 'number' && Number.isFinite(connection.latencyMs)) {
    return Math.max(0.5, Number(connection.latencyMs.toFixed(2)));
  }
  switch (connection.cableType) {
    case 'fiber-single-mode':
    case 'fiber-multi-mode':
      return 1;
    case 'serial-dce':
    case 'serial-dte':
      return 8;
    case 'wireless':
      return 4;
    default:
      return 2;
  }
}
