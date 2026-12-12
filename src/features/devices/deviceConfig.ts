import type {
  Device,
  DeviceLogEntry,
  DeviceLogSource,
  DeviceModel,
  DeviceServicesConfig,
  DeviceStartupSnapshot,
  StaticRouteEntry,
  VlanEntry,
} from '../../types';
import { createId } from '../../utilities';

export interface HardwareModuleSlotSpec {
  slotId: string;
  label: string;
  defaultModule: string;
  compatibleModules: string[];
}

export interface ComputedRouteRow {
  code: 'C' | 'L' | 'S' | 'S*';
  prefix: string;
  mask: string;
  cidr: number;
  nextHop: string;
  interfaceName: string;
  metric: string;
  active: boolean;
  sourceId?: string;
}

export function createDeviceLog(
  source: DeviceLogSource,
  severity: DeviceLogEntry['severity'],
  message: string,
): DeviceLogEntry {
  return {
    id: createId('log'),
    timestamp: new Date().toISOString(),
    severity,
    source,
    message,
  };
}

export function appendLogEntry(
  logs: DeviceLogEntry[] | undefined,
  source: DeviceLogSource,
  severity: DeviceLogEntry['severity'],
  message: string,
): DeviceLogEntry[] {
  const entry = createDeviceLog(source, severity, message);
  return [entry, ...(logs ?? [])].slice(0, 120);
}

export function createDefaultServicesForModel(model: DeviceModel): DeviceServicesConfig {
  const serviceHint =
    typeof model.defaultConfig?.service === 'string'
      ? model.defaultConfig.service
      : '';
  const dhcpEnabled =
    serviceHint === 'dhcp' || Boolean(model.defaultConfig?.dhcpServer);
  const dnsEnabled = serviceHint === 'dns';
  const httpEnabled = serviceHint === 'http';
  const ftpEnabled = serviceHint === 'ftp';
  const ntpEnabled = serviceHint === 'ntp';
  const syslogEnabled = serviceHint === 'syslog';

  return {
    dhcp: {
      enabled: dhcpEnabled,
      pools: [],
    },
    dns: {
      enabled: dnsEnabled,
      domainName: 'netverse.local',
      records: [],
    },
    http: {
      enabled: httpEnabled,
      port: typeof model.defaultConfig?.port === 'number' && httpEnabled ? model.defaultConfig.port : 80,
      httpsEnabled: httpEnabled,
    },
    ftp: {
      enabled: ftpEnabled,
      port: typeof model.defaultConfig?.port === 'number' && ftpEnabled ? model.defaultConfig.port : 21,
      anonymousRead: false,
    },
    ntp: {
      enabled: ntpEnabled,
      serverIp: undefined,
    },
    syslog: {
      enabled: syslogEnabled,
      serverIp: undefined,
    },
  };
}

export function createDefaultVlansForModel(model: DeviceModel): VlanEntry[] {
  if (
    model.category === 'switch' ||
    model.category === 'router' ||
    model.category === 'security' ||
    model.category === 'wireless' ||
    model.category === 'isp-gpon'
  ) {
    return [{ id: 1, name: 'default', status: 'active' }];
  }
  return [];
}

export function getHardwareModuleSlotsForModel(model: DeviceModel): HardwareModuleSlotSpec[] {
  switch (model.category) {
    case 'router':
      return [
        {
          slotId: 'slot-0',
          label: 'WAN Interface Card (Slot 0/0)',
          defaultModule:
            model.interfaceTemplates.some((t) => t.medium === 'serial')
              ? 'HWIC-2T Dual Serial'
              : 'NIM-2GE-CU/SFP',
          compatibleModules: [
            'HWIC-2T Dual Serial',
            'NIM-2GE-CU/SFP',
            'NIM-1MFR-T1/E1',
            'Empty Cover Plate',
          ],
        },
        {
          slotId: 'slot-1',
          label: 'Service / Uplink Bay (Slot 0/1)',
          defaultModule: model.interfaceTemplates.some((t) => t.medium === 'fiber')
            ? 'SFP-10G-LR Optical Transceiver'
            : 'GE-Copper Fixed Module',
          compatibleModules: [
            'SFP-10G-LR Optical Transceiver',
            'SFP-10G-SR Multi-Mode',
            'GE-Copper Fixed Module',
            'Empty Cover Plate',
          ],
        },
      ];
    case 'switch':
      return [
        {
          slotId: 'uplink-0',
          label: 'Uplink Expansion Module',
          defaultModule: model.interfaceTemplates.some((t) => t.speedMbps >= 10000)
            ? 'C3850-NM-4-10G SFP+'
            : 'GLC-SX-MMD 2x 1G SFP',
          compatibleModules: [
            'C3850-NM-4-10G SFP+',
            'GLC-SX-MMD 2x 1G SFP',
            'GLC-LH-SM Long-Reach',
            'Empty Cover Plate',
          ],
        },
        {
          slotId: 'psu-0',
          label: 'Power Supply Bay B',
          defaultModule: 'PWR-C1-350WAC',
          compatibleModules: ['PWR-C1-350WAC', 'PWR-C1-715WAC-PoE+', 'Empty Bay'],
        },
      ];
    case 'security':
      return [
        {
          slotId: 'slot-0',
          label: 'Security I/O Expansion',
          defaultModule: 'NGFW-4x10G-SFP+ Module',
          compatibleModules: [
            'NGFW-4x10G-SFP+ Module',
            'NGFW-8x1G-Copper Fail-Open',
            'Empty Cover Plate',
          ],
        },
      ];
    case 'isp-gpon':
      return [
        {
          slotId: 'pon-0',
          label: 'Optical Line / Access Card',
          defaultModule:
            model.deviceType === 'olt'
              ? 'GPON-8P Class C+ Line Card'
              : 'SC/APC Optical Transceiver',
          compatibleModules: [
            'GPON-8P Class C+ Line Card',
            'XGS-PON Combo Card',
            'SC/APC Optical Transceiver',
            'Empty Cover Plate',
          ],
        },
      ];
    case 'server':
      return [
        {
          slotId: 'nic-0',
          label: 'PCIe Network Adapter',
          defaultModule: 'Dual-Port 10GbE SFP+ NIC',
          compatibleModules: [
            'Dual-Port 10GbE SFP+ NIC',
            'Quad-Port 1GbE Base-T NIC',
            'Empty Slot',
          ],
        },
      ];
    default:
      return [
        {
          slotId: 'nic-0',
          label: 'Integrated Adapter Bay',
          defaultModule: model.interfaceTemplates.some((t) => t.medium === 'wireless')
            ? 'Dual-Band Wi-Fi 6 Radio + Gigabit NIC'
            : 'Integrated Gigabit Ethernet Controller',
          compatibleModules: [
            'Dual-Band Wi-Fi 6 Radio + Gigabit NIC',
            'Integrated Gigabit Ethernet Controller',
          ],
        },
      ];
  }
}

export function createDefaultModulesForModel(model: DeviceModel): Record<string, string> {
  const slots = getHardwareModuleSlotsForModel(model);
  const record: Record<string, string> = {};
  for (const slot of slots) {
    record[slot.slotId] = slot.defaultModule;
  }
  return record;
}

export function normalizeDeviceServices(device: Device, model?: DeviceModel): DeviceServicesConfig {
  if (device.services) {
    return device.services;
  }
  if (model) {
    return createDefaultServicesForModel(model);
  }
  return {
    dhcp: { enabled: false, pools: [] },
    dns: { enabled: false, domainName: 'netverse.local', records: [] },
    http: { enabled: false, port: 80, httpsEnabled: false },
    ftp: { enabled: false, port: 21, anonymousRead: false },
  };
}

export function normalizeDeviceVlans(device: Device): VlanEntry[] {
  if (device.vlans && device.vlans.length > 0) {
    return device.vlans;
  }
  return [{ id: 1, name: 'default', status: 'active' }];
}

export function normalizeDeviceRoutes(device: Device): StaticRouteEntry[] {
  return device.staticRoutes ?? [];
}

export function buildDeviceStartupSnapshot(
  device: Device,
  model?: DeviceModel,
): DeviceStartupSnapshot {
  return {
    hostname: device.hostname,
    defaultGateway: device.defaultGateway,
    dnsServer: device.dnsServer,
    domainName: device.domainName,
    ipRouting: device.ipRouting,
    vlans: normalizeDeviceVlans(device).map((v) => ({ ...v })),
    staticRoutes: normalizeDeviceRoutes(device).map((r) => ({ ...r })),
    services: JSON.parse(JSON.stringify(normalizeDeviceServices(device, model))) as DeviceServicesConfig,
    interfaces: device.interfaces.map((iface) => ({
      name: iface.name,
      adminState: iface.adminState,
      ipAddress: iface.ipAddress,
      subnetMask: iface.subnetMask,
      ipv6Address: iface.ipv6Address,
      dhcpEnabled: iface.dhcpEnabled,
      description: iface.description,
      vlanId: iface.vlanId,
      switchportMode: iface.switchportMode,
    })),
    savedAt: new Date().toISOString(),
  };
}

export function isValidIpv4(ip: string): boolean {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = Number(part);
    return num >= 0 && num <= 255;
  });
}

export function ipv4ToInt(ip: string): number {
  const parts = ip.trim().split('.').map(Number);
  return (
    (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0)
  );
}

export function intToIpv4(num: number): string {
  return [
    (num >>> 24) & 0xff,
    (num >>> 16) & 0xff,
    (num >>> 8) & 0xff,
    num & 0xff,
  ].join('.');
}

export function maskToCidr(mask: string): number | null {
  if (!isValidIpv4(mask)) return null;
  const val = ipv4ToInt(mask);
  if (val === 0) return 0;
  // Verify contiguous 1s followed by 0s
  const inverted = (~val) >>> 0;
  if (((inverted + 1) & inverted) !== 0) return null;
  let bits = 0;
  let cursor = val;
  while (cursor !== 0) {
    bits += cursor & 1;
    cursor >>>= 1;
  }
  return bits;
}

export function getNetworkAddress(ip: string, mask: string): string | null {
  if (!isValidIpv4(ip) || maskToCidr(mask) === null) return null;
  return intToIpv4((ipv4ToInt(ip) & ipv4ToInt(mask)) >>> 0);
}

export function computeEffectiveRoutingTable(device: Device): ComputedRouteRow[] {
  const rows: ComputedRouteRow[] = [];

  for (const iface of device.interfaces) {
    if (!iface.ipAddress || !iface.subnetMask) continue;
    const cidr = maskToCidr(iface.subnetMask);
    const network = getNetworkAddress(iface.ipAddress, iface.subnetMask);
    if (cidr === null || !network) continue;

    const isLinkUp = iface.adminState === 'up' && iface.operationalState === 'up';
    rows.push({
      code: 'C',
      prefix: network,
      mask: iface.subnetMask,
      cidr,
      nextHop: 'directly connected',
      interfaceName: iface.name,
      metric: '0/0',
      active: isLinkUp,
    });
    rows.push({
      code: 'L',
      prefix: iface.ipAddress,
      mask: '255.255.255.255',
      cidr: 32,
      nextHop: 'directly connected',
      interfaceName: iface.name,
      metric: '0/0',
      active: isLinkUp,
    });
  }

  for (const route of device.staticRoutes ?? []) {
    const cidr = maskToCidr(route.subnetMask) ?? 24;
    const isDefault = route.destination === '0.0.0.0' && cidr === 0;
    rows.push({
      code: isDefault ? 'S*' : 'S',
      prefix: route.destination,
      mask: route.subnetMask,
      cidr,
      nextHop: route.nextHop,
      interfaceName: route.exitInterface || 'via next-hop',
      metric: `[1/${route.metric ?? 1}]`,
      active: true,
      sourceId: route.id,
    });
  }

  if (
    device.defaultGateway &&
    isValidIpv4(device.defaultGateway) &&
    !(device.staticRoutes ?? []).some(
      (r) => r.destination === '0.0.0.0' && r.subnetMask === '0.0.0.0',
    )
  ) {
    rows.push({
      code: 'S*',
      prefix: '0.0.0.0',
      mask: '0.0.0.0',
      cidr: 0,
      nextHop: device.defaultGateway,
      interfaceName: 'default-gateway',
      metric: '[1/0]',
      active: true,
    });
  }

  return rows;
}
