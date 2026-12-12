import {
  getDeviceModelById,
  normalizeDeviceServices,
  normalizeDeviceVlans,
} from '../devices';
import type {
  ArpCacheEntry,
  Connection,
  Device,
  DeviceInterface,
  DhcpLeaseRecord,
  DhcpPoolEntry,
  InterfaceTrafficStats,
  MacTableEntry,
  NatTranslationEntry,
  NetworkProject,
  Packet,
  PacketProtocol,
  RoutingDecisionTrace,
  SimulationDevicePatch,
  SimulationDeviceStateChange,
  SimulationEvent,
  SimulationFailureReason,
  SimulationHopAction,
  SimulationHopStep,
  SimulationNetworkLogEntry,
  SimulationNetworkStateSnapshot,
  SimulationResult,
} from '../../types';
import {
  BROADCAST_IPV4,
  BROADCAST_MAC,
  evaluateDeviceAcl,
  getNetworkAddress,
  intToIpv4,
  ipv4ToInt,
  isBroadcastIpForInterface,
  isHostCapableRoutingDevice,
  isInterfaceL3Active,
  isIpInSubnet,
  isUsableInterfaceIp,
  isValidIpv4,
  lookupIpv4Route,
  maskToCidr,
} from './ipUtils';
import {
  findPeerLink,
  getLinkLatencyMs,
  getPortAccessVlan,
  isL2Switchport,
  isVlanActiveOnDevice,
  isVlanAllowedOnPort,
  validatePhysicalLinkTraversal,
} from './topologyGraph';

export interface PingSimulationOptions {
  sourceDeviceId: string;
  target: string;
  count?: number;
  initialTtl?: number;
  packetSizeBytes?: number;
  intervalMs?: number;
  sourceInterfaceId?: string;
}

export interface DhcpSimulationOptions {
  clientDeviceId: string;
  clientInterfaceId?: string;
}

export interface DnsSimulationOptions {
  clientDeviceId: string;
  hostname: string;
  recordType?: 'A' | 'CNAME' | 'PTR';
}

export interface TransportSimulationOptions {
  sourceDeviceId: string;
  target: string;
  protocol: 'TCP' | 'UDP';
  operation?: 'tcp' | 'udp' | 'http';
  destinationPort: number;
  sourcePort?: number;
  count?: number;
  packetSizeBytes?: number;
  intervalMs?: number;
  payloadSummary?: string;
}

export interface EthernetSimulationOptions {
  sourceDeviceId: string;
  targetDeviceId?: string;
  sourceInterfaceId?: string;
  destinationMac?: string;
  vlanId?: number;
  count?: number;
  packetSizeBytes?: number;
  intervalMs?: number;
}

export interface ArpSimulationOptions {
  sourceDeviceId: string;
  targetIp: string;
  sourceInterfaceId?: string;
  count?: number;
  intervalMs?: number;
}

export interface TracerouteSimulationOptions {
  sourceDeviceId: string;
  target: string;
  maxHops?: number;
}

export function createEmptyNetworkState(): SimulationNetworkStateSnapshot {
  return {
    macTablesByDeviceId: {},
    arpCachesByDeviceId: {},
    interfaceStatsByKey: {},
    natTablesByDeviceId: {},
    dhcpLeasesByServerId: {},
    routingDecisions: [],
    deviceStateChanges: [],
    networkLogs: [],
  };
}

function cloneNetworkState(
  state?: SimulationNetworkStateSnapshot,
): SimulationNetworkStateSnapshot {
  if (!state) return createEmptyNetworkState();
  return {
    macTablesByDeviceId: Object.fromEntries(
      Object.entries(state.macTablesByDeviceId).map(([k, v]) => [k, v.map((e) => ({ ...e }))]),
    ),
    arpCachesByDeviceId: Object.fromEntries(
      Object.entries(state.arpCachesByDeviceId).map(([k, v]) => [k, v.map((e) => ({ ...e }))]),
    ),
    interfaceStatsByKey: Object.fromEntries(
      Object.entries(state.interfaceStatsByKey).map(([k, v]) => [k, { ...v }]),
    ),
    natTablesByDeviceId: Object.fromEntries(
      Object.entries(state.natTablesByDeviceId).map(([k, v]) => [k, v.map((e) => ({ ...e }))]),
    ),
    dhcpLeasesByServerId: Object.fromEntries(
      Object.entries(state.dhcpLeasesByServerId).map(([k, v]) => [k, v.map((e) => ({ ...e }))]),
    ),
    routingDecisions: [],
    deviceStateChanges: [],
    networkLogs: [],
  };
}

function clonePacket(packet: Packet): Packet {
  return JSON.parse(JSON.stringify(packet)) as Packet;
}

function getDeterministicMac(device: Device, iface: DeviceInterface): string {
  if (iface.macAddress) return iface.macAddress.toUpperCase();
  const hash = (device.id + ':' + iface.id)
    .split('')
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const b4 = ((hash >>> 16) & 0xff).toString(16).padStart(2, '0').toUpperCase();
  const b5 = ((hash >>> 8) & 0xff).toString(16).padStart(2, '0').toUpperCase();
  const b6 = (hash & 0xff).toString(16).padStart(2, '0').toUpperCase();
  return `02:4E:56:${b4}:${b5}:${b6}`;
}

function identifyAppProtocol(
  protocol: 'TCP' | 'UDP',
  port: number,
): 'DHCP' | 'DNS' | 'HTTP' | 'HTTPS' | 'FTP' | 'CUSTOM' {
  if (protocol === 'UDP' && (port === 67 || port === 68)) return 'DHCP';
  if (port === 53) return 'DNS';
  if (protocol === 'TCP' && port === 80) return 'HTTP';
  if (protocol === 'TCP' && port === 443) return 'HTTPS';
  if (protocol === 'TCP' && port === 21) return 'FTP';
  return 'CUSTOM';
}

interface L2ArrivalContext {
  device: Device;
  iface: DeviceInterface;
  vlanId: number;
  packet: Packet;
  timestampMs: number;
}

class DeterministicSimulationContext {
  readonly devices: Device[];
  readonly connections: Connection[];
  readonly deviceMap: Map<string, Device>;
  readonly state: SimulationNetworkStateSnapshot;
  readonly events: SimulationEvent[] = [];
  readonly hops: SimulationHopStep[] = [];
  readonly packets: Packet[] = [];
  readonly devicePatches: SimulationDevicePatch[] = [];

  private idSeq = 0;
  private natPortSeq = 40000;
  private clockMs = 0;
  private lastFailureReason: SimulationFailureReason | undefined;

  constructor(
    project: Pick<NetworkProject, 'devices' | 'connections'>,
    initialState?: SimulationNetworkStateSnapshot,
  ) {
    this.devices = project.devices;
    this.connections = project.connections;
    this.deviceMap = new Map(project.devices.map((d) => [d.id, d]));
    this.state = cloneNetworkState(initialState);

    // Offset natPortSeq past any existing PAT ports so entries never collide
    const existingMaxPort = Object.values(this.state.natTablesByDeviceId)
      .flat()
      .reduce((max, entry) => Math.max(max, entry.insideGlobalPort), 40000);
    this.natPortSeq = existingMaxPort + 1;
  }

  get currentClockMs(): number {
    return Number(this.clockMs.toFixed(2));
  }

  get failureReason(): SimulationFailureReason | undefined {
    return this.lastFailureReason;
  }

  setFailure(reason: SimulationFailureReason) {
    this.lastFailureReason = reason;
  }

  nextId(prefix: string): string {
    this.idSeq += 1;
    return `${prefix}-${this.idSeq}`;
  }

  private statsKey(deviceId: string, interfaceId: string): string {
    return `${deviceId}:${interfaceId}`;
  }

  private ensureStats(deviceId: string, interfaceId: string): InterfaceTrafficStats {
    const key = this.statsKey(deviceId, interfaceId);
    if (!this.state.interfaceStatsByKey[key]) {
      this.state.interfaceStatsByKey[key] = {
        rxPackets: 0,
        txPackets: 0,
        rxBytes: 0,
        txBytes: 0,
        droppedPackets: 0,
        errorPackets: 0,
        broadcastPackets: 0,
      };
    }
    return this.state.interfaceStatsByKey[key];
  }

  recordTx(deviceId: string, interfaceId: string, sizeBytes: number, isBroadcast: boolean) {
    const s = this.ensureStats(deviceId, interfaceId);
    s.txPackets += 1;
    s.txBytes += sizeBytes;
    if (isBroadcast) s.broadcastPackets += 1;
  }

  recordRx(deviceId: string, interfaceId: string, sizeBytes: number, isBroadcast: boolean) {
    const s = this.ensureStats(deviceId, interfaceId);
    s.rxPackets += 1;
    s.rxBytes += sizeBytes;
    if (isBroadcast) s.broadcastPackets += 1;
  }

  recordDropStat(deviceId: string, interfaceId?: string) {
    if (!interfaceId) return;
    const s = this.ensureStats(deviceId, interfaceId);
    s.droppedPackets += 1;
    s.errorPackets += 1;
  }

  addLog(
    device: Device,
    severity: 'info' | 'warning' | 'error',
    source: SimulationNetworkLogEntry['source'],
    message: string,
  ) {
    this.state.networkLogs.push({
      id: this.nextId('simlog'),
      timestamp: new Date().toISOString(),
      deviceId: device.id,
      deviceHostname: device.hostname,
      severity,
      source,
      message,
    });
  }

  addStateChange(
    device: Device,
    field: string,
    value: string,
    reason: string,
    interfaceId?: string,
  ) {
    this.state.deviceStateChanges.push({
      deviceId: device.id,
      deviceHostname: device.hostname,
      interfaceId,
      field,
      value,
      reason,
    });
  }

  recordEvent(
    type: SimulationEvent['type'],
    timestampMs: number,
    message: string,
    opts?: {
      packetId?: string;
      deviceId?: string;
      interfaceId?: string;
      connectionId?: string;
      failureReason?: SimulationFailureReason;
      details?: Record<string, unknown>;
    },
  ) {
    this.events.push({
      id: this.nextId('ev'),
      timestampMs: Number(timestampMs.toFixed(2)),
      type,
      packetId: opts?.packetId,
      deviceId: opts?.deviceId,
      interfaceId: opts?.interfaceId,
      connectionId: opts?.connectionId,
      failureReason: opts?.failureReason,
      message,
      details: opts?.details,
    });
  }

  recordHop(
    action: SimulationHopAction,
    timestampMs: number,
    packet: Packet,
    device: Device,
    summary: string,
    opts?: {
      ingressIface?: DeviceInterface;
      egressIface?: DeviceInterface;
      connectionId?: string;
      nextDeviceId?: string;
      failureReason?: SimulationFailureReason;
      routingDecision?: RoutingDecisionTrace;
    },
  ) {
    const step: SimulationHopStep = {
      stepIndex: this.hops.length + 1,
      timestampMs: Number(timestampMs.toFixed(2)),
      packetId: packet.id,
      protocol: packet.protocol,
      deviceId: device.id,
      deviceHostname: device.hostname,
      ingressInterfaceId: opts?.ingressIface?.id,
      ingressInterfaceName: opts?.ingressIface?.name,
      egressInterfaceId: opts?.egressIface?.id,
      egressInterfaceName: opts?.egressIface?.name,
      connectionId: opts?.connectionId,
      nextDeviceId: opts?.nextDeviceId,
      action,
      summary,
      failureReason: opts?.failureReason,
      packetSnapshot: clonePacket(packet),
      routingDecision: opts?.routingDecision,
    };
    this.hops.push(step);
  }

  dropPacket(
    packet: Packet,
    timestampMs: number,
    device: Device,
    reason: SimulationFailureReason,
    message: string,
    opts?: {
      ingressIface?: DeviceInterface;
      egressIface?: DeviceInterface;
      connectionId?: string;
      routingDecision?: RoutingDecisionTrace;
    },
  ) {
    this.setFailure(reason);
    packet.status = 'dropped';
    packet.failureReason = reason;
    this.recordDropStat(device.id, opts?.egressIface?.id ?? opts?.ingressIface?.id);
    this.recordHop('dropped', timestampMs, packet, device, message, {
      ingressIface: opts?.ingressIface,
      egressIface: opts?.egressIface,
      connectionId: opts?.connectionId,
      failureReason: reason,
      routingDecision: opts?.routingDecision,
    });
    this.recordEvent('packet-dropped', timestampMs, `[${reason}] ${message}`, {
      packetId: packet.id,
      deviceId: device.id,
      interfaceId: opts?.egressIface?.id ?? opts?.ingressIface?.id,
      connectionId: opts?.connectionId,
      failureReason: reason,
    });
    this.addLog(device, 'error', 'system', `[${reason}] ${message}`);
  }

  learnMac(
    switchDevice: Device,
    vlanId: number,
    macAddress: string,
    ingressIface: DeviceInterface,
    timestampMs: number,
  ) {
    const table = this.state.macTablesByDeviceId[switchDevice.id] ?? [];
    const upperMac = macAddress.toUpperCase();
    const existingIdx = table.findIndex(
      (entry) => entry.vlanId === vlanId && entry.macAddress.toUpperCase() === upperMac,
    );
    const nextEntry: MacTableEntry = {
      macAddress: upperMac,
      vlanId,
      interfaceId: ingressIface.id,
      interfaceName: ingressIface.name,
      type: 'dynamic',
      learnedAtMs: Number(timestampMs.toFixed(2)),
    };

    const changed =
      existingIdx === -1 || table[existingIdx].interfaceId !== ingressIface.id;

    if (existingIdx >= 0) {
      table[existingIdx] = nextEntry;
    } else {
      table.push(nextEntry);
    }
    this.state.macTablesByDeviceId[switchDevice.id] = table;

    if (changed) {
      this.addStateChange(
        switchDevice,
        `MAC Table (VLAN ${vlanId})`,
        `${upperMac} -> ${ingressIface.name}`,
        'Dynamic L2 MAC address learning',
        ingressIface.id,
      );
      this.recordEvent(
        'protocol-state-changed',
        timestampMs,
        `${switchDevice.hostname} learned MAC ${upperMac} on ${ingressIface.name} (VLAN ${vlanId}).`,
        { deviceId: switchDevice.id, interfaceId: ingressIface.id },
      );
    }
  }

  lookupMacPort(switchDevice: Device, vlanId: number, macAddress: string): string | null {
    const table = this.state.macTablesByDeviceId[switchDevice.id] ?? [];
    const upperMac = macAddress.toUpperCase();
    const match = table.find(
      (entry) => entry.vlanId === vlanId && entry.macAddress.toUpperCase() === upperMac,
    );
    return match ? match.interfaceId : null;
  }

  setArpEntry(
    device: Device,
    ipAddress: string,
    macAddress: string,
    iface: DeviceInterface,
    state: 'reachable' | 'failed',
    timestampMs: number,
  ) {
    const cache = this.state.arpCachesByDeviceId[device.id] ?? [];
    const entry: ArpCacheEntry = {
      ipAddress,
      macAddress: macAddress.toUpperCase(),
      interfaceId: iface.id,
      interfaceName: iface.name,
      state,
      updatedAtMs: Number(timestampMs.toFixed(2)),
    };
    const idx = cache.findIndex((e) => e.ipAddress === ipAddress);
    if (idx >= 0) {
      cache[idx] = entry;
    } else {
      cache.push(entry);
    }
    this.state.arpCachesByDeviceId[device.id] = cache;
    this.addStateChange(
      device,
      `ARP (${ipAddress})`,
      state === 'reachable' ? `${entry.macAddress} (${iface.name})` : 'FAILED',
      state === 'reachable' ? 'ARP resolution succeeded' : 'ARP resolution timed out',
      iface.id,
    );
  }

  getArpEntry(device: Device, ipAddress: string): ArpCacheEntry | undefined {
    return (this.state.arpCachesByDeviceId[device.id] ?? []).find(
      (e) => e.ipAddress === ipAddress && e.state === 'reachable',
    );
  }

  /**
   * Event-driven Layer 2 propagation from a device egress port across switches/VLANs/trunks
   * until all reachable Layer 3 endpoints (or L3 switch SVIs) receive the frame.
   */
  propagateEthernetFrame(params: {
    originDevice: Device;
    originInterface: DeviceInterface;
    packet: Packet;
    startTimeMs: number;
    vlanId?: number;
    tagged?: boolean;
  }): {
    arrivals: L2ArrivalContext[];
    linkFailure?: { reason: SimulationFailureReason; message: string; device: Device; iface: DeviceInterface };
    vlanMismatchFailure?: { reason: SimulationFailureReason; message: string; device: Device; iface: DeviceInterface };
    endTimeMs: number;
  } {
    const arrivals: L2ArrivalContext[] = [];
    let endTimeMs = params.startTimeMs;
    let firstLinkFailure:
      | { reason: SimulationFailureReason; message: string; device: Device; iface: DeviceInterface }
      | undefined;
    let vlanMismatchFailure:
      | { reason: SimulationFailureReason; message: string; device: Device; iface: DeviceInterface }
      | undefined;

    interface QueueItem {
      seq: number;
      timeMs: number;
      fromDevice: Device;
      fromIface: DeviceInterface;
      vlanId: number;
      tagged: boolean;
      packet: Packet;
    }

    let qSeq = 0;
    const queue: QueueItem[] = [];
    const visitedSwitches = new Set<string>();

    // Determine initial VLAN when leaving origin port
    const initialVlan =
      params.vlanId ??
      (isL2Switchport(params.originDevice, params.originInterface) ||
      params.originInterface.vlanId
        ? getPortAccessVlan(params.originInterface)
        : 1);

    const isOriginSwitchport = isL2Switchport(
      params.originDevice,
      params.originInterface,
    );
    const initialTagged =
      params.tagged ?? (isOriginSwitchport && params.originInterface.switchportMode === 'trunk');

    // Special case: L3 switch originating via virtual SVI interface
    if (
      params.originInterface.medium === 'virtual' &&
      params.originInterface.vlanId &&
      params.originDevice.category === 'switch'
    ) {
      const sviVlan = params.originInterface.vlanId;
      const candidatePorts = params.originDevice.interfaces.filter((p) => {
        if (p.id === params.originInterface.id) return false;
        if (!isL2Switchport(params.originDevice, p)) return false;
        if (p.adminState !== 'up' || p.operationalState !== 'up') return false;
        return isVlanAllowedOnPort(params.originDevice, p, sviVlan).allowed;
      });

      const destMac = params.packet.ethernet?.destinationMac ?? BROADCAST_MAC;
      const knownPortId =
        destMac !== BROADCAST_MAC
          ? this.lookupMacPort(params.originDevice, sviVlan, destMac)
          : null;
      const egressPorts = knownPortId
        ? candidatePorts.filter((p) => p.id === knownPortId)
        : candidatePorts;

      if (egressPorts.length === 0) {
        firstLinkFailure = {
          reason: 'LINK_DOWN',
          message: `No active switchports in VLAN ${sviVlan} on ${params.originDevice.hostname} for SVI ${params.originInterface.name}.`,
          device: params.originDevice,
          iface: params.originInterface,
        };
      } else {
        for (const port of egressPorts) {
          qSeq += 1;
          queue.push({
            seq: qSeq,
            timeMs: params.startTimeMs,
            fromDevice: params.originDevice,
            fromIface: port,
            vlanId: sviVlan,
            tagged: port.switchportMode === 'trunk',
            packet: clonePacket(params.packet),
          });
        }
      }
    } else {
      qSeq += 1;
      queue.push({
        seq: qSeq,
        timeMs: params.startTimeMs,
        fromDevice: params.originDevice,
        fromIface: params.originInterface,
        vlanId: initialVlan,
        tagged: initialTagged,
        packet: clonePacket(params.packet),
      });
    }

    while (queue.length > 0) {
      queue.sort((a, b) => (a.timeMs !== b.timeMs ? a.timeMs - b.timeMs : a.seq - b.seq));
      const item = queue.shift()!;

      const peerLink = findPeerLink(
        item.fromDevice.id,
        item.fromIface.id,
        this.deviceMap,
        this.connections,
      );

      const isFirstHop =
        item.fromDevice.id === params.originDevice.id &&
        item.fromIface.id === params.originInterface.id;

      const frameTagged =
        item.tagged ||
        (isL2Switchport(item.fromDevice, item.fromIface) &&
          item.fromIface.switchportMode === 'trunk');

      const linkCheck = validatePhysicalLinkTraversal(
        item.fromDevice,
        item.fromIface,
        peerLink,
        item.vlanId,
        frameTagged,
      );

      if (!linkCheck.ok || !peerLink) {
        const failureReason = linkCheck.failureReason ?? 'LINK_DOWN';
        const reasonMsg =
          linkCheck.reason ??
          `Link down on ${item.fromDevice.hostname} ${item.fromIface.name}.`;
        if (isFirstHop && !firstLinkFailure) {
          firstLinkFailure = {
            reason: failureReason,
            message: reasonMsg,
            device: item.fromDevice,
            iface: item.fromIface,
          };
        }
        if (failureReason === 'VLAN_MISMATCH' && !vlanMismatchFailure) {
          vlanMismatchFailure = {
            reason: failureReason,
            message: reasonMsg,
            device: item.fromDevice,
            iface: item.fromIface,
          };
        }
        // Record drop on direct unicast attempt or explicit VLAN mismatch
        if (isFirstHop || !item.packet.ethernet?.isBroadcast || failureReason === 'VLAN_MISMATCH') {
          this.dropPacket(item.packet, item.timeMs, item.fromDevice, failureReason, reasonMsg, {
            egressIface: item.fromIface,
            connectionId: peerLink?.connection.id,
          });
        }
        continue;
      }

      const latency = getLinkLatencyMs(peerLink.connection);
      const arrivalTime = Number((item.timeMs + latency).toFixed(2));
      endTimeMs = Math.max(endTimeMs, arrivalTime);

      const framePkt = item.packet;
      const isBcast = Boolean(framePkt.ethernet?.isBroadcast);
      this.recordTx(item.fromDevice.id, item.fromIface.id, framePkt.sizeBytes, isBcast);
      this.recordRx(
        peerLink.peerDevice.id,
        peerLink.peerInterface.id,
        framePkt.sizeBytes,
        isBcast,
      );

      if (!framePkt.pathDeviceIds) framePkt.pathDeviceIds = [params.originDevice.id];
      if (!framePkt.pathDeviceIds.includes(peerLink.peerDevice.id)) {
        framePkt.pathDeviceIds.push(peerLink.peerDevice.id);
      }

      const rxDev = peerLink.peerDevice;
      const rxIface = peerLink.peerInterface;

      // Record explicit directional link-traversal hop for live packet animation & per-packet trace
      this.recordHop(
        'l2-forward',
        arrivalTime,
        framePkt,
        item.fromDevice,
        `${item.fromDevice.hostname} forwarded ${framePkt.protocol} out ${item.fromIface.name} → ${rxDev.hostname} (${rxIface.name}).`,
        {
          egressIface: item.fromIface,
          connectionId: peerLink.connection.id,
          nextDeviceId: rxDev.id,
        },
      );
      this.recordEvent(
        'packet-forwarded',
        arrivalTime,
        `${item.fromDevice.hostname}:${item.fromIface.name} → ${rxDev.hostname}:${rxIface.name} (${framePkt.protocol})`,
        {
          packetId: framePkt.id,
          deviceId: item.fromDevice.id,
          interfaceId: item.fromIface.id,
          connectionId: peerLink.connection.id,
        },
      );

      if (isL2Switchport(rxDev, rxIface)) {
        const rxVlan =
          rxIface.switchportMode === 'trunk' ? item.vlanId : getPortAccessVlan(rxIface);

        if (!isVlanActiveOnDevice(rxDev, rxVlan)) {
          this.dropPacket(
            framePkt,
            arrivalTime,
            rxDev,
            'VLAN_MISMATCH',
            `VLAN ${rxVlan} is not active on ${rxDev.hostname}.`,
            { ingressIface: rxIface, connectionId: peerLink.connection.id },
          );
          continue;
        }

        const srcMac = framePkt.ethernet?.sourceMac ?? getDeterministicMac(item.fromDevice, item.fromIface);
        const dstMac = framePkt.ethernet?.destinationMac ?? BROADCAST_MAC;

        // 1. Dynamic MAC learning
        this.learnMac(rxDev, rxVlan, srcMac, rxIface, arrivalTime);
        this.recordHop(
          'l2-learn',
          arrivalTime,
          framePkt,
          rxDev,
          `${rxDev.hostname} learned ${srcMac} on ${rxIface.name} (VLAN ${rxVlan}).`,
          { ingressIface: rxIface, connectionId: peerLink.connection.id },
        );

        // 2. Check if L3 switch SVI owns dstMac or broadcast in rxVlan
        if (rxDev.ipRouting === true) {
          const matchingSvi = rxDev.interfaces.find(
            (i) =>
              i.medium === 'virtual' &&
              i.vlanId === rxVlan &&
              i.adminState === 'up' &&
              isUsableInterfaceIp(i) &&
              (dstMac === BROADCAST_MAC ||
                getDeterministicMac(rxDev, i) === dstMac.toUpperCase()),
          );
          if (matchingSvi) {
            arrivals.push({
              device: rxDev,
              iface: matchingSvi,
              vlanId: rxVlan,
              packet: clonePacket(framePkt),
              timestampMs: arrivalTime,
            });
            if (dstMac !== BROADCAST_MAC) {
              continue;
            }
          }
        }

        // Loop suppression on L2 switches during broadcast / unknown-unicast floods
        const visitKey = `${rxDev.id}:${rxVlan}`;
        if (visitedSwitches.has(visitKey)) {
          continue;
        }
        visitedSwitches.add(visitKey);

        // 3. Gather other active ports in same VLAN
        const peerSwitchports = rxDev.interfaces.filter((p) => {
          if (p.id === rxIface.id) return false;
          if (!isL2Switchport(rxDev, p)) return false;
          if (p.adminState !== 'up' || p.operationalState !== 'up') return false;
          return isVlanAllowedOnPort(rxDev, p, rxVlan).allowed;
        });

        if (dstMac === BROADCAST_MAC) {
          this.recordHop(
            'l2-flood',
            arrivalTime,
            framePkt,
            rxDev,
            `${rxDev.hostname} flooding broadcast frame across ${peerSwitchports.length} port(s) in VLAN ${rxVlan}.`,
            { ingressIface: rxIface, connectionId: peerLink.connection.id },
          );
          for (const outPort of peerSwitchports) {
            qSeq += 1;
            const outPkt = clonePacket(framePkt);
            if (outPkt.ethernet) {
              outPkt.ethernet.vlanId = rxVlan;
              outPkt.ethernet.tagged = outPort.switchportMode === 'trunk';
            }
            queue.push({
              seq: qSeq,
              timeMs: Number((arrivalTime + 0.5).toFixed(2)),
              fromDevice: rxDev,
              fromIface: outPort,
              vlanId: rxVlan,
              tagged: outPort.switchportMode === 'trunk',
              packet: outPkt,
            });
          }
        } else {
          const learnedPortId = this.lookupMacPort(rxDev, rxVlan, dstMac);
          const learnedPort = learnedPortId
            ? peerSwitchports.find((p) => p.id === learnedPortId)
            : undefined;

          if (learnedPort) {
            this.recordHop(
              'l2-forward',
              arrivalTime,
              framePkt,
              rxDev,
              `${rxDev.hostname} forwarded unicast frame for ${dstMac} out ${learnedPort.name} (VLAN ${rxVlan}).`,
              {
                ingressIface: rxIface,
                egressIface: learnedPort,
              },
            );
            qSeq += 1;
            const outPkt = clonePacket(framePkt);
            if (outPkt.ethernet) {
              outPkt.ethernet.vlanId = rxVlan;
              outPkt.ethernet.tagged = learnedPort.switchportMode === 'trunk';
            }
            queue.push({
              seq: qSeq,
              timeMs: Number((arrivalTime + 0.5).toFixed(2)),
              fromDevice: rxDev,
              fromIface: learnedPort,
              vlanId: rxVlan,
              tagged: learnedPort.switchportMode === 'trunk',
              packet: outPkt,
            });
          } else {
            this.recordHop(
              'l2-flood',
              arrivalTime,
              framePkt,
              rxDev,
              `${rxDev.hostname} MAC miss for ${dstMac} in VLAN ${rxVlan} — flooding ${peerSwitchports.length} port(s).`,
              { ingressIface: rxIface, connectionId: peerLink.connection.id },
            );
            for (const outPort of peerSwitchports) {
              qSeq += 1;
              const outPkt = clonePacket(framePkt);
              if (outPkt.ethernet) {
                outPkt.ethernet.vlanId = rxVlan;
                outPkt.ethernet.tagged = outPort.switchportMode === 'trunk';
              }
              queue.push({
                seq: qSeq,
                timeMs: Number((arrivalTime + 0.5).toFixed(2)),
                fromDevice: rxDev,
                fromIface: outPort,
                vlanId: rxVlan,
                tagged: outPort.switchportMode === 'trunk',
                packet: outPkt,
              });
            }
          }
        }
      } else {
        // Reached an L3 device interface / endpoint / router / firewall / server
        const dstMac = framePkt.ethernet?.destinationMac?.toUpperCase() ?? BROADCAST_MAC;
        const myMac = getDeterministicMac(rxDev, rxIface);
        if (dstMac === BROADCAST_MAC || dstMac === myMac) {
          arrivals.push({
            device: rxDev,
            iface: rxIface,
            vlanId: item.vlanId,
            packet: framePkt,
            timestampMs: arrivalTime,
          });
        }
      }
    }

    this.clockMs = Math.max(this.clockMs, endTimeMs);
    return {
      arrivals,
      linkFailure: firstLinkFailure,
      vlanMismatchFailure,
      endTimeMs,
    };
  }

  /**
   * Resolves next-hop MAC via ARP cache or live deterministic ARP Request/Reply exchange.
   */
  resolveArp(params: {
    senderDevice: Device;
    senderInterface: DeviceInterface;
    targetIp: string;
    startTimeMs: number;
  }): {
    ok: boolean;
    mac?: string;
    peerDevice?: Device;
    peerInterface?: DeviceInterface;
    failureReason?: SimulationFailureReason;
    failureMessage?: string;
    endTimeMs: number;
  } {
    if (params.targetIp === BROADCAST_IPV4 || isBroadcastIpForInterface(params.targetIp, params.senderInterface)) {
      return { ok: true, mac: BROADCAST_MAC, endTimeMs: params.startTimeMs };
    }

    // Check ARP cache first
    const cached = this.getArpEntry(params.senderDevice, params.targetIp);
    if (cached) {
      return {
        ok: true,
        mac: cached.macAddress,
        endTimeMs: params.startTimeMs,
      };
    }

    // Point-to-point serial links do not use Ethernet ARP
    if (params.senderInterface.medium === 'serial') {
      const peer = findPeerLink(
        params.senderDevice.id,
        params.senderInterface.id,
        this.deviceMap,
        this.connections,
      );
      if (!peer) {
        return {
          ok: false,
          failureReason: 'LINK_DOWN',
          failureMessage: `Serial link on ${params.senderDevice.hostname} ${params.senderInterface.name} is disconnected.`,
          endTimeMs: params.startTimeMs,
        };
      }
      return {
        ok: true,
        mac: getDeterministicMac(peer.peerDevice, peer.peerInterface),
        peerDevice: peer.peerDevice,
        peerInterface: peer.peerInterface,
        endTimeMs: params.startTimeMs,
      };
    }

    const senderMac = getDeterministicMac(params.senderDevice, params.senderInterface);
    const senderIp = params.senderInterface.ipAddress ?? '0.0.0.0';

    const arpReqPacket: Packet = {
      id: this.nextId('pkt'),
      protocol: 'ARP',
      sourceDeviceId: params.senderDevice.id,
      targetDeviceId: 'broadcast',
      sourceIp: senderIp,
      destinationIp: params.targetIp,
      sourceMac: senderMac,
      destinationMac: BROADCAST_MAC,
      sizeBytes: 42,
      createdAtMs: params.startTimeMs,
      status: 'in-transit',
      ethernet: {
        sourceMac: senderMac,
        destinationMac: BROADCAST_MAC,
        etherType: '0x0806',
        isBroadcast: true,
      },
      arp: {
        opcode: 'request',
        senderMac,
        senderIp,
        targetMac: '00:00:00:00:00:00',
        targetIp: params.targetIp,
      },
      pathDeviceIds: [params.senderDevice.id],
    };
    this.packets.push(arpReqPacket);

    this.recordHop(
      'arp-request',
      params.startTimeMs,
      arpReqPacket,
      params.senderDevice,
      `${params.senderDevice.hostname} sent ARP Who-has ${params.targetIp}? Tell ${senderIp} (${senderMac}).`,
      { egressIface: params.senderInterface },
    );
    this.recordEvent(
      'packet-created',
      params.startTimeMs,
      `ARP Request: Who has ${params.targetIp}? Tell ${senderIp}`,
      { packetId: arpReqPacket.id, deviceId: params.senderDevice.id, interfaceId: params.senderInterface.id },
    );

    const prop = this.propagateEthernetFrame({
      originDevice: params.senderDevice,
      originInterface: params.senderInterface,
      packet: arpReqPacket,
      startTimeMs: params.startTimeMs,
    });

    if (prop.linkFailure) {
      return {
        ok: false,
        failureReason: prop.linkFailure.reason,
        failureMessage: prop.linkFailure.message,
        endTimeMs: prop.endTimeMs,
      };
    }

    // Detect Duplicate IPv4 address conflicts on the broadcast domain
    const matchingResponders = prop.arrivals.filter(
      (arr) =>
        arr.device.powerState === 'on' &&
        arr.iface.adminState === 'up' &&
        arr.iface.ipAddress === params.targetIp,
    );
    const distinctTargetResponders = new Set(matchingResponders.map((r) => r.device.id));
    const senderConflict = isValidIpv4(senderIp)
      ? prop.arrivals.find(
          (arr) =>
            arr.device.id !== params.senderDevice.id &&
            arr.device.powerState === 'on' &&
            arr.iface.adminState === 'up' &&
            arr.iface.ipAddress === senderIp,
        )
      : undefined;

    if (distinctTargetResponders.size > 1 || senderConflict) {
      const conflictIp = distinctTargetResponders.size > 1 ? params.targetIp : senderIp;
      const conflictOwners =
        distinctTargetResponders.size > 1
          ? matchingResponders.map((r) => r.device.hostname).join(' & ')
          : `${params.senderDevice.hostname} & ${senderConflict!.device.hostname}`;
      const dupMsg = `Duplicate IPv4 address conflict detected for ${conflictIp} (${conflictOwners}) on L2 segment.`;
      arpReqPacket.status = 'dropped';
      arpReqPacket.failureReason = 'DUPLICATE_IP';
      this.dropPacket(arpReqPacket, prop.endTimeMs, params.senderDevice, 'DUPLICATE_IP', dupMsg, {
        egressIface: params.senderInterface,
      });
      return {
        ok: false,
        failureReason: 'DUPLICATE_IP',
        failureMessage: dupMsg,
        endTimeMs: prop.endTimeMs,
      };
    }

    const responder = matchingResponders[0];

    if (!responder) {
      if (prop.vlanMismatchFailure) {
        return {
          ok: false,
          failureReason: 'VLAN_MISMATCH',
          failureMessage: prop.vlanMismatchFailure.message,
          endTimeMs: prop.endTimeMs,
        };
      }
      this.setArpEntry(
        params.senderDevice,
        params.targetIp,
        '00:00:00:00:00:00',
        params.senderInterface,
        'failed',
        prop.endTimeMs,
      );
      arpReqPacket.status = 'dropped';
      arpReqPacket.failureReason = 'ARP_FAILED';
      const msg = `ARP resolution failed for ${params.targetIp} from ${params.senderDevice.hostname} (${params.senderInterface.name}): no reply on L2 segment.`;
      this.recordHop('dropped', prop.endTimeMs, arpReqPacket, params.senderDevice, msg, {
        egressIface: params.senderInterface,
        failureReason: 'ARP_FAILED',
      });
      this.recordEvent('packet-dropped', prop.endTimeMs, `[ARP_FAILED] ${msg}`, {
        packetId: arpReqPacket.id,
        deviceId: params.senderDevice.id,
        interfaceId: params.senderInterface.id,
        failureReason: 'ARP_FAILED',
      });
      return {
        ok: false,
        failureReason: 'ARP_FAILED',
        failureMessage: msg,
        endTimeMs: prop.endTimeMs,
      };
    }

    arpReqPacket.status = 'delivered';
    arpReqPacket.targetDeviceId = responder.device.id;

    // Responder learns requester IP -> MAC
    if (isValidIpv4(senderIp)) {
      this.setArpEntry(
        responder.device,
        senderIp,
        senderMac,
        responder.iface,
        'reachable',
        responder.timestampMs,
      );
    }

    const targetMac = getDeterministicMac(responder.device, responder.iface);
    const arpReplyPacket: Packet = {
      id: this.nextId('pkt'),
      protocol: 'ARP',
      sourceDeviceId: responder.device.id,
      targetDeviceId: params.senderDevice.id,
      sourceIp: params.targetIp,
      destinationIp: senderIp,
      sourceMac: targetMac,
      destinationMac: senderMac,
      sizeBytes: 42,
      createdAtMs: responder.timestampMs,
      status: 'in-transit',
      ethernet: {
        sourceMac: targetMac,
        destinationMac: senderMac,
        etherType: '0x0806',
        vlanId: responder.vlanId,
        isBroadcast: false,
      },
      arp: {
        opcode: 'reply',
        senderMac: targetMac,
        senderIp: params.targetIp,
        targetMac: senderMac,
        targetIp: senderIp,
      },
      pathDeviceIds: [responder.device.id],
    };
    this.packets.push(arpReplyPacket);

    this.recordHop(
      'arp-reply',
      responder.timestampMs,
      arpReplyPacket,
      responder.device,
      `${responder.device.hostname} sent ARP Reply: ${params.targetIp} is at ${targetMac}.`,
      { egressIface: responder.iface },
    );

    const replyProp = this.propagateEthernetFrame({
      originDevice: responder.device,
      originInterface: responder.iface,
      packet: arpReplyPacket,
      startTimeMs: responder.timestampMs,
      vlanId: responder.vlanId,
    });

    const returned = replyProp.arrivals.find(
      (a) => a.device.id === params.senderDevice.id && a.iface.id === params.senderInterface.id,
    );

    if (!returned) {
      return {
        ok: false,
        failureReason: replyProp.linkFailure?.reason ?? 'ARP_FAILED',
        failureMessage:
          replyProp.linkFailure?.message ??
          `ARP Reply from ${params.targetIp} did not reach ${params.senderDevice.hostname}.`,
        endTimeMs: replyProp.endTimeMs,
      };
    }

    arpReplyPacket.status = 'delivered';
    this.setArpEntry(
      params.senderDevice,
      params.targetIp,
      targetMac,
      params.senderInterface,
      'reachable',
      returned.timestampMs,
    );
    this.recordEvent(
      'packet-delivered',
      returned.timestampMs,
      `${params.senderDevice.hostname} resolved ${params.targetIp} -> ${targetMac}`,
      { packetId: arpReplyPacket.id, deviceId: params.senderDevice.id },
    );

    return {
      ok: true,
      mac: targetMac,
      peerDevice: responder.device,
      peerInterface: responder.iface,
      endTimeMs: returned.timestampMs,
    };
  }

  /**
   * Routes and delivers a single IPv4 packet hop-by-hop from `sourceDevice` to `destinationIp`.
   */
  routeAndDeliverIpv4(params: {
    sourceDevice: Device;
    destinationIp: string;
    packet: Packet;
    startTimeMs: number;
    preferredSourceInterface?: DeviceInterface;
  }): {
    delivered: boolean;
    deliveredDevice?: Device;
    deliveredInterface?: DeviceInterface;
    deliveredTimeMs: number;
    failureReason?: SimulationFailureReason;
    failureMessage?: string;
    finalPacket: Packet;
  } {
    let currentDevice = params.sourceDevice;
    let currentTime = params.startTimeMs;
    const pkt = params.packet;
    const visitedRouters = new Set<string>();

    // Validate source device power & addressing
    if (currentDevice.powerState !== 'on') {
      const msg = `Source device ${currentDevice.hostname} is powered off.`;
      this.dropPacket(pkt, currentTime, currentDevice, 'INTERFACE_DOWN', msg);
      return {
        delivered: false,
        deliveredTimeMs: currentTime,
        failureReason: 'INTERFACE_DOWN',
        failureMessage: msg,
        finalPacket: pkt,
      };
    }

    // Check if source has any valid IPv4 interface
    const usableIfaces = currentDevice.interfaces.filter(isUsableInterfaceIp);
    if (usableIfaces.length === 0) {
      const msg = `${currentDevice.hostname} has no configured IPv4 address/subnet mask.`;
      this.dropPacket(pkt, currentTime, currentDevice, 'INVALID_SUBNET', msg);
      return {
        delivered: false,
        deliveredTimeMs: currentTime,
        failureReason: 'INVALID_SUBNET',
        failureMessage: msg,
        finalPacket: pkt,
      };
    }

    // Check gateway subnet sanity on end hosts
    if (
      !isHostCapableRoutingDevice(currentDevice) &&
      currentDevice.defaultGateway &&
      isValidIpv4(currentDevice.defaultGateway)
    ) {
      const gwReachableOnLocalIf = usableIfaces.some((i) =>
        isIpInSubnet(currentDevice.defaultGateway!, i.ipAddress!, i.subnetMask!),
      );
      const destOnLocalIf = usableIfaces.some((i) =>
        isIpInSubnet(params.destinationIp, i.ipAddress!, i.subnetMask!),
      );
      if (!destOnLocalIf && !gwReachableOnLocalIf) {
        const msg = `${currentDevice.hostname}'s default gateway ${currentDevice.defaultGateway} is not in any local interface subnet.`;
        this.dropPacket(pkt, currentTime, currentDevice, 'INVALID_SUBNET', msg);
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: 'INVALID_SUBNET',
          failureMessage: msg,
          finalPacket: pkt,
        };
      }
    }

    let ingressIface: DeviceInterface | undefined;
    let isOriginHop = true;

    for (let guard = 0; guard < 64; guard += 1) {
      // Check local delivery first
      const routeOutcome = lookupIpv4Route(currentDevice, params.destinationIp, {
        allowHostGateway: isOriginHop,
      });
      this.state.routingDecisions.push(routeOutcome.decisionTrace);

      if (routeOutcome.localDelivery && routeOutcome.localInterface) {
        pkt.status = 'delivered';
        pkt.targetDeviceId = currentDevice.id;
        this.recordHop(
          'delivered',
          currentTime,
          pkt,
          currentDevice,
          `${currentDevice.hostname} received ${pkt.protocol} packet for ${params.destinationIp} on ${routeOutcome.localInterface.name}.`,
          {
            ingressIface: ingressIface ?? routeOutcome.localInterface,
            routingDecision: routeOutcome.decisionTrace,
          },
        );
        this.recordEvent(
          'packet-delivered',
          currentTime,
          `${pkt.protocol} delivered to ${currentDevice.hostname} (${params.destinationIp})`,
          { packetId: pkt.id, deviceId: currentDevice.id, interfaceId: routeOutcome.localInterface.id },
        );
        return {
          delivered: true,
          deliveredDevice: currentDevice,
          deliveredInterface: routeOutcome.localInterface,
          deliveredTimeMs: currentTime,
          finalPacket: pkt,
        };
      }

      if (!isOriginHop && !isHostCapableRoutingDevice(currentDevice)) {
        const msg = `${currentDevice.hostname} has IP routing disabled and cannot forward transit traffic for ${params.destinationIp}.`;
        this.dropPacket(pkt, currentTime, currentDevice, 'NO_ROUTE', msg, { ingressIface });
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: 'NO_ROUTE',
          failureMessage: msg,
          finalPacket: pkt,
        };
      }

      if (routeOutcome.blockedByDownInterface) {
        const iface = routeOutcome.blockedByDownInterface;
        const msg = routeOutcome.decisionTrace.reason;
        this.dropPacket(pkt, currentTime, currentDevice, 'INTERFACE_DOWN', msg, {
          ingressIface,
          egressIface: iface,
          routingDecision: routeOutcome.decisionTrace,
        });
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: 'INTERFACE_DOWN',
          failureMessage: msg,
          finalPacket: pkt,
        };
      }

      if (routeOutcome.blockedByDownLinkInterface) {
        const iface = routeOutcome.blockedByDownLinkInterface;
        const msg = routeOutcome.decisionTrace.reason;
        this.dropPacket(pkt, currentTime, currentDevice, 'LINK_DOWN', msg, {
          ingressIface,
          egressIface: iface,
          routingDecision: routeOutcome.decisionTrace,
        });
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: 'LINK_DOWN',
          failureMessage: msg,
          finalPacket: pkt,
        };
      }

      if (!routeOutcome.matched || !routeOutcome.outInterface) {
        const msg = routeOutcome.decisionTrace.reason;
        this.dropPacket(pkt, currentTime, currentDevice, 'NO_ROUTE', msg, {
          ingressIface,
          routingDecision: routeOutcome.decisionTrace,
        });
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: 'NO_ROUTE',
          failureMessage: msg,
          finalPacket: pkt,
        };
      }

      const outIface = routeOutcome.outInterface;
      const sourceIpCandidate =
        isOriginHop && params.preferredSourceInterface?.ipAddress
          ? params.preferredSourceInterface
          : outIface;

      if (outIface.adminState !== 'up') {
        const msg = `Interface ${currentDevice.hostname} ${outIface.name} is administratively shut down.`;
        this.dropPacket(pkt, currentTime, currentDevice, 'INTERFACE_DOWN', msg, {
          egressIface: outIface,
        });
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: 'INTERFACE_DOWN',
          failureMessage: msg,
          finalPacket: pkt,
        };
      }

      // Update sourceIp on origin packet if unset
      if (
        isOriginHop &&
        (!pkt.sourceIp || pkt.sourceIp === '0.0.0.0') &&
        sourceIpCandidate.ipAddress
      ) {
        pkt.sourceIp = sourceIpCandidate.ipAddress;
        if (pkt.ipv4) {
          pkt.ipv4.sourceIp = sourceIpCandidate.ipAddress;
          pkt.ipv4.subnetMask = sourceIpCandidate.subnetMask;
          pkt.ipv4.networkAddress = sourceIpCandidate.subnetMask
            ? getNetworkAddress(sourceIpCandidate.ipAddress, sourceIpCandidate.subnetMask) ??
              undefined
            : undefined;
        }
      }

      // Transit TTL decrement
      if (!isOriginHop) {
        const nextTtl = (pkt.ttl ?? pkt.ipv4?.ttl ?? 64) - 1;
        pkt.ttl = nextTtl;
        if (pkt.ipv4) pkt.ipv4.ttl = nextTtl;
        if (nextTtl <= 0) {
          const msg = `TTL expired at ${currentDevice.hostname} while routing to ${params.destinationIp}.`;
          this.dropPacket(pkt, currentTime, currentDevice, 'TTL_EXPIRED', msg, {
            ingressIface,
            egressIface: outIface,
            routingDecision: routeOutcome.decisionTrace,
          });
          return {
            delivered: false,
            deliveredTimeMs: currentTime,
            failureReason: 'TTL_EXPIRED',
            failureMessage: msg,
            finalPacket: pkt,
          };
        }
      }

      // Outbound ACL evaluation
      const aclOut = evaluateDeviceAcl(currentDevice, {
        direction: 'out',
        interfaceId: outIface.id,
        protocol: pkt.ipv4?.protocol ?? 'ICMP',
        sourceIp: pkt.sourceIp ?? '0.0.0.0',
        destinationIp: params.destinationIp,
        destinationPort: pkt.transport?.destinationPort,
      });
      if (!aclOut.permitted) {
        const msg = `Outbound ACL on ${currentDevice.hostname} ${outIface.name} denied ${pkt.protocol} (${pkt.sourceIp} -> ${params.destinationIp}).`;
        this.dropPacket(pkt, currentTime, currentDevice, 'ACL_DENIED', msg, {
          egressIface: outIface,
        });
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: 'ACL_DENIED',
          failureMessage: msg,
          finalPacket: pkt,
        };
      }

      // Outbound NAT / PAT check (inside -> outside)
      if (
        !isOriginHop &&
        ingressIface &&
        currentDevice.natConfig?.enabled &&
        currentDevice.natConfig.outsideInterfaceId === outIface.id &&
        currentDevice.natConfig.insideInterfaceIds.includes(ingressIface.id) &&
        outIface.ipAddress
      ) {
        const l4Proto = pkt.ipv4?.protocol ?? 'ICMP';
        const insideLocalIp = pkt.sourceIp ?? '0.0.0.0';
        const insideLocalPort =
          pkt.transport?.sourcePort ?? pkt.icmp?.identifier ?? 1000;
        const outsidePort =
          pkt.transport?.destinationPort ?? pkt.icmp?.identifier ?? 0;

        const natTable = this.state.natTablesByDeviceId[currentDevice.id] ?? [];
        let natEntry = natTable.find(
          (e) =>
            e.protocol === l4Proto &&
            e.insideLocalIp === insideLocalIp &&
            e.insideLocalPort === insideLocalPort,
        );
        if (!natEntry) {
          this.natPortSeq += 1;
          const insideGlobalPort = currentDevice.natConfig.overloadPat
            ? this.natPortSeq
            : insideLocalPort;
          natEntry = {
            id: this.nextId('nat'),
            deviceId: currentDevice.id,
            protocol: l4Proto,
            insideLocalIp,
            insideLocalPort,
            insideGlobalIp: outIface.ipAddress,
            insideGlobalPort,
            outsideIp: params.destinationIp,
            outsidePort,
            createdAtMs: currentTime,
          };
          natTable.push(natEntry);
          this.state.natTablesByDeviceId[currentDevice.id] = natTable;
        }

        pkt.sourceIp = natEntry.insideGlobalIp;
        if (pkt.ipv4) {
          pkt.ipv4.natTranslatedFromIp = insideLocalIp;
          pkt.ipv4.natTranslatedFromPort = insideLocalPort;
          pkt.ipv4.sourceIp = natEntry.insideGlobalIp;
          pkt.ipv4.natTranslatedToIp = natEntry.insideGlobalIp;
          pkt.ipv4.natTranslatedToPort = natEntry.insideGlobalPort;
        }
        if (pkt.transport) {
          pkt.transport.sourcePort = natEntry.insideGlobalPort;
        }
        if (pkt.icmp) {
          pkt.icmp.identifier = natEntry.insideGlobalPort;
        }

        this.recordHop(
          'nat-translate',
          currentTime,
          pkt,
          currentDevice,
          `${currentDevice.hostname} PAT translated ${insideLocalIp}:${insideLocalPort} -> ${natEntry.insideGlobalIp}:${natEntry.insideGlobalPort}.`,
          { ingressIface, egressIface: outIface },
        );
      }

      if (!isOriginHop) {
        this.recordHop(
          'l3-route',
          currentTime,
          pkt,
          currentDevice,
          routeOutcome.decisionTrace.reason,
          {
            ingressIface,
            egressIface: outIface,
            routingDecision: routeOutcome.decisionTrace,
          },
        );
      }

      // Resolve next-hop MAC via ARP
      const nextHopIp = routeOutcome.nextHopIp ?? params.destinationIp;
      const arpRes = this.resolveArp({
        senderDevice: currentDevice,
        senderInterface: outIface,
        targetIp: nextHopIp,
        startTimeMs: currentTime,
      });
      currentTime = arpRes.endTimeMs;

      if (!arpRes.ok || !arpRes.mac) {
        const failReason = arpRes.failureReason ?? 'ARP_FAILED';
        const failMsg = arpRes.failureMessage ?? `ARP failed for ${nextHopIp}.`;
        this.dropPacket(pkt, currentTime, currentDevice, failReason, failMsg, {
          egressIface: outIface,
          routingDecision: routeOutcome.decisionTrace,
        });
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: failReason,
          failureMessage: failMsg,
          finalPacket: pkt,
        };
      }

      const srcMac = getDeterministicMac(currentDevice, outIface);
      pkt.sourceMac = srcMac;
      pkt.destinationMac = arpRes.mac;
      pkt.ethernet = {
        sourceMac: srcMac,
        destinationMac: arpRes.mac,
        etherType: '0x0800',
        vlanId: outIface.vlanId,
        isBroadcast: arpRes.mac === BROADCAST_MAC,
      };

      const prop = this.propagateEthernetFrame({
        originDevice: currentDevice,
        originInterface: outIface,
        packet: pkt,
        startTimeMs: currentTime,
        vlanId: outIface.vlanId,
      });
      currentTime = prop.endTimeMs;

      if (prop.linkFailure) {
        this.dropPacket(
          pkt,
          currentTime,
          prop.linkFailure.device,
          prop.linkFailure.reason,
          prop.linkFailure.message,
          { egressIface: prop.linkFailure.iface },
        );
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: prop.linkFailure.reason,
          failureMessage: prop.linkFailure.message,
          finalPacket: pkt,
        };
      }

      const nextHopArrival =
        prop.arrivals.find((a) => getDeterministicMac(a.device, a.iface) === arpRes.mac) ??
        prop.arrivals[0];

      if (!nextHopArrival) {
        const msg = `Frame for ${params.destinationIp} could not reach next hop ${nextHopIp} across L2 segment.`;
        this.dropPacket(pkt, currentTime, currentDevice, 'LINK_DOWN', msg, {
          egressIface: outIface,
        });
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: 'LINK_DOWN',
          failureMessage: msg,
          finalPacket: pkt,
        };
      }

      // Check inbound ACL on receiver
      const aclIn = evaluateDeviceAcl(nextHopArrival.device, {
        direction: 'in',
        interfaceId: nextHopArrival.iface.id,
        protocol: pkt.ipv4?.protocol ?? 'ICMP',
        sourceIp: pkt.sourceIp ?? '0.0.0.0',
        destinationIp: params.destinationIp,
        destinationPort: pkt.transport?.destinationPort,
      });
      if (!aclIn.permitted) {
        const msg = `Inbound ACL on ${nextHopArrival.device.hostname} ${nextHopArrival.iface.name} denied ${pkt.protocol} (${pkt.sourceIp} -> ${params.destinationIp}).`;
        this.dropPacket(pkt, currentTime, nextHopArrival.device, 'ACL_DENIED', msg, {
          ingressIface: nextHopArrival.iface,
        });
        return {
          delivered: false,
          deliveredTimeMs: currentTime,
          failureReason: 'ACL_DENIED',
          failureMessage: msg,
          finalPacket: pkt,
        };
      }

      // Check NAT return translation on outside interface
      if (
        nextHopArrival.device.natConfig?.enabled &&
        nextHopArrival.device.natConfig.outsideInterfaceId === nextHopArrival.iface.id
      ) {
        const l4Proto = pkt.ipv4?.protocol ?? 'ICMP';
        const dstPort =
          pkt.transport?.destinationPort ?? pkt.icmp?.identifier ?? 0;
        const natTable =
          this.state.natTablesByDeviceId[nextHopArrival.device.id] ?? [];
        const returnNat = natTable.find(
          (e) =>
            e.protocol === l4Proto &&
            e.insideGlobalIp === params.destinationIp &&
            e.insideGlobalPort === dstPort,
        );
        if (returnNat) {
          params.destinationIp = returnNat.insideLocalIp;
          pkt.destinationIp = returnNat.insideLocalIp;
          if (pkt.ipv4) {
            pkt.ipv4.destinationIp = returnNat.insideLocalIp;
            pkt.ipv4.natTranslatedFromIp = returnNat.insideGlobalIp;
            pkt.ipv4.natTranslatedToIp = returnNat.insideLocalIp;
          }
          if (pkt.transport) {
            pkt.transport.destinationPort = returnNat.insideLocalPort;
          }
          if (pkt.icmp) {
            pkt.icmp.identifier = returnNat.insideLocalPort;
          }
          this.recordHop(
            'nat-translate',
            currentTime,
            pkt,
            nextHopArrival.device,
            `${nextHopArrival.device.hostname} reverse-NAT translated ${returnNat.insideGlobalIp}:${returnNat.insideGlobalPort} -> ${returnNat.insideLocalIp}:${returnNat.insideLocalPort}.`,
            { ingressIface: nextHopArrival.iface },
          );
        }
      }

      // Did we arrive at a router loop? Let TTL catch loops naturally, just guard infinite loops beyond 64 hops.
      visitedRouters.add(currentDevice.id);
      currentDevice = nextHopArrival.device;
      ingressIface = nextHopArrival.iface;
      currentTime = Number((nextHopArrival.timestampMs + 1).toFixed(2));
      isOriginHop = false;
    }

    const loopMsg = `Maximum hop count exceeded routing to ${params.destinationIp}.`;
    this.dropPacket(pkt, currentTime, currentDevice, 'TTL_EXPIRED', loopMsg);
    return {
      delivered: false,
      deliveredTimeMs: currentTime,
      failureReason: 'TTL_EXPIRED',
      failureMessage: loopMsg,
      finalPacket: pkt,
    };
  }
}

function selectSourceIpv4Interface(
  device: Device,
  destinationIp: string,
  preferredId?: string,
): DeviceInterface | undefined {
  if (preferredId) {
    const chosen = device.interfaces.find((i) => i.id === preferredId);
    if (chosen) return chosen;
  }
  const route = lookupIpv4Route(device, destinationIp, { allowHostGateway: true });
  if (route.outInterface) return route.outInterface;
  return (
    device.interfaces.find(
      (i) => isUsableInterfaceIp(i) && i.adminState === 'up' && isInterfaceL3Active(device, i),
    ) ?? device.interfaces.find(isUsableInterfaceIp)
  );
}

function resolveDnsRecordsOnServer(
  server: Device,
  hostname: string,
  recordType: 'A' | 'CNAME' | 'PTR',
): { ok: boolean; resolvedIp?: string; answers: string[]; rcode: 'NOERROR' | 'NXDOMAIN' | 'SERVFAIL' } {
  const model = getDeviceModelById(server.modelId);
  const services = normalizeDeviceServices(server, model);
  if (!services.dns.enabled) {
    return { ok: false, answers: [], rcode: 'SERVFAIL' };
  }

  const normalizedQuery = hostname.trim().toLowerCase().replace(/\.$/, '');
  const records = services.dns.records;

  // Follow up to 4 CNAME hops deterministically
  let cursorName = normalizedQuery;
  const answers: string[] = [];

  for (let depth = 0; depth < 4; depth += 1) {
    const exactMatch = records.find((r) => {
      const recHost = r.hostname.trim().toLowerCase().replace(/\.$/, '');
      const fqdn =
        services.dns.domainName && !recHost.includes('.')
          ? `${recHost}.${services.dns.domainName.toLowerCase()}`
          : recHost;
      return (
        (recHost === cursorName || fqdn === cursorName) &&
        (r.type === recordType || r.type === 'CNAME')
      );
    });

    if (!exactMatch) break;

    if (exactMatch.type === 'CNAME' && recordType !== 'CNAME') {
      answers.push(`CNAME ${exactMatch.value}`);
      cursorName = exactMatch.value.trim().toLowerCase().replace(/\.$/, '');
      continue;
    }

    answers.push(`${exactMatch.type} ${exactMatch.value}`);
    return {
      ok: true,
      resolvedIp: exactMatch.type === 'A' ? exactMatch.value : undefined,
      answers,
      rcode: 'NOERROR',
    };
  }

  return { ok: false, answers: [], rcode: 'NXDOMAIN' };
}

export function runDnsLookupSimulation(
  project: Pick<NetworkProject, 'devices' | 'connections'>,
  options: DnsSimulationOptions,
  existingState?: SimulationNetworkStateSnapshot,
): SimulationResult {
  const startedAt = new Date().toISOString();
  const ctx = new DeterministicSimulationContext(project, existingState);
  const client = ctx.deviceMap.get(options.clientDeviceId);
  const recordType = options.recordType ?? 'A';

  if (!client) {
    return {
      id: ctx.nextId('sim'),
      operation: 'dns',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'DNS_RESOLUTION_FAILED',
      events: [],
      hops: [],
      packets: [],
      networkState: ctx.state,
      summary: 'Source device not found in project topology.',
    };
  }

  const dnsServerIp = client.dnsServer?.trim();
  if (!dnsServerIp || !isValidIpv4(dnsServerIp)) {
    const pkt: Packet = {
      id: ctx.nextId('pkt'),
      protocol: 'DNS',
      sourceDeviceId: client.id,
      targetDeviceId: 'unknown',
      destinationIp: dnsServerIp || '0.0.0.0',
      sizeBytes: 64,
      createdAtMs: 0,
      status: 'dropped',
      failureReason: 'DNS_RESOLUTION_FAILED',
      dns: {
        phase: 'query',
        hostname: options.hostname,
        recordType,
        rcode: 'SERVFAIL',
      },
    };
    ctx.packets.push(pkt);
    ctx.dropPacket(
      pkt,
      0,
      client,
      'DNS_RESOLUTION_FAILED',
      `${client.hostname} has no valid DNS server configured.`,
    );
    return {
      id: ctx.nextId('sim'),
      operation: 'dns',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 1,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'DNS_RESOLUTION_FAILED',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `DNS lookup for "${options.hostname}" failed: no DNS server IP configured on ${client.hostname}.`,
    };
  }

  const srcIface = selectSourceIpv4Interface(client, dnsServerIp);
  const srcIp = srcIface?.ipAddress ?? '0.0.0.0';

  const queryPkt: Packet = {
    id: ctx.nextId('pkt'),
    protocol: 'DNS',
    sourceDeviceId: client.id,
    targetDeviceId: 'dns-server',
    sourceIp: srcIp,
    destinationIp: dnsServerIp,
    ttl: 64,
    sizeBytes: 74,
    createdAtMs: 0,
    status: 'in-transit',
    ipv4: {
      sourceIp: srcIp,
      destinationIp: dnsServerIp,
      protocol: 'UDP',
      ttl: 64,
    },
    transport: {
      protocol: 'UDP',
      sourcePort: 53001,
      destinationPort: 53,
      applicationProtocol: 'DNS',
      simplifiedBehaviorNote: 'Stateless UDP/53 query & response frame.',
    },
    dns: {
      phase: 'query',
      hostname: options.hostname,
      recordType,
      rcode: 'NOERROR',
    },
    pathDeviceIds: [client.id],
  };
  ctx.packets.push(queryPkt);
  ctx.recordHop(
    'dns-exchange',
    0,
    queryPkt,
    client,
    `${client.hostname} initiated DNS ${recordType} query for "${options.hostname}" -> ${dnsServerIp}:53.`,
    { egressIface: srcIface },
  );

  const reqDelivery = ctx.routeAndDeliverIpv4({
    sourceDevice: client,
    destinationIp: dnsServerIp,
    packet: queryPkt,
    startTimeMs: 0,
    preferredSourceInterface: srcIface,
  });

  if (!reqDelivery.delivered || !reqDelivery.deliveredDevice) {
    return {
      id: ctx.nextId('sim'),
      operation: 'dns',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 1,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: reqDelivery.failureReason ?? 'DNS_RESOLUTION_FAILED',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `DNS query to ${dnsServerIp} failed (${reqDelivery.failureReason ?? 'DNS_RESOLUTION_FAILED'}): ${reqDelivery.failureMessage ?? ''}`,
    };
  }

  const dnsServer = reqDelivery.deliveredDevice;
  const lookup = resolveDnsRecordsOnServer(dnsServer, options.hostname, recordType);
  const replyTime = Number((reqDelivery.deliveredTimeMs + 1).toFixed(2));

  const replyPkt: Packet = {
    id: ctx.nextId('pkt'),
    protocol: 'DNS',
    sourceDeviceId: dnsServer.id,
    targetDeviceId: client.id,
    sourceIp: dnsServerIp,
    destinationIp: queryPkt.sourceIp ?? srcIp,
    ttl: 64,
    sizeBytes: 112,
    createdAtMs: replyTime,
    status: 'in-transit',
    ipv4: {
      sourceIp: dnsServerIp,
      destinationIp: queryPkt.sourceIp ?? srcIp,
      protocol: 'UDP',
      ttl: 64,
    },
    transport: {
      protocol: 'UDP',
      sourcePort: 53,
      destinationPort: 53001,
      applicationProtocol: 'DNS',
    },
    dns: {
      phase: 'response',
      hostname: options.hostname,
      recordType,
      resolvedIp: lookup.resolvedIp,
      answerRecords: lookup.answers,
      rcode: lookup.rcode,
    },
    pathDeviceIds: [dnsServer.id],
  };
  ctx.packets.push(replyPkt);

  ctx.recordHop(
    'dns-exchange',
    replyTime,
    replyPkt,
    dnsServer,
    lookup.ok
      ? `${dnsServer.hostname} resolved "${options.hostname}" -> ${lookup.answers.join(', ')} (${lookup.rcode}).`
      : `${dnsServer.hostname} DNS lookup failed for "${options.hostname}" (${lookup.rcode}).`,
    { egressIface: reqDelivery.deliveredInterface },
  );

  const replyDelivery = ctx.routeAndDeliverIpv4({
    sourceDevice: dnsServer,
    destinationIp: queryPkt.sourceIp ?? srcIp,
    packet: replyPkt,
    startTimeMs: replyTime,
    preferredSourceInterface: reqDelivery.deliveredInterface,
  });

  if (!replyDelivery.delivered || !lookup.ok) {
    const reason: SimulationFailureReason = !replyDelivery.delivered
      ? replyDelivery.failureReason ?? 'DNS_RESOLUTION_FAILED'
      : 'DNS_RESOLUTION_FAILED';
    if (!lookup.ok) {
      ctx.dropPacket(
        replyPkt,
        replyDelivery.deliveredTimeMs,
        client,
        'DNS_RESOLUTION_FAILED',
        `DNS server ${dnsServer.hostname} returned ${lookup.rcode} for "${options.hostname}".`,
      );
    }
    return {
      id: ctx.nextId('sim'),
      operation: 'dns',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 2,
      packetsDelivered: replyDelivery.delivered ? 1 : 0,
      packetsDropped: 1,
      failureReason: reason,
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary:
        lookup.rcode === 'SERVFAIL'
          ? `DNS service is disabled on ${dnsServer.hostname} (${dnsServerIp}).`
          : `DNS resolution failed (${lookup.rcode}) for "${options.hostname}".`,
      details: { hostname: options.hostname, rcode: lookup.rcode, answers: lookup.answers },
    };
  }

  return {
    id: ctx.nextId('sim'),
    operation: 'dns',
    status: 'completed',
    startedAt,
    endedAt: new Date().toISOString(),
    packetsTransmitted: 2,
    packetsDelivered: 2,
    packetsDropped: 0,
    averageLatencyMs: Number((replyDelivery.deliveredTimeMs / 2).toFixed(2)),
    events: ctx.events,
    hops: ctx.hops,
    packets: ctx.packets,
    networkState: ctx.state,
    summary: `Resolved ${options.hostname} -> ${lookup.resolvedIp ?? lookup.answers.join(', ')} via ${dnsServer.hostname} (${dnsServerIp}).`,
    details: {
      hostname: options.hostname,
      resolvedIp: lookup.resolvedIp,
      answers: lookup.answers,
      serverHostname: dnsServer.hostname,
      serverIp: dnsServerIp,
    },
  };
}

function allocateIpFromDhcpPool(
  pool: DhcpPoolEntry,
  server: Device,
  existingLeases: DhcpLeaseRecord[],
  clientDeviceId: string,
  clientInterfaceId: string,
  allDevices: Device[],
): string | null {
  if (!isValidIpv4(pool.network) || maskToCidr(pool.subnetMask) === null) return null;

  // Reuse existing lease for same client interface if still valid in pool
  const existing = existingLeases.find(
    (l) =>
      l.clientDeviceId === clientDeviceId &&
      l.clientInterfaceId === clientInterfaceId &&
      l.poolName === pool.name &&
      isIpInSubnet(l.assignedIp, pool.network, pool.subnetMask),
  );
  if (existing) return existing.assignedIp;

  const netInt = ipv4ToInt(pool.network) & ipv4ToInt(pool.subnetMask);
  const hostMask = (~ipv4ToInt(pool.subnetMask)) >>> 0;
  const bcastInt = (netInt | hostMask) >>> 0;

  const usedIps = new Set<string>();
  if (pool.defaultRouter) usedIps.add(pool.defaultRouter);
  if (pool.dnsServer) usedIps.add(pool.dnsServer);
  for (const iface of server.interfaces) {
    if (iface.ipAddress) usedIps.add(iface.ipAddress);
  }
  for (const lease of existingLeases) {
    usedIps.add(lease.assignedIp);
  }
  for (const dev of allDevices) {
    for (const iface of dev.interfaces) {
      if (iface.ipAddress) usedIps.add(iface.ipAddress);
    }
  }

  // Deterministic pool allocation starting at +10 (or +1 for small subnets)
  const totalHosts = Math.max(0, bcastInt - netInt - 1);
  if (totalHosts === 0) return null;
  const startOffset = totalHosts > 20 ? 10 : 1;

  for (let offset = startOffset; offset <= totalHosts; offset += 1) {
    const candidate = intToIpv4((netInt + offset) >>> 0);
    if (!usedIps.has(candidate)) return candidate;
  }
  for (let offset = 1; offset < startOffset; offset += 1) {
    const candidate = intToIpv4((netInt + offset) >>> 0);
    if (!usedIps.has(candidate)) return candidate;
  }
  return null;
}

export function runDhcpDiscoverySimulation(
  project: Pick<NetworkProject, 'devices' | 'connections'>,
  options: DhcpSimulationOptions,
  existingState?: SimulationNetworkStateSnapshot,
): SimulationResult {
  const startedAt = new Date().toISOString();
  const ctx = new DeterministicSimulationContext(project, existingState);
  const client = ctx.deviceMap.get(options.clientDeviceId);

  if (!client) {
    return {
      id: ctx.nextId('sim'),
      operation: 'dhcp',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'DHCP_FAILED',
      events: [],
      hops: [],
      packets: [],
      networkState: ctx.state,
      summary: 'DHCP client device not found.',
    };
  }

  const clientIface =
    (options.clientInterfaceId
      ? client.interfaces.find((i) => i.id === options.clientInterfaceId)
      : undefined) ??
    client.interfaces.find((i) => i.dhcpEnabled && i.medium !== 'console') ??
    client.interfaces.find((i) => i.medium !== 'console' && i.medium !== 'virtual');

  if (!clientIface) {
    return {
      id: ctx.nextId('sim'),
      operation: 'dhcp',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'DHCP_FAILED',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `${client.hostname} has no eligible network interface for DHCP.`,
    };
  }

  const clientMac = getDeterministicMac(client, clientIface);
  const xid = '0x4E560001';

  // 1. DHCP DISCOVER (Broadcast)
  const discoverPkt: Packet = {
    id: ctx.nextId('pkt'),
    protocol: 'DHCP',
    sourceDeviceId: client.id,
    targetDeviceId: 'broadcast',
    sourceIp: '0.0.0.0',
    destinationIp: BROADCAST_IPV4,
    sourceMac: clientMac,
    destinationMac: BROADCAST_MAC,
    sizeBytes: 328,
    createdAtMs: 0,
    status: 'in-transit',
    ethernet: {
      sourceMac: clientMac,
      destinationMac: BROADCAST_MAC,
      etherType: '0x0800',
      isBroadcast: true,
    },
    ipv4: {
      sourceIp: '0.0.0.0',
      destinationIp: BROADCAST_IPV4,
      protocol: 'UDP',
      ttl: 64,
    },
    transport: {
      protocol: 'UDP',
      sourcePort: 68,
      destinationPort: 67,
      applicationProtocol: 'DHCP',
    },
    dhcp: {
      messageType: 'DISCOVER',
      transactionId: xid,
      clientMac,
    },
    pathDeviceIds: [client.id],
  };
  ctx.packets.push(discoverPkt);
  ctx.recordHop(
    'dhcp-exchange',
    0,
    discoverPkt,
    client,
    `${client.hostname} (${clientIface.name}) broadcast DHCP DISCOVER (0.0.0.0:68 -> 255.255.255.255:67).`,
    { egressIface: clientIface },
  );

  const discProp = ctx.propagateEthernetFrame({
    originDevice: client,
    originInterface: clientIface,
    packet: discoverPkt,
    startTimeMs: 0,
  });

  if (discProp.linkFailure) {
    return {
      id: ctx.nextId('sim'),
      operation: 'dhcp',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 1,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: discProp.linkFailure.reason,
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `DHCP discovery failed: ${discProp.linkFailure.message}`,
    };
  }

  // Locate reachable DHCP server on same L2 domain
  let matchedServer: {
    device: Device;
    iface: DeviceInterface;
    vlanId: number;
    pool: DhcpPoolEntry;
    offeredIp: string;
    arrivalMs: number;
  } | null = null;

  for (const arrival of discProp.arrivals) {
    if (arrival.device.powerState !== 'on' || arrival.iface.adminState !== 'up') continue;
    const model = getDeviceModelById(arrival.device.modelId);
    const services = normalizeDeviceServices(arrival.device, model);
    if (!services.dhcp.enabled || services.dhcp.pools.length === 0) continue;

    // Pick pool matching the server interface's subnet first, or first active pool
    const pool =
      services.dhcp.pools.find(
        (p) =>
          arrival.iface.ipAddress &&
          isIpInSubnet(arrival.iface.ipAddress, p.network, p.subnetMask),
      ) ?? services.dhcp.pools[0];

    const leases = ctx.state.dhcpLeasesByServerId[arrival.device.id] ?? [];
    const offeredIp = allocateIpFromDhcpPool(
      pool,
      arrival.device,
      leases,
      client.id,
      clientIface.id,
      ctx.devices,
    );
    if (offeredIp) {
      matchedServer = {
        device: arrival.device,
        iface: arrival.iface,
        vlanId: arrival.vlanId,
        pool,
        offeredIp,
        arrivalMs: arrival.timestampMs,
      };
      break;
    }
  }

  if (!matchedServer) {
    discoverPkt.status = 'dropped';
    discoverPkt.failureReason = 'DHCP_FAILED';
    const msg = `No reachable DHCP server with an available address pool responded to ${client.hostname} (${clientIface.name}).`;
    ctx.dropPacket(discoverPkt, discProp.endTimeMs, client, 'DHCP_FAILED', msg, {
      egressIface: clientIface,
    });
    return {
      id: ctx.nextId('sim'),
      operation: 'dhcp',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 1,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'DHCP_FAILED',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: msg,
    };
  }

  discoverPkt.status = 'delivered';
  discoverPkt.targetDeviceId = matchedServer.device.id;

  const serverMac = getDeterministicMac(matchedServer.device, matchedServer.iface);
  const serverIp = matchedServer.iface.ipAddress ?? matchedServer.pool.defaultRouter ?? '0.0.0.0';
  const leaseSec = 86400;

  // 2. DHCP OFFER
  const offerTime = Number((matchedServer.arrivalMs + 1).toFixed(2));
  const offerPkt: Packet = {
    id: ctx.nextId('pkt'),
    protocol: 'DHCP',
    sourceDeviceId: matchedServer.device.id,
    targetDeviceId: client.id,
    sourceIp: serverIp,
    destinationIp: matchedServer.offeredIp,
    sourceMac: serverMac,
    destinationMac: clientMac,
    sizeBytes: 328,
    createdAtMs: offerTime,
    status: 'in-transit',
    ethernet: {
      sourceMac: serverMac,
      destinationMac: clientMac,
      etherType: '0x0800',
      vlanId: matchedServer.vlanId,
      isBroadcast: false,
    },
    ipv4: {
      sourceIp: serverIp,
      destinationIp: matchedServer.offeredIp,
      protocol: 'UDP',
      ttl: 64,
    },
    transport: {
      protocol: 'UDP',
      sourcePort: 67,
      destinationPort: 68,
      applicationProtocol: 'DHCP',
    },
    dhcp: {
      messageType: 'OFFER',
      transactionId: xid,
      clientMac,
      offeredIp: matchedServer.offeredIp,
      subnetMask: matchedServer.pool.subnetMask,
      defaultGateway: matchedServer.pool.defaultRouter,
      dnsServer: matchedServer.pool.dnsServer,
      leaseDurationSec: leaseSec,
      poolName: matchedServer.pool.name,
    },
    pathDeviceIds: [matchedServer.device.id],
  };
  ctx.packets.push(offerPkt);
  ctx.recordHop(
    'dhcp-exchange',
    offerTime,
    offerPkt,
    matchedServer.device,
    `${matchedServer.device.hostname} sent DHCP OFFER: ${matchedServer.offeredIp} (${matchedServer.pool.subnetMask}) from pool ${matchedServer.pool.name}.`,
    { egressIface: matchedServer.iface },
  );

  const offerProp = ctx.propagateEthernetFrame({
    originDevice: matchedServer.device,
    originInterface: matchedServer.iface,
    packet: offerPkt,
    startTimeMs: offerTime,
    vlanId: matchedServer.vlanId,
  });
  const clientGotOffer = offerProp.arrivals.find((a) => a.device.id === client.id);
  if (!clientGotOffer) {
    ctx.dropPacket(
      offerPkt,
      offerProp.endTimeMs,
      matchedServer.device,
      'DHCP_FAILED',
      `DHCP OFFER failed to reach ${client.hostname}.`,
    );
    return {
      id: ctx.nextId('sim'),
      operation: 'dhcp',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 2,
      packetsDelivered: 1,
      packetsDropped: 1,
      failureReason: 'DHCP_FAILED',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `DHCP OFFER from ${matchedServer.device.hostname} did not reach ${client.hostname}.`,
    };
  }
  offerPkt.status = 'delivered';

  // 3. DHCP REQUEST
  const reqTime = Number((clientGotOffer.timestampMs + 1).toFixed(2));
  const requestPkt: Packet = {
    id: ctx.nextId('pkt'),
    protocol: 'DHCP',
    sourceDeviceId: client.id,
    targetDeviceId: matchedServer.device.id,
    sourceIp: '0.0.0.0',
    destinationIp: BROADCAST_IPV4,
    sourceMac: clientMac,
    destinationMac: BROADCAST_MAC,
    sizeBytes: 336,
    createdAtMs: reqTime,
    status: 'in-transit',
    ethernet: {
      sourceMac: clientMac,
      destinationMac: BROADCAST_MAC,
      etherType: '0x0800',
      isBroadcast: true,
    },
    ipv4: {
      sourceIp: '0.0.0.0',
      destinationIp: BROADCAST_IPV4,
      protocol: 'UDP',
      ttl: 64,
    },
    transport: {
      protocol: 'UDP',
      sourcePort: 68,
      destinationPort: 67,
      applicationProtocol: 'DHCP',
    },
    dhcp: {
      messageType: 'REQUEST',
      transactionId: xid,
      clientMac,
      offeredIp: matchedServer.offeredIp,
      subnetMask: matchedServer.pool.subnetMask,
      defaultGateway: matchedServer.pool.defaultRouter,
      dnsServer: matchedServer.pool.dnsServer,
      poolName: matchedServer.pool.name,
    },
    pathDeviceIds: [client.id],
  };
  ctx.packets.push(requestPkt);
  ctx.recordHop(
    'dhcp-exchange',
    reqTime,
    requestPkt,
    client,
    `${client.hostname} broadcast DHCP REQUEST for offered IP ${matchedServer.offeredIp}.`,
    { egressIface: clientIface },
  );

  const reqProp = ctx.propagateEthernetFrame({
    originDevice: client,
    originInterface: clientIface,
    packet: requestPkt,
    startTimeMs: reqTime,
  });
  const serverGotReq = reqProp.arrivals.find((a) => a.device.id === matchedServer!.device.id);
  if (!serverGotReq) {
    ctx.dropPacket(
      requestPkt,
      reqProp.endTimeMs,
      client,
      'DHCP_FAILED',
      `DHCP REQUEST did not reach ${matchedServer.device.hostname}.`,
    );
    return {
      id: ctx.nextId('sim'),
      operation: 'dhcp',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 3,
      packetsDelivered: 2,
      packetsDropped: 1,
      failureReason: 'DHCP_FAILED',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `DHCP REQUEST failed before reaching ${matchedServer.device.hostname}.`,
    };
  }
  requestPkt.status = 'delivered';

  // 4. DHCP ACK
  const ackTime = Number((serverGotReq.timestampMs + 1).toFixed(2));
  const ackPkt: Packet = {
    id: ctx.nextId('pkt'),
    protocol: 'DHCP',
    sourceDeviceId: matchedServer.device.id,
    targetDeviceId: client.id,
    sourceIp: serverIp,
    destinationIp: matchedServer.offeredIp,
    sourceMac: serverMac,
    destinationMac: clientMac,
    sizeBytes: 328,
    createdAtMs: ackTime,
    status: 'in-transit',
    ethernet: {
      sourceMac: serverMac,
      destinationMac: clientMac,
      etherType: '0x0800',
      vlanId: matchedServer.vlanId,
      isBroadcast: false,
    },
    ipv4: {
      sourceIp: serverIp,
      destinationIp: matchedServer.offeredIp,
      protocol: 'UDP',
      ttl: 64,
    },
    transport: {
      protocol: 'UDP',
      sourcePort: 67,
      destinationPort: 68,
      applicationProtocol: 'DHCP',
    },
    dhcp: {
      messageType: 'ACK',
      transactionId: xid,
      clientMac,
      offeredIp: matchedServer.offeredIp,
      subnetMask: matchedServer.pool.subnetMask,
      defaultGateway: matchedServer.pool.defaultRouter,
      dnsServer: matchedServer.pool.dnsServer,
      leaseDurationSec: leaseSec,
      poolName: matchedServer.pool.name,
    },
    pathDeviceIds: [matchedServer.device.id],
  };
  ctx.packets.push(ackPkt);
  ctx.recordHop(
    'dhcp-exchange',
    ackTime,
    ackPkt,
    matchedServer.device,
    `${matchedServer.device.hostname} issued DHCP ACK: leased ${matchedServer.offeredIp}/${matchedServer.pool.subnetMask} (GW: ${matchedServer.pool.defaultRouter || 'none'}, DNS: ${matchedServer.pool.dnsServer || 'none'}).`,
    { egressIface: matchedServer.iface },
  );

  const ackProp = ctx.propagateEthernetFrame({
    originDevice: matchedServer.device,
    originInterface: matchedServer.iface,
    packet: ackPkt,
    startTimeMs: ackTime,
    vlanId: matchedServer.vlanId,
  });
  const clientGotAck = ackProp.arrivals.find((a) => a.device.id === client.id);
  if (!clientGotAck) {
    ctx.dropPacket(
      ackPkt,
      ackProp.endTimeMs,
      matchedServer.device,
      'DHCP_FAILED',
      `DHCP ACK failed to reach ${client.hostname}.`,
    );
    return {
      id: ctx.nextId('sim'),
      operation: 'dhcp',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 4,
      packetsDelivered: 3,
      packetsDropped: 1,
      failureReason: 'DHCP_FAILED',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `DHCP ACK lost before delivery to ${client.hostname}.`,
    };
  }

  ackPkt.status = 'delivered';

  // Record lease + device patch
  const serverLeases = ctx.state.dhcpLeasesByServerId[matchedServer.device.id] ?? [];
  const nextLease: DhcpLeaseRecord = {
    clientDeviceId: client.id,
    clientInterfaceId: clientIface.id,
    clientMac,
    serverDeviceId: matchedServer.device.id,
    poolName: matchedServer.pool.name,
    assignedIp: matchedServer.offeredIp,
    subnetMask: matchedServer.pool.subnetMask,
    defaultGateway: matchedServer.pool.defaultRouter || undefined,
    dnsServer: matchedServer.pool.dnsServer || undefined,
    leasedAtMs: clientGotAck.timestampMs,
    leaseDurationSec: leaseSec,
  };
  const filtered = serverLeases.filter(
    (l) => !(l.clientDeviceId === client.id && l.clientInterfaceId === clientIface.id),
  );
  filtered.push(nextLease);
  ctx.state.dhcpLeasesByServerId[matchedServer.device.id] = filtered;

  ctx.devicePatches.push({
    deviceId: client.id,
    patch: {
      defaultGateway: matchedServer.pool.defaultRouter || client.defaultGateway,
      dnsServer: matchedServer.pool.dnsServer || client.dnsServer,
      interfaces: client.interfaces.map((iface) =>
        iface.id === clientIface.id
          ? {
              ...iface,
              dhcpEnabled: true,
              ipAddress: matchedServer!.offeredIp,
              subnetMask: matchedServer!.pool.subnetMask,
            }
          : iface,
      ),
    },
  });

  ctx.addStateChange(
    client,
    `${clientIface.name} IP (DHCP)`,
    `${matchedServer.offeredIp} / ${matchedServer.pool.subnetMask}`,
    `Leased via DORA from ${matchedServer.device.hostname}`,
    clientIface.id,
  );
  ctx.recordHop(
    'delivered',
    clientGotAck.timestampMs,
    ackPkt,
    client,
    `${client.hostname} applied DHCP lease ${matchedServer.offeredIp}/${matchedServer.pool.subnetMask} (GW ${matchedServer.pool.defaultRouter || '-'}, DNS ${matchedServer.pool.dnsServer || '-'}).`,
    { ingressIface: clientIface },
  );
  ctx.recordEvent(
    'packet-delivered',
    clientGotAck.timestampMs,
    `DHCP DORA complete: ${client.hostname} assigned ${matchedServer.offeredIp}`,
    { packetId: ackPkt.id, deviceId: client.id, interfaceId: clientIface.id },
  );

  return {
    id: ctx.nextId('sim'),
    operation: 'dhcp',
    status: 'completed',
    startedAt,
    endedAt: new Date().toISOString(),
    packetsTransmitted: 4,
    packetsDelivered: 4,
    packetsDropped: 0,
    averageLatencyMs: Number((clientGotAck.timestampMs / 4).toFixed(2)),
    events: ctx.events,
    hops: ctx.hops,
    packets: ctx.packets,
    networkState: ctx.state,
    devicePatches: ctx.devicePatches,
    summary: `DHCP DORA succeeded: ${client.hostname} (${clientIface.name}) leased ${matchedServer.offeredIp}/${matchedServer.pool.subnetMask} from ${matchedServer.device.hostname}.`,
    details: {
      assignedIp: matchedServer.offeredIp,
      subnetMask: matchedServer.pool.subnetMask,
      defaultGateway: matchedServer.pool.defaultRouter,
      dnsServer: matchedServer.pool.dnsServer,
      serverHostname: matchedServer.device.hostname,
      poolName: matchedServer.pool.name,
    },
  };
}

export function runPingSimulation(
  project: Pick<NetworkProject, 'devices' | 'connections'>,
  options: PingSimulationOptions,
  existingState?: SimulationNetworkStateSnapshot,
): SimulationResult {
  const startedAt = new Date().toISOString();
  const count = Math.min(20, Math.max(1, Math.round(options.count ?? 4)));
  const initialTtl = Math.min(255, Math.max(1, Math.round(options.initialTtl ?? 64)));
  const packetSizeBytes = Math.min(1500, Math.max(46, Math.round(options.packetSizeBytes ?? 64)));
  const intervalMs = Math.min(10000, Math.max(5, Math.round(options.intervalMs ?? 5)));

  let workingState = cloneNetworkState(existingState);
  let targetIp = options.target.trim();
  const preEvents: SimulationEvent[] = [];
  const preHops: SimulationHopStep[] = [];
  const prePackets: Packet[] = [];

  // Resolve hostname via DNS if target is not an IPv4 address
  if (!isValidIpv4(targetIp)) {
    const dnsResult = runDnsLookupSimulation(
      project,
      { clientDeviceId: options.sourceDeviceId, hostname: targetIp, recordType: 'A' },
      workingState,
    );
    workingState = dnsResult.networkState;
    preEvents.push(...dnsResult.events);
    preHops.push(...dnsResult.hops);
    prePackets.push(...dnsResult.packets);

    const resolvedIp = dnsResult.details?.resolvedIp as string | undefined;
    if (dnsResult.status !== 'completed' || !resolvedIp) {
      return {
        ...dnsResult,
        operation: 'ping',
        failureReason: dnsResult.failureReason ?? 'DNS_RESOLUTION_FAILED',
        summary: `Ping failed: could not resolve hostname "${options.target}" (${dnsResult.failureReason ?? 'DNS_RESOLUTION_FAILED'}).`,
      };
    }
    targetIp = resolvedIp;
  }

  const ctx = new DeterministicSimulationContext(project, workingState);
  // Prepend DNS trace if hostname resolution ran first
  ctx.events.push(...preEvents);
  for (const h of preHops) {
    ctx.hops.push({ ...h, stepIndex: ctx.hops.length + 1 });
  }
  ctx.packets.push(...prePackets);

  const sourceDevice = ctx.deviceMap.get(options.sourceDeviceId);
  if (!sourceDevice) {
    return {
      id: ctx.nextId('sim'),
      operation: 'ping',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: count,
      failureReason: 'NO_ROUTE',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: 'Source device not found.',
    };
  }

  let transmitted = 0;
  let delivered = 0;
  let dropped = 0;
  const rtts: number[] = [];
  let baseTimeMs = preHops.length > 0 ? preHops[preHops.length - 1].timestampMs + 2 : 0;

  for (let seq = 1; seq <= count; seq += 1) {
    transmitted += 1;
    const srcIface = selectSourceIpv4Interface(
      sourceDevice,
      targetIp,
      options.sourceInterfaceId,
    );
    const srcIp = srcIface?.ipAddress ?? '0.0.0.0';
    const icmpId = 0x1200 + seq;

    const echoReq: Packet = {
      id: ctx.nextId('pkt'),
      protocol: 'ICMP',
      sourceDeviceId: sourceDevice.id,
      targetDeviceId: 'target',
      sourceIp: srcIp,
      destinationIp: targetIp,
      ttl: initialTtl,
      sizeBytes: packetSizeBytes,
      createdAtMs: baseTimeMs,
      status: 'in-transit',
      ipv4: {
        sourceIp: srcIp,
        destinationIp: targetIp,
        protocol: 'ICMP',
        ttl: initialTtl,
      },
      icmp: {
        type: 'echo-request',
        code: 0,
        identifier: icmpId,
        sequence: seq,
      },
      pathDeviceIds: [sourceDevice.id],
    };
    ctx.packets.push(echoReq);
    ctx.recordHop(
      'created',
      baseTimeMs,
      echoReq,
      sourceDevice,
      `${sourceDevice.hostname} created ICMP Echo Request #${seq} (${srcIp} -> ${targetIp}, ${packetSizeBytes}B, TTL=${initialTtl}).`,
      { egressIface: srcIface },
    );

    const forwardRes = ctx.routeAndDeliverIpv4({
      sourceDevice,
      destinationIp: targetIp,
      packet: echoReq,
      startTimeMs: baseTimeMs,
      preferredSourceInterface: srcIface,
    });

    if (!forwardRes.delivered || !forwardRes.deliveredDevice) {
      dropped += 1;
      baseTimeMs = Number((forwardRes.deliveredTimeMs + intervalMs).toFixed(2));
      continue;
    }

    // Generate ICMP Echo Reply from target device
    const responder = forwardRes.deliveredDevice;
    const replyStartMs = Number((forwardRes.deliveredTimeMs + 1).toFixed(2));
    const replyTargetIp = echoReq.sourceIp ?? srcIp;
    const echoReply: Packet = {
      id: ctx.nextId('pkt'),
      protocol: 'ICMP',
      sourceDeviceId: responder.id,
      targetDeviceId: sourceDevice.id,
      sourceIp: targetIp,
      destinationIp: replyTargetIp,
      ttl: initialTtl,
      sizeBytes: packetSizeBytes,
      createdAtMs: replyStartMs,
      status: 'in-transit',
      ipv4: {
        sourceIp: targetIp,
        destinationIp: replyTargetIp,
        protocol: 'ICMP',
        ttl: initialTtl,
      },
      icmp: {
        type: 'echo-reply',
        code: 0,
        identifier: echoReq.icmp?.identifier ?? icmpId,
        sequence: seq,
      },
      pathDeviceIds: [responder.id],
    };
    ctx.packets.push(echoReply);
    ctx.recordHop(
      'created',
      replyStartMs,
      echoReply,
      responder,
      `${responder.hostname} generated ICMP Echo Reply #${seq} (${targetIp} -> ${replyTargetIp}).`,
      { egressIface: forwardRes.deliveredInterface },
    );

    const replyRes = ctx.routeAndDeliverIpv4({
      sourceDevice: responder,
      destinationIp: replyTargetIp,
      packet: echoReply,
      startTimeMs: replyStartMs,
      preferredSourceInterface: forwardRes.deliveredInterface,
    });

    if (replyRes.delivered) {
      delivered += 1;
      const rtt = Number((replyRes.deliveredTimeMs - baseTimeMs).toFixed(2));
      rtts.push(rtt);
      baseTimeMs = Number((replyRes.deliveredTimeMs + intervalMs).toFixed(2));
    } else {
      dropped += 1;
      baseTimeMs = Number((replyRes.deliveredTimeMs + intervalMs).toFixed(2));
    }
  }

  const avgRtt =
    rtts.length > 0
      ? Number((rtts.reduce((a, b) => a + b, 0) / rtts.length).toFixed(2))
      : undefined;
  const minRtt = rtts.length > 0 ? Math.min(...rtts) : undefined;
  const maxRtt = rtts.length > 0 ? Math.max(...rtts) : undefined;

  const success = delivered > 0;
  return {
    id: ctx.nextId('sim'),
    operation: 'ping',
    status: success ? 'completed' : 'failed',
    startedAt,
    endedAt: new Date().toISOString(),
    packetsTransmitted: transmitted,
    packetsDelivered: delivered,
    packetsDropped: dropped,
    averageLatencyMs: avgRtt,
    minLatencyMs: minRtt,
    maxLatencyMs: maxRtt,
    failureReason: success ? undefined : ctx.failureReason ?? 'NO_ROUTE',
    events: ctx.events,
    hops: ctx.hops,
    packets: ctx.packets,
    networkState: ctx.state,
    summary: success
      ? `Ping ${targetIp}: ${delivered}/${transmitted} replies received (avg RTT ${avgRtt} ms).`
      : `Ping ${targetIp} failed (${ctx.failureReason ?? 'NO_ROUTE'}): 0/${transmitted} replies received.`,
    details: {
      targetIp,
      sourceIp: sourceDevice.interfaces.find(isUsableInterfaceIp)?.ipAddress,
      rtts,
    },
  };
}

function isTcpPortListeningOnDevice(device: Device, port: number): { open: boolean; serviceName: string } {
  const model = getDeviceModelById(device.modelId);
  const services = normalizeDeviceServices(device, model);

  if (port === services.http.port || (port === 443 && services.http.httpsEnabled)) {
    return {
      open: services.http.enabled,
      serviceName: port === 443 ? 'HTTPS' : 'HTTP',
    };
  }
  if (port === services.ftp.port) {
    return { open: services.ftp.enabled, serviceName: 'FTP' };
  }
  if (port === 53) {
    return { open: services.dns.enabled, serviceName: 'DNS/TCP' };
  }
  if (device.category === 'server') {
    // Dedicated server roles validate strict listening services on well-known ports
    if (port === 80 || port === 443) {
      return { open: services.http.enabled, serviceName: port === 443 ? 'HTTPS' : 'HTTP' };
    }
    if (port === 21) {
      return { open: services.ftp.enabled, serviceName: 'FTP' };
    }
  }
  // Educational simplified listener for non-service custom port tests (>= 1024 or generic endpoints)
  return { open: true, serviceName: identifyAppProtocol('TCP', port) };
}

export function runTransportSimulation(
  project: Pick<NetworkProject, 'devices' | 'connections'>,
  options: TransportSimulationOptions,
  existingState?: SimulationNetworkStateSnapshot,
): SimulationResult {
  const startedAt = new Date().toISOString();
  const resultOp =
    options.operation ?? (options.protocol === 'TCP' ? 'tcp' : 'udp');
  const count = Math.min(20, Math.max(1, Math.round(options.count ?? 1)));
  const payloadSizeBytes = Math.min(
    1500,
    Math.max(46, Math.round(options.packetSizeBytes ?? (options.protocol === 'UDP' ? 128 : 180))),
  );
  const intervalMs = Math.min(10000, Math.max(5, Math.round(options.intervalMs ?? 5)));

  let workingState = cloneNetworkState(existingState);
  let targetIp = options.target.trim();
  const preEvents: SimulationEvent[] = [];
  const preHops: SimulationHopStep[] = [];
  const prePackets: Packet[] = [];

  if (!isValidIpv4(targetIp)) {
    const dnsResult = runDnsLookupSimulation(
      project,
      { clientDeviceId: options.sourceDeviceId, hostname: targetIp, recordType: 'A' },
      workingState,
    );
    workingState = dnsResult.networkState;
    preEvents.push(...dnsResult.events);
    preHops.push(...dnsResult.hops);
    prePackets.push(...dnsResult.packets);
    const resolvedIp = dnsResult.details?.resolvedIp as string | undefined;
    if (dnsResult.status !== 'completed' || !resolvedIp) {
      return {
        ...dnsResult,
        operation: resultOp,
        failureReason: dnsResult.failureReason ?? 'DNS_RESOLUTION_FAILED',
        summary: `${resultOp.toUpperCase()} probe failed: DNS lookup failed for "${options.target}".`,
      };
    }
    targetIp = resolvedIp;
  }

  const ctx = new DeterministicSimulationContext(project, workingState);
  ctx.events.push(...preEvents);
  for (const h of preHops) {
    ctx.hops.push({ ...h, stepIndex: ctx.hops.length + 1 });
  }
  ctx.packets.push(...prePackets);

  const sourceDevice = ctx.deviceMap.get(options.sourceDeviceId);
  if (!sourceDevice) {
    return {
      id: ctx.nextId('sim'),
      operation: resultOp,
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'NO_ROUTE',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: 'Source device not found.',
    };
  }

  const srcPort = options.sourcePort ?? (options.protocol === 'TCP' ? 49152 : 54000);
  const dstPort = Math.max(1, Math.min(65535, Math.round(options.destinationPort)));
  const appProto =
    options.operation === 'http'
      ? dstPort === 443
        ? 'HTTPS'
        : 'HTTP'
      : identifyAppProtocol(options.protocol, dstPort);
  const srcIface = selectSourceIpv4Interface(sourceDevice, targetIp);
  const srcIp = srcIface?.ipAddress ?? '0.0.0.0';
  let tMs = preHops.length > 0 ? preHops[preHops.length - 1].timestampMs + 2 : 0;

  if (options.protocol === 'UDP') {
    let delivered = 0;
    let dropped = 0;
    let firstFailure: SimulationFailureReason | undefined;
    let lastError = '';
    const latencies: number[] = [];
    let lastDeviceName = targetIp;

    for (let idx = 1; idx <= count; idx += 1) {
      const udpPkt: Packet = {
        id: ctx.nextId('pkt'),
        protocol: 'UDP',
        sourceDeviceId: sourceDevice.id,
        targetDeviceId: 'target',
        sourceIp: srcIp,
        destinationIp: targetIp,
        ttl: 64,
        sizeBytes: payloadSizeBytes,
        createdAtMs: tMs,
        status: 'in-transit',
        ipv4: {
          sourceIp: srcIp,
          destinationIp: targetIp,
          protocol: 'UDP',
          ttl: 64,
        },
        transport: {
          protocol: 'UDP',
          sourcePort: srcPort,
          destinationPort: dstPort,
          applicationProtocol: appProto,
          simplifiedBehaviorNote:
            'Educational UDP model: connectionless datagram without retransmission or checksum bit verification.',
        },
        payload: options.payloadSummary ? { data: options.payloadSummary } : undefined,
        pathDeviceIds: [sourceDevice.id],
      };
      ctx.packets.push(udpPkt);
      ctx.recordHop(
        'created',
        tMs,
        udpPkt,
        sourceDevice,
        `${sourceDevice.hostname} sent UDP datagram #${idx} ${srcIp}:${srcPort} -> ${targetIp}:${dstPort} (${appProto}, ${payloadSizeBytes}B).`,
        { egressIface: srcIface },
      );

      const res = ctx.routeAndDeliverIpv4({
        sourceDevice,
        destinationIp: targetIp,
        packet: udpPkt,
        startTimeMs: tMs,
        preferredSourceInterface: srcIface,
      });

      if (res.delivered) {
        delivered += 1;
        lastDeviceName = res.deliveredDevice?.hostname ?? targetIp;
        latencies.push(Number((res.deliveredTimeMs - tMs).toFixed(2)));
        tMs = Number((res.deliveredTimeMs + intervalMs).toFixed(2));
      } else {
        dropped += 1;
        firstFailure = firstFailure ?? res.failureReason;
        lastError = res.failureMessage ?? '';
        tMs = Number((res.deliveredTimeMs + intervalMs).toFixed(2));
      }
    }

    const avgLat =
      latencies.length > 0
        ? Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2))
        : undefined;

    return {
      id: ctx.nextId('sim'),
      operation: resultOp,
      status: delivered > 0 ? 'completed' : 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: count,
      packetsDelivered: delivered,
      packetsDropped: dropped,
      averageLatencyMs: avgLat,
      failureReason: delivered > 0 ? undefined : firstFailure ?? 'NO_ROUTE',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary:
        delivered > 0
          ? `UDP/${dstPort} (${appProto}): ${delivered}/${count} datagram(s) delivered to ${lastDeviceName} (${targetIp})${avgLat !== undefined ? ` in avg ${avgLat} ms` : ''}.`
          : `UDP/${dstPort} failed (${firstFailure ?? 'NO_ROUTE'}): ${lastError}`,
    };
  }

  // TCP / HTTP simplified 3-way handshake + data segments
  const pktProto: PacketProtocol =
    appProto === 'HTTP' || appProto === 'HTTPS' || appProto === 'FTP' ? appProto : 'TCP';
  const synPkt: Packet = {
    id: ctx.nextId('pkt'),
    protocol: pktProto,
    sourceDeviceId: sourceDevice.id,
    targetDeviceId: 'target',
    sourceIp: srcIp,
    destinationIp: targetIp,
    ttl: 64,
    sizeBytes: 60,
    createdAtMs: tMs,
    status: 'in-transit',
    ipv4: { sourceIp: srcIp, destinationIp: targetIp, protocol: 'TCP', ttl: 64 },
    transport: {
      protocol: 'TCP',
      sourcePort: srcPort,
      destinationPort: dstPort,
      flags: ['SYN'],
      applicationProtocol: appProto,
      simplifiedBehaviorNote:
        'Educational TCP model: models SYN/SYN-ACK/ACK handshake and data transfer without sliding-window congestion control.',
    },
    pathDeviceIds: [sourceDevice.id],
  };
  ctx.packets.push(synPkt);
  ctx.recordHop(
    'created',
    tMs,
    synPkt,
    sourceDevice,
    `${sourceDevice.hostname} sent ${pktProto} [SYN] ${srcIp}:${srcPort} -> ${targetIp}:${dstPort}.`,
    { egressIface: srcIface },
  );

  const synDelivery = ctx.routeAndDeliverIpv4({
    sourceDevice,
    destinationIp: targetIp,
    packet: synPkt,
    startTimeMs: tMs,
    preferredSourceInterface: srcIface,
  });

  if (!synDelivery.delivered || !synDelivery.deliveredDevice) {
    return {
      id: ctx.nextId('sim'),
      operation: resultOp,
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 1,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: synDelivery.failureReason,
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `${appProto}/${dstPort} SYN failed (${synDelivery.failureReason}): ${synDelivery.failureMessage}`,
    };
  }

  const targetDev = synDelivery.deliveredDevice;
  const listenerCheck = isTcpPortListeningOnDevice(targetDev, dstPort);
  const replyMs = Number((synDelivery.deliveredTimeMs + 1).toFixed(2));
  const replyTargetIp = synPkt.sourceIp ?? srcIp;

  if (!listenerCheck.open) {
    const rstPkt: Packet = {
      id: ctx.nextId('pkt'),
      protocol: 'TCP',
      sourceDeviceId: targetDev.id,
      targetDeviceId: sourceDevice.id,
      sourceIp: targetIp,
      destinationIp: replyTargetIp,
      ttl: 64,
      sizeBytes: 54,
      createdAtMs: replyMs,
      status: 'in-transit',
      ipv4: { sourceIp: targetIp, destinationIp: replyTargetIp, protocol: 'TCP', ttl: 64 },
      transport: {
        protocol: 'TCP',
        sourcePort: dstPort,
        destinationPort: srcPort,
        flags: ['RST', 'ACK'],
        applicationProtocol: appProto,
      },
      pathDeviceIds: [targetDev.id],
    };
    ctx.packets.push(rstPkt);
    ctx.recordHop(
      'dropped',
      replyMs,
      rstPkt,
      targetDev,
      `${targetDev.hostname} sent TCP [RST, ACK] — ${listenerCheck.serviceName} port ${dstPort} is closed/disabled.`,
      { egressIface: synDelivery.deliveredInterface },
    );
    ctx.routeAndDeliverIpv4({
      sourceDevice: targetDev,
      destinationIp: replyTargetIp,
      packet: rstPkt,
      startTimeMs: replyMs,
      preferredSourceInterface: synDelivery.deliveredInterface,
    });
    return {
      id: ctx.nextId('sim'),
      operation: resultOp,
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 2,
      packetsDelivered: 1,
      packetsDropped: 1,
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `${appProto}/${dstPort} connection refused by ${targetDev.hostname}: ${listenerCheck.serviceName} service is disabled.`,
    };
  }

  const synAckPkt: Packet = {
    id: ctx.nextId('pkt'),
    protocol: synPkt.protocol,
    sourceDeviceId: targetDev.id,
    targetDeviceId: sourceDevice.id,
    sourceIp: targetIp,
    destinationIp: replyTargetIp,
    ttl: 64,
    sizeBytes: 60,
    createdAtMs: replyMs,
    status: 'in-transit',
    ipv4: { sourceIp: targetIp, destinationIp: replyTargetIp, protocol: 'TCP', ttl: 64 },
    transport: {
      protocol: 'TCP',
      sourcePort: dstPort,
      destinationPort: srcPort,
      flags: ['SYN', 'ACK'],
      applicationProtocol: appProto,
    },
    pathDeviceIds: [targetDev.id],
  };
  ctx.packets.push(synAckPkt);
  ctx.recordHop(
    'created',
    replyMs,
    synAckPkt,
    targetDev,
    `${targetDev.hostname} replied ${pktProto} [SYN, ACK] from port ${dstPort}.`,
    { egressIface: synDelivery.deliveredInterface },
  );

  const synAckDelivery = ctx.routeAndDeliverIpv4({
    sourceDevice: targetDev,
    destinationIp: replyTargetIp,
    packet: synAckPkt,
    startTimeMs: replyMs,
    preferredSourceInterface: synDelivery.deliveredInterface,
  });

  if (!synAckDelivery.delivered) {
    return {
      id: ctx.nextId('sim'),
      operation: resultOp,
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 2,
      packetsDelivered: 1,
      packetsDropped: 1,
      failureReason: synAckDelivery.failureReason,
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `${appProto} SYN-ACK return path failed (${synAckDelivery.failureReason}).`,
    };
  }

  let dataDelivered = 0;
  let dataDropped = 0;
  let ackMs = Number((synAckDelivery.deliveredTimeMs + 1).toFixed(2));
  let dataFailure: SimulationFailureReason | undefined;

  for (let segIdx = 1; segIdx <= count; segIdx += 1) {
    const dataPkt: Packet = {
      id: ctx.nextId('pkt'),
      protocol: synPkt.protocol,
      sourceDeviceId: sourceDevice.id,
      targetDeviceId: targetDev.id,
      sourceIp: srcIp,
      destinationIp: targetIp,
      ttl: 64,
      sizeBytes: payloadSizeBytes,
      createdAtMs: ackMs,
      status: 'in-transit',
      ipv4: { sourceIp: srcIp, destinationIp: targetIp, protocol: 'TCP', ttl: 64 },
      transport: {
        protocol: 'TCP',
        sourcePort: srcPort,
        destinationPort: dstPort,
        flags: ['PSH', 'ACK'],
        applicationProtocol: appProto,
        simplifiedBehaviorNote:
          'Educational TCP session establishment + application payload delivery.',
      },
      payload: options.payloadSummary
        ? { data: options.payloadSummary, segment: segIdx }
        : appProto === 'HTTP' || appProto === 'HTTPS'
          ? { method: 'GET /', host: targetIp, segment: segIdx }
          : undefined,
      pathDeviceIds: [sourceDevice.id],
    };
    ctx.packets.push(dataPkt);
    ctx.recordHop(
      'created',
      ackMs,
      dataPkt,
      sourceDevice,
      `${sourceDevice.hostname} sent ${pktProto} [PSH, ACK] #${segIdx} to ${targetIp}:${dstPort} (${payloadSizeBytes}B).`,
      { egressIface: srcIface },
    );

    const dataDelivery = ctx.routeAndDeliverIpv4({
      sourceDevice,
      destinationIp: targetIp,
      packet: dataPkt,
      startTimeMs: ackMs,
      preferredSourceInterface: srcIface,
    });
    if (dataDelivery.delivered) {
      dataDelivered += 1;
    } else {
      dataDropped += 1;
      dataFailure = dataFailure ?? dataDelivery.failureReason;
    }
    ackMs = Number((dataDelivery.deliveredTimeMs + intervalMs).toFixed(2));
  }

  const totalTx = 2 + count;
  const totalDeliv = 2 + dataDelivered;
  const handshakeRtt = Number((synAckDelivery.deliveredTimeMs - tMs).toFixed(2));

  return {
    id: ctx.nextId('sim'),
    operation: resultOp,
    status: dataDelivered > 0 ? 'completed' : 'failed',
    startedAt,
    endedAt: new Date().toISOString(),
    packetsTransmitted: totalTx,
    packetsDelivered: totalDeliv,
    packetsDropped: dataDropped,
    averageLatencyMs: handshakeRtt,
    failureReason: dataDelivered > 0 ? undefined : dataFailure,
    events: ctx.events,
    hops: ctx.hops,
    packets: ctx.packets,
    networkState: ctx.state,
    summary:
      dataDelivered > 0
        ? `${appProto}/${dstPort} handshake & ${dataDelivered}/${count} payload segment(s) delivered between ${sourceDevice.hostname} and ${targetDev.hostname} (RTT ${handshakeRtt} ms).`
        : `${appProto} data delivery failed (${dataFailure}).`,
  };
}

export function runEthernetFrameSimulation(
  project: Pick<NetworkProject, 'devices' | 'connections'>,
  options: EthernetSimulationOptions,
  existingState?: SimulationNetworkStateSnapshot,
): SimulationResult {
  const startedAt = new Date().toISOString();
  const ctx = new DeterministicSimulationContext(project, existingState);
  const sourceDevice = ctx.deviceMap.get(options.sourceDeviceId);
  const count = Math.min(20, Math.max(1, Math.round(options.count ?? 1)));
  const frameSize = Math.min(1518, Math.max(64, Math.round(options.packetSizeBytes ?? 64)));
  const intervalMs = Math.min(10000, Math.max(5, Math.round(options.intervalMs ?? 5)));

  if (!sourceDevice) {
    return {
      id: ctx.nextId('sim'),
      operation: 'ethernet',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'LINK_DOWN',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: 'Source device not found for Layer 2 frame transmission.',
    };
  }

  const srcIface =
    (options.sourceInterfaceId
      ? sourceDevice.interfaces.find((i) => i.id === options.sourceInterfaceId)
      : undefined) ??
    sourceDevice.interfaces.find(
      (i) => i.medium !== 'console' && i.medium !== 'virtual' && i.operationalState === 'up',
    ) ??
    sourceDevice.interfaces.find((i) => i.medium !== 'console' && i.medium !== 'virtual');

  if (!srcIface) {
    return {
      id: ctx.nextId('sim'),
      operation: 'ethernet',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'LINK_DOWN',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `${sourceDevice.hostname} has no eligible Ethernet interface.`,
    };
  }

  const targetDevice = options.targetDeviceId
    ? ctx.deviceMap.get(options.targetDeviceId)
    : undefined;
  const targetIface = targetDevice?.interfaces.find(
    (i) => i.medium !== 'console' && i.medium !== 'virtual' && i.operationalState === 'up',
  ) ?? targetDevice?.interfaces.find((i) => i.medium !== 'console' && i.medium !== 'virtual');

  const srcMac = getDeterministicMac(sourceDevice, srcIface);
  const dstMac = (
    options.destinationMac ||
    (targetDevice && targetIface ? getDeterministicMac(targetDevice, targetIface) : BROADCAST_MAC)
  ).toUpperCase();
  const isBcast = dstMac === BROADCAST_MAC;

  let delivered = 0;
  let dropped = 0;
  let tMs = 0;
  let firstFailure: SimulationFailureReason | undefined;
  let lastError = '';
  const latencies: number[] = [];

  for (let i = 1; i <= count; i += 1) {
    const framePkt: Packet = {
      id: ctx.nextId('pkt'),
      protocol: 'ETHERNET',
      sourceDeviceId: sourceDevice.id,
      targetDeviceId: targetDevice?.id ?? (isBcast ? 'broadcast' : 'l2-target'),
      sourceMac: srcMac,
      destinationMac: dstMac,
      sizeBytes: frameSize,
      createdAtMs: tMs,
      status: 'in-transit',
      ethernet: {
        sourceMac: srcMac,
        destinationMac: dstMac,
        etherType: '0x0800',
        vlanId: options.vlanId ?? srcIface.vlanId,
        isBroadcast: isBcast,
      },
      pathDeviceIds: [sourceDevice.id],
    };
    ctx.packets.push(framePkt);
    ctx.recordHop(
      'created',
      tMs,
      framePkt,
      sourceDevice,
      `${sourceDevice.hostname} generated L2 Ethernet frame #${i} (${srcMac} -> ${dstMac}, ${frameSize}B).`,
      { egressIface: srcIface },
    );

    const prop = ctx.propagateEthernetFrame({
      originDevice: sourceDevice,
      originInterface: srcIface,
      packet: framePkt,
      startTimeMs: tMs,
      vlanId: options.vlanId,
    });

    const targetArrived = targetDevice
      ? prop.arrivals.find((a) => a.device.id === targetDevice.id)
      : prop.arrivals[0];

    if (prop.linkFailure || prop.vlanMismatchFailure || !targetArrived) {
      dropped += 1;
      const reason =
        prop.linkFailure?.reason ??
        prop.vlanMismatchFailure?.reason ??
        'LINK_DOWN';
      const msg =
        prop.linkFailure?.message ??
        prop.vlanMismatchFailure?.message ??
        `Frame #${i} to ${dstMac} did not reach any peer endpoint.`;
      firstFailure = firstFailure ?? reason;
      lastError = msg;
      if (framePkt.status !== 'dropped') {
        ctx.dropPacket(framePkt, prop.endTimeMs, sourceDevice, reason, msg, {
          egressIface: srcIface,
        });
      }
    } else {
      delivered += 1;
      framePkt.status = 'delivered';
      framePkt.targetDeviceId = targetArrived.device.id;
      latencies.push(Number((targetArrived.timestampMs - tMs).toFixed(2)));
      ctx.recordHop(
        'delivered',
        targetArrived.timestampMs,
        framePkt,
        targetArrived.device,
        `${targetArrived.device.hostname} received L2 Ethernet frame #${i} on ${targetArrived.iface.name}.`,
        { ingressIface: targetArrived.iface },
      );
      ctx.recordEvent(
        'packet-delivered',
        targetArrived.timestampMs,
        `L2 Frame #${i} delivered from ${sourceDevice.hostname} to ${targetArrived.device.hostname}`,
        { packetId: framePkt.id, deviceId: targetArrived.device.id },
      );
    }

    tMs = Number((prop.endTimeMs + intervalMs).toFixed(2));
  }

  const avgLat =
    latencies.length > 0
      ? Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2))
      : undefined;

  return {
    id: ctx.nextId('sim'),
    operation: 'ethernet',
    status: delivered > 0 ? 'completed' : 'failed',
    startedAt,
    endedAt: new Date().toISOString(),
    packetsTransmitted: count,
    packetsDelivered: delivered,
    packetsDropped: dropped,
    averageLatencyMs: avgLat,
    failureReason: delivered > 0 ? undefined : firstFailure ?? 'LINK_DOWN',
    events: ctx.events,
    hops: ctx.hops,
    packets: ctx.packets,
    networkState: ctx.state,
    summary:
      delivered > 0
        ? `Ethernet L2: ${delivered}/${count} frame(s) delivered (${srcMac} -> ${dstMac}).`
        : `Ethernet L2 failed (${firstFailure ?? 'LINK_DOWN'}): ${lastError}`,
  };
}

export function runArpProbeSimulation(
  project: Pick<NetworkProject, 'devices' | 'connections'>,
  options: ArpSimulationOptions,
  existingState?: SimulationNetworkStateSnapshot,
): SimulationResult {
  const startedAt = new Date().toISOString();
  const workingState = cloneNetworkState(existingState);
  const count = Math.min(10, Math.max(1, Math.round(options.count ?? 1)));
  const intervalMs = Math.min(10000, Math.max(5, Math.round(options.intervalMs ?? 5)));
  const targetIp = options.targetIp.trim();

  const ctx = new DeterministicSimulationContext(project, workingState);
  const sourceDevice = ctx.deviceMap.get(options.sourceDeviceId);
  if (!sourceDevice || !isValidIpv4(targetIp)) {
    return {
      id: ctx.nextId('sim'),
      operation: 'arp',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'ARP_FAILED',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: sourceDevice
        ? `Invalid target IPv4 "${options.targetIp}" for ARP resolution.`
        : 'Source device not found.',
    };
  }

  const srcIface = selectSourceIpv4Interface(
    sourceDevice,
    targetIp,
    options.sourceInterfaceId,
  );
  if (!srcIface) {
    return {
      id: ctx.nextId('sim'),
      operation: 'arp',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'INVALID_SUBNET',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: `${sourceDevice.hostname} has no configured IPv4 interface to send ARP requests.`,
    };
  }

  let delivered = 0;
  let dropped = 0;
  let tMs = 0;
  let resolvedMac: string | undefined;
  let failureReason: SimulationFailureReason | undefined;
  let failureMsg = '';
  const latencies: number[] = [];

  for (let i = 1; i <= count; i += 1) {
    // Force fresh ARP wire exchange on explicit ARP probe runs
    ctx.state.arpCachesByDeviceId[sourceDevice.id] = (
      ctx.state.arpCachesByDeviceId[sourceDevice.id] ?? []
    ).filter((e) => e.ipAddress !== targetIp);

    const startT = tMs;
    const arpRes = ctx.resolveArp({
      senderDevice: sourceDevice,
      senderInterface: srcIface,
      targetIp,
      startTimeMs: startT,
    });

    if (arpRes.ok && arpRes.mac) {
      delivered += 1;
      resolvedMac = arpRes.mac;
      latencies.push(Number((arpRes.endTimeMs - startT).toFixed(2)));
    } else {
      dropped += 1;
      failureReason = failureReason ?? arpRes.failureReason ?? 'ARP_FAILED';
      failureMsg = arpRes.failureMessage ?? `ARP failed for ${targetIp}.`;
    }
    tMs = Number((arpRes.endTimeMs + intervalMs).toFixed(2));
  }

  const avgLat =
    latencies.length > 0
      ? Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2))
      : undefined;

  return {
    id: ctx.nextId('sim'),
    operation: 'arp',
    status: delivered > 0 ? 'completed' : 'failed',
    startedAt,
    endedAt: new Date().toISOString(),
    packetsTransmitted: count,
    packetsDelivered: delivered,
    packetsDropped: dropped,
    averageLatencyMs: avgLat,
    failureReason: delivered > 0 ? undefined : failureReason ?? 'ARP_FAILED',
    events: ctx.events,
    hops: ctx.hops,
    packets: ctx.packets,
    networkState: ctx.state,
    summary:
      delivered > 0
        ? `ARP resolved ${targetIp} -> ${resolvedMac} (${delivered}/${count} exchanges completed).`
        : `ARP probe failed (${failureReason ?? 'ARP_FAILED'}): ${failureMsg}`,
    details: { targetIp, resolvedMac },
  };
}

export function runTracerouteSimulation(
  project: Pick<NetworkProject, 'devices' | 'connections'>,
  options: TracerouteSimulationOptions,
  existingState?: SimulationNetworkStateSnapshot,
): SimulationResult {
  const startedAt = new Date().toISOString();
  const maxHops = Math.min(16, Math.max(1, Math.round(options.maxHops ?? 12)));

  let workingState = cloneNetworkState(existingState);
  let targetIp = options.target.trim();
  const preEvents: SimulationEvent[] = [];
  const preHops: SimulationHopStep[] = [];
  const prePackets: Packet[] = [];

  if (!isValidIpv4(targetIp)) {
    const dnsResult = runDnsLookupSimulation(
      project,
      { clientDeviceId: options.sourceDeviceId, hostname: targetIp, recordType: 'A' },
      workingState,
    );
    workingState = dnsResult.networkState;
    preEvents.push(...dnsResult.events);
    preHops.push(...dnsResult.hops);
    prePackets.push(...dnsResult.packets);
    const resolvedIp = dnsResult.details?.resolvedIp as string | undefined;
    if (dnsResult.status !== 'completed' || !resolvedIp) {
      return {
        ...dnsResult,
        operation: 'traceroute',
        failureReason: dnsResult.failureReason ?? 'DNS_RESOLUTION_FAILED',
        summary: `Traceroute failed: could not resolve hostname "${options.target}".`,
      };
    }
    targetIp = resolvedIp;
  }

  const ctx = new DeterministicSimulationContext(project, workingState);
  ctx.events.push(...preEvents);
  for (const h of preHops) {
    ctx.hops.push({ ...h, stepIndex: ctx.hops.length + 1 });
  }
  ctx.packets.push(...prePackets);

  const sourceDevice = ctx.deviceMap.get(options.sourceDeviceId);
  if (!sourceDevice) {
    return {
      id: ctx.nextId('sim'),
      operation: 'traceroute',
      status: 'failed',
      startedAt,
      endedAt: new Date().toISOString(),
      packetsTransmitted: 0,
      packetsDelivered: 0,
      packetsDropped: 1,
      failureReason: 'NO_ROUTE',
      events: ctx.events,
      hops: ctx.hops,
      packets: ctx.packets,
      networkState: ctx.state,
      summary: 'Source device not found.',
    };
  }

  const tracerouteHops: Array<{
    hopNumber: number;
    deviceId?: string;
    deviceHostname: string;
    ipAddress: string;
    rttMs?: number;
    status: 'ttl-exceeded' | 'reached' | 'dropped' | 'timeout';
    failureReason?: SimulationFailureReason;
    summary: string;
  }> = [];

  let tMs = preHops.length > 0 ? preHops[preHops.length - 1].timestampMs + 2 : 0;
  let reached = false;
  let transmitted = 0;
  let deliveredCount = 0;
  let droppedCount = 0;
  let terminalReason: SimulationFailureReason | undefined;

  for (let probeTtl = 1; probeTtl <= maxHops; probeTtl += 1) {
    transmitted += 1;
    const srcIface = selectSourceIpv4Interface(sourceDevice, targetIp);
    const srcIp = srcIface?.ipAddress ?? '0.0.0.0';
    const probeStartMs = tMs;
    const hopCountBefore = ctx.hops.length;

    const probePkt: Packet = {
      id: ctx.nextId('pkt'),
      protocol: 'ICMP',
      sourceDeviceId: sourceDevice.id,
      targetDeviceId: 'target',
      sourceIp: srcIp,
      destinationIp: targetIp,
      ttl: probeTtl,
      sizeBytes: 64,
      createdAtMs: probeStartMs,
      status: 'in-transit',
      ipv4: {
        sourceIp: srcIp,
        destinationIp: targetIp,
        protocol: 'ICMP',
        ttl: probeTtl,
      },
      icmp: {
        type: 'echo-request',
        code: 0,
        identifier: 0x2000 + probeTtl,
        sequence: probeTtl,
      },
      pathDeviceIds: [sourceDevice.id],
    };
    ctx.packets.push(probePkt);
    ctx.recordHop(
      'created',
      probeStartMs,
      probePkt,
      sourceDevice,
      `${sourceDevice.hostname} sent Traceroute probe #${probeTtl} (TTL=${probeTtl}) -> ${targetIp}.`,
      { egressIface: srcIface },
    );

    const probeRes = ctx.routeAndDeliverIpv4({
      sourceDevice,
      destinationIp: targetIp,
      packet: probePkt,
      startTimeMs: probeStartMs,
      preferredSourceInterface: srcIface,
    });

    if (probeRes.delivered && probeRes.deliveredDevice) {
      deliveredCount += 1;
      reached = true;
      const rtt = Number((probeRes.deliveredTimeMs - probeStartMs).toFixed(2));
      tracerouteHops.push({
        hopNumber: probeTtl,
        deviceId: probeRes.deliveredDevice.id,
        deviceHostname: probeRes.deliveredDevice.hostname,
        ipAddress: probeRes.deliveredInterface?.ipAddress ?? targetIp,
        rttMs: rtt,
        status: 'reached',
        summary: `Reached destination ${probeRes.deliveredDevice.hostname} (${targetIp}) in ${rtt} ms.`,
      });
      tMs = Number((probeRes.deliveredTimeMs + 5).toFixed(2));
      break;
    }

    if (probeRes.failureReason === 'TTL_EXPIRED') {
      // Find the router step that expired TTL
      const dropHop = [...ctx.hops.slice(hopCountBefore)]
        .reverse()
        .find((h) => h.action === 'dropped' && h.failureReason === 'TTL_EXPIRED');
      const hopDevice = dropHop ? ctx.deviceMap.get(dropHop.deviceId) : undefined;
      const hopIp =
        hopDevice?.interfaces.find((i) => i.id === dropHop?.ingressInterfaceId)?.ipAddress ??
        hopDevice?.interfaces.find(isUsableInterfaceIp)?.ipAddress ??
        'unknown';
      const rtt = Number((probeRes.deliveredTimeMs - probeStartMs).toFixed(2));
      deliveredCount += 1; // Intermediate router answered with ICMP Time Exceeded
      tracerouteHops.push({
        hopNumber: probeTtl,
        deviceId: hopDevice?.id,
        deviceHostname: hopDevice?.hostname ?? 'Router',
        ipAddress: hopIp,
        rttMs: rtt,
        status: 'ttl-exceeded',
        summary: `Hop ${probeTtl}: ${hopDevice?.hostname ?? 'Router'} (${hopIp}) returned ICMP Time Exceeded (${rtt} ms).`,
      });
      tMs = Number((probeRes.deliveredTimeMs + 5).toFixed(2));
      continue;
    }

    // Genuine network failure before reaching target (NO_ROUTE, ACL_DENIED, LINK_DOWN, etc.)
    droppedCount += 1;
    terminalReason = probeRes.failureReason;
    tracerouteHops.push({
      hopNumber: probeTtl,
      deviceHostname: '*',
      ipAddress: '*',
      status: 'dropped',
      failureReason: probeRes.failureReason,
      summary: probeRes.failureMessage ?? `Probe stopped at hop ${probeTtl} (${probeRes.failureReason}).`,
    });
    break;
  }

  return {
    id: ctx.nextId('sim'),
    operation: 'traceroute',
    status: reached ? 'completed' : 'failed',
    startedAt,
    endedAt: new Date().toISOString(),
    packetsTransmitted: transmitted,
    packetsDelivered: deliveredCount,
    packetsDropped: droppedCount,
    averageLatencyMs:
      tracerouteHops.length > 0 ? tracerouteHops[tracerouteHops.length - 1].rttMs : undefined,
    failureReason: reached ? undefined : terminalReason ?? 'TTL_EXPIRED',
    events: ctx.events,
    hops: ctx.hops,
    packets: ctx.packets,
    networkState: ctx.state,
    summary: reached
      ? `Traceroute to ${targetIp} completed in ${tracerouteHops.length} hop(s).`
      : `Traceroute to ${targetIp} stopped at hop ${tracerouteHops.length} (${terminalReason ?? 'TTL_EXPIRED'}).`,
    details: {
      targetIp,
      hops: tracerouteHops,
    },
  };
}

