import { getDeviceModelById } from '../devices';
import { runPingSimulation } from '../simulation';
import type { Device, NetworkProject } from '../../types';

export interface DiscoveredDeviceNode {
  deviceId: string;
  hostname: string;
  modelName: string;
  category: string;
  hopDistance: number;
  l2Connected: boolean;
  l3Reachable: boolean;
  ipAddresses: string[];
  macAddresses: string[];
  vlans: number[];
  discoveryMethod: 'Seed' | 'L2 Neighbor' | 'L3 Reachable' | 'Multi-Hop Link';
  pathFromSeed: string[];
}

export interface UnreachableDeviceNode {
  deviceId: string;
  hostname: string;
  modelName: string;
  category: string;
  reason: string;
}

export interface DiscoveredLinkRecord {
  connectionId: string;
  sourceHostname: string;
  sourceInterface: string;
  targetHostname: string;
  targetInterface: string;
  cableType: string;
  speedMbps: number;
}

export interface NetworkDiscoveryReport {
  projectId: string;
  projectName: string;
  seedDeviceId: string;
  seedHostname: string;
  discoveredAt: string;
  totalProjectDevices: number;
  discoveredCount: number;
  unreachableCount: number;
  discoveredNodes: DiscoveredDeviceNode[];
  unreachableNodes: UnreachableDeviceNode[];
  discoveredLinks: DiscoveredLinkRecord[];
  vlansObserved: Array<{ vlanId: number; names: string[]; deviceCount: number }>;
}

function getDeviceActiveIps(dev: Device): string[] {
  return dev.interfaces
    .filter((i) => i.adminState === 'up' && Boolean(i.ipAddress))
    .map((i) => `${i.ipAddress}${i.subnetMask ? ` (${i.name})` : ''}`);
}

function getPrimaryValidIp(dev: Device): string | undefined {
  return dev.interfaces.find((i) => i.adminState === 'up' && Boolean(i.ipAddress))?.ipAddress;
}

export function runSimulatedNetworkDiscovery(
  project: NetworkProject | null,
  explicitSeedDeviceId?: string,
): NetworkDiscoveryReport | null {
  if (!project || project.devices.length === 0) return null;

  const deviceMap = new Map(project.devices.map((d) => [d.id, d]));
  const seed =
    (explicitSeedDeviceId ? deviceMap.get(explicitSeedDeviceId) : undefined) ??
    project.devices.find(
      (d) =>
        d.powerState === 'on' &&
        (d.category === 'router' || d.category === 'switch' || d.category === 'endpoint'),
    ) ??
    project.devices[0];

  const adjacency = new Map<
    string,
    Array<{
      neighborId: string;
      connectionId: string;
      srcIface: string;
      dstIface: string;
      cableType: string;
      speedMbps: number;
    }>
  >();

  for (const conn of project.connections) {
    if (conn.status !== 'active') continue;
    const src = deviceMap.get(conn.source.deviceId);
    const dst = deviceMap.get(conn.target.deviceId);
    if (!src || !dst) continue;
    if (src.powerState !== 'on' || dst.powerState !== 'on') continue;
    const sIf = src.interfaces.find((i) => i.id === conn.source.interfaceId);
    const dIf = dst.interfaces.find((i) => i.id === conn.target.interfaceId);
    if (!sIf || !dIf) continue;
    if (sIf.adminState !== 'up' || dIf.adminState !== 'up') continue;
    if (sIf.operationalState !== 'up' || dIf.operationalState !== 'up') continue;

    const linkSpeed = conn.bandwidthMbps ?? Math.min(sIf.speedMbps || 1000, dIf.speedMbps || 1000);

    const listA = adjacency.get(src.id) ?? [];
    listA.push({
      neighborId: dst.id,
      connectionId: conn.id,
      srcIface: sIf.name,
      dstIface: dIf.name,
      cableType: conn.cableType,
      speedMbps: linkSpeed,
    });
    adjacency.set(src.id, listA);

    const listB = adjacency.get(dst.id) ?? [];
    listB.push({
      neighborId: src.id,
      connectionId: conn.id,
      srcIface: dIf.name,
      dstIface: sIf.name,
      cableType: conn.cableType,
      speedMbps: linkSpeed,
    });
    adjacency.set(dst.id, listB);
  }

  // BFS strictly over active links starting from Seed device
  const visitedHop = new Map<string, { hops: number; path: string[] }>();
  const discoveredLinksMap = new Map<string, DiscoveredLinkRecord>();

  if (seed.powerState === 'on') {
    const queue: Array<{ id: string; hops: number; path: string[] }> = [
      { id: seed.id, hops: 0, path: [seed.hostname] },
    ];
    visitedHop.set(seed.id, { hops: 0, path: [seed.hostname] });

    while (queue.length > 0) {
      const cur = queue.shift()!;
      const edges = adjacency.get(cur.id) ?? [];
      for (const edge of edges) {
        const curDev = deviceMap.get(cur.id)!;
        const nbDev = deviceMap.get(edge.neighborId)!;
        if (!discoveredLinksMap.has(edge.connectionId)) {
          discoveredLinksMap.set(edge.connectionId, {
            connectionId: edge.connectionId,
            sourceHostname: curDev.hostname,
            sourceInterface: edge.srcIface,
            targetHostname: nbDev.hostname,
            targetInterface: edge.dstIface,
            cableType: edge.cableType,
            speedMbps: edge.speedMbps,
          });
        }
        if (!visitedHop.has(edge.neighborId)) {
          const nextPath = [...cur.path, nbDev.hostname];
          visitedHop.set(edge.neighborId, { hops: cur.hops + 1, path: nextPath });
          queue.push({ id: edge.neighborId, hops: cur.hops + 1, path: nextPath });
        }
      }
    }
  }

  const discoveredNodes: DiscoveredDeviceNode[] = [];
  const unreachableNodes: UnreachableDeviceNode[] = [];
  const vlanTracker = new Map<number, { names: Set<string>; deviceIds: Set<string> }>();

  const seedHasIp = Boolean(getPrimaryValidIp(seed));

  for (const dev of project.devices) {
    const modelName = getDeviceModelById(dev.modelId)?.modelName ?? dev.modelId;
    const visit = visitedHop.get(dev.id);
    if (!visit) {
      let reason = 'Disconnected from active discovery path (no operational link path from seed)';
      if (dev.powerState !== 'on') {
        reason = 'Device is powered off';
      } else if (
        !project.connections.some((c) => c.source.deviceId === dev.id || c.target.deviceId === dev.id)
      ) {
        reason = 'Device has no physical cables connected';
      } else if (
        project.connections.some(
          (c) =>
            (c.source.deviceId === dev.id || c.target.deviceId === dev.id) &&
            c.status !== 'active',
        )
      ) {
        reason = 'Connected link is faulted or disconnected';
      } else if (
        dev.interfaces.every((i) => i.adminState === 'down' || i.operationalState === 'down')
      ) {
        reason = 'All interfaces on device are shutdown / down';
      }

      unreachableNodes.push({
        deviceId: dev.id,
        hostname: dev.hostname,
        modelName,
        category: dev.category,
        reason,
      });
      continue;
    }

    let l3Reachable = dev.id === seed.id;
    const targetIp = getPrimaryValidIp(dev);
    if (dev.id !== seed.id && seedHasIp && targetIp) {
      const ping = runPingSimulation(project, {
        sourceDeviceId: seed.id,
        target: targetIp,
        count: 1,
      });
      l3Reachable = ping.status === 'completed' && ping.packetsDelivered > 0;
    }

    const devVlans = new Set<number>();
    for (const v of dev.vlans ?? []) {
      if (v.status === 'active') {
        devVlans.add(v.id);
        const rec = vlanTracker.get(v.id) ?? { names: new Set(), deviceIds: new Set() };
        rec.names.add(v.name);
        rec.deviceIds.add(dev.id);
        vlanTracker.set(v.id, rec);
      }
    }
    for (const iface of dev.interfaces) {
      if (iface.vlanId) {
        devVlans.add(iface.vlanId);
        const rec = vlanTracker.get(iface.vlanId) ?? { names: new Set(), deviceIds: new Set() };
        rec.deviceIds.add(dev.id);
        vlanTracker.set(iface.vlanId, rec);
      }
    }

    discoveredNodes.push({
      deviceId: dev.id,
      hostname: dev.hostname,
      modelName,
      category: dev.category,
      hopDistance: visit.hops,
      l2Connected: true,
      l3Reachable,
      ipAddresses: getDeviceActiveIps(dev),
      macAddresses: dev.interfaces.map((i) => i.macAddress).filter((m): m is string => Boolean(m)),
      vlans: [...devVlans].sort((a, b) => a - b),
      discoveryMethod:
        dev.id === seed.id
          ? 'Seed'
          : l3Reachable
            ? 'L3 Reachable'
            : visit.hops === 1
              ? 'L2 Neighbor'
              : 'Multi-Hop Link',
      pathFromSeed: visit.path,
    });
  }

  discoveredNodes.sort(
    (a, b) => a.hopDistance - b.hopDistance || a.hostname.localeCompare(b.hostname),
  );

  return {
    projectId: project.metadata.id,
    projectName: project.metadata.name,
    seedDeviceId: seed.id,
    seedHostname: seed.hostname,
    discoveredAt: new Date().toISOString(),
    totalProjectDevices: project.devices.length,
    discoveredCount: discoveredNodes.length,
    unreachableCount: unreachableNodes.length,
    discoveredNodes,
    unreachableNodes,
    discoveredLinks: [...discoveredLinksMap.values()],
    vlansObserved: [...vlanTracker.entries()]
      .sort(([a], [b]) => a - b)
      .map(([vlanId, info]) => ({
        vlanId,
        names: [...info.names],
        deviceCount: info.deviceIds.size,
      })),
  };
}
