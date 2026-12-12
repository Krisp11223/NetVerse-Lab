import type { CableType } from './topology';

export type DeviceCategory =
  | 'router'
  | 'switch'
  | 'wireless'
  | 'security'
  | 'endpoint'
  | 'iot'
  | 'isp-gpon'
  | 'server';

export type InterfaceMedium =
  | 'copper'
  | 'fiber'
  | 'wireless'
  | 'virtual'
  | 'pon'
  | 'serial'
  | 'coaxial'
  | 'dsl'
  | 'console';

export type InterfaceStatus = 'up' | 'down' | 'admin-down' | 'err-disabled';

export type InterfaceAdminState = 'up' | 'down';

export type InterfaceOperationalState = 'up' | 'down' | 'negotiating' | 'fault';

export type InterfaceConnectionState =
  | 'connected'
  | 'disconnected'
  | 'negotiating'
  | 'fault';

export type InterfaceMode =
  | 'access'
  | 'trunk'
  | 'routed'
  | 'pon'
  | 'management'
  | 'optical-passive';

export type DevicePowerState = 'on' | 'off' | 'booting' | 'standby';

export type DeviceVisualState =
  | 'default'
  | 'hover'
  | 'selected'
  | 'online'
  | 'offline'
  | 'warning'
  | 'error'
  | 'dragging'
  | 'locked';

export type DeviceIllustrationId =
  | 'router-standard'
  | 'router-enterprise'
  | 'router-core'
  | 'router-wireless'
  | 'router-virtual'
  | 'router-residential'
  | 'switch-l2'
  | 'switch-l3'
  | 'switch-unmanaged'
  | 'switch-poe'
  | 'switch-datacenter'
  | 'wireless-ap'
  | 'wireless-controller'
  | 'wireless-bridge'
  | 'wireless-mesh'
  | 'wireless-repeater'
  | 'security-firewall'
  | 'security-ngfw'
  | 'security-ids'
  | 'security-vpn'
  | 'endpoint-pc'
  | 'endpoint-laptop'
  | 'endpoint-server'
  | 'endpoint-printer'
  | 'endpoint-voip'
  | 'endpoint-smartphone'
  | 'endpoint-tablet'
  | 'endpoint-camera'
  | 'endpoint-thinclient'
  | 'endpoint-workstation'
  | 'iot-light'
  | 'iot-door'
  | 'iot-sensor-temp'
  | 'iot-sensor-motion'
  | 'iot-camera'
  | 'iot-fan'
  | 'iot-thermostat'
  | 'iot-gateway'
  | 'iot-controller'
  | 'gpon-olt'
  | 'gpon-onu'
  | 'gpon-ont'
  | 'gpon-splitter'
  | 'gpon-odf'
  | 'gpon-fdb'
  | 'gpon-termination'
  | 'isp-media-converter'
  | 'isp-vdsl'
  | 'isp-docsis'
  | 'server-rack';

export interface DevicePosition {
  x: number;
  y: number;
}

export interface DeviceInterface {
  id: string;
  name: string;
  label: string;
  interfaceType: string;
  medium: InterfaceMedium;
  supportedMedia: InterfaceMedium[];
  supportedCableTypes: CableType[];
  speedMbps: number;
  adminState: InterfaceAdminState;
  operationalState: InterfaceOperationalState;
  connectionState: InterfaceConnectionState;
  status: InterfaceStatus;
  mode?: InterfaceMode;
  macAddress?: string;
  ipAddress?: string;
  subnetMask?: string;
  ipv6Address?: string;
  dhcpEnabled?: boolean;
  vlanId?: number;
  switchportMode?: 'access' | 'trunk';
  trunkAllowedVlans?: number[];
  description?: string;
  duplex?: 'auto' | 'full' | 'half';
  mtu?: number;
  connectedConnectionId?: string | null;
  connectedDeviceId?: string | null;
  connectedInterfaceId?: string | null;
}

export interface DeviceInterfaceTemplate {
  namePrefix: string;
  count: number;
  startIndex?: number;
  medium: InterfaceMedium;
  speedMbps: number;
  defaultMode?: InterfaceMode;
}

export interface DeviceModel {
  id: string;
  name: string;
  modelName: string;
  vendor: string;
  category: DeviceCategory;
  deviceType: string;
  description: string;
  osFamily?: string;
  rackUnits?: number;
  illustrationId: DeviceIllustrationId;
  interfaceTemplates: DeviceInterfaceTemplate[];
  capabilities: string[];
  defaultConfig?: Record<string, unknown>;
}

export interface StaticRouteEntry {
  id: string;
  destination: string;
  subnetMask: string;
  nextHop: string;
  exitInterface?: string;
  metric?: number;
}

export interface VlanEntry {
  id: number;
  name: string;
  status: 'active' | 'suspend';
}

export interface DhcpPoolEntry {
  id: string;
  name: string;
  network: string;
  subnetMask: string;
  defaultRouter: string;
  dnsServer?: string;
}

export interface DnsRecordEntry {
  id: string;
  hostname: string;
  type: 'A' | 'CNAME' | 'PTR';
  value: string;
}

export interface DeviceServicesConfig {
  dhcp: {
    enabled: boolean;
    pools: DhcpPoolEntry[];
  };
  dns: {
    enabled: boolean;
    domainName?: string;
    records: DnsRecordEntry[];
  };
  http: {
    enabled: boolean;
    port: number;
    httpsEnabled: boolean;
  };
  ftp: {
    enabled: boolean;
    port: number;
    anonymousRead: boolean;
  };
  ntp?: {
    enabled: boolean;
    serverIp?: string;
  };
  syslog?: {
    enabled: boolean;
    serverIp?: string;
  };
}

export type DeviceLogSource =
  | 'system'
  | 'config'
  | 'interface'
  | 'cli'
  | 'routing'
  | 'service';

export interface DeviceLogEntry {
  id: string;
  timestamp: string;
  severity: 'info' | 'warning' | 'error';
  source: DeviceLogSource;
  message: string;
}

export interface DeviceStartupInterfaceSnapshot {
  name: string;
  adminState: InterfaceAdminState;
  ipAddress?: string;
  subnetMask?: string;
  ipv6Address?: string;
  dhcpEnabled?: boolean;
  description?: string;
  vlanId?: number;
  switchportMode?: 'access' | 'trunk';
}

export interface DeviceStartupSnapshot {
  hostname: string;
  defaultGateway?: string;
  dnsServer?: string;
  domainName?: string;
  ipRouting?: boolean;
  vlans: VlanEntry[];
  staticRoutes: StaticRouteEntry[];
  services: DeviceServicesConfig;
  interfaces: DeviceStartupInterfaceSnapshot[];
  savedAt: string;
}

export interface AclRuleEntry {
  id: string;
  action: 'permit' | 'deny';
  protocol: 'any' | 'icmp' | 'tcp' | 'udp';
  sourceNetwork?: string;
  sourceMask?: string;
  destinationNetwork?: string;
  destinationMask?: string;
  destinationPort?: number;
  direction?: 'in' | 'out';
  interfaceId?: string;
}

export interface DeviceNatConfig {
  enabled: boolean;
  overloadPat: boolean;
  insideInterfaceIds: string[];
  outsideInterfaceId?: string;
}

export interface Device {
  id: string;
  name: string;
  hostname: string;
  modelId: string;
  category: DeviceCategory;
  position: DevicePosition;
  powerState: DevicePowerState;
  locked?: boolean;
  defaultGateway?: string;
  dnsServer?: string;
  domainName?: string;
  ipRouting?: boolean;
  vlans?: VlanEntry[];
  staticRoutes?: StaticRouteEntry[];
  services?: DeviceServicesConfig;
  natConfig?: DeviceNatConfig;
  aclRules?: AclRuleEntry[];
  logs?: DeviceLogEntry[];
  startupConfig?: DeviceStartupSnapshot;
  installedModules?: Record<string, string>;
  interfaces: DeviceInterface[];
  config?: Record<string, unknown>;
  metadata?: Record<string, string | number | boolean>;
}
