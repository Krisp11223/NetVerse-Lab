import type { DeviceCategory, DeviceModel } from '../../../types';
import { ENDPOINT_MODELS } from './endpoints';
import { IOT_MODELS } from './iot';
import { ISP_GPON_MODELS } from './ispGpon';
import { ROUTER_MODELS } from './routers';
import { SECURITY_MODELS } from './security';
import { SERVER_MODELS } from './servers';
import { SWITCH_MODELS } from './switches';
import { WIRELESS_MODELS } from './wireless';

export interface DeviceCategoryDescriptor {
  id: DeviceCategory;
  label: string;
  description: string;
}

export const DEVICE_CATEGORY_LIST: DeviceCategoryDescriptor[] = [
  { id: 'router', label: 'Routers', description: 'Standard, enterprise, core, edge, branch, and ISP routing platforms' },
  { id: 'switch', label: 'Switches', description: 'Layer 2, Layer 3, PoE, aggregation, core, and data center switching' },
  { id: 'wireless', label: 'Wireless', description: 'Access points, controllers, point-to-point bridges, mesh, and home Wi-Fi' },
  { id: 'security', label: 'Security', description: 'Firewalls, NGFW, UTM, IDS/IPS sensors, and VPN gateways' },
  { id: 'endpoint', label: 'End Devices', description: 'PCs, laptops, printers, VoIP phones, mobile clients, and workstations' },
  { id: 'iot', label: 'IoT', description: 'Smart sensors, actuators, cameras, gateways, and automation controllers' },
  { id: 'isp-gpon', label: 'ISP & GPON', description: 'OLT, ONU, ONT, PLC splitters, ODF, FDB, media converters, VDSL, and DOCSIS' },
  { id: 'server', label: 'Servers', description: 'HTTP, DNS, DHCP, FTP, Email, Database, NTP, Syslog, RADIUS, and TFTP' },
];

export const DEVICE_CATALOG: ReadonlyArray<DeviceModel> = [
  ...ROUTER_MODELS,
  ...SWITCH_MODELS,
  ...WIRELESS_MODELS,
  ...SECURITY_MODELS,
  ...ENDPOINT_MODELS,
  ...IOT_MODELS,
  ...ISP_GPON_MODELS,
  ...SERVER_MODELS,
];

export function getDeviceModelById(modelId: string): DeviceModel | undefined {
  return DEVICE_CATALOG.find((model) => model.id === modelId);
}

export function getDeviceTotalInterfaces(model: DeviceModel): number {
  return model.interfaceTemplates.reduce((sum, tpl) => sum + tpl.count, 0);
}

export function getDeviceCategoryCount(category: DeviceCategory): number {
  return DEVICE_CATALOG.filter((model) => model.category === category).length;
}

export function filterDeviceCatalog(params: {
  category?: DeviceCategory | 'all';
  searchQuery?: string;
}): DeviceModel[] {
  const category = params.category ?? 'all';
  const q = params.searchQuery?.trim().toLowerCase() ?? '';

  return DEVICE_CATALOG.filter((model) => {
    if (category !== 'all' && model.category !== category) {
      return false;
    }
    if (!q) return true;

    const haystack = [
      model.name,
      model.modelName,
      model.deviceType,
      model.description,
      ...model.capabilities,
      ...model.interfaceTemplates.map((t) => `${t.namePrefix} ${t.medium}`),
    ]
      .join(' ')
      .toLowerCase();

    return haystack.includes(q);
  });
}
