import type { Device, DeviceLogSource, StaticRouteEntry } from './device';
import type { ConnectionStatus } from './topology';

export type SimulationMode = 'realtime' | 'simulation';

export type SimulationStatus = 'idle' | 'running' | 'paused' | 'completed' | 'failed';

export type SimulationPlaybackSpeed = 0.5 | 1 | 2 | 4;

export type PacketProtocol =
  | 'ETHERNET'
  | 'ARP'
  | 'ICMP'
  | 'TCP'
  | 'UDP'
  | 'DHCP'
  | 'DNS'
  | 'HTTP'
  | 'HTTPS'
  | 'FTP';

export type SimulationFailureReason =
  | 'NO_ROUTE'
  | 'ARP_FAILED'
  | 'DUPLICATE_IP'
  | 'INTERFACE_DOWN'
  | 'LINK_DOWN'
  | 'ACL_DENIED'
  | 'VLAN_MISMATCH'
  | 'TTL_EXPIRED'
  | 'INVALID_SUBNET'
  | 'DNS_RESOLUTION_FAILED'
  | 'DHCP_FAILED';

export interface EthernetFrameHeader {
  sourceMac: string;
  destinationMac: string;
  etherType: '0x0800' | '0x0806' | '0x8100';
  vlanId?: number;
  tagged?: boolean;
  isBroadcast: boolean;
}

export interface ArpHeader {
  opcode: 'request' | 'reply';
  senderMac: string;
  senderIp: string;
  targetMac: string;
  targetIp: string;
}

export interface Ipv4Header {
  sourceIp: string;
  destinationIp: string;
  protocol: 'ICMP' | 'TCP' | 'UDP';
  ttl: number;
  subnetMask?: string;
  networkAddress?: string;
  broadcastAddress?: string;
  natTranslatedFromIp?: string;
  natTranslatedFromPort?: number;
  natTranslatedToIp?: string;
  natTranslatedToPort?: number;
}

export interface IcmpHeader {
  type: 'echo-request' | 'echo-reply' | 'destination-unreachable' | 'time-exceeded';
  code: number;
  identifier: number;
  sequence: number;
}

export interface TransportHeader {
  protocol: 'TCP' | 'UDP';
  sourcePort: number;
  destinationPort: number;
  flags?: string[];
  applicationProtocol?: 'DHCP' | 'DNS' | 'HTTP' | 'HTTPS' | 'FTP' | 'CUSTOM';
  simplifiedBehaviorNote?: string;
}

export interface DhcpMessagePayload {
  messageType: 'DISCOVER' | 'OFFER' | 'REQUEST' | 'ACK' | 'NAK';
  transactionId: string;
  clientMac: string;
  offeredIp?: string;
  subnetMask?: string;
  defaultGateway?: string;
  dnsServer?: string;
  leaseDurationSec?: number;
  poolName?: string;
}

export interface DnsMessagePayload {
  phase: 'query' | 'response';
  hostname: string;
  recordType: 'A' | 'CNAME' | 'PTR';
  resolvedIp?: string;
  answerRecords?: string[];
  rcode: 'NOERROR' | 'NXDOMAIN' | 'SERVFAIL';
}

export interface Packet {
  id: string;
  protocol: PacketProtocol;
  sourceDeviceId: string;
  targetDeviceId: string;
  sourceIp?: string;
  destinationIp?: string;
  sourceMac?: string;
  destinationMac?: string;
  ttl?: number;
  sizeBytes: number;
  payload?: Record<string, unknown>;
  createdAtMs: number;
  status?: 'in-transit' | 'delivered' | 'dropped';
  failureReason?: SimulationFailureReason;
  ethernet?: EthernetFrameHeader;
  arp?: ArpHeader;
  ipv4?: Ipv4Header;
  icmp?: IcmpHeader;
  transport?: TransportHeader;
  dhcp?: DhcpMessagePayload;
  dns?: DnsMessagePayload;
  pathDeviceIds?: string[];
}

export interface MacTableEntry {
  macAddress: string;
  vlanId: number;
  interfaceId: string;
  interfaceName: string;
  type: 'dynamic' | 'static';
  learnedAtMs: number;
}

export interface ArpCacheEntry {
  ipAddress: string;
  macAddress: string;
  interfaceId: string;
  interfaceName: string;
  state: 'reachable' | 'failed';
  updatedAtMs: number;
}

export interface InterfaceTrafficStats {
  rxPackets: number;
  txPackets: number;
  rxBytes: number;
  txBytes: number;
  droppedPackets: number;
  errorPackets: number;
  broadcastPackets: number;
}

export interface RoutingDecisionTrace {
  deviceId: string;
  deviceHostname: string;
  destinationIp: string;
  matchedPrefix?: string;
  matchedCidr?: number;
  routeCode?: 'C' | 'L' | 'S' | 'S*';
  nextHopIp?: string;
  outInterfaceId?: string;
  outInterfaceName?: string;
  reason: string;
}

export interface NatTranslationEntry {
  id: string;
  deviceId: string;
  protocol: 'TCP' | 'UDP' | 'ICMP';
  insideLocalIp: string;
  insideLocalPort: number;
  insideGlobalIp: string;
  insideGlobalPort: number;
  outsideIp: string;
  outsidePort: number;
  createdAtMs: number;
}

export interface DhcpLeaseRecord {
  clientDeviceId: string;
  clientInterfaceId: string;
  clientMac: string;
  serverDeviceId: string;
  poolName: string;
  assignedIp: string;
  subnetMask: string;
  defaultGateway?: string;
  dnsServer?: string;
  leasedAtMs: number;
  leaseDurationSec: number;
}

export interface SimulationDeviceStateChange {
  deviceId: string;
  deviceHostname: string;
  interfaceId?: string;
  field: string;
  value: string;
  reason: string;
}

export interface SimulationNetworkLogEntry {
  id: string;
  timestamp: string;
  deviceId: string;
  deviceHostname: string;
  severity: 'info' | 'warning' | 'error';
  source: DeviceLogSource;
  message: string;
}

export interface SimulationNetworkStateSnapshot {
  macTablesByDeviceId: Record<string, MacTableEntry[]>;
  arpCachesByDeviceId: Record<string, ArpCacheEntry[]>;
  interfaceStatsByKey: Record<string, InterfaceTrafficStats>;
  natTablesByDeviceId: Record<string, NatTranslationEntry[]>;
  dhcpLeasesByServerId: Record<string, DhcpLeaseRecord[]>;
  routingDecisions: RoutingDecisionTrace[];
  deviceStateChanges: SimulationDeviceStateChange[];
  networkLogs: SimulationNetworkLogEntry[];
}

export type SimulationHopAction =
  | 'created'
  | 'l2-learn'
  | 'l2-flood'
  | 'l2-forward'
  | 'arp-request'
  | 'arp-reply'
  | 'l3-route'
  | 'nat-translate'
  | 'acl-check'
  | 'dhcp-exchange'
  | 'dns-exchange'
  | 'delivered'
  | 'dropped';

export interface SimulationHopStep {
  stepIndex: number;
  timestampMs: number;
  packetId: string;
  protocol: PacketProtocol;
  deviceId: string;
  deviceHostname: string;
  ingressInterfaceId?: string;
  ingressInterfaceName?: string;
  egressInterfaceId?: string;
  egressInterfaceName?: string;
  connectionId?: string;
  nextDeviceId?: string;
  action: SimulationHopAction;
  summary: string;
  failureReason?: SimulationFailureReason;
  packetSnapshot: Packet;
  routingDecision?: RoutingDecisionTrace;
}

export type SimulationEventType =
  | 'packet-created'
  | 'packet-forwarded'
  | 'packet-delivered'
  | 'packet-dropped'
  | 'link-state-changed'
  | 'protocol-state-changed'
  | 'error';

export interface SimulationEvent {
  id: string;
  timestampMs: number;
  type: SimulationEventType;
  packetId?: string;
  deviceId?: string;
  interfaceId?: string;
  connectionId?: string;
  failureReason?: SimulationFailureReason;
  message: string;
  details?: Record<string, unknown>;
}

export interface SimulationDevicePatch {
  deviceId: string;
  patch: Partial<Device>;
}

export type SimulationOperationKind =
  | 'ethernet'
  | 'arp'
  | 'ping'
  | 'traceroute'
  | 'dhcp'
  | 'dns'
  | 'tcp'
  | 'udp'
  | 'http';

export interface SimulationRunRecord {
  id: string;
  operation: SimulationOperationKind;
  timestamp: string;
  status: SimulationStatus;
  packetsTransmitted: number;
  packetsDelivered: number;
  packetsDropped: number;
  totalBytes: number;
  averageLatencyMs?: number;
  failureReason?: SimulationFailureReason;
  summary?: string;
}

export interface TracerouteHopReport {
  hopNumber: number;
  deviceId?: string;
  deviceHostname: string;
  ipAddress: string;
  rttMs?: number;
  status: 'ttl-exceeded' | 'reached' | 'dropped' | 'timeout';
  failureReason?: SimulationFailureReason;
  summary: string;
}

export type FaultType =
  | 'cable-disconnect'
  | 'interface-shutdown'
  | 'incorrect-ip'
  | 'incorrect-subnet-mask'
  | 'missing-route'
  | 'acl-blocking'
  | 'vlan-mismatch'
  | 'duplicate-ip';

export interface InjectedFaultRecord {
  id: string;
  projectId: string;
  faultType: FaultType;
  title: string;
  description: string;
  injectedAt: string;
  affectedDeviceIds: string[];
  affectedConnectionIds: string[];
  restorePayload: {
    connectionRestore?: {
      connectionId: string;
      originalStatus: ConnectionStatus;
      originalManualStatus?: ConnectionStatus;
    };
    interfaceRestore?: {
      deviceId: string;
      interfaceId: string;
      adminState: 'up' | 'down';
      ipAddress?: string;
      subnetMask?: string;
      vlanId?: number;
      switchportMode?: 'access' | 'trunk';
    };
    removedRoute?: {
      deviceId: string;
      route: StaticRouteEntry;
    };
    removedDefaultGateway?: {
      deviceId: string;
      defaultGateway: string;
    };
    addedAclRule?: {
      deviceId: string;
      ruleId: string;
    };
  };
}

export interface TroubleshootingScenarioDefinition {
  id: string;
  title: string;
  category: 'connectivity' | 'addressing' | 'switching' | 'services' | 'routing' | 'security' | 'optical';
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  supported: boolean;
  unsupportedReason?: string;
  templateId?: string;
  faultToInject?: FaultType;
  suggestedTest?: {
    operation: 'ping' | 'traceroute' | 'dhcp' | 'dns' | 'tcp' | 'udp' | 'http' | 'arp' | 'ethernet';
    target?: string;
    hostname?: string;
  };
  symptoms: string[];
  diagnosticSteps: string[];
  possibleCauses: string[];
  solution: string;
  explanation: string;
}

export interface SimulationResult {
  id: string;
  operation: SimulationOperationKind;
  status: SimulationStatus;
  startedAt: string;
  endedAt?: string;
  packetsTransmitted: number;
  packetsDelivered: number;
  packetsDropped: number;
  averageLatencyMs?: number;
  minLatencyMs?: number;
  maxLatencyMs?: number;
  failureReason?: SimulationFailureReason;
  events: SimulationEvent[];
  hops: SimulationHopStep[];
  packets: Packet[];
  networkState: SimulationNetworkStateSnapshot;
  devicePatches?: SimulationDevicePatch[];
  summary?: string;
  details?: Record<string, unknown>;
}
