import {
  createDeviceLog,
  getDeviceModelById,
  instantiateDeviceFromModel,
} from '../devices';
import { getCableDescriptor, validateConnectionAttempt } from '../workspace';
import type {
  CableType,
  Connection,
  Device,
  DeviceServicesConfig,
  NetworkProject,
  ProjectAnnotation,
  ProjectDifficulty,
  StaticRouteEntry,
  VlanEntry,
} from '../../types';
import { createId } from '../../utilities';
import { reconcileProjectTopology } from './projectSerializer';

export type NetworkTemplateCategory =
  | 'foundations'
  | 'switching-routing'
  | 'wireless-services'
  | 'security-enterprise'
  | 'isp-iot';

export interface NetworkTemplateDefinition {
  id: string;
  name: string;
  category: NetworkTemplateCategory;
  difficulty: ProjectDifficulty;
  description: string;
  tags: string[];
  notes: string;
  build: () => NetworkProject;
}

class TemplateTopologyBuilder {
  private devices: Device[] = [];
  private connections: Connection[] = [];
  private annotations: ProjectAnnotation[] = [];

  addDevice(params: {
    modelId: string;
    name: string;
    x: number;
    y: number;
    defaultGateway?: string;
    dnsServer?: string;
    domainName?: string;
    ipRouting?: boolean;
    vlans?: VlanEntry[];
    staticRoutes?: Array<Omit<StaticRouteEntry, 'id'>>;
    services?: Partial<DeviceServicesConfig>;
    interfaces?: Record<
      string,
      {
        ipAddress?: string;
        subnetMask?: string;
        vlanId?: number;
        switchportMode?: 'access' | 'trunk';
        trunkAllowedVlans?: number[];
        description?: string;
        dhcpEnabled?: boolean;
      }
    >;
  }): Device {
    const model = getDeviceModelById(params.modelId);
    if (!model) {
      throw new Error(`Template references unknown device model "${params.modelId}".`);
    }

    const base = instantiateDeviceFromModel(
      model,
      { x: params.x, y: params.y },
      this.devices,
    );

    const updatedInterfaces = base.interfaces.map((iface) => {
      const patch = params.interfaces?.[iface.name];
      if (!patch) return iface;
      return {
        ...iface,
        ipAddress: patch.ipAddress ?? iface.ipAddress,
        subnetMask: patch.subnetMask ?? iface.subnetMask,
        vlanId: patch.vlanId ?? iface.vlanId,
        switchportMode: patch.switchportMode ?? iface.switchportMode,
        trunkAllowedVlans: patch.trunkAllowedVlans ?? iface.trunkAllowedVlans,
        description: patch.description ?? iface.description,
        dhcpEnabled: patch.dhcpEnabled ?? iface.dhcpEnabled,
      };
    });

    const configured: Device = {
      ...base,
      name: params.name,
      hostname: params.name.replace(/\s+/g, '-'),
      defaultGateway: params.defaultGateway ?? base.defaultGateway,
      dnsServer: params.dnsServer ?? base.dnsServer,
      domainName: params.domainName ?? base.domainName,
      ipRouting: params.ipRouting ?? base.ipRouting,
      vlans: params.vlans ?? base.vlans,
      staticRoutes: params.staticRoutes
        ? params.staticRoutes.map((route) => ({ ...route, id: createId('rt') }))
        : base.staticRoutes,
      services:
        params.services && base.services
          ? {
              ...base.services,
              ...params.services,
              dhcp: params.services.dhcp ?? base.services.dhcp,
              dns: params.services.dns ?? base.services.dns,
              http: params.services.http ?? base.services.http,
              ftp: params.services.ftp ?? base.services.ftp,
            }
          : base.services,
      interfaces: updatedInterfaces,
      logs: [
        createDeviceLog(
          'system',
          'info',
          `Initialized ${params.name} (${model.modelName}) from starter template.`,
        ),
      ],
      config: {
        ...(base.config ?? {}),
        hostname: params.name.replace(/\s+/g, '-'),
      },
    };

    this.devices.push(configured);
    return configured;
  }

  connect(
    sourceDevice: Device,
    sourceInterfaceName: string,
    targetDevice: Device,
    targetInterfaceName: string,
    cableType: CableType,
    label?: string,
  ): Connection {
    const sourceInterface = sourceDevice.interfaces.find(
      (i) => i.name === sourceInterfaceName,
    );
    const targetInterface = targetDevice.interfaces.find(
      (i) => i.name === targetInterfaceName,
    );

    if (!sourceInterface) {
      throw new Error(
        `Interface "${sourceInterfaceName}" not found on "${sourceDevice.name}".`,
      );
    }
    if (!targetInterface) {
      throw new Error(
        `Interface "${targetInterfaceName}" not found on "${targetDevice.name}".`,
      );
    }

    const check = validateConnectionAttempt({
      sourceDevice,
      sourceInterface,
      targetDevice,
      targetInterface,
      cableType,
      existingConnections: this.connections,
    });
    if (!check.valid) {
      throw new Error(
        `Template connection validation failed (${sourceDevice.name}:${sourceInterfaceName} -> ${targetDevice.name}:${targetInterfaceName}): ${check.reason}`,
      );
    }

    const desc = getCableDescriptor(cableType);
    const connection: Connection = {
      id: createId('conn'),
      source: { deviceId: sourceDevice.id, interfaceId: sourceInterface.id },
      target: { deviceId: targetDevice.id, interfaceId: targetInterface.id },
      cableType,
      status: 'active',
      bandwidthMbps: Math.min(sourceInterface.speedMbps, targetInterface.speedMbps),
      latencyMs: desc.defaultLatencyMs,
      attenuationDb: desc.defaultAttenuationDb,
      label,
      routingMode: 'auto',
    };

    this.connections.push(connection);
    const reconciled = reconcileProjectTopology(this.devices, this.connections);
    this.devices = reconciled.devices;
    this.connections = reconciled.connections;
    return connection;
  }

  addAnnotation(
    text: string,
    x: number,
    y: number,
    tone: ProjectAnnotation['tone'] = 'slate',
  ): void {
    this.annotations.push({
      id: createId('note'),
      text,
      x,
      y,
      tone,
    });
  }

  finalize(meta: {
    templateId: string;
    name: string;
    description: string;
    difficulty: ProjectDifficulty;
    tags: string[];
    notes: string;
  }): NetworkProject {
    const now = new Date().toISOString();
    const reconciled = reconcileProjectTopology(this.devices, this.connections);

    let centeredDevices = reconciled.devices;
    let centeredAnnotations = this.annotations;

    if (reconciled.devices.length > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const dev of reconciled.devices) {
        minX = Math.min(minX, dev.position.x);
        maxX = Math.max(maxX, dev.position.x);
        minY = Math.min(minY, dev.position.y);
        maxY = Math.max(maxY, dev.position.y);
      }
      const offsetX = Math.round((minX + maxX) / 2);
      const offsetY = Math.round((minY + maxY) / 2);
      centeredDevices = reconciled.devices.map((dev) => ({
        ...dev,
        position: {
          x: dev.position.x - offsetX,
          y: dev.position.y - offsetY,
        },
      }));
      centeredAnnotations = this.annotations.map((note) => ({
        ...note,
        x: note.x - offsetX,
        y: note.y - offsetY,
      }));
    }

    return {
      metadata: {
        id: createId('proj'),
        name: meta.name,
        description: meta.description,
        tags: meta.tags,
        difficulty: meta.difficulty,
        createdAt: now,
        updatedAt: now,
        version: '1.0.0',
        schemaVersion: 1,
        templateId: meta.templateId,
      },
      devices: centeredDevices,
      connections: reconciled.connections,
      viewport: { zoom: 1, panX: 0, panY: 0 },
      notes: meta.notes,
      annotations: centeredAnnotations,
    };
  }
}

export const NETWORK_TEMPLATES: NetworkTemplateDefinition[] = [
  {
    id: 'two-pc-network',
    name: 'Two-PC Network',
    category: 'foundations',
    difficulty: 'beginner',
    description:
      'Direct peer-to-peer Ethernet topology connecting two workstations on a shared /24 subnet using a crossover link.',
    tags: ['peer-to-peer', 'ipv4', 'crossover'],
    notes: 'Subnet 192.168.1.0/24 · Direct host-to-host connectivity check.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-Alpha',
        x: 220,
        y: 260,
        interfaces: {
          Eth0: {
            ipAddress: '192.168.1.10',
            subnetMask: '255.255.255.0',
            description: 'Peer-to-peer link to PC-Beta',
          },
        },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-Beta',
        x: 560,
        y: 260,
        interfaces: {
          Eth0: {
            ipAddress: '192.168.1.11',
            subnetMask: '255.255.255.0',
            description: 'Peer-to-peer link to PC-Alpha',
          },
        },
      });
      b.connect(pc1, 'Eth0', pc2, 'Eth0', 'ethernet-crossover', '192.168.1.0/24');
      b.addAnnotation('Direct Crossover Link · 192.168.1.0/24', 240, 140, 'sky');
      return b.finalize({
        templateId: 'two-pc-network',
        name: 'Two-PC Network',
        description: 'Direct peer-to-peer workstation link with static IPv4 addressing.',
        difficulty: 'beginner',
        tags: ['template', 'peer-to-peer', 'ipv4'],
        notes: 'PC-Alpha (192.168.1.10) <-> PC-Beta (192.168.1.11)',
      });
    },
  },
  {
    id: 'basic-lan',
    name: 'Basic LAN',
    category: 'foundations',
    difficulty: 'beginner',
    description:
      'Single-subnet Ethernet star topology linking three desktop PCs and a shared workgroup printer through a Layer 2 switch.',
    tags: ['lan', 'switch', 'ethernet'],
    notes: 'Flat broadcast domain 192.168.10.0/24 connected via NV-S2200-24 switch.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const sw = b.addDevice({
        modelId: 'sw-layer2',
        name: 'LAN-SW-01',
        x: 420,
        y: 180,
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-01',
        x: 180,
        y: 380,
        interfaces: { Eth0: { ipAddress: '192.168.10.11', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-02',
        x: 340,
        y: 380,
        interfaces: { Eth0: { ipAddress: '192.168.10.12', subnetMask: '255.255.255.0' } },
      });
      const pc3 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-03',
        x: 500,
        y: 380,
        interfaces: { Eth0: { ipAddress: '192.168.10.13', subnetMask: '255.255.255.0' } },
      });
      const prt = b.addDevice({
        modelId: 'end-printer',
        name: 'Office-Printer',
        x: 660,
        y: 380,
        interfaces: { Eth0: { ipAddress: '192.168.10.50', subnetMask: '255.255.255.0' } },
      });
      b.connect(pc1, 'Eth0', sw, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(pc2, 'Eth0', sw, 'FastEthernet0/2', 'ethernet-straight');
      b.connect(pc3, 'Eth0', sw, 'FastEthernet0/3', 'ethernet-straight');
      b.connect(prt, 'Eth0', sw, 'FastEthernet0/4', 'ethernet-straight');
      b.addAnnotation('Single Broadcast Domain · 192.168.10.0/24', 280, 75, 'sky');
      return b.finalize({
        templateId: 'basic-lan',
        name: 'Basic LAN',
        description: 'Layer 2 star LAN with three hosts and one shared printer.',
        difficulty: 'beginner',
        tags: ['template', 'lan', 'switching'],
        notes: 'All hosts share VLAN 1 in 192.168.10.0/24.',
      });
    },
  },
  {
    id: 'router-and-switch',
    name: 'Router and Switch',
    category: 'foundations',
    difficulty: 'beginner',
    description:
      'Default gateway architecture pairing a standard router with an access switch and endpoint hosts.',
    tags: ['gateway', 'router', 'switch'],
    notes: 'Router G0/0 acts as default gateway 192.168.20.1/24.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const rtr = b.addDevice({
        modelId: 'rtr-standard',
        name: 'GW-Router',
        x: 420,
        y: 120,
        ipRouting: true,
        interfaces: {
          'GigabitEthernet0/0': {
            ipAddress: '192.168.20.1',
            subnetMask: '255.255.255.0',
            description: 'LAN Default Gateway',
          },
        },
      });
      const sw = b.addDevice({
        modelId: 'sw-managed',
        name: 'Core-SW',
        x: 420,
        y: 280,
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'Host-A',
        x: 240,
        y: 440,
        defaultGateway: '192.168.20.1',
        interfaces: { Eth0: { ipAddress: '192.168.20.10', subnetMask: '255.255.255.0' } },
      });
      const laptop = b.addDevice({
        modelId: 'end-laptop',
        name: 'Host-B',
        x: 600,
        y: 440,
        defaultGateway: '192.168.20.1',
        interfaces: { Eth0: { ipAddress: '192.168.20.11', subnetMask: '255.255.255.0' } },
      });
      b.connect(rtr, 'GigabitEthernet0/0', sw, 'GigabitEthernet0/0', 'ethernet-straight', 'Gateway Trunk');
      b.connect(pc1, 'Eth0', sw, 'GigabitEthernet0/1', 'ethernet-straight');
      b.connect(laptop, 'Eth0', sw, 'GigabitEthernet0/2', 'ethernet-straight');
      b.addAnnotation('Default Gateway: 192.168.20.1/24', 540, 100, 'emerald');
      return b.finalize({
        templateId: 'router-and-switch',
        name: 'Router and Switch',
        description: 'Foundational router-to-switch LAN topology with configured default gateway.',
        difficulty: 'beginner',
        tags: ['template', 'gateway', 'routing'],
        notes: 'GW-Router provides Layer 3 boundary at 192.168.20.1.',
      });
    },
  },
  {
    id: 'small-office',
    name: 'Small Office',
    category: 'foundations',
    difficulty: 'beginner',
    description:
      'Small business office network with branch router, PoE switch, ceiling Wi-Fi access point, workstations, and printer.',
    tags: ['smb', 'poe', 'office'],
    notes: '10.10.10.0/24 office LAN with wired and wireless client access.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const rtr = b.addDevice({
        modelId: 'rtr-branch',
        name: 'Office-Edge',
        x: 440,
        y: 100,
        ipRouting: true,
        interfaces: {
          'LAN0/0': { ipAddress: '10.10.10.1', subnetMask: '255.255.255.0', description: 'Office LAN Gateway' },
          'WAN0/0': { ipAddress: '203.0.113.2', subnetMask: '255.255.255.252', description: 'ISP Uplink' },
        },
      });
      const sw = b.addDevice({
        modelId: 'sw-poe',
        name: 'Office-PoE-SW',
        x: 440,
        y: 260,
      });
      const ap = b.addDevice({
        modelId: 'wlan-ap',
        name: 'Office-AP',
        x: 700,
        y: 260,
        defaultGateway: '10.10.10.1',
        interfaces: { GigabitEthernet0: { ipAddress: '10.10.10.5', subnetMask: '255.255.255.0' } },
      });
      const ws = b.addDevice({
        modelId: 'end-workstation',
        name: 'Eng-WS',
        x: 220,
        y: 430,
        defaultGateway: '10.10.10.1',
        interfaces: { Eth0: { ipAddress: '10.10.10.21', subnetMask: '255.255.255.0' } },
      });
      const voip = b.addDevice({
        modelId: 'end-voip-phone',
        name: 'Desk-Phone',
        x: 440,
        y: 430,
        defaultGateway: '10.10.10.1',
        interfaces: { 'SW-Port': { ipAddress: '10.10.10.31', subnetMask: '255.255.255.0' } },
      });
      const laptop = b.addDevice({
        modelId: 'end-laptop',
        name: 'Staff-Laptop',
        x: 700,
        y: 430,
        defaultGateway: '10.10.10.1',
        interfaces: { WLAN0: { ipAddress: '10.10.10.42', subnetMask: '255.255.255.0' } },
      });
      b.connect(rtr, 'LAN0/0', sw, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(sw, 'GigabitEthernet0/1', ap, 'GigabitEthernet0', 'ethernet-straight', 'PoE+ AP');
      b.connect(sw, 'GigabitEthernet0/2', ws, 'Eth0', 'ethernet-straight');
      b.connect(sw, 'GigabitEthernet0/3', voip, 'SW-Port', 'ethernet-straight', 'PoE Voice');
      b.connect(ap, 'Dot11Radio0', laptop, 'WLAN0', 'wireless', 'Corp Wi-Fi');
      b.addAnnotation('Small Office LAN · 10.10.10.0/24', 180, 100, 'sky');
      return b.finalize({
        templateId: 'small-office',
        name: 'Small Office',
        description: 'Converged SMB office network with wired workstations, VoIP, and Wi-Fi.',
        difficulty: 'beginner',
        tags: ['template', 'smb', 'office', 'poe'],
        notes: 'Branch gateway 10.10.10.1 feeds PoE switch and ceiling AP.',
      });
    },
  },
  {
    id: 'vlan-network',
    name: 'VLAN Network',
    category: 'switching-routing',
    difficulty: 'intermediate',
    description:
      'Segmented Layer 2 switch topology separating Engineering (VLAN 10) and Operations (VLAN 20) into isolated broadcast domains.',
    tags: ['vlan', '802.1q', 'segmentation'],
    notes: 'VLAN 10 (172.16.10.0/24) and VLAN 20 (172.16.20.0/24).',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const vlans: VlanEntry[] = [
        { id: 1, name: 'default', status: 'active' },
        { id: 10, name: 'Engineering', status: 'active' },
        { id: 20, name: 'Operations', status: 'active' },
      ];
      const sw = b.addDevice({
        modelId: 'sw-layer2',
        name: 'VLAN-SW-01',
        x: 440,
        y: 160,
        vlans,
        interfaces: {
          'FastEthernet0/1': { vlanId: 10, switchportMode: 'access', description: 'VLAN 10 Access' },
          'FastEthernet0/2': { vlanId: 10, switchportMode: 'access', description: 'VLAN 10 Access' },
          'FastEthernet0/3': { vlanId: 20, switchportMode: 'access', description: 'VLAN 20 Access' },
          'FastEthernet0/4': { vlanId: 20, switchportMode: 'access', description: 'VLAN 20 Access' },
        },
      });
      const eng1 = b.addDevice({
        modelId: 'end-pc',
        name: 'Eng-PC-1',
        x: 180,
        y: 380,
        interfaces: { Eth0: { ipAddress: '172.16.10.11', subnetMask: '255.255.255.0', vlanId: 10 } },
      });
      const eng2 = b.addDevice({
        modelId: 'end-pc',
        name: 'Eng-PC-2',
        x: 340,
        y: 380,
        interfaces: { Eth0: { ipAddress: '172.16.10.12', subnetMask: '255.255.255.0', vlanId: 10 } },
      });
      const ops1 = b.addDevice({
        modelId: 'end-pc',
        name: 'Ops-PC-1',
        x: 540,
        y: 380,
        interfaces: { Eth0: { ipAddress: '172.16.20.11', subnetMask: '255.255.255.0', vlanId: 20 } },
      });
      const ops2 = b.addDevice({
        modelId: 'end-pc',
        name: 'Ops-PC-2',
        x: 700,
        y: 380,
        interfaces: { Eth0: { ipAddress: '172.16.20.12', subnetMask: '255.255.255.0', vlanId: 20 } },
      });
      b.connect(eng1, 'Eth0', sw, 'FastEthernet0/1', 'ethernet-straight', 'VLAN 10');
      b.connect(eng2, 'Eth0', sw, 'FastEthernet0/2', 'ethernet-straight', 'VLAN 10');
      b.connect(ops1, 'Eth0', sw, 'FastEthernet0/3', 'ethernet-straight', 'VLAN 20');
      b.connect(ops2, 'Eth0', sw, 'FastEthernet0/4', 'ethernet-straight', 'VLAN 20');
      b.addAnnotation('VLAN 10: Engineering (172.16.10.0/24)', 160, 470, 'sky');
      b.addAnnotation('VLAN 20: Operations (172.16.20.0/24)', 520, 470, 'amber');
      return b.finalize({
        templateId: 'vlan-network',
        name: 'VLAN Network',
        description: 'Departmental VLAN isolation across Engineering and Operations.',
        difficulty: 'intermediate',
        tags: ['template', 'vlan', '802.1q'],
        notes: 'Hosts communicate within their assigned VLAN only until routed.',
      });
    },
  },
  {
    id: 'inter-vlan-network',
    name: 'Inter-VLAN Network',
    category: 'switching-routing',
    difficulty: 'intermediate',
    description:
      'Layer 3 Switch SVI and campus trunk design routing traffic between VLAN 10, VLAN 20, and VLAN 30 subnets.',
    tags: ['inter-vlan', 'svi', 'layer3-switch', 'trunk'],
    notes: 'L3 Switch connects two access switches over 10GbE fiber 802.1Q trunks.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const vlans: VlanEntry[] = [
        { id: 1, name: 'default', status: 'active' },
        { id: 10, name: 'Users', status: 'active' },
        { id: 20, name: 'Voice', status: 'active' },
        { id: 30, name: 'Servers', status: 'active' },
      ];
      const mls = b.addDevice({
        modelId: 'sw-layer3',
        name: 'L3-Core-SW',
        x: 450,
        y: 120,
        ipRouting: true,
        vlans,
        interfaces: {
          'TenGigabitEthernet1/1/1': {
            switchportMode: 'trunk',
            trunkAllowedVlans: [10, 20, 30],
            description: 'Trunk to Access-SW-A',
          },
          'TenGigabitEthernet1/1/2': {
            switchportMode: 'trunk',
            trunkAllowedVlans: [10, 20, 30],
            description: 'Trunk to Access-SW-B',
          },
          'GigabitEthernet1/0/1': {
            ipAddress: '10.30.0.1',
            subnetMask: '255.255.255.0',
            vlanId: 30,
            description: 'Server Segment',
          },
        },
      });
      const swA = b.addDevice({
        modelId: 'sw-access',
        name: 'Access-SW-A',
        x: 250,
        y: 290,
        vlans,
        interfaces: {
          'SFP1/1/0': { switchportMode: 'trunk', trunkAllowedVlans: [10, 20] },
          'GigabitEthernet1/0/0': { vlanId: 10, switchportMode: 'access' },
        },
      });
      const swB = b.addDevice({
        modelId: 'sw-access',
        name: 'Access-SW-B',
        x: 650,
        y: 290,
        vlans,
        interfaces: {
          'SFP1/1/0': { switchportMode: 'trunk', trunkAllowedVlans: [10, 20] },
          'GigabitEthernet1/0/0': { vlanId: 20, switchportMode: 'access' },
        },
      });
      const pcA = b.addDevice({
        modelId: 'end-pc',
        name: 'User-PC-10',
        x: 250,
        y: 450,
        defaultGateway: '10.10.0.1',
        interfaces: { Eth0: { ipAddress: '10.10.0.10', subnetMask: '255.255.255.0', vlanId: 10 } },
      });
      const pcB = b.addDevice({
        modelId: 'end-pc',
        name: 'Voice-PC-20',
        x: 650,
        y: 450,
        defaultGateway: '10.20.0.1',
        interfaces: { Eth0: { ipAddress: '10.20.0.10', subnetMask: '255.255.255.0', vlanId: 20 } },
      });
      const srv = b.addDevice({
        modelId: 'srv-http',
        name: 'App-Server-30',
        x: 450,
        y: 340,
        defaultGateway: '10.30.0.1',
        interfaces: { eth0: { ipAddress: '10.30.0.50', subnetMask: '255.255.255.0', vlanId: 30 } },
      });
      b.connect(mls, 'TenGigabitEthernet1/1/1', swA, 'SFP1/1/0', 'fiber-single-mode', '802.1Q Trunk');
      b.connect(mls, 'TenGigabitEthernet1/1/2', swB, 'SFP1/1/0', 'fiber-single-mode', '802.1Q Trunk');
      b.connect(mls, 'GigabitEthernet1/0/1', srv, 'eth0', 'ethernet-straight', 'VLAN 30');
      b.connect(swA, 'GigabitEthernet1/0/0', pcA, 'Eth0', 'ethernet-straight', 'VLAN 10');
      b.connect(swB, 'GigabitEthernet1/0/0', pcB, 'Eth0', 'ethernet-straight', 'VLAN 20');
      b.addAnnotation('Inter-VLAN Routing via L3-Core-SW Trunks', 300, 35, 'emerald');
      return b.finalize({
        templateId: 'inter-vlan-network',
        name: 'Inter-VLAN Network',
        description: 'Layer 3 switched campus topology with 802.1Q fiber trunks and segmented VLANs.',
        difficulty: 'intermediate',
        tags: ['template', 'inter-vlan', 'svi', 'trunk'],
        notes: 'VLAN 10 (10.10.0.0/24), VLAN 20 (10.20.0.0/24), VLAN 30 (10.30.0.0/24).',
      });
    },
  },
  {
    id: 'static-routing',
    name: 'Static Routing',
    category: 'switching-routing',
    difficulty: 'intermediate',
    description:
      'Two-site WAN topology linked over synchronous serial WAN with bidirectional static routes between remote LAN subnets.',
    tags: ['static-route', 'wan', 'serial'],
    notes: 'Site-A 192.168.1.0/24 <-> Transit 10.0.0.0/30 <-> Site-B 192.168.2.0/24.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const r1 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'SiteA-RTR',
        x: 280,
        y: 160,
        ipRouting: true,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '192.168.1.1', subnetMask: '255.255.255.0' },
          'Serial0/0/0': { ipAddress: '10.0.0.1', subnetMask: '255.255.255.252' },
        },
        staticRoutes: [
          { destination: '192.168.2.0', subnetMask: '255.255.255.0', nextHop: '10.0.0.2', metric: 1 },
        ],
      });
      const r2 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'SiteB-RTR',
        x: 620,
        y: 160,
        ipRouting: true,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '192.168.2.1', subnetMask: '255.255.255.0' },
          'Serial0/0/0': { ipAddress: '10.0.0.2', subnetMask: '255.255.255.252' },
        },
        staticRoutes: [
          { destination: '192.168.1.0', subnetMask: '255.255.255.0', nextHop: '10.0.0.1', metric: 1 },
        ],
      });
      const sw1 = b.addDevice({ modelId: 'sw-managed', name: 'SiteA-SW', x: 280, y: 310 });
      const sw2 = b.addDevice({ modelId: 'sw-managed', name: 'SiteB-SW', x: 620, y: 310 });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'SiteA-Host',
        x: 280,
        y: 460,
        defaultGateway: '192.168.1.1',
        interfaces: { Eth0: { ipAddress: '192.168.1.10', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'SiteB-Host',
        x: 620,
        y: 460,
        defaultGateway: '192.168.2.1',
        interfaces: { Eth0: { ipAddress: '192.168.2.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(r1, 'Serial0/0/0', r2, 'Serial0/0/0', 'serial-dce', '10.0.0.0/30');
      b.connect(r1, 'GigabitEthernet0/0', sw1, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(r2, 'GigabitEthernet0/0', sw2, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(sw1, 'GigabitEthernet0/1', pc1, 'Eth0', 'ethernet-straight');
      b.connect(sw2, 'GigabitEthernet0/1', pc2, 'Eth0', 'ethernet-straight');
      b.addAnnotation('WAN Serial Transit · 10.0.0.0/30', 360, 90, 'amber');
      return b.finalize({
        templateId: 'static-routing',
        name: 'Static Routing',
        description: 'Point-to-point WAN topology with bidirectional static routes.',
        difficulty: 'intermediate',
        tags: ['template', 'static-routing', 'serial', 'wan'],
        notes: 'Each router has an explicit static route to the remote LAN.',
      });
    },
  },
  {
    id: 'multi-router',
    name: 'Multi-Router',
    category: 'switching-routing',
    difficulty: 'intermediate',
    description:
      'Redundant three-router ring backbone with /30 point-to-point transit links and branch LAN gateways.',
    tags: ['multi-router', 'ring', 'wan', 'redundancy'],
    notes: 'R1-R2-R3 triangle with 10.1.0.0/30, 10.2.0.0/30, and 10.3.0.0/30 links.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const r1 = b.addDevice({
        modelId: 'rtr-enterprise',
        name: 'Core-R1',
        x: 450,
        y: 110,
        ipRouting: true,
        interfaces: {
          'TenGigabitEthernet0/1/0': { ipAddress: '10.1.0.1', subnetMask: '255.255.255.252' },
          'TenGigabitEthernet0/1/1': { ipAddress: '10.3.0.1', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/0/0': { ipAddress: '172.20.1.1', subnetMask: '255.255.255.0' },
        },
        staticRoutes: [
          { destination: '172.20.2.0', subnetMask: '255.255.255.0', nextHop: '10.1.0.2', metric: 1 },
          { destination: '172.20.3.0', subnetMask: '255.255.255.0', nextHop: '10.3.0.2', metric: 1 },
        ],
      });
      const r2 = b.addDevice({
        modelId: 'rtr-enterprise',
        name: 'Branch-R2',
        x: 220,
        y: 330,
        ipRouting: true,
        interfaces: {
          'TenGigabitEthernet0/1/0': { ipAddress: '10.1.0.2', subnetMask: '255.255.255.252' },
          'TenGigabitEthernet0/1/1': { ipAddress: '10.2.0.1', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/0/0': { ipAddress: '172.20.2.1', subnetMask: '255.255.255.0' },
        },
        staticRoutes: [
          { destination: '172.20.1.0', subnetMask: '255.255.255.0', nextHop: '10.1.0.1', metric: 1 },
          { destination: '172.20.3.0', subnetMask: '255.255.255.0', nextHop: '10.2.0.2', metric: 1 },
        ],
      });
      const r3 = b.addDevice({
        modelId: 'rtr-enterprise',
        name: 'Branch-R3',
        x: 680,
        y: 330,
        ipRouting: true,
        interfaces: {
          'TenGigabitEthernet0/1/0': { ipAddress: '10.2.0.2', subnetMask: '255.255.255.252' },
          'TenGigabitEthernet0/1/1': { ipAddress: '10.3.0.2', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/0/0': { ipAddress: '172.20.3.1', subnetMask: '255.255.255.0' },
        },
        staticRoutes: [
          { destination: '172.20.1.0', subnetMask: '255.255.255.0', nextHop: '10.3.0.1', metric: 1 },
          { destination: '172.20.2.0', subnetMask: '255.255.255.0', nextHop: '10.2.0.1', metric: 1 },
        ],
      });
      const srv = b.addDevice({
        modelId: 'srv-http',
        name: 'HQ-Portal',
        x: 450,
        y: 250,
        defaultGateway: '172.20.1.1',
        interfaces: { eth0: { ipAddress: '172.20.1.20', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'West-PC',
        x: 220,
        y: 480,
        defaultGateway: '172.20.2.1',
        interfaces: { Eth0: { ipAddress: '172.20.2.25', subnetMask: '255.255.255.0' } },
      });
      const pc3 = b.addDevice({
        modelId: 'end-pc',
        name: 'East-PC',
        x: 680,
        y: 480,
        defaultGateway: '172.20.3.1',
        interfaces: { Eth0: { ipAddress: '172.20.3.25', subnetMask: '255.255.255.0' } },
      });
      b.connect(r1, 'TenGigabitEthernet0/1/0', r2, 'TenGigabitEthernet0/1/0', 'fiber-single-mode', '10.1.0.0/30');
      b.connect(r2, 'TenGigabitEthernet0/1/1', r3, 'TenGigabitEthernet0/1/0', 'fiber-single-mode', '10.2.0.0/30');
      b.connect(r3, 'TenGigabitEthernet0/1/1', r1, 'TenGigabitEthernet0/1/1', 'fiber-single-mode', '10.3.0.0/30');
      b.connect(r1, 'GigabitEthernet0/0/0', srv, 'eth0', 'ethernet-straight');
      b.connect(r2, 'GigabitEthernet0/0/0', pc2, 'Eth0', 'ethernet-straight');
      b.connect(r3, 'GigabitEthernet0/0/0', pc3, 'Eth0', 'ethernet-straight');
      b.addAnnotation('Redundant 10GbE Fiber Router Ring', 340, 35, 'sky');
      return b.finalize({
        templateId: 'multi-router',
        name: 'Multi-Router',
        description: 'Three-router fiber ring backbone with redundant transit paths.',
        difficulty: 'intermediate',
        tags: ['template', 'multi-router', 'fiber', 'redundancy'],
        notes: 'Triangle transit links provide alternate routing paths between sites.',
      });
    },
  },
  {
    id: 'wireless-network',
    name: 'Wireless Network',
    category: 'wireless-services',
    difficulty: 'beginner',
    description:
      'Campus wireless architecture featuring a centralized WLAN Controller, PoE distribution switch, dual Access Points, and mobile endpoints.',
    tags: ['wireless', 'wifi6', 'wlc', 'ap'],
    notes: 'WLC manages AP-North and AP-South over PoE+ infrastructure.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const wlc = b.addDevice({
        modelId: 'wlan-controller',
        name: 'WLC-01',
        x: 240,
        y: 120,
        interfaces: {
          ServicePort0: { ipAddress: '10.50.0.10', subnetMask: '255.255.255.0' },
        },
      });
      const rtr = b.addDevice({
        modelId: 'rtr-enterprise',
        name: 'Campus-GW',
        x: 640,
        y: 120,
        ipRouting: true,
        interfaces: {
          'GigabitEthernet0/0/0': { ipAddress: '10.50.0.1', subnetMask: '255.255.255.0' },
        },
      });
      const sw = b.addDevice({
        modelId: 'sw-poe',
        name: 'WLAN-PoE-SW',
        x: 440,
        y: 230,
      });
      const ap1 = b.addDevice({
        modelId: 'wlan-ap',
        name: 'AP-North',
        x: 260,
        y: 350,
        defaultGateway: '10.50.0.1',
        interfaces: { GigabitEthernet0: { ipAddress: '10.50.0.21', subnetMask: '255.255.255.0' } },
      });
      const ap2 = b.addDevice({
        modelId: 'wlan-ap',
        name: 'AP-South',
        x: 620,
        y: 350,
        defaultGateway: '10.50.0.1',
        interfaces: { GigabitEthernet0: { ipAddress: '10.50.0.22', subnetMask: '255.255.255.0' } },
      });
      const laptop = b.addDevice({
        modelId: 'end-laptop',
        name: 'Laptop-WiFi',
        x: 160,
        y: 490,
        defaultGateway: '10.50.0.1',
        interfaces: { WLAN0: { ipAddress: '10.50.0.101', subnetMask: '255.255.255.0', dhcpEnabled: true } },
      });
      const phone = b.addDevice({
        modelId: 'end-smartphone',
        name: 'Mobile-01',
        x: 360,
        y: 490,
        defaultGateway: '10.50.0.1',
        interfaces: { WLAN0: { ipAddress: '10.50.0.102', subnetMask: '255.255.255.0', dhcpEnabled: true } },
      });
      const tablet = b.addDevice({
        modelId: 'end-tablet',
        name: 'Field-Tablet',
        x: 620,
        y: 490,
        defaultGateway: '10.50.0.1',
        interfaces: { WLAN0: { ipAddress: '10.50.0.103', subnetMask: '255.255.255.0', dhcpEnabled: true } },
      });
      b.connect(wlc, 'TenGigabitEthernet0/0/0', sw, 'SFP+0/0', 'fiber-single-mode', 'CAPWAP Control');
      b.connect(rtr, 'GigabitEthernet0/0/0', sw, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(sw, 'GigabitEthernet0/1', ap1, 'GigabitEthernet0', 'ethernet-straight', 'PoE+');
      b.connect(sw, 'GigabitEthernet0/2', ap2, 'GigabitEthernet0', 'ethernet-straight', 'PoE+');
      b.connect(ap1, 'Dot11Radio0', laptop, 'WLAN0', 'wireless', 'SSID: Corp-6E');
      b.connect(ap1, 'Dot11Radio1', phone, 'WLAN0', 'wireless', 'SSID: Corp-6E');
      b.connect(ap2, 'Dot11Radio0', tablet, 'WLAN0', 'wireless', 'SSID: Corp-6E');
      b.addAnnotation('Wireless Subnet · 10.50.0.0/24 · CAPWAP Managed', 280, 45, 'sky');
      return b.finalize({
        templateId: 'wireless-network',
        name: 'Wireless Network',
        description: 'Enterprise WLAN controller + dual access point wireless deployment.',
        difficulty: 'beginner',
        tags: ['template', 'wireless', 'wlc', 'wifi'],
        notes: 'Dual-band Wi-Fi 6E coverage with PoE+ backhaul.',
      });
    },
  },
  {
    id: 'dhcp-dns-network',
    name: 'DHCP/DNS Network',
    category: 'wireless-services',
    difficulty: 'intermediate',
    description:
      'Dedicated infrastructure services LAN running centralized DHCPv4 address pools and authoritative internal DNS resolution.',
    tags: ['dhcp', 'dns', 'services', 'servers'],
    notes: 'DHCP-Srv (192.168.50.2) and DNS-Srv (192.168.50.3) serve DHCP clients.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const rtr = b.addDevice({
        modelId: 'rtr-standard',
        name: 'Service-GW',
        x: 440,
        y: 100,
        ipRouting: true,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '192.168.50.1', subnetMask: '255.255.255.0' },
        },
      });
      const sw = b.addDevice({
        modelId: 'sw-managed',
        name: 'Services-SW',
        x: 440,
        y: 250,
      });
      const dhcp = b.addDevice({
        modelId: 'srv-dhcp',
        name: 'DHCP-Srv',
        x: 200,
        y: 250,
        defaultGateway: '192.168.50.1',
        interfaces: { eth0: { ipAddress: '192.168.50.2', subnetMask: '255.255.255.0' } },
        services: {
          dhcp: {
            enabled: true,
            pools: [
              {
                id: createId('pool'),
                name: 'CORP_LAN',
                network: '192.168.50.0',
                subnetMask: '255.255.255.0',
                defaultRouter: '192.168.50.1',
                dnsServer: '192.168.50.3',
              },
            ],
          },
        },
      });
      const dns = b.addDevice({
        modelId: 'srv-dns',
        name: 'DNS-Srv',
        x: 680,
        y: 250,
        defaultGateway: '192.168.50.1',
        interfaces: { eth0: { ipAddress: '192.168.50.3', subnetMask: '255.255.255.0' } },
        services: {
          dns: {
            enabled: true,
            domainName: 'corp.netverse.local',
            records: [
              { id: createId('dns'), hostname: 'portal.corp.netverse.local', type: 'A', value: '192.168.50.10' },
              { id: createId('dns'), hostname: 'dhcp.corp.netverse.local', type: 'A', value: '192.168.50.2' },
              { id: createId('dns'), hostname: 'ns1.corp.netverse.local', type: 'A', value: '192.168.50.3' },
            ],
          },
        },
      });
      const web = b.addDevice({
        modelId: 'srv-http',
        name: 'Web-Portal',
        x: 240,
        y: 430,
        defaultGateway: '192.168.50.1',
        dnsServer: '192.168.50.3',
        interfaces: { eth0: { ipAddress: '192.168.50.10', subnetMask: '255.255.255.0' } },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'Client-01',
        x: 440,
        y: 430,
        defaultGateway: '192.168.50.1',
        dnsServer: '192.168.50.3',
        interfaces: { Eth0: { dhcpEnabled: true, ipAddress: '192.168.50.100', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'Client-02',
        x: 640,
        y: 430,
        defaultGateway: '192.168.50.1',
        dnsServer: '192.168.50.3',
        interfaces: { Eth0: { dhcpEnabled: true, ipAddress: '192.168.50.101', subnetMask: '255.255.255.0' } },
      });
      b.connect(rtr, 'GigabitEthernet0/0', sw, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(dhcp, 'eth0', sw, 'GigabitEthernet0/1', 'ethernet-straight');
      b.connect(dns, 'eth0', sw, 'GigabitEthernet0/2', 'ethernet-straight');
      b.connect(web, 'eth0', sw, 'GigabitEthernet0/3', 'ethernet-straight');
      b.connect(pc1, 'Eth0', sw, 'GigabitEthernet0/4', 'ethernet-straight');
      b.connect(pc2, 'Eth0', sw, 'GigabitEthernet0/5', 'ethernet-straight');
      b.addAnnotation('DHCP Pool: 192.168.50.0/24 · DNS: 192.168.50.3', 280, 35, 'emerald');
      return b.finalize({
        templateId: 'dhcp-dns-network',
        name: 'DHCP/DNS Network',
        description: 'Network services topology with configured DHCP pools and DNS zone records.',
        difficulty: 'intermediate',
        tags: ['template', 'dhcp', 'dns', 'services'],
        notes: 'DHCP-Srv and DNS-Srv pre-configured with corp.netverse.local records.',
      });
    },
  },
  {
    id: 'firewall-network',
    name: 'Firewall Network',
    category: 'security-enterprise',
    difficulty: 'intermediate',
    description:
      'Three-zone perimeter security architecture separating External ISP transit, public DMZ servers, and trusted internal workstations.',
    tags: ['firewall', 'dmz', 'security', 'perimeter'],
    notes: 'Outside (203.0.113.0/30), DMZ (172.16.100.0/24), Inside (10.100.0.0/24).',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const isp = b.addDevice({
        modelId: 'rtr-edge',
        name: 'WAN-Edge',
        x: 440,
        y: 80,
        ipRouting: true,
        interfaces: {
          'GigabitEthernet0/1/0': { ipAddress: '203.0.113.1', subnetMask: '255.255.255.252' },
        },
      });
      const fw = b.addDevice({
        modelId: 'sec-firewall',
        name: 'Perimeter-FW',
        x: 440,
        y: 230,
        ipRouting: true,
        interfaces: {
          'Outside0/0': { ipAddress: '203.0.113.2', subnetMask: '255.255.255.252', description: 'Untrusted WAN' },
          'DMZ0/0': { ipAddress: '172.16.100.1', subnetMask: '255.255.255.0', description: 'Public DMZ' },
          'Inside0/0': { ipAddress: '10.100.0.1', subnetMask: '255.255.255.0', description: 'Trusted Internal' },
        },
      });
      const dmzWeb = b.addDevice({
        modelId: 'srv-http',
        name: 'DMZ-Web',
        x: 720,
        y: 230,
        defaultGateway: '172.16.100.1',
        interfaces: { eth0: { ipAddress: '172.16.100.10', subnetMask: '255.255.255.0' } },
      });
      const sw = b.addDevice({
        modelId: 'sw-managed',
        name: 'Inside-SW',
        x: 440,
        y: 380,
      });
      const ws = b.addDevice({
        modelId: 'end-workstation',
        name: 'Admin-WS',
        x: 300,
        y: 500,
        defaultGateway: '10.100.0.1',
        interfaces: { Eth0: { ipAddress: '10.100.0.20', subnetMask: '255.255.255.0' } },
      });
      const ftp = b.addDevice({
        modelId: 'srv-ftp',
        name: 'Internal-FTP',
        x: 580,
        y: 500,
        defaultGateway: '10.100.0.1',
        interfaces: { eth0: { ipAddress: '10.100.0.30', subnetMask: '255.255.255.0' } },
      });
      b.connect(isp, 'GigabitEthernet0/1/0', fw, 'Outside0/0', 'ethernet-straight', 'Outside');
      b.connect(fw, 'DMZ0/0', dmzWeb, 'eth0', 'ethernet-straight', 'DMZ 172.16.100.0/24');
      b.connect(fw, 'Inside0/0', sw, 'GigabitEthernet0/0', 'ethernet-straight', 'Inside 10.100.0.0/24');
      b.connect(sw, 'GigabitEthernet0/1', ws, 'Eth0', 'ethernet-straight');
      b.connect(sw, 'GigabitEthernet0/2', ftp, 'eth0', 'ethernet-straight');
      b.addAnnotation('DMZ Zone · 172.16.100.0/24', 640, 140, 'amber');
      b.addAnnotation('Trusted Zone · 10.100.0.0/24', 140, 390, 'emerald');
      return b.finalize({
        templateId: 'firewall-network',
        name: 'Firewall Network',
        description: 'Stateful zone-based firewall separating WAN, DMZ, and trusted LAN.',
        difficulty: 'intermediate',
        tags: ['template', 'firewall', 'dmz', 'security'],
        notes: 'Outside, DMZ, and Inside security zones mapped to dedicated interfaces.',
      });
    },
  },
  {
    id: 'enterprise-network',
    name: 'Enterprise Network',
    category: 'security-enterprise',
    difficulty: 'advanced',
    description:
      'Three-tier enterprise campus architecture with redundant Border NGFW, Core Router, Core/Distribution fiber switches, Access PoE closets, and Data Center servers.',
    tags: ['enterprise', '3-tier', 'campus', 'datacenter'],
    notes: 'Hierarchical Core -> Distribution -> Access + Server Farm topology.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const edge = b.addDevice({
        modelId: 'rtr-edge',
        name: 'HQ-Edge-RTR',
        x: 460,
        y: 70,
        ipRouting: true,
        interfaces: {
          'TenGigabitEthernet0/0/0': { ipAddress: '10.0.1.1', subnetMask: '255.255.255.252' },
        },
      });
      const ngfw = b.addDevice({
        modelId: 'sec-ngfw',
        name: 'HQ-NGFW',
        x: 460,
        y: 190,
        ipRouting: true,
        interfaces: {
          'sfp1/0': { ipAddress: '10.0.1.2', subnetMask: '255.255.255.252' },
          'sfp1/1': { ipAddress: '10.0.2.1', subnetMask: '255.255.255.252' },
        },
      });
      const core = b.addDevice({
        modelId: 'sw-core',
        name: 'Campus-Core',
        x: 460,
        y: 320,
        ipRouting: true,
        interfaces: {
          'TenGigE1/1/0': { ipAddress: '10.0.2.2', subnetMask: '255.255.255.252' },
        },
      });
      const distA = b.addDevice({
        modelId: 'sw-distribution',
        name: 'Dist-BldgA',
        x: 220,
        y: 440,
      });
      const distB = b.addDevice({
        modelId: 'sw-distribution',
        name: 'Dist-DataCtr',
        x: 700,
        y: 440,
      });
      const acc = b.addDevice({
        modelId: 'sw-poe',
        name: 'Access-Floor1',
        x: 220,
        y: 580,
      });
      const ws = b.addDevice({
        modelId: 'end-workstation',
        name: 'Eng-Station',
        x: 220,
        y: 710,
        defaultGateway: '10.20.10.1',
        interfaces: { SFP_0: {}, Eth0: { ipAddress: '10.20.10.15', subnetMask: '255.255.255.0' } },
      });
      const db = b.addDevice({
        modelId: 'srv-database',
        name: 'Prod-DB-01',
        x: 620,
        y: 620,
        defaultGateway: '10.40.0.1',
        interfaces: { data0: { ipAddress: '10.40.0.10', subnetMask: '255.255.255.0' } },
      });
      const web = b.addDevice({
        modelId: 'srv-http',
        name: 'Prod-App-01',
        x: 800,
        y: 620,
        defaultGateway: '10.40.0.1',
        interfaces: { eth0: { ipAddress: '10.40.0.20', subnetMask: '255.255.255.0' } },
      });
      b.connect(edge, 'TenGigabitEthernet0/0/0', ngfw, 'sfp1/0', 'fiber-single-mode', '10G WAN');
      b.connect(ngfw, 'sfp1/1', core, 'TenGigE1/1/0', 'fiber-single-mode', '10G Core');
      b.connect(core, 'FortyGigE1/0/0', distA, 'FortyGigabitEthernet1/1/0', 'fiber-single-mode', '40G Backbone');
      b.connect(core, 'FortyGigE1/0/1', distB, 'FortyGigabitEthernet1/1/0', 'fiber-single-mode', '40G DC Link');
      b.connect(distA, 'TenGigabitEthernet1/0/0', acc, 'SFP+0/0', 'fiber-multi-mode', '10G Closet');
      b.connect(acc, 'GigabitEthernet0/0', ws, 'Eth0', 'ethernet-straight');
      b.connect(distB, 'TenGigabitEthernet1/0/0', db, 'data0', 'fiber-multi-mode', '10G SAN/Data');
      b.connect(distB, 'Mgmt0', web, 'eth0', 'ethernet-straight');
      b.addAnnotation('Three-Tier Enterprise Core · 40G/10G Optical Fabric', 140, 75, 'sky');
      return b.finalize({
        templateId: 'enterprise-network',
        name: 'Enterprise Network',
        description: 'Three-tier enterprise campus and data-center reference architecture.',
        difficulty: 'advanced',
        tags: ['template', 'enterprise', 'core', 'ngfw', 'datacenter'],
        notes: '40GbE Core-to-Distribution backbone with NGFW security perimeter.',
      });
    },
  },
  {
    id: 'isp-network',
    name: 'ISP Network',
    category: 'isp-iot',
    difficulty: 'advanced',
    description:
      'Service provider backbone with Carrier Core MPLS router, dual Provider Edge (PE) routers, fiber metro switch, and customer edge termination.',
    tags: ['isp', 'mpls', 'bgp', 'backbone'],
    notes: 'Carrier Core (AS65000) interconnecting Metro PE-North & PE-South.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const core = b.addDevice({
        modelId: 'rtr-core',
        name: 'ISP-P-Core',
        x: 450,
        y: 110,
        ipRouting: true,
        interfaces: {
          'TenGigabitEthernet0/1/0/0': { ipAddress: '100.64.0.1', subnetMask: '255.255.255.252' },
          'TenGigabitEthernet0/1/0/1': { ipAddress: '100.64.0.5', subnetMask: '255.255.255.252' },
        },
      });
      const pe1 = b.addDevice({
        modelId: 'rtr-isp',
        name: 'ISP-PE-North',
        x: 240,
        y: 290,
        ipRouting: true,
        interfaces: {
          'TenGigE0/0/0': { ipAddress: '100.64.0.2', subnetMask: '255.255.255.252' },
          'TenGigE0/0/1': { ipAddress: '198.51.100.1', subnetMask: '255.255.255.252' },
        },
        staticRoutes: [
          { destination: '203.0.113.0', subnetMask: '255.255.255.0', nextHop: '100.64.0.1' },
        ],
      });
      const pe2 = b.addDevice({
        modelId: 'rtr-isp',
        name: 'ISP-PE-South',
        x: 660,
        y: 290,
        ipRouting: true,
        interfaces: {
          'TenGigE0/0/0': { ipAddress: '100.64.0.6', subnetMask: '255.255.255.252' },
          'TenGigE0/0/1': { ipAddress: '203.0.113.1', subnetMask: '255.255.255.252' },
        },
        staticRoutes: [
          { destination: '198.51.100.0', subnetMask: '255.255.255.0', nextHop: '100.64.0.5' },
        ],
      });
      const ce1 = b.addDevice({
        modelId: 'rtr-edge',
        name: 'CustA-CE',
        x: 240,
        y: 470,
        ipRouting: true,
        interfaces: {
          'TenGigabitEthernet0/0/0': { ipAddress: '198.51.100.2', subnetMask: '255.255.255.252' },
        },
      });
      const dc = b.addDevice({
        modelId: 'sw-datacenter',
        name: 'IXP-Peering-SW',
        x: 660,
        y: 470,
      });
      const ntp = b.addDevice({
        modelId: 'srv-ntp',
        name: 'ISP-NTP-Stratum1',
        x: 840,
        y: 470,
        defaultGateway: '203.0.113.1',
        interfaces: { eth0: { ipAddress: '203.0.113.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(core, 'TenGigabitEthernet0/1/0/0', pe1, 'TenGigE0/0/0', 'fiber-single-mode', '10G MPLS Core');
      b.connect(core, 'TenGigabitEthernet0/1/0/1', pe2, 'TenGigE0/0/0', 'fiber-single-mode', '10G MPLS Core');
      b.connect(pe1, 'TenGigE0/0/1', ce1, 'TenGigabitEthernet0/0/0', 'fiber-single-mode', 'Customer Transit');
      b.connect(pe2, 'TenGigE0/0/1', dc, 'Eth1/0', 'fiber-single-mode', '10G Peering');
      b.connect(dc, 'Mgmt0', ntp, 'eth0', 'ethernet-straight');
      b.addAnnotation('AS65000 Carrier Backbone · 100.64.0.0/10 Transit', 290, 35, 'amber');
      return b.finalize({
        templateId: 'isp-network',
        name: 'ISP Network',
        description: 'Service provider P/PE optical backbone with customer edge transit.',
        difficulty: 'advanced',
        tags: ['template', 'isp', 'carrier', 'fiber'],
        notes: 'Carrier core interconnects regional PE routers and peering switch.',
      });
    },
  },
  {
    id: 'gpon-ftth',
    name: 'GPON FTTH',
    category: 'isp-iot',
    difficulty: 'advanced',
    description:
      'Fiber-to-the-Home Optical Distribution Network linking a GPON OLT, Optical Distribution Frame, 1:8 PLC Splitter, subscriber ONTs/ONUs, and home endpoints.',
    tags: ['gpon', 'ftth', 'olt', 'splitter', 'ont'],
    notes: 'OLT PON0/1 -> ODF -> 1:8 Splitter -> Residential ONTs & MDU ONU.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const bng = b.addDevice({
        modelId: 'rtr-isp',
        name: 'BNG-Router',
        x: 160,
        y: 260,
        ipRouting: true,
        interfaces: {
          'TenGigE0/0/0': { ipAddress: '10.250.0.1', subnetMask: '255.255.255.252', description: 'OLT Uplink' },
        },
      });
      const olt = b.addDevice({
        modelId: 'gpon-olt',
        name: 'CO-OLT-01',
        x: 340,
        y: 260,
        interfaces: {
          'SFP+0/2/0': { ipAddress: '10.250.0.2', subnetMask: '255.255.255.252' },
        },
      });
      const odf = b.addDevice({
        modelId: 'gpon-odf',
        name: 'CO-ODF',
        x: 510,
        y: 260,
      });
      const splitter = b.addDevice({
        modelId: 'gpon-splitter-1x8',
        name: 'FDB-Splitter-1:8',
        x: 680,
        y: 260,
      });
      const ont1 = b.addDevice({
        modelId: 'gpon-ont',
        name: 'Sub-ONT-1',
        x: 880,
        y: 120,
        interfaces: {
          LAN0: { ipAddress: '192.168.1.1', subnetMask: '255.255.255.0' },
        },
      });
      const ont2 = b.addDevice({
        modelId: 'gpon-ont',
        name: 'Sub-ONT-2',
        x: 880,
        y: 260,
        interfaces: {
          LAN0: { ipAddress: '192.168.2.1', subnetMask: '255.255.255.0' },
        },
      });
      const onu = b.addDevice({
        modelId: 'gpon-onu',
        name: 'MDU-ONU-3',
        x: 880,
        y: 410,
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'Home-PC-1',
        x: 1080,
        y: 120,
        defaultGateway: '192.168.1.1',
        interfaces: { Eth0: { ipAddress: '192.168.1.15', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'Office-PC-3',
        x: 1080,
        y: 410,
        interfaces: { Eth0: { ipAddress: '192.168.3.15', subnetMask: '255.255.255.0' } },
      });
      b.connect(bng, 'TenGigE0/0/0', olt, 'SFP+0/2/0', 'fiber-single-mode', '10G Trunk');
      b.connect(olt, 'PON0/1', odf, 'PatchOut0', 'pon-feeder', '2.488G GPON Feeder');
      b.connect(odf, 'PatchOut1', splitter, 'IN', 'pon-distribution', 'Feeder Fiber');
      b.connect(splitter, 'OUT0', ont1, 'GPON0/1', 'pon-drop', 'Drop 1 (-19 dBm)');
      b.connect(splitter, 'OUT1', ont2, 'GPON0/1', 'pon-drop', 'Drop 2 (-19 dBm)');
      b.connect(splitter, 'OUT2', onu, 'PON-Uplink', 'pon-drop', 'MDU Drop');
      b.connect(ont1, 'LAN0', pc1, 'Eth0', 'ethernet-straight');
      b.connect(onu, 'Eth0/0', pc2, 'Eth0', 'ethernet-straight');
      b.addAnnotation('Passive ODN · Total Insertion Loss ~11.2 dB', 480, 120, 'emerald');
      return b.finalize({
        templateId: 'gpon-ftth',
        name: 'GPON FTTH',
        description: 'Complete FTTH optical distribution network from BNG and OLT to subscriber ONTs.',
        difficulty: 'advanced',
        tags: ['template', 'gpon', 'ftth', 'optical', 'pon'],
        notes: 'Uses GPON feeder, distribution, and drop cables across passive optical splitters.',
      });
    },
  },
  {
    id: 'ftth-end-to-end',
    name: 'ISP-to-Subscriber FTTH GPON Chain',
    category: 'isp-iot',
    difficulty: 'advanced',
    description:
      'End-to-end GPON FTTH architecture linking Internet Edge, ISP Core Router, Aggregation Switch, OLT, Feeder Fiber, 1:8 Splitter, Distribution Fiber, FAT/FDB, Drop Cable, ONU/ONT, Home Router, and Customer Devices.',
    tags: ['gpon', 'ftth', 'olt', 'splitter', 'fdb', 'onu', 'isp'],
    notes: 'Full carrier-to-home optical and IP chain ready for GPON Studio & deterministic simulation.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const inet = b.addDevice({
        modelId: 'rtr-edge',
        name: 'Internet-Edge',
        x: 60,
        y: 260,
        ipRouting: true,
        interfaces: {
          'TenGigabitEthernet0/0/0': { ipAddress: '100.64.10.1', subnetMask: '255.255.255.252', description: 'Upstream Internet Peer' },
        },
        staticRoutes: [
          { destination: '10.250.0.0', subnetMask: '255.255.255.0', nextHop: '100.64.10.2' },
          { destination: '192.168.100.0', subnetMask: '255.255.255.0', nextHop: '100.64.10.2' },
        ],
      });
      const ispCore = b.addDevice({
        modelId: 'rtr-core',
        name: 'ISP-Core-RTR',
        x: 240,
        y: 260,
        ipRouting: true,
        interfaces: {
          'TenGigabitEthernet0/1/0/0': { ipAddress: '100.64.10.2', subnetMask: '255.255.255.252', description: 'Internet Upstream' },
          'TenGigabitEthernet0/1/0/1': { ipAddress: '10.250.0.1', subnetMask: '255.255.255.0', description: 'FTTH Subscriber Gateway' },
        },
        staticRoutes: [
          { destination: '192.168.100.0', subnetMask: '255.255.255.0', nextHop: '10.250.0.10' },
        ],
      });
      const aggSw = b.addDevice({
        modelId: 'sw-distribution',
        name: 'Agg-SW-01',
        x: 420,
        y: 260,
        vlans: [
          { id: 1, name: 'default', status: 'active' },
          { id: 100, name: 'FTTH_HSI', status: 'active' },
        ],
      });
      const olt = b.addDevice({
        modelId: 'gpon-olt',
        name: 'CO-OLT-01',
        x: 600,
        y: 260,
        interfaces: {
          'SFP+0/2/0': { switchportMode: 'trunk', description: '10G Trunk to Agg-SW-01' },
        },
      });
      const splitter = b.addDevice({
        modelId: 'gpon-splitter-1x8',
        name: 'ODN-Splitter-1:8',
        x: 780,
        y: 260,
      });
      const fdb = b.addDevice({
        modelId: 'gpon-fdb',
        name: 'FAT-FDB-01',
        x: 960,
        y: 260,
      });
      const onu = b.addDevice({
        modelId: 'gpon-onu',
        name: 'Cust-ONU-01',
        x: 1140,
        y: 180,
      });
      const ont = b.addDevice({
        modelId: 'gpon-ont',
        name: 'Cust-ONT-02',
        x: 1140,
        y: 360,
      });
      const homeRouter = b.addDevice({
        modelId: 'rtr-residential-gateway',
        name: 'Home-Router-01',
        x: 1320,
        y: 180,
        ipRouting: true,
        defaultGateway: '10.250.0.1',
        interfaces: {
          WAN0: { ipAddress: '10.250.0.10', subnetMask: '255.255.255.0', description: 'GPON Bridge Uplink' },
          Eth0: { ipAddress: '192.168.100.1', subnetMask: '255.255.255.0', description: 'Home LAN' },
        },
      });
      const custPc = b.addDevice({
        modelId: 'end-pc',
        name: 'Customer-PC-1',
        x: 1500,
        y: 130,
        defaultGateway: '192.168.100.1',
        interfaces: { Eth0: { ipAddress: '192.168.100.10', subnetMask: '255.255.255.0' } },
      });
      const custLaptop = b.addDevice({
        modelId: 'end-laptop',
        name: 'Customer-Laptop-2',
        x: 1500,
        y: 250,
        defaultGateway: '192.168.100.1',
        interfaces: { WLAN0: { ipAddress: '192.168.100.11', subnetMask: '255.255.255.0' } },
      });

      b.connect(inet, 'TenGigabitEthernet0/0/0', ispCore, 'TenGigabitEthernet0/1/0/0', 'fiber-single-mode', 'Internet Uplink');
      b.connect(ispCore, 'TenGigabitEthernet0/1/0/1', aggSw, 'TenGigabitEthernet1/0/0', 'fiber-single-mode', '10G Core Trunk');
      b.connect(aggSw, 'TenGigabitEthernet1/0/1', olt, 'SFP+0/2/0', 'fiber-single-mode', 'OLT 10G Uplink');
      b.connect(olt, 'PON0/1', splitter, 'IN', 'pon-feeder', 'Feeder Fiber (4.5 km)');
      b.connect(splitter, 'OUT0', fdb, 'Feeder0', 'pon-distribution', 'Distribution Fiber (1.8 km)');
      b.connect(fdb, 'Drop0', onu, 'PON-Uplink', 'pon-drop', 'Drop Cable 1 (0.3 km)');
      b.connect(fdb, 'Drop1', ont, 'GPON0/1', 'pon-drop', 'Drop Cable 2 (0.4 km)');
      b.connect(onu, 'Eth0/0', homeRouter, 'WAN0', 'ethernet-straight', 'UNI Copper');
      b.connect(homeRouter, 'Eth0', custPc, 'Eth0', 'ethernet-straight');
      b.connect(homeRouter, 'WiFi', custLaptop, 'WLAN0', 'wireless', 'Home Wi-Fi');
      b.addAnnotation('Carrier FTTH Chain: Internet -> ISP Core -> Agg SW -> OLT -> Splitter -> FDB -> ONU -> Home Router -> PC', 240, 80, 'emerald');
      return b.finalize({
        templateId: 'ftth-end-to-end',
        name: 'ISP-to-Subscriber FTTH GPON Chain',
        description: 'End-to-end carrier GPON access chain from Internet Edge to Customer Devices.',
        difficulty: 'advanced',
        tags: ['template', 'gpon', 'ftth', 'olt', 'onu', 'isp'],
        notes: 'Complete end-to-end FTTH topology supporting optical budget analysis, OLT ONU provisioning, and deterministic ICMP tests.',
      });
    },
  },
  {
    id: 'iot-network',
    name: 'IoT Network',
    category: 'isp-iot',
    difficulty: 'beginner',
    description:
      'Smart home/building automation network connecting a Home Automation Controller, IoT Gateway, Wireless Router, and telemetry sensors/actuators.',
    tags: ['iot', 'smart-home', 'mqtt', 'sensors'],
    notes: '192.168.80.0/24 isolated IoT subnet with wireless & wired smart devices.',
    build: () => {
      const b = new TemplateTopologyBuilder();
      const gwRouter = b.addDevice({
        modelId: 'rtr-wireless',
        name: 'Home-WiFi-GW',
        x: 440,
        y: 110,
        ipRouting: true,
        interfaces: {
          LAN0: { ipAddress: '192.168.80.1', subnetMask: '255.255.255.0' },
        },
      });
      const controller = b.addDevice({
        modelId: 'iot-home-controller',
        name: 'Auto-Hub',
        x: 260,
        y: 260,
        defaultGateway: '192.168.80.1',
        interfaces: { Eth0: { ipAddress: '192.168.80.10', subnetMask: '255.255.255.0' } },
      });
      const iotGw = b.addDevice({
        modelId: 'iot-gateway',
        name: 'Zigbee-Bridge',
        x: 620,
        y: 260,
        defaultGateway: '192.168.80.1',
        interfaces: { Eth0: { ipAddress: '192.168.80.11', subnetMask: '255.255.255.0' } },
      });
      const door = b.addDevice({
        modelId: 'iot-smart-door',
        name: 'Front-Door-Lock',
        x: 160,
        y: 440,
        defaultGateway: '192.168.80.1',
        interfaces: { 'BLE-Mesh': { ipAddress: '192.168.80.21', subnetMask: '255.255.255.0' } },
      });
      const cam = b.addDevice({
        modelId: 'iot-smart-camera',
        name: 'Entry-Cam',
        x: 340,
        y: 440,
        defaultGateway: '192.168.80.1',
        interfaces: { WLAN0: { ipAddress: '192.168.80.22', subnetMask: '255.255.255.0' } },
      });
      const thermostat = b.addDevice({
        modelId: 'iot-smart-thermostat',
        name: 'HVAC-Stat',
        x: 540,
        y: 440,
        defaultGateway: '192.168.80.1',
        interfaces: { WLAN0: { ipAddress: '192.168.80.23', subnetMask: '255.255.255.0' } },
      });
      const temp = b.addDevice({
        modelId: 'iot-temp-sensor',
        name: 'Temp-Probe',
        x: 720,
        y: 440,
        interfaces: { Wireless0: { ipAddress: '192.168.80.24', subnetMask: '255.255.255.0' } },
      });
      const light = b.addDevice({
        modelId: 'iot-smart-light',
        name: 'Lobby-Light',
        x: 840,
        y: 260,
        interfaces: { 'IoT-WLAN': { ipAddress: '192.168.80.25', subnetMask: '255.255.255.0' } },
      });
      b.connect(gwRouter, 'LAN0', controller, 'Eth0', 'ethernet-straight');
      b.connect(gwRouter, 'LAN1', iotGw, 'Eth0', 'ethernet-straight');
      b.connect(controller, 'RF-Mesh', door, 'BLE-Mesh', 'wireless', 'Mesh Control');
      b.connect(gwRouter, 'WLAN0/0', cam, 'WLAN0', 'wireless', 'Wi-Fi IoT');
      b.connect(gwRouter, 'WLAN0/1', thermostat, 'WLAN0', 'wireless', 'Wi-Fi IoT');
      b.connect(iotGw, 'Zigbee-Thread', temp, 'Wireless0', 'wireless', 'Thread');
      b.connect(iotGw, 'WLAN0', light, 'IoT-WLAN', 'wireless', 'MQTT');
      b.addAnnotation('Isolated IoT Automation VLAN · 192.168.80.0/24', 280, 40, 'sky');
      return b.finalize({
        templateId: 'iot-network',
        name: 'IoT Network',
        description: 'Smart home and building IoT hub with Zigbee/Wi-Fi sensors and controllers.',
        difficulty: 'beginner',
        tags: ['template', 'iot', 'mqtt', 'smart-home'],
        notes: 'Automation hub and IoT gateway bridge sensors onto IP LAN.',
      });
    },
  },
];

export function getNetworkTemplateById(
  templateId: string,
): NetworkTemplateDefinition | undefined {
  return NETWORK_TEMPLATES.find((tpl) => tpl.id === templateId);
}

export function instantiateNetworkTemplate(
  templateId: string,
  customName?: string,
): NetworkProject | null {
  const def = getNetworkTemplateById(templateId);
  if (!def) return null;
  const project = def.build();
  if (customName?.trim()) {
    project.metadata.name = customName.trim();
  }
  return project;
}
