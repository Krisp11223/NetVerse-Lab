import {
  createDeviceLog,
  getDeviceModelById,
  instantiateDeviceFromModel,
} from '../devices';
import { deterministicOnuSerial, getOrInitOltConfigState } from '../gpon';
import { reconcileProjectTopology } from '../projects/projectSerializer';
import { getCableDescriptor, validateConnectionAttempt } from '../workspace';
import type {
  AclRuleEntry,
  CableType,
  Connection,
  Device,
  DeviceServicesConfig,
  GponOltConfigState,
  Lab,
  NetworkProject,
  StaticRouteEntry,
  VlanEntry,
} from '../../types';
import { createId } from '../../utilities';

class LabTopologyBuilder {
  private devices: Device[] = [];
  private connections: Connection[] = [];

  addDevice(params: {
    modelId: string;
    name: string;
    x: number;
    y: number;
    powerState?: 'on' | 'off';
    defaultGateway?: string;
    dnsServer?: string;
    domainName?: string;
    ipRouting?: boolean;
    natEnabled?: boolean;
    natConfig?: {
      enabled: boolean;
      overloadPat?: boolean;
      insidePorts?: string[];
      outsidePort?: string;
    };
    vlans?: VlanEntry[];
    staticRoutes?: Array<Omit<StaticRouteEntry, 'id'>>;
    aclRules?: Array<Omit<AclRuleEntry, 'id'>>;
    services?: Partial<DeviceServicesConfig>;
    customConfig?: Record<string, unknown>;
    interfaces?: Record<
      string,
      {
        ipAddress?: string;
        subnetMask?: string;
        vlanId?: number;
        switchportMode?: 'access' | 'trunk';
        trunkAllowedVlans?: number[];
        adminState?: 'up' | 'down';
        dhcpEnabled?: boolean;
        description?: string;
      }
    >;
  }): Device {
    const model = getDeviceModelById(params.modelId);
    if (!model) {
      throw new Error(`Lab references unknown model "${params.modelId}".`);
    }
    const base = instantiateDeviceFromModel(model, { x: params.x, y: params.y }, this.devices);
    const matchedNames = new Set<string>();
    const updatedInterfaces = base.interfaces.map((iface) => {
      const patch = params.interfaces?.[iface.name];
      if (!patch) return iface;
      matchedNames.add(iface.name);
      return {
        ...iface,
        ipAddress: patch.ipAddress !== undefined ? patch.ipAddress : iface.ipAddress,
        subnetMask: patch.subnetMask !== undefined ? patch.subnetMask : iface.subnetMask,
        vlanId: patch.vlanId ?? iface.vlanId,
        switchportMode: patch.switchportMode ?? iface.switchportMode,
        trunkAllowedVlans: patch.trunkAllowedVlans ?? iface.trunkAllowedVlans,
        adminState: patch.adminState ?? iface.adminState,
        dhcpEnabled: patch.dhcpEnabled ?? iface.dhcpEnabled,
        description: patch.description ?? iface.description,
      };
    });

    // Support declarative virtual SVI interfaces (e.g. Vlan10, Vlan20)
    if (params.interfaces) {
      for (const [ifName, patch] of Object.entries(params.interfaces)) {
        if (matchedNames.has(ifName)) continue;
        if (!ifName.toLowerCase().startsWith('vlan')) {
          throw new Error(
            `Unknown interface "${ifName}" for model "${params.modelId}" on "${params.name}".`,
          );
        }
        const vlanNum = patch.vlanId ?? Number(ifName.replace(/\D+/g, '') || '1');
        updatedInterfaces.push({
          id: createId('if'),
          name: ifName,
          label: ifName,
          interfaceType: 'Switched Virtual Interface (SVI)',
          medium: 'virtual',
          supportedMedia: ['virtual'],
          supportedCableTypes: ['ethernet-straight', 'fiber-single-mode'],
          speedMbps: 1000,
          adminState: patch.adminState ?? 'up',
          operationalState: 'up',
          connectionState: 'connected',
          status: (patch.adminState ?? 'up') === 'down' ? 'admin-down' : 'up',
          mode: 'routed',
          vlanId: vlanNum,
          ipAddress: patch.ipAddress,
          subnetMask: patch.subnetMask,
          dhcpEnabled: patch.dhcpEnabled,
          description: patch.description ?? `SVI VLAN ${vlanNum}`,
          macAddress: `02:4E:56:AA:${String(vlanNum & 0xff).padStart(2, '0')}:01`,
          mtu: 1500,
          connectedConnectionId: null,
          connectedDeviceId: null,
          connectedInterfaceId: null,
        });
      }
    }

    const natCfg = params.natConfig;
    const resolvedNatConfig = natCfg
      ? {
          enabled: natCfg.enabled,
          overloadPat: natCfg.overloadPat ?? true,
          insideInterfaceIds: (natCfg.insidePorts ?? [])
            .map((name) => updatedInterfaces.find((i) => i.name === name)?.id)
            .filter((id): id is string => Boolean(id)),
          outsideInterfaceId: natCfg.outsidePort
            ? updatedInterfaces.find((i) => i.name === natCfg.outsidePort)?.id
            : undefined,
        }
      : params.natEnabled !== undefined
        ? {
            enabled: params.natEnabled,
            overloadPat: true,
            insideInterfaceIds: updatedInterfaces[0] ? [updatedInterfaces[0].id] : [],
            outsideInterfaceId: updatedInterfaces[1]?.id,
          }
        : base.natConfig;

    const dev: Device = {
      ...base,
      name: params.name,
      hostname: params.name.replace(/\s+/g, '-'),
      powerState: params.powerState ?? 'on',
      defaultGateway: params.defaultGateway,
      dnsServer: params.dnsServer,
      domainName: params.domainName,
      ipRouting: params.ipRouting ?? base.ipRouting,
      natConfig: resolvedNatConfig,
      vlans: params.vlans ?? base.vlans,
      staticRoutes: params.staticRoutes
        ? params.staticRoutes.map((r) => ({ ...r, id: createId('rt') }))
        : base.staticRoutes,
      aclRules: params.aclRules
        ? params.aclRules.map((r) => ({ ...r, id: createId('acl') }))
        : base.aclRules,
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
      config: {
        ...(base.config ?? {}),
        ...(params.customConfig ?? {}),
        hostname: params.name.replace(/\s+/g, '-'),
      },
      interfaces: updatedInterfaces,
      logs: [
        createDeviceLog('system', 'info', `Initialized "${params.name}" for lab exercise.`),
      ],
    };

    this.devices.push(dev);
    return dev;
  }

  connect(
    src: Device,
    srcPort: string,
    dst: Device,
    dstPort: string,
    cableType: CableType,
    label?: string,
    fiberLengthKm?: number,
    attenuationDbPerKm?: number,
  ): Connection {
    const sIf = src.interfaces.find((i) => i.name === srcPort);
    const dIf = dst.interfaces.find((i) => i.name === dstPort);
    if (!sIf || !dIf) {
      throw new Error(`Invalid port in lab topology: ${src.name}:${srcPort} -> ${dst.name}:${dstPort}`);
    }
    const validation = validateConnectionAttempt({
      sourceDevice: src,
      sourceInterface: sIf,
      targetDevice: dst,
      targetInterface: dIf,
      cableType,
      existingConnections: this.connections,
    });
    if (!validation.valid) {
      throw new Error(validation.reason ?? 'Invalid connection');
    }
    const cable = getCableDescriptor(cableType);
    const lengthMeters =
      fiberLengthKm !== undefined ? Math.round(fiberLengthKm * 1000) : undefined;
    const attenuationDb =
      fiberLengthKm !== undefined && attenuationDbPerKm !== undefined
        ? Number((fiberLengthKm * attenuationDbPerKm).toFixed(2))
        : undefined;
    const conn: Connection = {
      id: createId('conn'),
      source: { deviceId: src.id, interfaceId: sIf.id },
      target: { deviceId: dst.id, interfaceId: dIf.id },
      cableType,
      bandwidthMbps: Math.min(sIf.speedMbps || 1000, dIf.speedMbps || 1000),
      status: 'active',
      label: label ?? cable.shortLabel,
      lengthMeters,
      attenuationDb,
    };
    this.connections.push(conn);
    return conn;
  }

  finalize(params: {
    labId: string;
    name: string;
    description: string;
    difficulty: NetworkProject['metadata']['difficulty'];
    tags: string[];
  }): NetworkProject {
    const now = new Date().toISOString();
    const reconciled = reconcileProjectTopology(this.devices, this.connections);

    let centeredDevices = reconciled.devices;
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
    }

    return {
      metadata: {
        id: createId('proj'),
        name: params.name,
        description: params.description,
        createdAt: now,
        updatedAt: now,
        version: '1.0.0',
        schemaVersion: 1,
        tags: ['lab', params.labId, ...params.tags],
        difficulty: params.difficulty,
      },
      devices: centeredDevices,
      connections: reconciled.connections,
      viewport: { zoom: 1, panX: 0, panY: 0 },
      notes: `Lab starter topology for ${params.name}.`,
      annotations: [],
    };
  }
}

export const PRACTICAL_LABS: Lab[] = [
  // Lab 1
  {
    id: 'lab-01-network-devices',
    labNumber: 1,
    courseId: 'course-network-devices',
    title: 'Introduction to Network Devices',
    difficulty: 'foundations',
    estimatedMinutes: 15,
    description:
      'Build a foundational multi-role topology containing a Router, a Layer 2 Switch, and two End Devices (PC-1 & Server-1) wired together cleanly.',
    scenario:
      'Your workspace currently holds only an unlinked Router and PC. Add a Layer 2 Switch and an additional PC or Server, wire all copper Ethernet interfaces, and verify physical links are operational.',
    requiredDevices: ['Router', 'Layer 2 Switch', 'PC or Server'],
    objectives: [
      { id: 'obj-1', description: 'Include at least 1 Router, 1 Switch, and 2 End Devices/Servers', required: true },
      { id: 'obj-2', description: 'Connect devices into one unified active topology with zero down ports', required: true },
    ],
    steps: [
      'Open the workspace with this starter project.',
      'Drag a Layer 2 Switch (e.g. SW-Access-24) and an additional PC or Server onto the canvas.',
      'Connect PC-1, the new host/server, and R1 to the Switch using Ethernet Straight-Through cables.',
      'Confirm all connected interfaces display Operational UP in the Device Inspector.',
    ],
    configurationTasks: [
      'Place 1 Switch and at least 2 End Devices/Servers alongside Router R1.',
      'Connect every device cleanly through active Ethernet links.',
    ],
    verificationTasks: [
      'Inspect interface link lights and confirm all interfaces report status UP.',
    ],
    expectedResults: [
      'All required device categories exist and are interconnected in one active graph.',
    ],
    hints: [
      'Use Ethernet Straight-Through cables between Switches and PCs/Routers.',
      'Select any device to inspect its FastEthernet/GigabitEthernet ports before linking.',
    ],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['devices', 'topology', 'foundations'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      b.addDevice({ modelId: 'rtr-standard', name: 'R1', x: 380, y: 120 });
      b.addDevice({ modelId: 'end-pc', name: 'PC-1', x: 180, y: 360 });
      return b.finalize({
        labId: 'lab-01-network-devices',
        name: 'Lab 01: Introduction to Network Devices',
        description: 'Add a Switch and second Endpoint, then wire them to R1.',
        difficulty: 'beginner',
        tags: ['devices'],
      });
    },
  },

  // Lab 2
  {
    id: 'lab-02-connecting-two-pcs',
    labNumber: 2,
    courseId: 'course-networking-fundamentals',
    title: 'Connecting Two PCs',
    difficulty: 'foundations',
    estimatedMinutes: 12,
    description:
      'Wire two workstations directly with an Ethernet Crossover (or Straight-Through Auto-MDIX) link, assign matching /24 IPv4 addresses, and verify peer-to-peer ping.',
    scenario:
      'PC-1 and PC-2 sit side by side on the workbench with blank NIC settings and no cable between them. Connect Eth0 to Eth0, assign 192.168.100.10/24 and 192.168.100.20/24, and confirm direct ICMP communication.',
    requiredDevices: ['PC-1', 'PC-2'],
    objectives: [
      { id: 'obj-1', description: 'Link PC-1 Eth0 and PC-2 Eth0 with an active Ethernet cable', required: true },
      { id: 'obj-2', description: 'Assign unique IPv4 addresses on the same subnet (e.g. 192.168.100.10/24 & .20/24)', required: true },
      { id: 'obj-3', description: 'Verify direct ICMP ping succeeds between PC-1 and PC-2', required: true },
    ],
    steps: [
      'Select Connect Mode in the Workspace and link PC-1 Eth0 -> PC-2 Eth0 using Ethernet Crossover (or Straight-Through).',
      'Assign PC-1 Eth0 IP = 192.168.100.10 / 255.255.255.0.',
      'Assign PC-2 Eth0 IP = 192.168.100.20 / 255.255.255.0.',
      'Run ping 192.168.100.20 from PC-1 CLI or Simulation panel.',
    ],
    configurationTasks: [
      'Cable PC-1 Eth0 to PC-2 Eth0.',
      'Configure matching-subnet IPv4 addresses on both PCs.',
    ],
    verificationTasks: ['Verify PC-1 pings PC-2 with 0% packet loss.'],
    expectedResults: ['Direct peer-to-peer ARP and ICMP succeed across the single Ethernet link.'],
    hints: ['In workspace connection mode, PC-to-PC accepts Ethernet Crossover or Straight-Through.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['pc-to-pc', 'cabling', 'foundations'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      b.addDevice({ modelId: 'end-pc', name: 'PC-1', x: 240, y: 240 });
      b.addDevice({ modelId: 'end-pc', name: 'PC-2', x: 580, y: 240 });
      return b.finalize({
        labId: 'lab-02-connecting-two-pcs',
        name: 'Lab 02: Connecting Two PCs',
        description: 'Connect PC-1 and PC-2 directly and verify same-subnet IPv4 ping.',
        difficulty: 'beginner',
        tags: ['cabling', 'ipv4'],
      });
    },
  },

  // Lab 3
  {
    id: 'lab-03-building-basic-lan',
    labNumber: 3,
    courseId: 'course-network-devices',
    title: 'Building a Basic LAN',
    difficulty: 'foundations',
    estimatedMinutes: 15,
    description:
      'Complete physical cabling and bring down router ports UP to establish a functional Switched LAN between PC-1, Server-1, and Gateway R1.',
    scenario:
      'PC-1 and Server-1 are wired or staged with SW1 and R1, but R1 GigabitEthernet0/0 is administratively shutdown and Server-1 is missing its uplink cable to SW1.',
    requiredDevices: ['PC-1', 'SW1', 'R1', 'Server-1'],
    objectives: [
      { id: 'obj-1', description: 'Bring R1 GigabitEthernet0/0 administratively UP', required: true },
      { id: 'obj-2', description: 'Connect Server-1 eth0 to SW1 with an active Ethernet link', required: true },
      { id: 'obj-3', description: 'Verify ICMP ping succeeds from PC-1 to Server-1 and Gateway R1', required: true },
    ],
    steps: [
      'Select R1 -> Interfaces (or CLI) and enable GigabitEthernet0/0 ("no shutdown").',
      'Connect Server-1 eth0 to SW1 FastEthernet0/2 using Ethernet Straight-Through.',
      'Run ICMP Ping from PC-1 (192.168.1.10) to Server-1 (192.168.1.50) and Gateway (192.168.1.1).',
    ],
    configurationTasks: [
      'Run "no shutdown" on R1 GigabitEthernet0/0.',
      'Cable Server-1 eth0 -> SW1 FastEthernet0/2.',
    ],
    verificationTasks: [
      'Verify "show ip interface brief" shows UP/UP on R1.',
      'Verify ping 192.168.1.50 succeeds from PC-1.',
    ],
    expectedResults: ['Zero down data ports and 4/4 ICMP replies across the LAN.'],
    hints: ['Double-click R1 or open Inspector -> Interfaces to toggle Admin UP.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['lan', 'cabling', 'physical'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const r1 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R1',
        x: 420,
        y: 90,
        interfaces: {
          'GigabitEthernet0/0': {
            ipAddress: '192.168.1.1',
            subnetMask: '255.255.255.0',
            adminState: 'down',
          },
        },
      });
      const sw1 = b.addDevice({ modelId: 'sw-layer2', name: 'SW1', x: 420, y: 250 });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 220,
        y: 410,
        defaultGateway: '192.168.1.1',
        interfaces: { Eth0: { ipAddress: '192.168.1.10', subnetMask: '255.255.255.0' } },
      });
      b.addDevice({
        modelId: 'end-server',
        name: 'Server-1',
        x: 620,
        y: 410,
        defaultGateway: '192.168.1.1',
        interfaces: { eth0: { ipAddress: '192.168.1.50', subnetMask: '255.255.255.0' } },
      });
      b.connect(r1, 'GigabitEthernet0/0', sw1, 'FastEthernet0/24', 'ethernet-straight');
      b.connect(pc1, 'Eth0', sw1, 'FastEthernet0/1', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-03-building-basic-lan',
        name: 'Lab 03: Building a Basic LAN',
        description: 'Enable R1 LAN interface and complete Server-1 cabling to SW1.',
        difficulty: 'beginner',
        tags: ['lan', 'cabling'],
      });
    },
  },

  // Lab 4
  {
    id: 'lab-04-configuring-switch',
    labNumber: 4,
    courseId: 'course-ethernet-switching',
    title: 'Configuring a Switch',
    difficulty: 'foundations',
    estimatedMinutes: 18,
    description:
      'Configure a managed Layer 2 switch hostname, enable shutdown access ports, and verify L2 frame switching between three workstations.',
    scenario:
      'Switch-Default has FastEthernet0/3 shutdown and still carries its factory hostname. Rename the hostname to "SW-LAB04", bring FastEthernet0/3 UP, and verify connectivity across all three PCs.',
    requiredDevices: ['SW-LAB04', 'PC-1', 'PC-2', 'PC-3'],
    objectives: [
      { id: 'obj-1', description: 'Set switch hostname to a custom non-default name (e.g. SW-LAB04)', required: true },
      { id: 'obj-2', description: 'Enable all connected switchports (adminState = up)', required: true },
      { id: 'obj-3', description: 'Verify ICMP ping succeeds from PC-1 to PC-3 through the switch', required: true },
    ],
    steps: [
      'Open Switch-Default CLI or Inspector and change hostname to SW-LAB04.',
      'Enable FastEthernet0/3 ("no shutdown") so PC-3 link turns operational UP.',
      'Run ping from PC-1 (10.10.1.11) to PC-3 (10.10.1.13) and inspect MAC table.',
    ],
    configurationTasks: ['Configure hostname SW-LAB04.', 'Bring FastEthernet0/3 UP.'],
    verificationTasks: ['Verify "show mac address-table" learns PC-1 and PC-3 MACs.'],
    expectedResults: ['Switch learns dynamic MAC entries and forwards frames with 0 drops.'],
    hints: ['CLI: configure terminal -> hostname SW-LAB04 -> interface FastEthernet0/3 -> no shutdown'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['switch', 'ethernet'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const sw = b.addDevice({
        modelId: 'sw-layer2',
        name: 'Switch-Default',
        x: 420,
        y: 190,
        interfaces: { 'FastEthernet0/3': { adminState: 'down' } },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 180,
        y: 380,
        interfaces: { Eth0: { ipAddress: '10.10.1.11', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-2',
        x: 420,
        y: 380,
        interfaces: { Eth0: { ipAddress: '10.10.1.12', subnetMask: '255.255.255.0' } },
      });
      const pc3 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-3',
        x: 660,
        y: 380,
        interfaces: { Eth0: { ipAddress: '10.10.1.13', subnetMask: '255.255.255.0' } },
      });
      b.connect(pc1, 'Eth0', sw, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(pc2, 'Eth0', sw, 'FastEthernet0/2', 'ethernet-straight');
      b.connect(pc3, 'Eth0', sw, 'FastEthernet0/3', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-04-configuring-switch',
        name: 'Lab 04: Configuring a Switch',
        description: 'Rename switch, enable FastEthernet0/3, and verify L2 switching.',
        difficulty: 'beginner',
        tags: ['switching'],
      });
    },
  },

  // Lab 5
  {
    id: 'lab-05-static-ip',
    labNumber: 5,
    courseId: 'course-networking-fundamentals',
    title: 'Static IP Configuration',
    difficulty: 'foundations',
    estimatedMinutes: 20,
    description:
      'Subnet 192.168.50.0/25 (255.255.255.128) statically across Router R1 and two workstations so all endpoints share the valid mask and reach their gateway.',
    scenario:
      'R1, PC-1, and PC-2 are wired to SW1, but interface IP addressing is blank. Assign 192.168.50.1/25 to R1 GigabitEthernet0/0 and unique usable /25 host IPs to PC-1 and PC-2.',
    requiredDevices: ['R1', 'SW1', 'PC-1', 'PC-2'],
    objectives: [
      { id: 'obj-1', description: 'Configure R1 GigabitEthernet0/0 with IP 192.168.50.1 and mask 255.255.255.128', required: true },
      { id: 'obj-2', description: 'Configure PC-1 and PC-2 with unique IPs in 192.168.50.0/25 and gateway 192.168.50.1', required: true },
      { id: 'obj-3', description: 'Verify bidirectional ICMP ping between PC-1, PC-2, and R1', required: true },
    ],
    steps: [
      'Assign R1 Gi0/0 IP = 192.168.50.1, Mask = 255.255.255.128.',
      'Assign PC-1 Eth0 IP = 192.168.50.10, Mask = 255.255.255.128, Gateway = 192.168.50.1.',
      'Assign PC-2 Eth0 IP = 192.168.50.20, Mask = 255.255.255.128, Gateway = 192.168.50.1.',
      'Run ping tests across PC-1 <-> PC-2 and PC-1 -> 192.168.50.1.',
    ],
    configurationTasks: [
      'Apply /25 mask (255.255.255.128) on R1, PC-1, and PC-2.',
      'Ensure no duplicate IPs exist in 192.168.50.1..126.',
    ],
    verificationTasks: ['Verify PC-1 pings both PC-2 and R1 (192.168.50.1).'],
    expectedResults: ['All hosts hold valid non-overlapping /25 addresses and reach the gateway.'],
    hints: ['192.168.50.0/25 spans .1 to .126 usable hosts; .127 is broadcast.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['ipv4', 'subnetting', 'static-ip'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const r1 = b.addDevice({ modelId: 'rtr-standard', name: 'R1', x: 400, y: 100 });
      const sw1 = b.addDevice({ modelId: 'sw-layer2', name: 'SW1', x: 400, y: 250 });
      const pc1 = b.addDevice({ modelId: 'end-pc', name: 'PC-1', x: 220, y: 400 });
      const pc2 = b.addDevice({ modelId: 'end-pc', name: 'PC-2', x: 580, y: 400 });
      b.connect(r1, 'GigabitEthernet0/0', sw1, 'FastEthernet0/24', 'ethernet-straight');
      b.connect(pc1, 'Eth0', sw1, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(pc2, 'Eth0', sw1, 'FastEthernet0/2', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-05-static-ip',
        name: 'Lab 05: Static IP Configuration',
        description: 'Configure 192.168.50.0/25 addressing across R1, PC-1, and PC-2.',
        difficulty: 'beginner',
        tags: ['ipv4', 'subnetting'],
      });
    },
  },

  // Lab 6
  {
    id: 'lab-06-dhcp-config',
    labNumber: 6,
    courseId: 'course-network-services',
    title: 'DHCP Configuration',
    difficulty: 'associate',
    estimatedMinutes: 20,
    description:
      'Configure a DHCP server scope for 192.168.30.0/24 and verify dynamic DORA lease assignment to client PCs.',
    scenario:
      'PC-1 and PC-2 have DHCP enabled on Eth0 with no static IP. DHCP-Server (192.168.30.2) currently has DHCP service disabled and no active scope.',
    requiredDevices: ['DHCP-Server', 'SW1', 'PC-1', 'PC-2'],
    objectives: [
      { id: 'obj-1', description: 'Enable DHCP service on DHCP-Server with a valid pool in 192.168.30.0/24', required: true },
      { id: 'obj-2', description: 'Exclude server IP (.2) and gateway (.1) from the lease range', required: true },
      { id: 'obj-3', description: 'Run deterministic DHCP DORA for PC-1 and obtain a valid lease', required: true },
    ],
    steps: [
      'Open DHCP-Server Services -> DHCP.',
      'Enable DHCP and create pool: network 192.168.30.0, mask 255.255.255.0, default router 192.168.30.1.',
      'Trigger DHCP lease acquisition on PC-1 and verify IP assignment.',
    ],
    configurationTasks: ['Enable DHCP service on DHCP-Server.', 'Create pool 192.168.30.0 / 255.255.255.0.'],
    verificationTasks: ['Verify DORA completes and PC-1 acquires a lease inside 192.168.30.0/24.'],
    expectedResults: ['DHCP-Server issues Offer & ACK excluding server (.2) and gateway (.1).'],
    hints: ['Check Device Services tab -> DHCP toggle ON and add the pool scope.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['dhcp', 'services'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const sw1 = b.addDevice({ modelId: 'sw-layer2', name: 'SW1', x: 420, y: 180 });
      const srv = b.addDevice({
        modelId: 'end-server',
        name: 'DHCP-Server',
        x: 200,
        y: 380,
        defaultGateway: '192.168.30.1',
        services: { dhcp: { enabled: false, pools: [] } },
        interfaces: { eth0: { ipAddress: '192.168.30.2', subnetMask: '255.255.255.0' } },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 420,
        y: 380,
        interfaces: { Eth0: { dhcpEnabled: true } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-2',
        x: 640,
        y: 380,
        interfaces: { Eth0: { dhcpEnabled: true } },
      });
      b.connect(srv, 'eth0', sw1, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(pc1, 'Eth0', sw1, 'FastEthernet0/2', 'ethernet-straight');
      b.connect(pc2, 'Eth0', sw1, 'FastEthernet0/3', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-06-dhcp-config',
        name: 'Lab 06: DHCP Configuration',
        description: 'Enable DHCP service and configure scope 192.168.30.100-200.',
        difficulty: 'intermediate',
        tags: ['dhcp'],
      });
    },
  },

  // Lab 7
  {
    id: 'lab-07-vlan-config',
    labNumber: 7,
    courseId: 'course-vlans',
    title: 'VLAN Configuration',
    difficulty: 'associate',
    estimatedMinutes: 20,
    description:
      'Create VLAN 10 (Sales) and VLAN 20 (Engineering) on SW1, assign access ports per department, and verify VLAN isolation.',
    scenario:
      'Four PCs share SW1 in VLAN 1 right now. Create VLAN 10 and VLAN 20, place PC-1 & PC-2 in VLAN 10, place PC-3 & PC-4 in VLAN 20, and confirm intra-VLAN pings succeed while cross-VLAN L2 pings remain isolated.',
    requiredDevices: ['SW1', 'PC-1', 'PC-2', 'PC-3', 'PC-4'],
    objectives: [
      { id: 'obj-1', description: 'Define VLAN 10 and VLAN 20 in SW1 VLAN database', required: true },
      { id: 'obj-2', description: 'Assign Fa0/1 & Fa0/2 to access VLAN 10, and Fa0/3 & Fa0/4 to access VLAN 20', required: true },
      { id: 'obj-3', description: 'Verify PC-1 -> PC-2 succeeds and PC-3 -> PC-4 succeeds', required: true },
      { id: 'obj-4', description: 'Confirm PC-1 (VLAN 10) cannot reach PC-3 (VLAN 20) directly at Layer 2', required: true },
    ],
    steps: [
      'Add VLAN 10 and VLAN 20 on SW1.',
      'Set Fa0/1 and Fa0/2 switchportMode=access, vlanId=10.',
      'Set Fa0/3 and Fa0/4 switchportMode=access, vlanId=20.',
      'Test ping PC-1 -> PC-2 (pass) and PC-1 -> PC-3 (blocked across VLANs).',
    ],
    configurationTasks: ['Create VLAN 10 and VLAN 20 on SW1.', 'Bind Fa0/1-2 to VLAN 10 and Fa0/3-4 to VLAN 20.'],
    verificationTasks: ['Confirm "show vlan" shows active ports under VLAN 10 and VLAN 20.'],
    expectedResults: ['Intra-VLAN communication succeeds; inter-VLAN L2 leakage is blocked.'],
    hints: ['Even if subnets match, placing ports in different VLANs isolates L2 broadcasts.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['vlan', 'switching'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const sw1 = b.addDevice({ modelId: 'sw-layer2', name: 'SW1', x: 420, y: 180 });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 150,
        y: 390,
        interfaces: { Eth0: { ipAddress: '192.168.10.11', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-2',
        x: 330,
        y: 390,
        interfaces: { Eth0: { ipAddress: '192.168.10.12', subnetMask: '255.255.255.0' } },
      });
      const pc3 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-3',
        x: 510,
        y: 390,
        interfaces: { Eth0: { ipAddress: '192.168.20.11', subnetMask: '255.255.255.0' } },
      });
      const pc4 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-4',
        x: 690,
        y: 390,
        interfaces: { Eth0: { ipAddress: '192.168.20.12', subnetMask: '255.255.255.0' } },
      });
      b.connect(pc1, 'Eth0', sw1, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(pc2, 'Eth0', sw1, 'FastEthernet0/2', 'ethernet-straight');
      b.connect(pc3, 'Eth0', sw1, 'FastEthernet0/3', 'ethernet-straight');
      b.connect(pc4, 'Eth0', sw1, 'FastEthernet0/4', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-07-vlan-config',
        name: 'Lab 07: VLAN Configuration',
        description: 'Segment SW1 ports into VLAN 10 and VLAN 20.',
        difficulty: 'intermediate',
        tags: ['vlan'],
      });
    },
  },

  // Lab 8
  {
    id: 'lab-08-inter-vlan-routing',
    labNumber: 8,
    courseId: 'course-vlans',
    title: 'Inter-VLAN Routing',
    difficulty: 'associate',
    estimatedMinutes: 25,
    description:
      'Enable Layer 3 routing across VLAN 10 (192.168.10.0/24) and VLAN 20 (192.168.20.0/24) using a Multilayer Switch SVI architecture.',
    scenario:
      'PC-1 (VLAN 10) and PC-2 (VLAN 20) connect to Layer 3 Switch L3-SW1. Currently ipRouting is disabled and Vlan20 SVI lacks an IP address.',
    requiredDevices: ['L3-SW1', 'PC-1', 'PC-2'],
    objectives: [
      { id: 'obj-1', description: 'Enable ipRouting on L3-SW1', required: true },
      { id: 'obj-2', description: 'Configure Vlan10 (192.168.10.1/24) and Vlan20 (192.168.20.1/24) SVI interfaces', required: true },
      { id: 'obj-3', description: 'Verify end-to-end ping from PC-1 (192.168.10.10) to PC-2 (192.168.20.10)', required: true },
    ],
    steps: [
      'Inspect L3-SW1 Configuration and turn on IP Routing ("ip routing").',
      'Assign Vlan20 IP 192.168.20.1/24 (Admin UP).',
      'Ping 192.168.20.10 from PC-1 and verify success.',
    ],
    configurationTasks: ['Enable ipRouting on L3-SW1.', 'Configure Vlan20 interface IP = 192.168.20.1 / 255.255.255.0.'],
    verificationTasks: ['Run ping from PC-1 to PC-2 across VLAN 10 -> VLAN 20.'],
    expectedResults: ['L3-SW1 routes packets between Vlan10 and Vlan20 SVIs.'],
    hints: ['CLI: configure terminal -> ip routing -> interface Vlan20 -> ip address 192.168.20.1 255.255.255.0 -> no shutdown'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['inter-vlan', 'svi', 'layer3'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const l3sw = b.addDevice({
        modelId: 'sw-layer3',
        name: 'L3-SW1',
        x: 420,
        y: 170,
        ipRouting: false,
        vlans: [
          { id: 1, name: 'default', status: 'active' },
          { id: 10, name: 'VLAN10', status: 'active' },
          { id: 20, name: 'VLAN20', status: 'active' },
        ],
        interfaces: {
          'GigabitEthernet1/0/1': { switchportMode: 'access', vlanId: 10 },
          'GigabitEthernet1/0/2': { switchportMode: 'access', vlanId: 20 },
          Vlan10: { ipAddress: '192.168.10.1', subnetMask: '255.255.255.0', vlanId: 10 },
          Vlan20: { vlanId: 20 },
        },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 240,
        y: 380,
        defaultGateway: '192.168.10.1',
        interfaces: { Eth0: { ipAddress: '192.168.10.10', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-2',
        x: 600,
        y: 380,
        defaultGateway: '192.168.20.1',
        interfaces: { Eth0: { ipAddress: '192.168.20.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(pc1, 'Eth0', l3sw, 'GigabitEthernet1/0/1', 'ethernet-straight');
      b.connect(pc2, 'Eth0', l3sw, 'GigabitEthernet1/0/2', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-08-inter-vlan-routing',
        name: 'Lab 08: Inter-VLAN Routing',
        description: 'Enable SVI routing on L3-SW1 between VLAN 10 and VLAN 20.',
        difficulty: 'intermediate',
        tags: ['inter-vlan', 'svi'],
      });
    },
  },

  // Lab 9
  {
    id: 'lab-09-static-routing',
    labNumber: 9,
    courseId: 'course-static-routing',
    title: 'Static Routing',
    difficulty: 'associate',
    estimatedMinutes: 25,
    description: 'Configure symmetric static routes between two routers R1 and R2 over a /30 point-to-point link.',
    scenario:
      'R1 hosts LAN 10.10.1.0/24 and R2 hosts LAN 10.10.2.0/24 across transit 172.16.0.0/30. Static routes are missing on both routers.',
    requiredDevices: ['R1', 'R2', 'PC-1', 'PC-2'],
    objectives: [
      { id: 'obj-1', description: 'Add static route on R1 for 10.10.2.0/24 via 172.16.0.2', required: true },
      { id: 'obj-2', description: 'Add static route on R2 for 10.10.1.0/24 via 172.16.0.1', required: true },
      { id: 'obj-3', description: 'Verify end-to-end ping between PC-1 (10.10.1.10) and PC-2 (10.10.2.10)', required: true },
    ],
    steps: [
      'Open R1 Routing tab or CLI and add route 10.10.2.0 255.255.255.0 -> 172.16.0.2.',
      'Open R2 Routing tab or CLI and add route 10.10.1.0 255.255.255.0 -> 172.16.0.1.',
      'Run ping and traceroute from PC-1 to 10.10.2.10.',
    ],
    configurationTasks: ['Configure forward static route on R1.', 'Configure return static route on R2.'],
    verificationTasks: ['Verify traceroute traverses 10.10.1.1 -> 172.16.0.2 -> 10.10.2.10.'],
    expectedResults: ['Symmetric static routing connects both remote LANs.'],
    hints: ['CLI: ip route 10.10.2.0 255.255.255.0 172.16.0.2'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['static-routing', 'layer3'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const r1 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R1',
        x: 280,
        y: 160,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '10.10.1.1', subnetMask: '255.255.255.0' },
          'GigabitEthernet0/1': { ipAddress: '172.16.0.1', subnetMask: '255.255.255.252' },
        },
      });
      const r2 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R2',
        x: 560,
        y: 160,
        interfaces: {
          'GigabitEthernet0/1': { ipAddress: '172.16.0.2', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/0': { ipAddress: '10.10.2.1', subnetMask: '255.255.255.0' },
        },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 200,
        y: 380,
        defaultGateway: '10.10.1.1',
        interfaces: { Eth0: { ipAddress: '10.10.1.10', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-2',
        x: 640,
        y: 380,
        defaultGateway: '10.10.2.1',
        interfaces: { Eth0: { ipAddress: '10.10.2.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(r1, 'GigabitEthernet0/1', r2, 'GigabitEthernet0/1', 'ethernet-straight');
      b.connect(r1, 'GigabitEthernet0/0', pc1, 'Eth0', 'ethernet-straight');
      b.connect(r2, 'GigabitEthernet0/0', pc2, 'Eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-09-static-routing',
        name: 'Lab 09: Static Routing',
        description: 'Configure static routes on R1 and R2 to connect 10.10.1.0/24 and 10.10.2.0/24.',
        difficulty: 'intermediate',
        tags: ['static-routing'],
      });
    },
  },

  // Lab 10
  {
    id: 'lab-10-default-routing',
    labNumber: 10,
    courseId: 'course-static-routing',
    title: 'Default Routing',
    difficulty: 'associate',
    estimatedMinutes: 18,
    description:
      'Configure a default route (0.0.0.0/0) on a branch stub router toward HQ/Core so branch hosts reach remote services.',
    scenario:
      'HQ-Core already holds a return route to Branch LAN 192.168.40.0/24, but Branch-R1 has no default route toward HQ-Core (172.30.0.1).',
    requiredDevices: ['Branch-R1', 'HQ-Core', 'Branch-PC', 'HQ-Server'],
    objectives: [
      { id: 'obj-1', description: 'Configure static default route 0.0.0.0/0 on Branch-R1 via 172.30.0.1', required: true },
      { id: 'obj-2', description: 'Verify Branch-PC (192.168.40.10) pings HQ-Server (10.80.0.10)', required: true },
    ],
    steps: [
      'Configure "ip route 0.0.0.0 0.0.0.0 172.30.0.1" on Branch-R1.',
      'Verify "show ip route" displays S* 0.0.0.0/0 on Branch-R1.',
      'Run ping from Branch-PC to 10.80.0.10.',
    ],
    configurationTasks: ['Add 0.0.0.0/0 default route via 172.30.0.1 on Branch-R1.'],
    verificationTasks: ['Confirm Branch-PC reaches HQ-Server (10.80.0.10).'],
    expectedResults: ['Branch-R1 forwards all non-local traffic upstream cleanly.'],
    hints: ['CLI on Branch-R1: ip route 0.0.0.0 0.0.0.0 172.30.0.1'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['default-route', 'static-routing'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const br = b.addDevice({
        modelId: 'rtr-standard',
        name: 'Branch-R1',
        x: 270,
        y: 170,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '192.168.40.1', subnetMask: '255.255.255.0' },
          'GigabitEthernet0/1': { ipAddress: '172.30.0.2', subnetMask: '255.255.255.252' },
        },
      });
      const hq = b.addDevice({
        modelId: 'rtr-standard',
        name: 'HQ-Core',
        x: 560,
        y: 170,
        interfaces: {
          'GigabitEthernet0/1': { ipAddress: '172.30.0.1', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/0': { ipAddress: '10.80.0.1', subnetMask: '255.255.255.0' },
        },
        staticRoutes: [
          { destination: '192.168.40.0', subnetMask: '255.255.255.0', nextHop: '172.30.0.2', metric: 1 },
        ],
      });
      const pc = b.addDevice({
        modelId: 'end-pc',
        name: 'Branch-PC',
        x: 200,
        y: 380,
        defaultGateway: '192.168.40.1',
        interfaces: { Eth0: { ipAddress: '192.168.40.10', subnetMask: '255.255.255.0' } },
      });
      const srv = b.addDevice({
        modelId: 'end-server',
        name: 'HQ-Server',
        x: 630,
        y: 380,
        defaultGateway: '10.80.0.1',
        interfaces: { eth0: { ipAddress: '10.80.0.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(br, 'GigabitEthernet0/1', hq, 'GigabitEthernet0/1', 'ethernet-straight');
      b.connect(br, 'GigabitEthernet0/0', pc, 'Eth0', 'ethernet-straight');
      b.connect(hq, 'GigabitEthernet0/0', srv, 'eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-10-default-routing',
        name: 'Lab 10: Default Routing',
        description: 'Add a 0.0.0.0/0 default route on Branch-R1 toward HQ-Core.',
        difficulty: 'intermediate',
        tags: ['default-route'],
      });
    },
  },

  // Lab 11
  {
    id: 'lab-11-multi-router',
    labNumber: 11,
    courseId: 'course-static-routing',
    title: 'Multi-Router Communication',
    difficulty: 'associate',
    estimatedMinutes: 25,
    description:
      'Route packets across a 3-router serial/ethernet chain (R1 -> R2 -> R3) ensuring intermediate hop R2 routes both directions cleanly.',
    scenario:
      'R1 (192.168.1.0/24) connects to R2 across 10.0.12.0/30, and R2 connects to R3 (192.168.3.0/24) across 10.0.23.0/30. Add static routes across all three routers so PC-1 reaches PC-3 in 4 hops.',
    requiredDevices: ['R1', 'R2', 'R3', 'PC-1', 'PC-3'],
    objectives: [
      { id: 'obj-1', description: 'Configure R1 static route to 192.168.3.0/24 via 10.0.12.2', required: true },
      { id: 'obj-2', description: 'Configure R2 routes to 192.168.1.0/24 via 10.0.12.1 and 192.168.3.0/24 via 10.0.23.2', required: true },
      { id: 'obj-3', description: 'Configure R3 return route to 192.168.1.0/24 via 10.0.23.1 and verify PC-1 -> PC-3 ping', required: true },
    ],
    steps: [
      'On R1: add route 192.168.3.0/24 -> 10.0.12.2.',
      'On R2: add routes 192.168.1.0/24 -> 10.0.12.1 and 192.168.3.0/24 -> 10.0.23.2.',
      'On R3: add route 192.168.1.0/24 -> 10.0.23.1.',
      'Verify ping & traceroute from PC-1 (192.168.1.10) to PC-3 (192.168.3.10).',
    ],
    configurationTasks: [
      'Configure static routes across R1, R2, and R3.',
    ],
    verificationTasks: ['Run traceroute from PC-1 to 192.168.3.10 (hops: .1.1 -> .12.2 -> .23.2 -> .3.10).'],
    expectedResults: ['All 3 routers forward transit traffic symmetrically with zero TTL drops.'],
    hints: ['Transit router R2 needs explicit routes to BOTH remote LANs!'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['multi-router', 'static-routing'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const r1 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R1',
        x: 200,
        y: 160,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '192.168.1.1', subnetMask: '255.255.255.0' },
          'GigabitEthernet0/1': { ipAddress: '10.0.12.1', subnetMask: '255.255.255.252' },
        },
      });
      const r2 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R2',
        x: 440,
        y: 160,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '10.0.12.2', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/1': { ipAddress: '10.0.23.1', subnetMask: '255.255.255.252' },
        },
      });
      const r3 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R3',
        x: 680,
        y: 160,
        interfaces: {
          'GigabitEthernet0/1': { ipAddress: '10.0.23.2', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/0': { ipAddress: '192.168.3.1', subnetMask: '255.255.255.0' },
        },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 200,
        y: 380,
        defaultGateway: '192.168.1.1',
        interfaces: { Eth0: { ipAddress: '192.168.1.10', subnetMask: '255.255.255.0' } },
      });
      const pc3 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-3',
        x: 680,
        y: 380,
        defaultGateway: '192.168.3.1',
        interfaces: { Eth0: { ipAddress: '192.168.3.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(r1, 'GigabitEthernet0/1', r2, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(r2, 'GigabitEthernet0/1', r3, 'GigabitEthernet0/1', 'ethernet-straight');
      b.connect(r1, 'GigabitEthernet0/0', pc1, 'Eth0', 'ethernet-straight');
      b.connect(r3, 'GigabitEthernet0/0', pc3, 'Eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-11-multi-router',
        name: 'Lab 11: Multi-Router Communication',
        description: 'Connect PC-1 to PC-3 across 3 routers R1, R2, and R3.',
        difficulty: 'intermediate',
        tags: ['multi-router', 'routing'],
      });
    },
  },

  // Lab 12
  {
    id: 'lab-12-ospf-routing',
    labNumber: 12,
    courseId: 'course-dynamic-routing',
    title: 'OSPF Routing',
    difficulty: 'professional',
    estimatedMinutes: 25,
    description:
      'Plan a 3-router Area 0 transit topology and populate deterministic Area 0 forwarding routes across R1, R2, and R3. (Autonomous OSPF LSA flooding is studied conceptually in Academy; packet simulation deterministically forwards along configured IP routes.)',
    scenario:
      'R1, R2, and R3 interconnect across Area 0 /30 transit links (172.16.12.0/30 and 172.16.23.0/30). Configure forwarding routes across R1, R2, and R3 in Routing/CLI so PC-1 (10.1.0.10) communicates with PC-3 (10.3.0.10).',
    requiredDevices: ['R1', 'R2', 'R3', 'PC-1', 'PC-3'],
    objectives: [
      { id: 'obj-1', description: 'Verify Area 0 transit links between R1, R2, and R3 are UP', required: true },
      { id: 'obj-2', description: 'Install symmetric Area 0 path routes on R1, R2, and R3 connecting 10.1.0.0/24 and 10.3.0.0/24', required: true },
      { id: 'obj-3', description: 'Verify end-to-end ping between PC-1 (10.1.0.10) and PC-3 (10.3.0.10)', required: true },
    ],
    steps: [
      'On R1: add route 10.3.0.0 / 255.255.255.0 via 172.16.12.2.',
      'On R2: add routes 10.1.0.0/24 via 172.16.12.1 and 10.3.0.0/24 via 172.16.23.2.',
      'On R3: add route 10.1.0.0 / 255.255.255.0 via 172.16.23.1.',
      'Run ping from PC-1 (10.1.0.10) to PC-3 (10.3.0.10).',
    ],
    configurationTasks: ['Configure Area 0 path routes on R1, R2, and R3 across 172.16.12.0/30 and 172.16.23.0/30.'],
    verificationTasks: ['Verify ping from PC-1 to 10.3.0.10 succeeds across all 3 Area 0 hops.'],
    expectedResults: ['Area 0 transit links are active and PC-1 reaches PC-3 deterministically.'],
    hints: ['CLI supports "ip route <network> <mask> <next-hop>" for every hop in the simulation routing table.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['ospf', 'dynamic-routing'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const r1 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R1',
        x: 200,
        y: 160,
        customConfig: { ospfArea: 0 },
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '10.1.0.1', subnetMask: '255.255.255.0' },
          'GigabitEthernet0/1': { ipAddress: '172.16.12.1', subnetMask: '255.255.255.252' },
        },
      });
      const r2 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R2',
        x: 440,
        y: 110,
        customConfig: { ospfArea: 0 },
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '172.16.12.2', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/1': { ipAddress: '172.16.23.1', subnetMask: '255.255.255.252' },
        },
      });
      const r3 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R3',
        x: 680,
        y: 160,
        customConfig: { ospfArea: 0 },
        interfaces: {
          'GigabitEthernet0/1': { ipAddress: '172.16.23.2', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/0': { ipAddress: '10.3.0.1', subnetMask: '255.255.255.0' },
        },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 200,
        y: 380,
        defaultGateway: '10.1.0.1',
        interfaces: { Eth0: { ipAddress: '10.1.0.10', subnetMask: '255.255.255.0' } },
      });
      const pc3 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-3',
        x: 680,
        y: 380,
        defaultGateway: '10.3.0.1',
        interfaces: { Eth0: { ipAddress: '10.3.0.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(r1, 'GigabitEthernet0/1', r2, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(r2, 'GigabitEthernet0/1', r3, 'GigabitEthernet0/1', 'ethernet-straight');
      b.connect(r1, 'GigabitEthernet0/0', pc1, 'Eth0', 'ethernet-straight');
      b.connect(r3, 'GigabitEthernet0/0', pc3, 'Eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-12-ospf-routing',
        name: 'Lab 12: OSPF Routing',
        description: 'Configure Area 0 metadata and multi-hop forwarding across R1-R2-R3.',
        difficulty: 'advanced',
        tags: ['ospf', 'routing'],
      });
    },
  },

  // Lab 13
  {
    id: 'lab-13-dhcp-dns',
    labNumber: 13,
    courseId: 'course-network-services',
    title: 'DHCP and DNS',
    difficulty: 'associate',
    estimatedMinutes: 25,
    description:
      'Deploy integrated DHCP + DNS services so PC-1 acquires its IP lease dynamically and resolves intranet.office.local to the Office-Server.',
    scenario:
      'Small office Router-GW (192.168.5.1/24) and Office-Server (192.168.5.10) are wired to SW-Office. Configure Office-Server DHCP pool (192.168.5.0/24) and DNS A record intranet.office.local -> 192.168.5.10.',
    requiredDevices: ['Router-GW', 'SW-Office', 'Office-Server', 'PC-1'],
    objectives: [
      { id: 'obj-1', description: 'Configure Office-Server DNS with intranet.office.local -> 192.168.5.10', required: true },
      { id: 'obj-2', description: 'Configure Office-Server DHCP pool for 192.168.5.0/24 with DNS 192.168.5.10', required: true },
      { id: 'obj-3', description: 'Verify PC-1 acquires a DHCP IP and resolves intranet.office.local', required: true },
    ],
    steps: [
      'Enable DHCP pool (network 192.168.5.0, mask 255.255.255.0, GW 192.168.5.1, DNS 192.168.5.10) on Office-Server.',
      'Enable DNS on Office-Server and add A record intranet.office.local -> 192.168.5.10.',
      'Verify DHCP lease + DNS lookup + Ping from PC-1.',
    ],
    configurationTasks: ['Enable DHCP + DNS + HTTP on Office-Server.'],
    verificationTasks: ['Run DHCP DORA & DNS resolution on PC-1.'],
    expectedResults: ['Clients dynamically lease IPs and resolve internal hostnames.'],
    hints: ['Keep Office-Server static at 192.168.5.10; the allocator skips static/server/gateway IPs automatically.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['dhcp', 'dns', 'services'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const gw = b.addDevice({
        modelId: 'rtr-standard',
        name: 'Router-GW',
        x: 420,
        y: 100,
        interfaces: { 'GigabitEthernet0/0': { ipAddress: '192.168.5.1', subnetMask: '255.255.255.0' } },
      });
      const sw = b.addDevice({ modelId: 'sw-layer2', name: 'SW-Office', x: 420, y: 240 });
      const srv = b.addDevice({
        modelId: 'end-server',
        name: 'Office-Server',
        x: 220,
        y: 410,
        defaultGateway: '192.168.5.1',
        services: {
          dhcp: { enabled: false, pools: [] },
          dns: { enabled: false, records: [] },
          http: { enabled: true, port: 80, httpsEnabled: false },
        },
        interfaces: { eth0: { ipAddress: '192.168.5.10', subnetMask: '255.255.255.0' } },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 620,
        y: 410,
        interfaces: { Eth0: { dhcpEnabled: true } },
      });
      b.connect(gw, 'GigabitEthernet0/0', sw, 'FastEthernet0/24', 'ethernet-straight');
      b.connect(srv, 'eth0', sw, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(pc1, 'Eth0', sw, 'FastEthernet0/2', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-13-dhcp-dns',
        name: 'Lab 13: DHCP and DNS',
        description: 'Configure DHCP lease scope and DNS resolution on Office-Server.',
        difficulty: 'intermediate',
        tags: ['dhcp', 'dns'],
      });
    },
  },

  // Lab 14
  {
    id: 'lab-14-nat-pat',
    labNumber: 14,
    courseId: 'course-network-services',
    title: 'NAT/PAT',
    difficulty: 'associate',
    estimatedMinutes: 22,
    description:
      'Enable dynamic PAT (NAT overload) on an Edge Router so RFC 1918 LAN clients reach public Internet servers without public ISP return routes to private blocks.',
    scenario:
      'ISP-Server (198.51.100.10) only routes public block 203.0.113.0/30 and drops un-translated 192.168.10.0/24 packets. Enable NAT/PAT on Edge-RTR.',
    requiredDevices: ['PC-1', 'Edge-RTR', 'ISP-RTR', 'ISP-Server'],
    objectives: [
      { id: 'obj-1', description: 'Enable PAT Overload (natConfig.enabled = true) on Edge-RTR', required: true },
      { id: 'obj-2', description: 'Verify PC-1 (192.168.10.10) pings ISP-Server (198.51.100.10) with NAT translation active', required: true },
    ],
    steps: [
      'Inspect Edge-RTR Configuration -> turn ON NAT/PAT Overload (inside GigabitEthernet0/1/0 -> outside GigabitEthernet0/1/1).',
      'Confirm Edge-RTR static/default route points 0.0.0.0/0 via 203.0.113.1.',
      'Ping 198.51.100.10 from PC-1 and inspect NAT translations.',
    ],
    configurationTasks: ['Enable NAT Overload on Edge-RTR.'],
    verificationTasks: ['Verify PC-1 successfully pings 198.51.100.10.'],
    expectedResults: ['Outbound ICMP translates 192.168.10.10 -> 203.0.113.2 and receives replies.'],
    hints: ['ISP-RTR intentionally has NO route back to 192.168.10.0/24; only NAT allows return traffic.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['nat', 'pat', 'internet'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const edge = b.addDevice({
        modelId: 'rtr-edge',
        name: 'Edge-RTR',
        x: 320,
        y: 180,
        natConfig: {
          enabled: false,
          overloadPat: true,
          insidePorts: ['GigabitEthernet0/1/0'],
          outsidePort: 'GigabitEthernet0/1/1',
        },
        interfaces: {
          'GigabitEthernet0/1/0': { ipAddress: '192.168.10.1', subnetMask: '255.255.255.0' },
          'GigabitEthernet0/1/1': { ipAddress: '203.0.113.2', subnetMask: '255.255.255.252' },
        },
        staticRoutes: [{ destination: '0.0.0.0', subnetMask: '0.0.0.0', nextHop: '203.0.113.1', metric: 1 }],
      });
      const isp = b.addDevice({
        modelId: 'rtr-standard',
        name: 'ISP-RTR',
        x: 560,
        y: 180,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '203.0.113.1', subnetMask: '255.255.255.252' },
          'GigabitEthernet0/1': { ipAddress: '198.51.100.1', subnetMask: '255.255.255.0' },
        },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 200,
        y: 380,
        defaultGateway: '192.168.10.1',
        interfaces: { Eth0: { ipAddress: '192.168.10.10', subnetMask: '255.255.255.0' } },
      });
      const pubSrv = b.addDevice({
        modelId: 'end-server',
        name: 'ISP-Server',
        x: 680,
        y: 380,
        defaultGateway: '198.51.100.1',
        interfaces: { eth0: { ipAddress: '198.51.100.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(edge, 'GigabitEthernet0/1/1', isp, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(edge, 'GigabitEthernet0/1/0', pc1, 'Eth0', 'ethernet-straight');
      b.connect(isp, 'GigabitEthernet0/1', pubSrv, 'eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-14-nat-pat',
        name: 'Lab 14: NAT/PAT',
        description: 'Enable PAT overload on Edge-RTR for private LAN Internet reachability.',
        difficulty: 'intermediate',
        tags: ['nat', 'pat'],
      });
    },
  },

  // Lab 15
  {
    id: 'lab-15-acl',
    labNumber: 15,
    courseId: 'course-network-security',
    title: 'Access Control Lists',
    difficulty: 'professional',
    estimatedMinutes: 22,
    description:
      'Configure an ordered ACL policy on R1 blocking ICMP from Guest-PC (192.168.99.0/24) toward Finance-Server (10.50.0.10) while permitting HTTP TCP/80.',
    scenario:
      'Author ACL rules on R1 so HTTP (TCP 80) to 10.50.0.10 is permitted and ICMP from 192.168.99.0/24 to 10.50.0.10 is denied.',
    requiredDevices: ['Guest-PC', 'R1', 'Finance-Server'],
    objectives: [
      { id: 'obj-1', description: 'Configure ACL on R1 blocking ICMP from 192.168.99.0/24 to 10.50.0.10', required: true },
      { id: 'obj-2', description: 'Permit TCP port 80 from Guest-PC to 10.50.0.10', required: true },
      { id: 'obj-3', description: 'Verify Ping fails (ACL drop) while TCP/80 HTTP succeeds', required: true },
    ],
    steps: [
      'Open R1 Security/ACL configuration.',
      'Add rule 1: permit tcp 192.168.99.0/255.255.255.0 -> 10.50.0.10/255.255.255.255 port 80.',
      'Add rule 2: deny icmp 192.168.99.0/255.255.255.0 -> 10.50.0.10/255.255.255.255.',
      'Test ICMP ping (blocked) and HTTP port 80 (delivered).',
    ],
    configurationTasks: ['Add permit TCP 80 and deny ICMP rules on R1.'],
    verificationTasks: ['Run Ping (expect blocked) and TCP/80 transport test (expect delivered).'],
    expectedResults: ['Selective ACL filtering drops ICMP while permitting HTTP.'],
    hints: ['Keep permit TCP 80 above any broader deny rules.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['acl', 'security'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const r1 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R1',
        x: 420,
        y: 170,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '192.168.99.1', subnetMask: '255.255.255.0' },
          'GigabitEthernet0/1': { ipAddress: '10.50.0.1', subnetMask: '255.255.255.0' },
        },
      });
      const guest = b.addDevice({
        modelId: 'end-pc',
        name: 'Guest-PC',
        x: 200,
        y: 360,
        defaultGateway: '192.168.99.1',
        interfaces: { Eth0: { ipAddress: '192.168.99.10', subnetMask: '255.255.255.0' } },
      });
      const fin = b.addDevice({
        modelId: 'end-server',
        name: 'Finance-Server',
        x: 640,
        y: 360,
        defaultGateway: '10.50.0.1',
        services: { http: { enabled: true, port: 80, httpsEnabled: false } },
        interfaces: { eth0: { ipAddress: '10.50.0.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(r1, 'GigabitEthernet0/0', guest, 'Eth0', 'ethernet-straight');
      b.connect(r1, 'GigabitEthernet0/1', fin, 'eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-15-acl',
        name: 'Lab 15: Access Control Lists',
        description: 'Allow HTTP TCP/80 while denying ICMP toward Finance-Server.',
        difficulty: 'advanced',
        tags: ['acl', 'security'],
      });
    },
  },

  // Lab 16
  {
    id: 'lab-16-wireless-config',
    labNumber: 16,
    courseId: 'course-wireless-networking',
    title: 'Wireless Network Configuration',
    difficulty: 'associate',
    estimatedMinutes: 20,
    description:
      'Connect wireless laptops and smartphones through a Wi-Fi Access Point onto a wired Switch and Router LAN.',
    scenario:
      'AP-Office is connected to SW1, while Laptop-1 & Phone-1 have no wireless links or IPs yet. Associate both stations to AP-Office and assign 192.168.60.0/24 addressing.',
    requiredDevices: ['R1', 'SW1', 'AP-Office', 'Laptop-1', 'Phone-1'],
    objectives: [
      { id: 'obj-1', description: 'Link Laptop-1 and Phone-1 to AP-Office using wireless links', required: true },
      { id: 'obj-2', description: 'Assign valid 192.168.60.0/24 IPs & gateway 192.168.60.1 to wireless clients', required: true },
      { id: 'obj-3', description: 'Verify Laptop-1 pings Router R1 (192.168.60.1)', required: true },
    ],
    steps: [
      'Connect AP-Office Dot11Radio0 -> Laptop-1 WLAN0 and AP-Office Dot11Radio1 -> Phone-1 WLAN0 via wireless connection mode.',
      'Set Laptop-1 WLAN0 IP = 192.168.60.21/24 (GW 192.168.60.1) and Phone-1 WLAN0 IP = 192.168.60.22/24 (GW 192.168.60.1).',
      'Ping 192.168.60.1 from Laptop-1.',
    ],
    configurationTasks: ['Create wireless links from AP-Office to Laptop-1 and Phone-1.', 'Assign 192.168.60.x/24 IPs to both wireless clients.'],
    verificationTasks: ['Verify Laptop-1 pings R1 (192.168.60.1).'],
    expectedResults: ['Wireless stations bridge transparently onto the wired LAN subnet.'],
    hints: ['AP-Office already connects GigabitEthernet0 -> SW1 cleanly. Use "wireless" cable type for WLAN links.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['wireless', 'wifi', 'ap'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const r1 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R1',
        x: 240,
        y: 120,
        interfaces: { 'GigabitEthernet0/0': { ipAddress: '192.168.60.1', subnetMask: '255.255.255.0' } },
      });
      const sw1 = b.addDevice({ modelId: 'sw-poe', name: 'SW1', x: 440, y: 180 });
      const ap = b.addDevice({
        modelId: 'wlan-ap',
        name: 'AP-Office',
        x: 620,
        y: 220,
        customConfig: { ssid: 'Corp-WiFi', channel24: 6, security: 'WPA2-AES' },
      });
      b.addDevice({ modelId: 'end-laptop', name: 'Laptop-1', x: 460, y: 400 });
      b.addDevice({ modelId: 'end-smartphone', name: 'Phone-1', x: 680, y: 400 });
      b.connect(r1, 'GigabitEthernet0/0', sw1, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(sw1, 'GigabitEthernet0/1', ap, 'GigabitEthernet0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-16-wireless-config',
        name: 'Lab 16: Wireless Network Configuration',
        description: 'Associate wireless endpoints to AP-Office and verify LAN gateway reachability.',
        difficulty: 'intermediate',
        tags: ['wireless', 'ap'],
      });
    },
  },

  // Lab 17
  {
    id: 'lab-17-network-security',
    labNumber: 17,
    courseId: 'course-network-security',
    title: 'Network Security',
    difficulty: 'professional',
    estimatedMinutes: 25,
    description:
      'Enforce 3-zone Firewall security isolating Trusted LAN (10.10.0.0/24), DMZ (172.16.50.0/24), and Untrusted External Host (203.0.113.50).',
    scenario:
      'Currently FW-1 permits External-Host (203.0.113.50) to reach both DMZ-Web and Inside-DB! Enforce perimeter rules blocking untrusted traffic to Inside LAN while allowing External -> DMZ-Web HTTP:80.',
    requiredDevices: ['FW-1', 'Inside-DB', 'DMZ-Web', 'External-Host'],
    objectives: [
      { id: 'obj-1', description: 'Block External-Host (203.0.113.0/24) from Inside-DB (10.10.0.0/24) on FW-1', required: true },
      { id: 'obj-2', description: 'Allow HTTP port 80 from External-Host to DMZ-Web (172.16.50.10)', required: true },
      { id: 'obj-3', description: 'Verify External-Host -> Inside-DB is denied while External-Host -> DMZ-Web:80 passes', required: true },
    ],
    steps: [
      'Inspect FW-1 ACL/Zone Rules.',
      'Add explicit deny rule from 203.0.113.0/255.255.255.0 to 10.10.0.0/255.255.255.0.',
      'Permit TCP port 80 toward DMZ-Web 172.16.50.10.',
      'Verify ping External -> Inside-DB fails and HTTP External -> DMZ-Web succeeds.',
    ],
    configurationTasks: ['Add deny rule 203.0.113.0/24 -> 10.10.0.0/24 on FW-1.'],
    verificationTasks: ['Test External -> Inside-DB (blocked) and External -> DMZ-Web TCP/80 (permitted).'],
    expectedResults: ['DMZ HTTP remains reachable while Inside LAN is protected.'],
    hints: ['Place specific DMZ permit rules cleanly alongside the Outside->Inside deny rule.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['firewall', 'dmz', 'security'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const fw = b.addDevice({
        modelId: 'sec-firewall',
        name: 'FW-1',
        x: 420,
        y: 190,
        interfaces: {
          'Inside0/0': { ipAddress: '10.10.0.1', subnetMask: '255.255.255.0' },
          'Outside0/0': { ipAddress: '203.0.113.1', subnetMask: '255.255.255.0' },
          'DMZ0/0': { ipAddress: '172.16.50.1', subnetMask: '255.255.255.0' },
        },
      });
      const db = b.addDevice({
        modelId: 'end-server',
        name: 'Inside-DB',
        x: 180,
        y: 380,
        defaultGateway: '10.10.0.1',
        interfaces: { eth0: { ipAddress: '10.10.0.20', subnetMask: '255.255.255.0' } },
      });
      const dmz = b.addDevice({
        modelId: 'end-server',
        name: 'DMZ-Web',
        x: 420,
        y: 380,
        defaultGateway: '172.16.50.1',
        services: { http: { enabled: true, port: 80, httpsEnabled: false } },
        interfaces: { eth0: { ipAddress: '172.16.50.10', subnetMask: '255.255.255.0' } },
      });
      const ext = b.addDevice({
        modelId: 'end-pc',
        name: 'External-Host',
        x: 660,
        y: 380,
        defaultGateway: '203.0.113.1',
        interfaces: { Eth0: { ipAddress: '203.0.113.50', subnetMask: '255.255.255.0' } },
      });
      b.connect(fw, 'Inside0/0', db, 'eth0', 'ethernet-straight');
      b.connect(fw, 'DMZ0/0', dmz, 'eth0', 'ethernet-straight');
      b.connect(fw, 'Outside0/0', ext, 'Eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-17-network-security',
        name: 'Lab 17: Network Security',
        description: 'Isolate Inside LAN from Untrusted Outside while serving DMZ HTTP.',
        difficulty: 'advanced',
        tags: ['firewall', 'dmz'],
      });
    },
  },

  // Lab 18
  {
    id: 'lab-18-server-config',
    labNumber: 18,
    courseId: 'course-network-services',
    title: 'Server Configuration',
    difficulty: 'associate',
    estimatedMinutes: 20,
    description:
      'Configure DNS A records and HTTP services on infrastructure servers and set client DNS resolver parameters so PC-1 connects to portal.netverse.local.',
    scenario:
      'PC-1 needs to resolve "portal.netverse.local" to Web-Server (10.20.0.80) and fetch HTTP port 80. DNS-Server currently has DNS disabled and lacks the A record.',
    requiredDevices: ['DNS-Server', 'Web-Server', 'SW1', 'PC-1'],
    objectives: [
      { id: 'obj-1', description: 'Enable DNS on DNS-Server and add A record portal.netverse.local -> 10.20.0.80', required: true },
      { id: 'obj-2', description: 'Point PC-1 dnsServer setting to 10.20.0.53', required: true },
      { id: 'obj-3', description: 'Verify DNS lookup and HTTP TCP/80 test succeed', required: true },
    ],
    steps: [
      'Open DNS-Server Services -> DNS, enable service, add A record portal.netverse.local -> 10.20.0.80.',
      'Open PC-1 Configuration and set DNS Server = 10.20.0.53.',
      'Run DNS lookup for portal.netverse.local and HTTP test to 10.20.0.80.',
    ],
    configurationTasks: ['Enable DNS on DNS-Server with A record portal.netverse.local -> 10.20.0.80.', 'Set PC-1 dnsServer = 10.20.0.53.'],
    verificationTasks: ['Run DNS lookup + HTTP simulation from PC-1.'],
    expectedResults: ['portal.netverse.local resolves to 10.20.0.80 and HTTP responds.'],
    hints: ['Check Web-Server Services -> HTTP is enabled too.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['dns', 'http', 'server'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const sw1 = b.addDevice({ modelId: 'sw-layer2', name: 'SW1', x: 420, y: 180 });
      const dns = b.addDevice({
        modelId: 'end-server',
        name: 'DNS-Server',
        x: 200,
        y: 380,
        services: {
          dns: { enabled: false, records: [] },
          http: { enabled: false, port: 80, httpsEnabled: false },
        },
        interfaces: { eth0: { ipAddress: '10.20.0.53', subnetMask: '255.255.255.0' } },
      });
      const web = b.addDevice({
        modelId: 'end-server',
        name: 'Web-Server',
        x: 420,
        y: 380,
        services: { http: { enabled: true, port: 80, httpsEnabled: false } },
        interfaces: { eth0: { ipAddress: '10.20.0.80', subnetMask: '255.255.255.0' } },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 640,
        y: 380,
        interfaces: { Eth0: { ipAddress: '10.20.0.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(dns, 'eth0', sw1, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(web, 'eth0', sw1, 'FastEthernet0/2', 'ethernet-straight');
      b.connect(pc1, 'Eth0', sw1, 'FastEthernet0/3', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-18-server-config',
        name: 'Lab 18: Server Configuration',
        description: 'Enable DNS A-record resolution for portal.netverse.local.',
        difficulty: 'intermediate',
        tags: ['dns', 'server'],
      });
    },
  },

  // Lab 19
  {
    id: 'lab-19-network-troubleshooting',
    labNumber: 19,
    courseId: 'course-routing-fundamentals',
    title: 'Network Troubleshooting',
    difficulty: 'associate',
    estimatedMinutes: 20,
    description:
      'Isolate and repair a multi-fault connectivity outage blocking communication between two routed LANs.',
    scenario:
      'PC-1 (192.168.1.10) cannot ping Web-Srv (192.168.2.50) across R1. Investigate interface admin state and wrong default gateway on Web-Srv.',
    requiredDevices: ['PC-1', 'SW1', 'R1', 'Web-Srv'],
    objectives: [
      { id: 'obj-1', description: 'Fix Web-Srv default gateway to 192.168.2.1', required: true },
      { id: 'obj-2', description: 'Bring R1 GigabitEthernet0/1 UP', required: true },
      { id: 'obj-3', description: 'Verify bidirectional ICMP ping between PC-1 and Web-Srv succeeds', required: true },
    ],
    steps: [
      'Ping 192.168.1.1 (R1 Gi0/0) from PC-1 to verify local LAN.',
      'Inspect R1 interfaces — bring GigabitEthernet0/1 UP.',
      'Check Web-Srv defaultGateway (wrongly set to 192.168.2.254) and fix to 192.168.2.1.',
      'Re-run ping 192.168.2.50 from PC-1.',
    ],
    configurationTasks: ['Enable R1 Gi0/1.', 'Update Web-Srv defaultGateway = 192.168.2.1.'],
    verificationTasks: ['Confirm 4/4 ICMP replies from PC-1 to 192.168.2.50.'],
    expectedResults: ['Gateway and return path faults resolved; end-to-end ping succeeds.'],
    hints: ['Check BOTH router link state AND return gateway IP on the target server.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['icmp', 'troubleshooting'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const r1 = b.addDevice({
        modelId: 'rtr-standard',
        name: 'R1',
        x: 420,
        y: 130,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '192.168.1.1', subnetMask: '255.255.255.0' },
          'GigabitEthernet0/1': { ipAddress: '192.168.2.1', subnetMask: '255.255.255.0', adminState: 'down' },
        },
      });
      const sw1 = b.addDevice({ modelId: 'sw-layer2', name: 'SW1', x: 240, y: 290 });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'PC-1',
        x: 160,
        y: 440,
        defaultGateway: '192.168.1.1',
        interfaces: { Eth0: { ipAddress: '192.168.1.10', subnetMask: '255.255.255.0' } },
      });
      const srv = b.addDevice({
        modelId: 'end-server',
        name: 'Web-Srv',
        x: 620,
        y: 300,
        defaultGateway: '192.168.2.254',
        interfaces: { eth0: { ipAddress: '192.168.2.50', subnetMask: '255.255.255.0' } },
      });
      b.connect(r1, 'GigabitEthernet0/0', sw1, 'FastEthernet0/24', 'ethernet-straight');
      b.connect(pc1, 'Eth0', sw1, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(r1, 'GigabitEthernet0/1', srv, 'eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-19-network-troubleshooting',
        name: 'Lab 19: Network Troubleshooting',
        description: 'Diagnose interface shutdown and gateway misconfiguration blocking ping.',
        difficulty: 'intermediate',
        tags: ['icmp', 'troubleshooting'],
      });
    },
  },

  // Lab 20
  {
    id: 'lab-20-enterprise-design',
    labNumber: 20,
    courseId: 'course-vlans',
    title: 'Enterprise Network Design',
    difficulty: 'professional',
    estimatedMinutes: 30,
    description:
      'Connect Floor 1 Access Switch (VLAN 10) and Floor 2 Access Switch (VLAN 20) via 802.1Q trunks to a Core L3 Distribution Switch providing inter-VLAN routing.',
    scenario:
      'Floor-1 and Floor-2 switches trunk toward Core-L3-SW, which routes VLAN 10 and VLAN 20. Floor-2 trunk currently lacks VLAN 20 and Core-L3-SW has ipRouting off.',
    requiredDevices: ['Core-L3-SW', 'Floor1-SW', 'Floor2-SW', 'Floor1-PC', 'Floor2-PC'],
    objectives: [
      { id: 'obj-1', description: 'Enable ipRouting and configure Vlan10 + Vlan20 on Core-L3-SW', required: true },
      { id: 'obj-2', description: 'Permit VLANs 10 and 20 on trunks between Core-L3-SW (Gi1/0/2) and Floor2-SW (Fa0/24)', required: true },
      { id: 'obj-3', description: 'Verify Floor1-PC pings Floor2-PC across both floors and Core-L3-SW', required: true },
    ],
    steps: [
      'Enable ipRouting on Core-L3-SW.',
      'Permit VLAN 10 and 20 on Floor2-SW FastEthernet0/24 trunk and Core-L3-SW GigabitEthernet1/0/2.',
      'Run Ping from Floor1-PC (10.1.10.10) to Floor2-PC (10.1.20.20).',
    ],
    configurationTasks: ['Turn on Core-L3-SW ipRouting.', 'Permit VLAN 20 on Floor2-SW Fa0/24 & Core-L3-SW Gi1/0/2 trunks.'],
    verificationTasks: ['Verify Floor1-PC reaches Floor2-PC via Core-L3-SW SVIs.'],
    expectedResults: ['Campus core-distribution-access trunking and inter-VLAN routing operate cleanly.'],
    hints: ['Always check BOTH sides of every trunk link plus Core L3 SVI admin state.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['enterprise', 'multi-floor', 'trunking'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const vlans: VlanEntry[] = [
        { id: 1, name: 'default', status: 'active' },
        { id: 10, name: 'Floor1-Staff', status: 'active' },
        { id: 20, name: 'Floor2-Ops', status: 'active' },
      ];
      const core = b.addDevice({
        modelId: 'sw-layer3',
        name: 'Core-L3-SW',
        x: 420,
        y: 110,
        ipRouting: false,
        vlans,
        interfaces: {
          'GigabitEthernet1/0/1': { switchportMode: 'trunk', trunkAllowedVlans: [10, 20] },
          'GigabitEthernet1/0/2': { switchportMode: 'trunk', trunkAllowedVlans: [10] },
          Vlan10: { ipAddress: '10.1.10.1', subnetMask: '255.255.255.0', vlanId: 10 },
          Vlan20: { ipAddress: '10.1.20.1', subnetMask: '255.255.255.0', vlanId: 20 },
        },
      });
      const f1 = b.addDevice({
        modelId: 'sw-layer2',
        name: 'Floor1-SW',
        x: 240,
        y: 260,
        vlans,
        interfaces: {
          'FastEthernet0/24': { switchportMode: 'trunk', trunkAllowedVlans: [10, 20] },
          'FastEthernet0/1': { switchportMode: 'access', vlanId: 10 },
        },
      });
      const f2 = b.addDevice({
        modelId: 'sw-layer2',
        name: 'Floor2-SW',
        x: 600,
        y: 260,
        vlans,
        interfaces: {
          'FastEthernet0/24': { switchportMode: 'trunk', trunkAllowedVlans: [10] },
          'FastEthernet0/1': { switchportMode: 'access', vlanId: 20 },
        },
      });
      const pc1 = b.addDevice({
        modelId: 'end-pc',
        name: 'Floor1-PC',
        x: 240,
        y: 420,
        defaultGateway: '10.1.10.1',
        interfaces: { Eth0: { ipAddress: '10.1.10.10', subnetMask: '255.255.255.0' } },
      });
      const pc2 = b.addDevice({
        modelId: 'end-pc',
        name: 'Floor2-PC',
        x: 600,
        y: 420,
        defaultGateway: '10.1.20.1',
        interfaces: { Eth0: { ipAddress: '10.1.20.20', subnetMask: '255.255.255.0' } },
      });
      b.connect(core, 'GigabitEthernet1/0/1', f1, 'FastEthernet0/24', 'ethernet-straight');
      b.connect(core, 'GigabitEthernet1/0/2', f2, 'FastEthernet0/24', 'ethernet-straight');
      b.connect(f1, 'FastEthernet0/1', pc1, 'Eth0', 'ethernet-straight');
      b.connect(f2, 'FastEthernet0/1', pc2, 'Eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-20-enterprise-design',
        name: 'Lab 20: Enterprise Network Design',
        description: 'Fix trunk VLAN pruning and Core-L3-SW inter-VLAN routing across floors.',
        difficulty: 'advanced',
        tags: ['enterprise', 'trunk', 'svi'],
      });
    },
  },

  // Lab 21
  {
    id: 'lab-21-isp-architecture',
    labNumber: 21,
    courseId: 'course-isp-networking',
    title: 'ISP Network Architecture',
    difficulty: 'specialist',
    estimatedMinutes: 25,
    description:
      'Configure carrier transit routes connecting ISP-Core, ISP-Edge (BNG), Aggregation Switch, and Subscriber CPE.',
    scenario:
      'ISP-Edge has a default route to ISP-Core, but ISP-Core is missing its return route to the subscriber subnet 100.64.20.0/24 (via 10.254.0.2).',
    requiredDevices: ['ISP-Core', 'ISP-Edge', 'Agg-Switch', 'Subscriber-CPE', 'Internet-Srv'],
    objectives: [
      { id: 'obj-1', description: 'Configure static return route on ISP-Core to 100.64.20.0/24 via 10.254.0.2', required: true },
      { id: 'obj-2', description: 'Verify Subscriber-CPE pings Internet-Srv across ISP-Edge and ISP-Core', required: true },
    ],
    steps: [
      'Inspect ISP-Core routing table and confirm why return traffic drops.',
      'Add static route 100.64.20.0 / 255.255.255.0 via 10.254.0.2 on ISP-Core.',
      'Run ping from Subscriber-CPE (100.64.20.10) to Internet-Srv (198.51.100.50).',
    ],
    configurationTasks: ['Add route 100.64.20.0/24 -> 10.254.0.2 on ISP-Core.'],
    verificationTasks: ['Verify Subscriber-CPE pings 198.51.100.50 cleanly.'],
    expectedResults: ['End-to-end carrier path functions symmetrically across Core and Edge.'],
    hints: ['CLI on ISP-Core: ip route 100.64.20.0 255.255.255.0 10.254.0.2'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['isp', 'core', 'edge'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const inetSrv = b.addDevice({
        modelId: 'end-server',
        name: 'Internet-Srv',
        x: 110,
        y: 160,
        defaultGateway: '198.51.100.1',
        interfaces: { eth0: { ipAddress: '198.51.100.50', subnetMask: '255.255.255.0' } },
      });
      const core = b.addDevice({
        modelId: 'rtr-standard',
        name: 'ISP-Core',
        x: 290,
        y: 160,
        interfaces: {
          'GigabitEthernet0/0': { ipAddress: '198.51.100.1', subnetMask: '255.255.255.0' },
          'GigabitEthernet0/1': { ipAddress: '10.254.0.1', subnetMask: '255.255.255.252' },
        },
      });
      const edge = b.addDevice({
        modelId: 'rtr-edge',
        name: 'ISP-Edge',
        x: 490,
        y: 160,
        interfaces: {
          'GigabitEthernet0/1/0': { ipAddress: '10.254.0.2', subnetMask: '255.255.255.252' },
          'TenGigabitEthernet0/0/0': { ipAddress: '100.64.20.1', subnetMask: '255.255.255.0' },
        },
        staticRoutes: [{ destination: '0.0.0.0', subnetMask: '0.0.0.0', nextHop: '10.254.0.1', metric: 1 }],
      });
      const agg = b.addDevice({ modelId: 'sw-layer2', name: 'Agg-Switch', x: 670, y: 160 });
      const cpe = b.addDevice({
        modelId: 'end-pc',
        name: 'Subscriber-CPE',
        x: 670,
        y: 360,
        defaultGateway: '100.64.20.1',
        interfaces: { Eth0: { ipAddress: '100.64.20.10', subnetMask: '255.255.255.0' } },
      });
      b.connect(inetSrv, 'eth0', core, 'GigabitEthernet0/0', 'ethernet-straight');
      b.connect(core, 'GigabitEthernet0/1', edge, 'GigabitEthernet0/1/0', 'ethernet-straight');
      b.connect(edge, 'TenGigabitEthernet0/0/0', agg, 'GigabitEthernet0/1', 'fiber-single-mode');
      b.connect(agg, 'FastEthernet0/1', cpe, 'Eth0', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-21-isp-architecture',
        name: 'Lab 21: ISP Network Architecture',
        description: 'Restore return routing on ISP-Core for subscriber prefix 100.64.20.0/24.',
        difficulty: 'advanced',
        tags: ['isp', 'core'],
      });
    },
  },

  // Lab 22
  {
    id: 'lab-22-ftth-design',
    labNumber: 22,
    courseId: 'course-gpon-ftth',
    title: 'FTTH Network Design',
    difficulty: 'specialist',
    estimatedMinutes: 30,
    description:
      'Deliver full Internet-to-Customer-PC reachability across the full FTTH chain: Internet -> ISP Core -> Agg Switch -> OLT -> Feeder -> Splitter -> FAT/FDB -> Drop -> ONU -> Home Router -> Customer PC.',
    scenario:
      'An end-to-end FTTH chain is cabled, but Cust-ONU-01 is unauthorized on CO-OLT-01 and Home-Router-01 is missing its default route to 100.64.10.1.',
    requiredDevices: ['Internet', 'ISP-Core-RTR', 'Agg-SW-01', 'CO-OLT-01', 'ODN-Splitter-1:8', 'FAT-FDB-01', 'Cust-ONU-01', 'Home-Router-01', 'Customer-PC-1'],
    objectives: [
      { id: 'obj-1', description: 'Authorize and activate Cust-ONU-01 on CO-OLT-01 (VLAN 100)', required: true },
      { id: 'obj-2', description: 'Configure Home-Router-01 default route 0.0.0.0/0 -> 100.64.10.1', required: true },
      { id: 'obj-3', description: 'Verify Customer-PC-1 (192.168.1.10) pings ISP-Core-RTR (198.51.100.1)', required: true },
    ],
    steps: [
      'Open GPON Studio and authorize + activate Cust-ONU-01 with VLAN 100.',
      'Open Home-Router-01 Routing tab and add default route 0.0.0.0/0 -> 100.64.10.1.',
      'Run End-to-End Verification in GPON Studio (or ping 198.51.100.1 from Customer-PC-1).',
    ],
    configurationTasks: ['Register & activate Cust-ONU-01 on CO-OLT-01.', 'Add default route 0.0.0.0/0 -> 100.64.10.1 on Home-Router-01.'],
    verificationTasks: ['Verify Customer-PC-1 -> ISP-Core-RTR 198.51.100.1 ping succeeds.'],
    expectedResults: ['Full FTTH optical access + L3 customer subscriber path passes deterministically.'],
    hints: ['Both GPON logical provisioning AND L3 Home-Router default routing must be valid.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['ftth', 'gpon', 'end-to-end'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const ftthVlans: VlanEntry[] = [
        { id: 1, name: 'default', status: 'active' },
        { id: 100, name: 'FTTH-HSI', status: 'active' },
      ];
      const internet = b.addDevice({
        modelId: 'rtr-isp',
        name: 'Internet',
        x: 70,
        y: 80,
        interfaces: {
          'TenGigE0/0/0': { ipAddress: '198.51.100.2', subnetMask: '255.255.255.0' },
        },
        staticRoutes: [{ destination: '0.0.0.0', subnetMask: '0.0.0.0', nextHop: '198.51.100.1', metric: 1 }],
      });
      const core = b.addDevice({
        modelId: 'rtr-core',
        name: 'ISP-Core-RTR',
        x: 160,
        y: 160,
        interfaces: {
          'TenGigabitEthernet0/1/0/0': { ipAddress: '198.51.100.1', subnetMask: '255.255.255.0' },
          'TenGigabitEthernet0/1/0/1': { ipAddress: '100.64.10.1', subnetMask: '255.255.255.0' },
        },
        staticRoutes: [{ destination: '192.168.1.0', subnetMask: '255.255.255.0', nextHop: '100.64.10.2', metric: 1 }],
      });
      const agg = b.addDevice({
        modelId: 'sw-distribution',
        name: 'Agg-SW-01',
        x: 320,
        y: 160,
        vlans: ftthVlans,
        interfaces: {
          'TenGigabitEthernet1/0/0': { switchportMode: 'access', vlanId: 100 },
          'TenGigabitEthernet1/0/1': { switchportMode: 'trunk', trunkAllowedVlans: [100] },
        },
      });
      const olt = b.addDevice({
        modelId: 'gpon-olt',
        name: 'CO-OLT-01',
        x: 490,
        y: 160,
        vlans: ftthVlans,
        interfaces: {
          'SFP+0/2/0': { switchportMode: 'trunk', trunkAllowedVlans: [100] },
          'PON0/1': { adminState: 'up', switchportMode: 'trunk', trunkAllowedVlans: [100], vlanId: 100 },
        },
      });
      const splitter = b.addDevice({
        modelId: 'gpon-splitter-1x8',
        name: 'ODN-Splitter-1:8',
        x: 660,
        y: 160,
        vlans: ftthVlans,
        interfaces: {
          IN: { switchportMode: 'trunk', trunkAllowedVlans: [100] },
          OUT0: { switchportMode: 'trunk', trunkAllowedVlans: [100] },
        },
      });
      const fdb = b.addDevice({
        modelId: 'gpon-fdb',
        name: 'FAT-FDB-01',
        x: 660,
        y: 310,
        vlans: ftthVlans,
        interfaces: {
          Feeder0: { switchportMode: 'trunk', trunkAllowedVlans: [100] },
          Drop0: { switchportMode: 'trunk', trunkAllowedVlans: [100] },
        },
      });
      const onu = b.addDevice({
        modelId: 'gpon-onu',
        name: 'Cust-ONU-01',
        x: 490,
        y: 310,
        vlans: ftthVlans,
        interfaces: {
          'PON-Uplink': { switchportMode: 'trunk', trunkAllowedVlans: [100], vlanId: 100 },
          'Eth0/0': { switchportMode: 'access', vlanId: 100 },
        },
      });
      const homeRtr = b.addDevice({
        modelId: 'rtr-residential-gateway',
        name: 'Home-Router-01',
        x: 320,
        y: 310,
        ipRouting: true,
        interfaces: {
          WAN0: { ipAddress: '100.64.10.2', subnetMask: '255.255.255.0' },
          Eth0: { ipAddress: '192.168.1.1', subnetMask: '255.255.255.0' },
        },
      });
      const pc = b.addDevice({
        modelId: 'end-pc',
        name: 'Customer-PC-1',
        x: 150,
        y: 310,
        defaultGateway: '192.168.1.1',
        interfaces: { Eth0: { ipAddress: '192.168.1.10', subnetMask: '255.255.255.0' } },
      });

      b.connect(internet, 'TenGigE0/0/0', core, 'TenGigabitEthernet0/1/0/0', 'fiber-single-mode', 'Internet Transit');
      b.connect(core, 'TenGigabitEthernet0/1/0/1', agg, 'TenGigabitEthernet1/0/0', 'fiber-single-mode', 'Core 10G');
      b.connect(agg, 'TenGigabitEthernet1/0/1', olt, 'SFP+0/2/0', 'fiber-single-mode', 'Uplink 10G');
      b.connect(olt, 'PON0/1', splitter, 'IN', 'pon-feeder', 'Feeder 2.5km', 2.5, 0.25);
      b.connect(splitter, 'OUT0', fdb, 'Feeder0', 'pon-distribution', 'Dist 0.8km', 0.8, 0.25);
      b.connect(fdb, 'Drop0', onu, 'PON-Uplink', 'pon-drop', 'Drop 0.2km', 0.2, 0.35);
      b.connect(onu, 'Eth0/0', homeRtr, 'WAN0', 'ethernet-straight');
      b.connect(homeRtr, 'Eth0', pc, 'Eth0', 'ethernet-straight');

      return b.finalize({
        labId: 'lab-22-ftth-design',
        name: 'Lab 22: FTTH Network Design',
        description: 'Provision Cust-ONU-01 and Home-Router-01 default route for end-to-end FTTH.',
        difficulty: 'advanced',
        tags: ['ftth', 'gpon'],
      });
    },
  },

  // Lab 23
  {
    id: 'lab-23-olt-config',
    labNumber: 23,
    courseId: 'course-gpon-ftth',
    title: 'OLT Configuration',
    difficulty: 'specialist',
    estimatedMinutes: 20,
    description:
      'Initialize a GPON OLT with PON port administrative state UP, service/line/bandwidth profiles, VLAN 100 mapping, and ONU discovery.',
    scenario:
      'CO-OLT-01 is cabled to Splitter-1:8 and Cust-ONU-01, but PON0/1 port is administratively DOWN. Configure CO-OLT-01 in GPON Studio.',
    requiredDevices: ['CO-OLT-01', 'Splitter-1:8', 'Cust-ONU-01'],
    objectives: [
      { id: 'obj-1', description: 'Bring CO-OLT-01 PON port PON0/1 UP', required: true },
      { id: 'obj-2', description: 'Verify Line, Service, Bandwidth profiles & PON port operational UP', required: true },
      { id: 'obj-3', description: 'Run ONU Discovery on CO-OLT-01 so Cust-ONU-01 appears discovered', required: true },
    ],
    steps: [
      'Open GPON Studio -> OLT Management with this project active.',
      'Select CO-OLT-01 and bring PON0/1 Admin State UP.',
      'Inspect Line, Bandwidth, and Service profiles.',
      'Click "Discover ONUs" on CO-OLT-01 to detect Cust-ONU-01.',
    ],
    configurationTasks: ['Enable PON0/1 on CO-OLT-01.', 'Discover connected ONUs in GPON Studio.'],
    verificationTasks: ['Verify Cust-ONU-01 appears under OLT discovered ONUs.'],
    expectedResults: ['OLT PON port active and ready for subscriber ONU authorization.'],
    hints: ['Use GPON Studio (/gpon) -> OLT Management tab to toggle PON port state and discover ONUs.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['gpon', 'olt', 'ftth'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const olt = b.addDevice({
        modelId: 'gpon-olt',
        name: 'CO-OLT-01',
        x: 200,
        y: 220,
        interfaces: { 'PON0/1': { adminState: 'down', vlanId: 100 } },
      });
      const spl = b.addDevice({ modelId: 'gpon-splitter-1x8', name: 'Splitter-1:8', x: 440, y: 220 });
      const onu = b.addDevice({ modelId: 'gpon-onu', name: 'Cust-ONU-01', x: 680, y: 220 });
      b.connect(olt, 'PON0/1', spl, 'IN', 'pon-feeder', 'Feeder 2km', 2, 0.25);
      b.connect(spl, 'OUT0', onu, 'PON-Uplink', 'pon-drop', 'Drop 0.4km', 0.4, 0.35);
      return b.finalize({
        labId: 'lab-23-olt-config',
        name: 'Lab 23: OLT Configuration',
        description: 'Bring up OLT PON0/1, inspect profiles, and discover Cust-ONU-01.',
        difficulty: 'advanced',
        tags: ['gpon', 'olt'],
      });
    },
  },

  // Lab 24
  {
    id: 'lab-24-onu-registration',
    labNumber: 24,
    courseId: 'course-gpon-ftth',
    title: 'ONU Registration',
    difficulty: 'specialist',
    estimatedMinutes: 25,
    description:
      'Execute the educational ONU registration workflow: discover, authorize serial number, bind Line/Bandwidth/Service profiles, map VLAN 100, and activate Cust-ONU-01.',
    scenario:
      'Cust-ONU-01 is wired to CO-OLT-01 on PON0/1, but its serial number is unauthorized. Authorize and provision Cust-ONU-01 completely in GPON Studio.',
    requiredDevices: ['CO-OLT-01', 'Splitter-1:8', 'Cust-ONU-01'],
    objectives: [
      { id: 'obj-1', description: 'Discover and Authorize Cust-ONU-01 serial number on CO-OLT-01', required: true },
      { id: 'obj-2', description: 'Assign Line Profile, Bandwidth Profile, Service Profile, and Service VLAN (100)', required: true },
      { id: 'obj-3', description: 'Transition Cust-ONU-01 to Registered operational state', required: true },
    ],
    steps: [
      'Open GPON Studio -> ONU Provisioning tab.',
      'Discover Cust-ONU-01 and click "Authorize SN".',
      'Bind Line Profile, Bandwidth Profile, Service Profile, and VLAN 100.',
      'Confirm Cust-ONU-01 transitions to Registered & Authorized state.',
    ],
    configurationTasks: ['Authorize Cust-ONU-01 serial number.', 'Bind Line, Service, Bandwidth profiles and VLAN 100.'],
    verificationTasks: ['Confirm Cust-ONU-01 state = registered and authorized = true in OLT Management.'],
    expectedResults: ['Cust-ONU-01 transitions from Discovered/Unauthorized to Registered & Active.'],
    hints: ['GPON Studio -> ONU Provisioning walks step-by-step from Discovery through Registration.'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['gpon', 'onu', 'provisioning'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const olt = b.addDevice({
        modelId: 'gpon-olt',
        name: 'CO-OLT-01',
        x: 200,
        y: 220,
        interfaces: { 'PON0/1': { adminState: 'up', vlanId: 100 } },
      });
      const spl = b.addDevice({ modelId: 'gpon-splitter-1x8', name: 'Splitter-1:8', x: 440, y: 220 });
      const onu = b.addDevice({ modelId: 'gpon-onu', name: 'Cust-ONU-01', x: 680, y: 220 });
      b.connect(olt, 'PON0/1', spl, 'IN', 'pon-feeder', 'Feeder 1.8km', 1.8, 0.25);
      b.connect(spl, 'OUT0', onu, 'PON-Uplink', 'pon-drop', 'Drop 0.3km', 0.3, 0.35);
      return b.finalize({
        labId: 'lab-24-onu-registration',
        name: 'Lab 24: ONU Registration',
        description: 'Discover, authorize SN, bind profiles, and register Cust-ONU-01.',
        difficulty: 'advanced',
        tags: ['gpon', 'onu'],
      });
    },
  },

  // Lab 25
  {
    id: 'lab-25-gpon-optical-budget',
    labNumber: 25,
    courseId: 'course-gpon-ftth',
    title: 'GPON Optical Budget',
    difficulty: 'specialist',
    estimatedMinutes: 22,
    description:
      'Diagnose and remediate a failing long-reach optical distribution path whose excessive feeder attenuation + high split ratio pushes ONU Rx power below sensitivity.',
    scenario:
      'CO-OLT-01 currently feeds a 45 km feeder fiber into a 1:32 splitter before reaching Cust-ONU-01, pushing predicted Rx power below sensitivity (FAIL). Adjust feeder distance (<= 8 km) or splitter/OLT optics until optical budget reports PASS.',
    requiredDevices: ['CO-OLT-01', 'ODN-Splitter-1:32', 'Cust-ONU-01'],
    objectives: [
      { id: 'obj-1', description: 'Analyze optical budget in GPON Studio and identify failing Rx power margin', required: true },
      { id: 'obj-2', description: 'Remediate feeder fiber length/attenuation or OLT optical class / splitter ratio', required: true },
      { id: 'obj-3', description: 'Achieve Pass optical budget status on Cust-ONU-01 path', required: true },
    ],
    steps: [
      'Open GPON Studio -> Topology & Optical Paths tab.',
      'Observe Cust-ONU-01 showing FAIL due to excessive 45 km feeder loss + 1:32 split.',
      'Reduce the feeder span distance (e.g. from 45 km down to <= 6 km).',
      'Verify path Optical Budget status flips cleanly to PASS.',
    ],
    configurationTasks: ['Tune feeder fiber distance or OLT optical parameters to bring Cust-ONU-01 optical Rx into PASS range.'],
    verificationTasks: ['Confirm Optical Path Analyzer reports budgetStatus = pass and positive margin.'],
    expectedResults: ['Total optical loss stays safely within Class B+/C+ limits with positive margin.'],
    hints: ['In GPON Studio -> Topology & Optical Paths, reduce Feeder Fiber length (e.g., set to 4 km).'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['optical-budget', 'gpon', 'fiber'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const olt = b.addDevice({
        modelId: 'gpon-olt',
        name: 'CO-OLT-01',
        x: 180,
        y: 220,
        interfaces: { 'PON0/1': { adminState: 'up', vlanId: 100 } },
      });
      const spl = b.addDevice({ modelId: 'gpon-splitter-1x32', name: 'ODN-Splitter-1:32', x: 430, y: 220 });
      const onu = b.addDevice({ modelId: 'gpon-onu', name: 'Cust-ONU-01', x: 690, y: 220 });
      const sn = deterministicOnuSerial(onu);
      const oltState: GponOltConfigState = getOrInitOltConfigState(olt);
      oltState.onus = [
        {
          id: 'onu-lab25',
          deviceId: onu.id,
          deviceName: onu.hostname,
          serialNumber: sn,
          expectedSerialNumber: sn,
          loid: `LOID-${onu.hostname.toUpperCase()}`,
          vendorId: 'NVTC',
          ponPortName: 'PON0/1',
          onuId: 1,
          state: 'registered',
          authStage: 'service-active',
          authorized: true,
          lineProfileId: 'line-hsi-default',
          serviceProfileId: 'svc-l2-bridge',
          bandwidthProfileId: 'bw-500m',
          vlanMapping: {
            customerVlan: 100,
            serviceVlan: 100,
            gemPortId: 101,
            cosPriority: 0,
          },
          txOpticalDbm: 2.0,
          rxOpticalDbm: -29.87,
          distanceKm: 46.2,
          lastUpdatedAt: new Date().toISOString(),
          faultFlag: null,
        },
      ];
      olt.config = { ...olt.config, gponOlt: oltState };
      b.connect(olt, 'PON0/1', spl, 'IN', 'pon-feeder', 'Excessive Feeder 45km', 45, 0.35);
      b.connect(spl, 'OUT0', onu, 'PON-Uplink', 'pon-drop', 'Drop 1.2km', 1.2, 0.35);
      return b.finalize({
        labId: 'lab-25-gpon-optical-budget',
        name: 'Lab 25: GPON Optical Budget',
        description: 'Remediate excessive ODN optical attenuation on a 1:32 GPON feeder.',
        difficulty: 'advanced',
        tags: ['gpon', 'optical-budget'],
      });
    },
  },

  // Lab 26 (Bonus)
  {
    id: 'lab-26-trunking',
    labNumber: 26,
    courseId: 'course-vlans',
    title: '802.1Q Trunking',
    difficulty: 'associate',
    estimatedMinutes: 22,
    description: 'Configure an 802.1Q trunk between SW1 and SW2 carrying VLAN 10 and VLAN 20 across two switches.',
    scenario:
      'PC-1 (VLAN 10) and PC-2 (VLAN 20) sit on SW1, while PC-3 (VLAN 10) and PC-4 (VLAN 20) sit on SW2. Their GigabitEthernet0/1 fiber uplink is currently an access port.',
    requiredDevices: ['SW1', 'SW2', 'PC-1', 'PC-2', 'PC-3', 'PC-4'],
    objectives: [
      { id: 'obj-1', description: 'Configure GigabitEthernet0/1 on both SW1 and SW2 as switchportMode = trunk', required: true },
      { id: 'obj-2', description: 'Permit VLAN 10 and VLAN 20 on both trunk ports', required: true },
      { id: 'obj-3', description: 'Verify PC-1 <-> PC-3 and PC-2 <-> PC-4 ping across the trunk', required: true },
    ],
    steps: [
      'Configure SW1 & SW2 GigabitEthernet0/1 as trunk permitting VLANs 10, 20.',
      'Verify cross-switch pings within VLAN 10 and VLAN 20.',
    ],
    configurationTasks: ['Set GigabitEthernet0/1 on SW1 and SW2 to trunk mode allowing VLANs 10,20.'],
    verificationTasks: ['Ping PC-3 from PC-1 and PC-4 from PC-2.'],
    expectedResults: ['Both VLAN 10 and VLAN 20 cross the single Gigabit fiber uplink cleanly.'],
    hints: ['CLI: interface GigabitEthernet0/1 -> switchport mode trunk -> switchport trunk allowed vlan 10,20'],
    supportedModes: ['guided', 'practice', 'challenge'],
    maxScore: 100,
    tags: ['trunk', '802.1q', 'vlan'],
    buildStarterTopology: () => {
      const b = new LabTopologyBuilder();
      const vlans: VlanEntry[] = [
        { id: 1, name: 'default', status: 'active' },
        { id: 10, name: 'VLAN10', status: 'active' },
        { id: 20, name: 'VLAN20', status: 'active' },
      ];
      const sw1 = b.addDevice({
        modelId: 'sw-layer2',
        name: 'SW1',
        x: 280,
        y: 180,
        vlans,
        interfaces: {
          'FastEthernet0/1': { switchportMode: 'access', vlanId: 10 },
          'FastEthernet0/2': { switchportMode: 'access', vlanId: 20 },
          'GigabitEthernet0/1': { switchportMode: 'access', vlanId: 1 },
        },
      });
      const sw2 = b.addDevice({
        modelId: 'sw-layer2',
        name: 'SW2',
        x: 600,
        y: 180,
        vlans,
        interfaces: {
          'FastEthernet0/1': { switchportMode: 'access', vlanId: 10 },
          'FastEthernet0/2': { switchportMode: 'access', vlanId: 20 },
          'GigabitEthernet0/1': { switchportMode: 'access', vlanId: 1 },
        },
      });
      const pc1 = b.addDevice({ modelId: 'end-pc', name: 'PC-1', x: 170, y: 380, interfaces: { Eth0: { ipAddress: '192.168.10.10', subnetMask: '255.255.255.0' } } });
      const pc2 = b.addDevice({ modelId: 'end-pc', name: 'PC-2', x: 340, y: 380, interfaces: { Eth0: { ipAddress: '192.168.20.20', subnetMask: '255.255.255.0' } } });
      const pc3 = b.addDevice({ modelId: 'end-pc', name: 'PC-3', x: 530, y: 380, interfaces: { Eth0: { ipAddress: '192.168.10.30', subnetMask: '255.255.255.0' } } });
      const pc4 = b.addDevice({ modelId: 'end-pc', name: 'PC-4', x: 700, y: 380, interfaces: { Eth0: { ipAddress: '192.168.20.40', subnetMask: '255.255.255.0' } } });
      b.connect(sw1, 'GigabitEthernet0/1', sw2, 'GigabitEthernet0/1', 'fiber-single-mode');
      b.connect(pc1, 'Eth0', sw1, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(pc2, 'Eth0', sw1, 'FastEthernet0/2', 'ethernet-straight');
      b.connect(pc3, 'Eth0', sw2, 'FastEthernet0/1', 'ethernet-straight');
      b.connect(pc4, 'Eth0', sw2, 'FastEthernet0/2', 'ethernet-straight');
      return b.finalize({
        labId: 'lab-26-trunking',
        name: 'Lab 26: 802.1Q Trunking',
        description: 'Convert the SW1-SW2 fiber uplink to an 802.1Q trunk carrying VLANs 10 and 20.',
        difficulty: 'intermediate',
        tags: ['trunk', 'vlan'],
      });
    },
  },
];

export function getPracticalLabById(labId: string): Lab | undefined {
  return PRACTICAL_LABS.find((l) => l.id === labId);
}
