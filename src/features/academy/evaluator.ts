import {
  analyzeProjectOpticalPaths,
  getOrInitOltConfigState,
  verifyGponOnuService,
} from '../gpon';
import {
  isIpInSubnet,
  isValidIpv4,
  maskToCidr,
  runDhcpDiscoverySimulation,
  runDnsLookupSimulation,
  runPingSimulation,
  runTransportSimulation,
} from '../simulation';
import type {
  Device,
  Lab,
  LabEvaluationCriterionResult,
  LabEvaluationReport,
  LearningMode,
  NetworkProject,
} from '../../types';

function findDevice(project: NetworkProject, namePart: string): Device | undefined {
  const target = namePart.toLowerCase();
  return (
    project.devices.find((d) => d.hostname.toLowerCase() === target || d.name.toLowerCase() === target) ??
    project.devices.find(
      (d) => d.hostname.toLowerCase().includes(target) || d.name.toLowerCase().includes(target),
    )
  );
}

function getPrimaryIp(device: Device | undefined): string | undefined {
  if (!device) return undefined;
  return device.interfaces.find((i) => i.ipAddress && isValidIpv4(i.ipAddress))?.ipAddress;
}

function makeReport(
  lab: Lab,
  mode: LearningMode,
  criteria: LabEvaluationCriterionResult[],
): LabEvaluationReport {
  const maxScore = lab.maxScore ?? 100;
  const total = Math.max(1, criteria.length);
  const passedCount = criteria.filter((c) => c.passed).length;
  const passed = passedCount === total;
  const score = Math.round((passedCount / total) * maxScore);
  return {
    labId: lab.id,
    passed,
    score,
    maxScore,
    evaluatedAt: new Date().toISOString(),
    mode,
    summary: passed
      ? `All ${total} verification criteria passed (${score}/${maxScore}).`
      : `${passedCount} of ${total} criteria passed (${score}/${maxScore}). Review failed items below.`,
    criteria,
  };
}

function runPingCheck(
  project: NetworkProject,
  src: Device | undefined,
  dstIp: string | undefined,
): { ok: boolean; detail: string } {
  if (!src || !dstIp) {
    return { ok: false, detail: 'Missing source device or target IPv4 address.' };
  }
  const res = runPingSimulation(project, {
    sourceDeviceId: src.id,
    target: dstIp,
    count: 2,
  });
  return {
    ok: res.status === 'completed' && res.packetsDelivered > 0,
    detail: res.summary ?? (res.status === 'completed' ? 'Ping succeeded.' : 'Ping failed.'),
  };
}

export function evaluateLabAgainstProject(
  lab: Lab,
  project: NetworkProject | null,
  mode: LearningMode = 'guided',
): LabEvaluationReport {
  if (!project || project.devices.length === 0) {
    return makeReport(lab, mode, [
      {
        id: 'no-project',
        label: 'Active Topology Required',
        passed: false,
        detail: 'No active topology project is loaded.',
        remediation: 'Click "Load Starter Topology" before running evaluation.',
      },
    ]);
  }

  const criteria: LabEvaluationCriterionResult[] = [];

  switch (lab.id) {
    case 'lab-01-network-devices': {
      const routers = project.devices.filter((d) => d.category === 'router');
      const switches = project.devices.filter((d) => d.category === 'switch');
      const endpoints = project.devices.filter(
        (d) => d.category === 'endpoint' || d.category === 'server',
      );
      const activeConns = project.connections.filter((c) => c.status === 'active');
      const connectedIds = new Set<string>();
      activeConns.forEach((c) => {
        connectedIds.add(c.source.deviceId);
        connectedIds.add(c.target.deviceId);
      });
      const allConnected =
        routers.length > 0 &&
        switches.length > 0 &&
        endpoints.length >= 2 &&
        [...routers, ...switches, ...endpoints].every((d) => connectedIds.has(d.id));

      criteria.push({
        id: 'dev-roles',
        label: 'Required Device Roles (Router + Switch + >=2 Endpoints/Servers)',
        passed: routers.length >= 1 && switches.length >= 1 && endpoints.length >= 2,
        detail: `Found ${routers.length} router(s), ${switches.length} switch(es), ${endpoints.length} endpoint/server(s).`,
        remediation: 'Add at least 1 Switch and 2 Endpoints/Servers alongside Router R1.',
      });
      criteria.push({
        id: 'links-active',
        label: 'All Devices Interconnected with Active Links',
        passed: allConnected && activeConns.length >= 3,
        detail: `${activeConns.length} active physical link(s) connecting ${connectedIds.size}/${project.devices.length} devices.`,
        remediation: 'Connect every device into the Switch/Router topology using active Ethernet links.',
      });
      break;
    }

    case 'lab-02-connecting-two-pcs': {
      const pc1 = findDevice(project, 'PC-1');
      const pc2 = findDevice(project, 'PC-2');
      const connected = Boolean(
        pc1 &&
          pc2 &&
          project.connections.some(
            (c) =>
              c.status === 'active' &&
              ((c.source.deviceId === pc1.id && c.target.deviceId === pc2.id) ||
                (c.source.deviceId === pc2.id && c.target.deviceId === pc1.id)),
          ),
      );
      const ip1 = getPrimaryIp(pc1);
      const ip2 = getPrimaryIp(pc2);
      const ping = runPingCheck(project, pc1, ip2);

      criteria.push({
        id: 'pc-link',
        label: 'Direct Active Ethernet Link Between PC-1 and PC-2',
        passed: connected,
        detail: connected ? 'Direct PC-1 <-> PC-2 link is active.' : 'No active link between PC-1 and PC-2.',
        remediation: 'Wire PC-1 Eth0 to PC-2 Eth0 with an Ethernet cable.',
      });
      criteria.push({
        id: 'pc-ips',
        label: 'Valid Unique IPv4 Addresses on Both PCs',
        passed: Boolean(ip1 && ip2 && ip1 !== ip2),
        detail: `PC-1=${ip1 ?? 'unset'}, PC-2=${ip2 ?? 'unset'}`,
        remediation: 'Assign matching-subnet IPv4 addresses (e.g. 192.168.100.10/24 and .20/24).',
      });
      criteria.push({
        id: 'pc-ping',
        label: 'PC-1 -> PC-2 Direct ICMP Ping Succeeds',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Verify both NICs share the same subnet and mask.',
      });
      break;
    }

    case 'lab-03-building-basic-lan': {
      const r1 = findDevice(project, 'R1');
      const pc1 = findDevice(project, 'PC-1');
      const srv = findDevice(project, 'Server-1');
      const r1Up = Boolean(
        r1?.interfaces.find((i) => i.name.includes('GigabitEthernet0/0'))?.operationalState === 'up',
      );
      const srvLinked = Boolean(
        srv &&
          project.connections.some(
            (c) =>
              c.status === 'active' &&
              (c.source.deviceId === srv.id || c.target.deviceId === srv.id),
          ),
      );
      const ping = runPingCheck(project, pc1, getPrimaryIp(srv));
      criteria.push({
        id: 'r1-up',
        label: 'R1 GigabitEthernet0/0 UP',
        passed: r1Up,
        detail: r1Up ? 'R1 Gi0/0 operationalState is up.' : 'R1 Gi0/0 is still shutdown or down.',
        remediation: 'Enable GigabitEthernet0/0 (no shutdown) on R1.',
      });
      criteria.push({
        id: 'srv-cable',
        label: 'Server-1 Connected to Switch',
        passed: srvLinked,
        detail: srvLinked ? 'Server-1 has an active link.' : 'Server-1 has no active uplink cable.',
        remediation: 'Connect Server-1 eth0 to SW1 FastEthernet0/2.',
      });
      criteria.push({
        id: 'ping-srv',
        label: 'PC-1 -> Server-1 ICMP Ping',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Verify cables and interface admin states are UP on both PC-1 and Server-1.',
      });
      break;
    }

    case 'lab-04-configuring-switch': {
      const sw = project.devices.find((d) => d.category === 'switch');
      const pc1 = findDevice(project, 'PC-1');
      const pc3 = findDevice(project, 'PC-3');
      const renamed = Boolean(sw && sw.hostname !== 'Switch-Default' && sw.hostname.trim().length >= 3);
      const fa3Up = Boolean(
        sw?.interfaces.find((i) => i.name === 'FastEthernet0/3')?.adminState === 'up',
      );
      const ping = runPingCheck(project, pc1, getPrimaryIp(pc3));

      criteria.push({
        id: 'sw-hostname',
        label: 'Switch Hostname Customized',
        passed: renamed,
        detail: `Current switch hostname: ${sw?.hostname ?? 'none'}`,
        remediation: 'Rename switch hostname from "Switch-Default" to "SW-LAB04".',
      });
      criteria.push({
        id: 'fa3-up',
        label: 'FastEthernet0/3 Administratively UP',
        passed: fa3Up,
        detail: fa3Up ? 'FastEthernet0/3 adminState = up' : 'FastEthernet0/3 is still shutdown.',
        remediation: 'Run "no shutdown" on FastEthernet0/3.',
      });
      criteria.push({
        id: 'sw-ping',
        label: 'PC-1 -> PC-3 L2 Switching Verified',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Ensure all switchports connected to PC-1 and PC-3 are UP in the same VLAN.',
      });
      break;
    }

    case 'lab-05-static-ip': {
      const r1 = findDevice(project, 'R1');
      const pc1 = findDevice(project, 'PC-1');
      const pc2 = findDevice(project, 'PC-2');
      const r1If = r1?.interfaces.find((i) => i.name.includes('GigabitEthernet0/0'));
      const pc1If = pc1?.interfaces.find((i) => i.name === 'Eth0');
      const pc2If = pc2?.interfaces.find((i) => i.name === 'Eth0');

      const maskOk =
        r1If?.subnetMask === '255.255.255.128' &&
        pc1If?.subnetMask === '255.255.255.128' &&
        pc2If?.subnetMask === '255.255.255.128';

      const ipsUniqueAndInRange =
        Boolean(r1If?.ipAddress && isIpInSubnet(r1If.ipAddress, '192.168.50.0', '255.255.255.128')) &&
        Boolean(pc1If?.ipAddress && isIpInSubnet(pc1If.ipAddress, '192.168.50.0', '255.255.255.128')) &&
        Boolean(pc2If?.ipAddress && isIpInSubnet(pc2If.ipAddress, '192.168.50.0', '255.255.255.128')) &&
        new Set([r1If?.ipAddress, pc1If?.ipAddress, pc2If?.ipAddress]).size === 3;

      const pingGw = runPingCheck(project, pc1, r1If?.ipAddress);
      const pingPeer = runPingCheck(project, pc1, pc2If?.ipAddress);

      criteria.push({
        id: 'mask-25',
        label: '/25 Subnet Mask Applied (255.255.255.128)',
        passed: maskOk,
        detail: `Masks: R1=${r1If?.subnetMask ?? 'unset'}, PC-1=${pc1If?.subnetMask ?? 'unset'}, PC-2=${pc2If?.subnetMask ?? 'unset'}`,
        remediation: 'Assign subnet mask 255.255.255.128 (/25) to R1 Gi0/0, PC-1 Eth0, and PC-2 Eth0.',
      });
      criteria.push({
        id: 'unique-ips',
        label: 'Unique IPs in 192.168.50.0/25',
        passed: ipsUniqueAndInRange,
        detail: `IPs: R1=${r1If?.ipAddress ?? 'unset'}, PC-1=${pc1If?.ipAddress ?? 'unset'}, PC-2=${pc2If?.ipAddress ?? 'unset'}`,
        remediation: 'Assign unique usable host IPs inside 192.168.50.1–192.168.50.126.',
      });
      criteria.push({
        id: 'subnet-ping',
        label: 'PC-1 <-> Gateway & PC-2 ICMP Reachability',
        passed: pingGw.ok && pingPeer.ok,
        detail: pingPeer.ok ? 'ICMP replies succeeded to both Gateway and PC-2.' : `${pingGw.detail} | ${pingPeer.detail}`,
        remediation: 'Set PC-1 and PC-2 defaultGateway to R1’s IP (192.168.50.1).',
      });
      break;
    }

    case 'lab-06-dhcp-config': {
      const srv = findDevice(project, 'DHCP-Server');
      const pc1 = findDevice(project, 'PC-1');
      const dhcpCfg = srv?.services?.dhcp;
      const pool = dhcpCfg?.pools[0];
      const poolOk = Boolean(
        dhcpCfg?.enabled &&
          pool &&
          isIpInSubnet(pool.network, '192.168.30.0', '255.255.255.0') &&
          pool.subnetMask === '255.255.255.0',
      );
      const dora = pc1
        ? runDhcpDiscoverySimulation(project, { clientDeviceId: pc1.id })
        : null;

      criteria.push({
        id: 'dhcp-enabled',
        label: 'DHCP Service Enabled & Pool 192.168.30.0/24 Configured',
        passed: poolOk,
        detail: poolOk ? `Pool ${pool!.network}/${pool!.subnetMask} active.` : 'DHCP service disabled or pool missing.',
        remediation: 'Enable DHCP on DHCP-Server and add scope network 192.168.30.0 mask 255.255.255.0.',
      });
      criteria.push({
        id: 'dhcp-dora',
        label: 'Deterministic DHCP DORA Lease Acquired on PC-1',
        passed: Boolean(dora && dora.status === 'completed'),
        detail: dora?.summary ?? 'DHCP handshake failed.',
        remediation: 'Verify pool gateway and DHCP server reachability over SW1.',
      });
      break;
    }

    case 'lab-07-vlan-config': {
      const sw1 = findDevice(project, 'SW1') ?? project.devices.find((d) => d.category === 'switch');
      const pc1 = findDevice(project, 'PC-1');
      const pc2 = findDevice(project, 'PC-2');
      const pc3 = findDevice(project, 'PC-3');
      const pc4 = findDevice(project, 'PC-4');
      const hasV10 = Boolean(sw1?.vlans?.some((v) => v.id === 10 && v.status === 'active'));
      const hasV20 = Boolean(sw1?.vlans?.some((v) => v.id === 20 && v.status === 'active'));
      const fa1 = sw1?.interfaces.find((i) => i.name === 'FastEthernet0/1');
      const fa2 = sw1?.interfaces.find((i) => i.name === 'FastEthernet0/2');
      const fa3 = sw1?.interfaces.find((i) => i.name === 'FastEthernet0/3');
      const fa4 = sw1?.interfaces.find((i) => i.name === 'FastEthernet0/4');
      const portsAssigned =
        fa1?.vlanId === 10 && fa2?.vlanId === 10 && fa3?.vlanId === 20 && fa4?.vlanId === 20;

      const sameVlan10 = runPingCheck(project, pc1, getPrimaryIp(pc2));
      const sameVlan20 = runPingCheck(project, pc3, getPrimaryIp(pc4));
      const crossBlocked = !runPingCheck(project, pc1, getPrimaryIp(pc3)).ok;

      criteria.push({
        id: 'vlans-db',
        label: 'VLAN 10 and VLAN 20 Active on SW1',
        passed: hasV10 && hasV20,
        detail: hasV10 && hasV20 ? 'VLAN 10 and 20 defined.' : 'Missing active VLAN 10 or VLAN 20.',
        remediation: 'Add VLAN 10 and VLAN 20 in SW1 VLAN configuration.',
      });
      criteria.push({
        id: 'vlan-ports',
        label: 'Access Ports Mapped (Fa0/1-2 -> VLAN 10, Fa0/3-4 -> VLAN 20)',
        passed: portsAssigned,
        detail: `Ports: Fa0/1=V${fa1?.vlanId ?? 1}, Fa0/2=V${fa2?.vlanId ?? 1}, Fa0/3=V${fa3?.vlanId ?? 1}, Fa0/4=V${fa4?.vlanId ?? 1}`,
        remediation: 'Assign Fa0/1 & Fa0/2 to VLAN 10, and Fa0/3 & Fa0/4 to VLAN 20.',
      });
      criteria.push({
        id: 'vlan-segregation',
        label: 'Intra-VLAN Ping Succeeds & Cross-VLAN L2 Isolated',
        passed: sameVlan10.ok && sameVlan20.ok && crossBlocked,
        detail: `V10=${sameVlan10.ok ? 'OK' : 'FAIL'}, V20=${sameVlan20.ok ? 'OK' : 'FAIL'}, Cross-isolated=${crossBlocked}`,
        remediation: 'Ensure VLAN 10 and VLAN 20 ports do not share the same access VLAN.',
      });
      break;
    }

    case 'lab-08-inter-vlan-routing': {
      const l3 = findDevice(project, 'L3-SW1');
      const pc1 = findDevice(project, 'PC-1');
      const pc2 = findDevice(project, 'PC-2');
      const v10 = l3?.interfaces.find((i) => i.name === 'Vlan10');
      const v20 = l3?.interfaces.find((i) => i.name === 'Vlan20');
      const ping = runPingCheck(project, pc1, getPrimaryIp(pc2));

      criteria.push({
        id: 'ip-routing',
        label: 'L3-SW1 ipRouting Enabled',
        passed: l3?.ipRouting === true,
        detail: `ipRouting=${String(l3?.ipRouting)}`,
        remediation: 'Enable IP Routing ("ip routing") on L3-SW1.',
      });
      criteria.push({
        id: 'svi-ips',
        label: 'SVI Interfaces Vlan10 & Vlan20 Configured',
        passed: Boolean(v10?.ipAddress && v20?.ipAddress),
        detail: `Vlan10=${v10?.ipAddress ?? 'unset'}, Vlan20=${v20?.ipAddress ?? 'unset'}`,
        remediation: 'Assign 192.168.10.1/24 to Vlan10 and 192.168.20.1/24 to Vlan20.',
      });
      criteria.push({
        id: 'intervlan-ping',
        label: 'Cross-VLAN Reachability (PC-1 -> PC-2)',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Verify PC-1/PC-2 default gateways match their Vlan10/Vlan20 SVI IPs.',
      });
      break;
    }

    case 'lab-09-static-routing': {
      const r1 = findDevice(project, 'R1');
      const r2 = findDevice(project, 'R2');
      const pc1 = findDevice(project, 'PC-1');
      const pc2 = findDevice(project, 'PC-2');
      const r1Route = Boolean(
        r1?.staticRoutes?.some((r) => r.destination === '10.10.2.0' || r.destination === '0.0.0.0'),
      );
      const r2Route = Boolean(
        r2?.staticRoutes?.some((r) => r.destination === '10.10.1.0' || r.destination === '0.0.0.0'),
      );
      const ping = runPingCheck(project, pc1, getPrimaryIp(pc2));

      criteria.push({
        id: 'r1-static',
        label: 'R1 Static Route Toward 10.10.2.0/24',
        passed: r1Route,
        detail: r1Route ? 'Route configured on R1.' : 'R1 lacks route to 10.10.2.0/24.',
        remediation: 'Add static route 10.10.2.0 / 255.255.255.0 -> 172.16.0.2 on R1.',
      });
      criteria.push({
        id: 'r2-static',
        label: 'R2 Return Static Route Toward 10.10.1.0/24',
        passed: r2Route,
        detail: r2Route ? 'Return route configured on R2.' : 'R2 lacks return route to 10.10.1.0/24.',
        remediation: 'Add static route 10.10.1.0 / 255.255.255.0 -> 172.16.0.1 on R2.',
      });
      criteria.push({
        id: 'static-ping',
        label: 'PC-1 -> PC-2 Routed Connectivity',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Confirm transit interface next-hops 172.16.0.1 <-> 172.16.0.2.',
      });
      break;
    }

    case 'lab-10-default-routing': {
      const br = findDevice(project, 'Branch-R1');
      const pc = findDevice(project, 'Branch-PC');
      const srv = findDevice(project, 'HQ-Server');
      const hasDefault = Boolean(
        br?.staticRoutes?.some((r) => r.destination === '0.0.0.0' && r.subnetMask === '0.0.0.0') ||
          br?.defaultGateway === '172.30.0.1',
      );
      const ping = runPingCheck(project, pc, getPrimaryIp(srv));

      criteria.push({
        id: 'default-route',
        label: 'Branch-R1 Default Route (0.0.0.0/0 -> 172.30.0.1)',
        passed: hasDefault,
        detail: hasDefault ? 'Default route active on Branch-R1.' : 'Missing 0.0.0.0/0 on Branch-R1.',
        remediation: 'Add 0.0.0.0 / 0.0.0.0 next-hop 172.30.0.1 on Branch-R1.',
      });
      criteria.push({
        id: 'branch-ping',
        label: 'Branch-PC -> HQ-Server Ping',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Verify Branch-R1 static default route and link states.',
      });
      break;
    }

    case 'lab-11-multi-router': {
      const r1 = findDevice(project, 'R1');
      const r2 = findDevice(project, 'R2');
      const r3 = findDevice(project, 'R3');
      const pc1 = findDevice(project, 'PC-1');
      const pc3 = findDevice(project, 'PC-3');
      const r1Ok = Boolean(r1?.staticRoutes?.some((r) => r.destination === '192.168.3.0' || r.destination === '0.0.0.0'));
      const r2Ok = Boolean(
        r2?.staticRoutes?.some((r) => r.destination === '192.168.1.0') &&
          r2?.staticRoutes?.some((r) => r.destination === '192.168.3.0'),
      );
      const r3Ok = Boolean(r3?.staticRoutes?.some((r) => r.destination === '192.168.1.0' || r.destination === '0.0.0.0'));
      const ping = runPingCheck(project, pc1, getPrimaryIp(pc3));

      criteria.push({
        id: 'mr-routes',
        label: 'R1, R2, and R3 Multi-Hop Routes Configured',
        passed: r1Ok && r2Ok && r3Ok,
        detail: `Routes present: R1=${r1Ok}, R2=${r2Ok}, R3=${r3Ok}`,
        remediation: 'Configure static routes on R1 (to .3.0), R2 (to .1.0 and .3.0), and R3 (to .1.0).',
      });
      criteria.push({
        id: 'mr-ping',
        label: 'PC-1 -> PC-3 3-Router Transit Ping',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Verify every hop has symmetric forward and return next-hop entries.',
      });
      break;
    }

    case 'lab-12-ospf-routing': {
      const r1 = findDevice(project, 'R1');
      const r2 = findDevice(project, 'R2');
      const r3 = findDevice(project, 'R3');
      const pc1 = findDevice(project, 'PC-1');
      const pc3 = findDevice(project, 'PC-3');
      const r1HasRoute = Boolean(
        r1?.staticRoutes?.some((r) => r.destination === '10.3.0.0' || r.destination === '0.0.0.0'),
      );
      const r2HasRoutes = Boolean(
        r2?.staticRoutes?.some((r) => r.destination === '10.1.0.0') &&
          r2?.staticRoutes?.some((r) => r.destination === '10.3.0.0'),
      );
      const r3HasRoute = Boolean(
        r3?.staticRoutes?.some((r) => r.destination === '10.1.0.0' || r.destination === '0.0.0.0'),
      );
      const routesConfigured = r1HasRoute && r2HasRoutes && r3HasRoute;
      const ping = runPingCheck(project, pc1, getPrimaryIp(pc3));

      criteria.push({
        id: 'ospf-area-routes',
        label: 'Symmetric Area 0 Forwarding Routes on R1, R2, and R3',
        passed: routesConfigured,
        detail: `Routes: R1=${r1HasRoute}, R2=${r2HasRoutes}, R3=${r3HasRoute}`,
        remediation:
          'Install routes via CLI/Routing: R1 -> 10.3.0.0/24 via 172.16.12.2; R2 -> 10.1.0.0/24 via 172.16.12.1 and 10.3.0.0/24 via 172.16.23.2; R3 -> 10.1.0.0/24 via 172.16.23.1.',
      });
      criteria.push({
        id: 'ospf-reach',
        label: 'End-to-End Multi-Hop Path (PC-1 -> PC-3)',
        passed: ping.ok,
        detail: ping.detail,
        remediation:
          'Verify all Area 0 /30 transit interfaces are UP and PC-1 pings 10.3.0.10.',
      });
      break;
    }

    case 'lab-13-dhcp-dns': {
      const srv = findDevice(project, 'Office-Server');
      const pc1 = findDevice(project, 'PC-1');
      const dora = pc1
        ? runDhcpDiscoverySimulation(project, { clientDeviceId: pc1.id })
        : null;
      const dnsOk = Boolean(
        srv?.services?.dns.enabled &&
          srv.services.dns.records.some(
            (r) => r.hostname.toLowerCase() === 'intranet.office.local' && r.value === '192.168.5.10',
          ),
      );

      criteria.push({
        id: 'so-dhcp',
        label: 'DHCP Pool Active & PC-1 Lease Acquired',
        passed: Boolean(srv?.services?.dhcp.enabled && (srv.services.dhcp.pools?.length ?? 0) > 0 && dora?.status === 'completed'),
        detail: dora?.summary ?? 'DHCP lease failed.',
        remediation: 'Enable DHCP scope 192.168.5.0/24 with GW 192.168.5.1 on Office-Server.',
      });
      criteria.push({
        id: 'so-dns',
        label: 'DNS A Record intranet.office.local -> 192.168.5.10',
        passed: dnsOk,
        detail: dnsOk ? 'Intranet DNS record present.' : 'DNS service/record incomplete.',
        remediation: 'Enable DNS on Office-Server and register intranet.office.local -> 192.168.5.10.',
      });
      break;
    }

    case 'lab-14-nat-pat': {
      const edge = findDevice(project, 'Edge-RTR');
      const pc1 = findDevice(project, 'PC-1');
      const pub = findDevice(project, 'ISP-Server');
      const ping = runPingCheck(project, pc1, getPrimaryIp(pub));

      criteria.push({
        id: 'nat-on',
        label: 'NAT/PAT Overload Enabled on Edge-RTR',
        passed: edge?.natConfig?.enabled === true,
        detail: `natConfig.enabled=${String(edge?.natConfig?.enabled ?? false)}`,
        remediation: 'Enable NAT/PAT Overload (natConfig.enabled = true) in Edge-RTR Configuration.',
      });
      criteria.push({
        id: 'nat-ping',
        label: 'Private Client Reaches Public ISP-Server (198.51.100.10)',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Ensure Edge-RTR has NAT enabled and default route 0.0.0.0/0 -> 203.0.113.1.',
      });
      break;
    }

    case 'lab-15-acl': {
      const r1 = findDevice(project, 'R1');
      const guest = findDevice(project, 'Guest-PC');
      const fin = findDevice(project, 'Finance-Server');
      const finIp = getPrimaryIp(fin);
      const icmpBlocked = !runPingCheck(project, guest, finIp).ok;
      const httpTest =
        guest && finIp
          ? runTransportSimulation(project, {
              sourceDeviceId: guest.id,
              target: finIp,
              protocol: 'TCP',
              operation: 'http',
              destinationPort: 80,
            })
          : null;

      criteria.push({
        id: 'acl-present',
        label: 'ACL Rules Defined on R1',
        passed: (r1?.aclRules?.length ?? 0) >= 1,
        detail: `${r1?.aclRules?.length ?? 0} ACL rule(s) configured.`,
        remediation: 'Add ACL rules permitting TCP:80 and denying ICMP on R1.',
      });
      criteria.push({
        id: 'acl-enforce',
        label: 'ICMP Denied & HTTP TCP/80 Permitted',
        passed: icmpBlocked && httpTest?.status === 'completed',
        detail: `ICMP blocked=${icmpBlocked}, HTTP TCP/80=${httpTest?.status ?? 'untested'}`,
        remediation: 'Ensure HTTP permit rule precedes ICMP deny rule toward 10.50.0.10.',
      });
      break;
    }

    case 'lab-16-wireless-config': {
      const r1 = findDevice(project, 'R1');
      const ap = findDevice(project, 'AP-Office');
      const laptop = findDevice(project, 'Laptop-1');
      const phone = findDevice(project, 'Phone-1');
      const wirelessLinks = project.connections.filter(
        (c) =>
          c.status === 'active' &&
          c.cableType === 'wireless' &&
          ap &&
          (c.source.deviceId === ap.id || c.target.deviceId === ap.id),
      );
      const ping = runPingCheck(project, laptop, getPrimaryIp(r1));
      const phoneIpOk = Boolean(
        getPrimaryIp(phone) && isIpInSubnet(getPrimaryIp(phone)!, '192.168.60.0', '255.255.255.0'),
      );

      criteria.push({
        id: 'wlan-assoc',
        label: 'Laptop-1 and Phone-1 Linked Wirelessly to AP-Office',
        passed: wirelessLinks.length >= 2,
        detail: `${wirelessLinks.length} wireless client link(s) to AP-Office.`,
        remediation: 'Connect AP-Office Dot11Radio ports to Laptop-1 and Phone-1 using wireless links.',
      });
      criteria.push({
        id: 'wlan-ip-ping',
        label: '192.168.60.0/24 Addressing & Gateway Reachability',
        passed: ping.ok && phoneIpOk,
        detail: `${ping.detail} | Phone IP=${getPrimaryIp(phone) ?? 'unset'}`,
        remediation: 'Assign 192.168.60.x/24 IPs + gateway 192.168.60.1 to Laptop-1 and Phone-1.',
      });
      break;
    }

    case 'lab-17-network-security': {
      const fw = findDevice(project, 'FW-1');
      const ext = findDevice(project, 'External-Host');
      const db = findDevice(project, 'Inside-DB');
      const dmz = findDevice(project, 'DMZ-Web');
      const insideBlocked = !runPingCheck(project, ext, getPrimaryIp(db)).ok;
      const dmzHttp =
        ext && getPrimaryIp(dmz)
          ? runTransportSimulation(project, {
              sourceDeviceId: ext.id,
              target: getPrimaryIp(dmz)!,
              protocol: 'TCP',
              operation: 'http',
              destinationPort: 80,
            })
          : null;

      criteria.push({
        id: 'fw-rules',
        label: 'FW-1 Security Policy Configured',
        passed: (fw?.aclRules?.length ?? 0) >= 1,
        detail: `${fw?.aclRules?.length ?? 0} firewall rule(s) active.`,
        remediation: 'Add deny rule blocking 203.0.113.0/24 -> 10.10.0.0/24 on FW-1.',
      });
      criteria.push({
        id: 'fw-zones',
        label: 'Inside LAN Blocked from External & DMZ HTTP:80 Reachable',
        passed: insideBlocked && dmzHttp?.status === 'completed',
        detail: `Inside blocked=${insideBlocked}, DMZ HTTP=${dmzHttp?.status ?? 'failed'}`,
        remediation: 'Permit TCP:80 to 172.16.50.10 while denying external traffic to 10.10.0.0/24.',
      });
      break;
    }

    case 'lab-18-server-config': {
      const dns = findDevice(project, 'DNS-Server');
      const pc1 = findDevice(project, 'PC-1');
      const dnsCfg = dns?.services?.dns;
      const recordOk = Boolean(
        dnsCfg?.enabled &&
          dnsCfg.records.some(
            (r) => r.hostname.toLowerCase() === 'portal.netverse.local' && r.value === '10.20.0.80',
          ),
      );
      const dnsSim = pc1
        ? runDnsLookupSimulation(project, {
            clientDeviceId: pc1.id,
            hostname: 'portal.netverse.local',
            recordType: 'A',
          })
        : null;
      const httpSim = pc1
        ? runTransportSimulation(project, {
            sourceDeviceId: pc1.id,
            target: '10.20.0.80',
            protocol: 'TCP',
            operation: 'http',
            destinationPort: 80,
          })
        : null;

      criteria.push({
        id: 'dns-rec',
        label: 'DNS A Record (portal.netverse.local -> 10.20.0.80)',
        passed: recordOk,
        detail: recordOk ? 'Authoritative A record present.' : 'Missing DNS service or A record.',
        remediation: 'Enable DNS on DNS-Server and add portal.netverse.local -> 10.20.0.80.',
      });
      criteria.push({
        id: 'dns-query',
        label: 'PC-1 Resolves portal.netverse.local & Connects HTTP:80',
        passed: Boolean(dnsSim?.status === 'completed' && httpSim?.status === 'completed'),
        detail: `${dnsSim?.summary ?? 'No DNS query'} | ${httpSim?.summary ?? 'No HTTP test'}`,
        remediation: 'Set PC-1 DNS server to 10.20.0.53 and ensure Web-Server HTTP port 80 is enabled.',
      });
      break;
    }

    case 'lab-19-network-troubleshooting': {
      const r1 = findDevice(project, 'R1');
      const pc1 = findDevice(project, 'PC-1');
      const srv = findDevice(project, 'Web-Srv');
      const gi1 = r1?.interfaces.find((i) => i.name === 'GigabitEthernet0/1');
      const ping = runPingCheck(project, pc1, getPrimaryIp(srv));

      criteria.push({
        id: 'r1-gi1',
        label: 'R1 GigabitEthernet0/1 Operational UP',
        passed: gi1?.operationalState === 'up',
        detail: `Gi0/1 admin=${gi1?.adminState ?? '?'}, oper=${gi1?.operationalState ?? '?'}`,
        remediation: 'Bring R1 GigabitEthernet0/1 administratively UP ("no shutdown").',
      });
      criteria.push({
        id: 'srv-gw',
        label: 'Web-Srv Default Gateway Corrected (192.168.2.1)',
        passed: srv?.defaultGateway === '192.168.2.1',
        detail: `Web-Srv gateway=${srv?.defaultGateway ?? 'unset'}`,
        remediation: 'Change Web-Srv defaultGateway from 192.168.2.254 to 192.168.2.1.',
      });
      criteria.push({
        id: 'icmp-ok',
        label: 'Bidirectional ICMP Ping Succeeds',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Verify both forward and return L3 paths are operational.',
      });
      break;
    }

    case 'lab-20-enterprise-design': {
      const core = findDevice(project, 'Core-L3-SW');
      const f2 = findDevice(project, 'Floor2-SW');
      const pc1 = findDevice(project, 'Floor1-PC');
      const pc2 = findDevice(project, 'Floor2-PC');
      const coreGi2 = core?.interfaces.find((i) => i.name === 'GigabitEthernet1/0/2');
      const f2Fa24 = f2?.interfaces.find((i) => i.name === 'FastEthernet0/24');
      const trunksOk = Boolean(
        coreGi2?.switchportMode === 'trunk' &&
          f2Fa24?.switchportMode === 'trunk' &&
          (!coreGi2.trunkAllowedVlans?.length || coreGi2.trunkAllowedVlans.includes(20)) &&
          (!f2Fa24.trunkAllowedVlans?.length || f2Fa24.trunkAllowedVlans.includes(20)),
      );
      const ping = runPingCheck(project, pc1, getPrimaryIp(pc2));

      criteria.push({
        id: 'core-routing',
        label: 'Core-L3-SW ipRouting Enabled',
        passed: core?.ipRouting === true,
        detail: `Core-L3-SW ipRouting=${String(core?.ipRouting)}`,
        remediation: 'Turn on IP Routing on Core-L3-SW.',
      });
      criteria.push({
        id: 'floor2-trunk',
        label: 'Floor2 <-> Core Trunk Permits VLAN 20',
        passed: trunksOk,
        detail: `Core Gi1/0/2 allowed=${coreGi2?.trunkAllowedVlans?.join(',')}, Floor2 Fa0/24 allowed=${f2Fa24?.trunkAllowedVlans?.join(',')}`,
        remediation: 'Add VLAN 20 to trunk allowed list on both Core-L3-SW Gi1/0/2 and Floor2-SW Fa0/24.',
      });
      criteria.push({
        id: 'enterprise-ping',
        label: 'Floor1-PC -> Floor2-PC Inter-VLAN Reachability',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Verify SVI IPs and trunk pruning across all floors.',
      });
      break;
    }

    case 'lab-21-isp-architecture': {
      const core = findDevice(project, 'ISP-Core');
      const cpe = findDevice(project, 'Subscriber-CPE');
      const inet = findDevice(project, 'Internet-Srv');
      const hasReturn = Boolean(
        core?.staticRoutes?.some((r) => r.destination === '100.64.20.0' || r.destination === '100.64.0.0'),
      );
      const ping = runPingCheck(project, cpe, getPrimaryIp(inet));

      criteria.push({
        id: 'isp-return',
        label: 'ISP-Core Return Route to 100.64.20.0/24',
        passed: hasReturn,
        detail: hasReturn ? 'Return static route present on ISP-Core.' : 'Missing subscriber return route on ISP-Core.',
        remediation: 'Add static route 100.64.20.0 / 255.255.255.0 -> 10.254.0.2 on ISP-Core.',
      });
      criteria.push({
        id: 'isp-ping',
        label: 'Subscriber-CPE -> Internet-Srv End-to-End Ping',
        passed: ping.ok,
        detail: ping.detail,
        remediation: 'Verify ISP-Core return route and active fiber/ethernet transit links.',
      });
      break;
    }

    case 'lab-22-ftth-design': {
      const olt = findDevice(project, 'CO-OLT-01') ?? project.devices.find((d) => d.modelId === 'gpon-olt');
      const homeRtr = findDevice(project, 'Home-Router-01');
      const pc = findDevice(project, 'Customer-PC-1');
      const state = olt ? getOrInitOltConfigState(olt) : null;
      const activeOnu = state?.onus.find((o) => o.authorized && o.state === 'registered');
      const hasDefaultRoute = Boolean(
        homeRtr?.staticRoutes?.some((r) => r.destination === '0.0.0.0') ||
          homeRtr?.defaultGateway === '100.64.10.1',
      );
      const verify = olt && activeOnu ? verifyGponOnuService(project, olt, activeOnu) : null;
      const ping = runPingCheck(project, pc, '198.51.100.1');

      criteria.push({
        id: 'ftth-onu',
        label: 'Cust-ONU-01 Authorized & Registered on CO-OLT-01',
        passed: Boolean(activeOnu),
        detail: activeOnu
          ? `Registered SN ${activeOnu.serialNumber} S-VLAN ${activeOnu.vlanMapping.serviceVlan}`
          : 'Cust-ONU-01 not authorized/registered.',
        remediation: 'Provision and authorize Cust-ONU-01 in GPON Studio.',
      });
      criteria.push({
        id: 'ftth-route',
        label: 'Home-Router-01 Default Route -> 100.64.10.1',
        passed: hasDefaultRoute,
        detail: hasDefaultRoute ? 'Default route configured.' : 'Home-Router-01 missing 0.0.0.0/0 -> 100.64.10.1.',
        remediation: 'Add static default route 0.0.0.0 / 0.0.0.0 -> 100.64.10.1 on Home-Router-01.',
      });
      criteria.push({
        id: 'ftth-e2e',
        label: 'End-to-End Customer-PC-1 -> ISP-Core-RTR Ping',
        passed: Boolean(ping.ok && (!verify || verify.passed)),
        detail: verify && !verify.passed ? `${ping.detail} | ${verify.summary}` : ping.detail,
        remediation: 'Ensure ONU is authorized/registered on VLAN 100 and optical/Ethernet links are UP.',
      });
      break;
    }

    case 'lab-23-olt-config': {
      const olt = findDevice(project, 'CO-OLT-01') ?? project.devices.find((d) => d.modelId === 'gpon-olt');
      const ponPort = olt?.interfaces.find((i) => i.name.startsWith('PON') || i.medium === 'pon');
      const state = olt ? getOrInitOltConfigState(olt) : null;
      const profilesOk = Boolean(
        state &&
          state.lineProfiles.length > 0 &&
          state.serviceProfiles.length > 0 &&
          state.bandwidthProfiles.length > 0,
      );
      const discovered = Boolean(state && state.onus.length > 0);

      criteria.push({
        id: 'olt-pon-up',
        label: 'OLT PON0/1 Port Operational UP',
        passed: ponPort?.operationalState === 'up',
        detail: `PON0/1 admin=${ponPort?.adminState ?? '?'}, oper=${ponPort?.operationalState ?? '?'}`,
        remediation: 'Set PON0/1 Admin State = UP in GPON Studio -> OLT Management.',
      });
      criteria.push({
        id: 'olt-profiles',
        label: 'Line, Bandwidth & Service Profiles Ready',
        passed: profilesOk,
        detail: profilesOk ? 'OLT profiles initialized.' : 'Profiles incomplete on OLT.',
        remediation: 'Open GPON Studio -> OLT Management to initialize OLT profiles.',
      });
      criteria.push({
        id: 'olt-discover',
        label: 'ONU Discovered on CO-OLT-01',
        passed: discovered,
        detail: discovered ? `${state!.onus.length} ONU(s) discovered.` : 'No ONUs discovered on OLT yet.',
        remediation: 'Click "Discover ONUs" on CO-OLT-01 inside GPON Studio.',
      });
      break;
    }

    case 'lab-24-onu-registration': {
      const olt = findDevice(project, 'CO-OLT-01') ?? project.devices.find((d) => d.modelId === 'gpon-olt');
      const state = olt ? getOrInitOltConfigState(olt) : null;
      const onuRec = state?.onus[0];
      const authorized = Boolean(onuRec?.authorized);
      const provisioned = Boolean(
        onuRec &&
          onuRec.lineProfileId &&
          onuRec.bandwidthProfileId &&
          onuRec.serviceProfileId &&
          onuRec.vlanMapping.serviceVlan > 0 &&
          onuRec.state === 'registered',
      );

      criteria.push({
        id: 'onu-auth',
        label: 'ONU Serial Number Authorized on CO-OLT-01',
        passed: authorized,
        detail: authorized
          ? `Authorized SN ${onuRec!.serialNumber}.`
          : 'ONU serial number not yet discovered/authorized.',
        remediation: 'Open GPON Studio -> ONU Provisioning, discover and click "Authorize SN".',
      });
      criteria.push({
        id: 'onu-active',
        label: 'Profiles, VLAN & Registered State Bound',
        passed: provisioned,
        detail: provisioned
          ? `Registered on S-VLAN ${onuRec!.vlanMapping.serviceVlan} (${onuRec!.bandwidthProfileId}).`
          : `State=${onuRec?.state ?? 'unregistered'}`,
        remediation: 'Bind Line/Bandwidth/Service profiles + VLAN 100 and register ONU.',
      });
      break;
    }

    case 'lab-25-gpon-optical-budget': {
      const olt = project.devices.find((d) => d.modelId === 'gpon-olt');
      const reports = analyzeProjectOpticalPaths(project.devices, project.connections).filter(
        (r) => !olt || r.oltDeviceId === olt.id,
      );
      const hasPath = reports.length > 0;
      const allPass = hasPath && reports.every((r) => r.budgetStatus === 'pass');
      const first = reports[0];

      criteria.push({
        id: 'opt-path',
        label: 'Optical Path Discovered from OLT to ONU',
        passed: hasPath,
        detail: hasPath
          ? `Path length ${first.totalDistanceKm.toFixed(1)} km · Loss ${first.totalOpticalLossDb.toFixed(2)} dB · Rx ${first.estimatedRxPowerDbm !== null ? first.estimatedRxPowerDbm.toFixed(2) : 'N/A'} dBm`
          : 'No OLT->ONU optical path found.',
        remediation: 'Inspect OLT->Splitter->ONU fiber links in GPON Studio.',
      });
      criteria.push({
        id: 'opt-pass',
        label: 'Optical Power Budget Status = PASS (Positive Safety Margin)',
        passed: allPass,
        detail: first
          ? `Status=${first.budgetStatus.toUpperCase()} · Rx=${first.estimatedRxPowerDbm !== null ? first.estimatedRxPowerDbm.toFixed(2) : 'N/A'} dBm · Margin=${first.opticalMarginDb !== null ? first.opticalMarginDb.toFixed(2) : 'N/A'} dB`
          : 'No optical calculation available.',
        remediation:
          'Reduce the 28 km Feeder fiber span (e.g. to <= 6 km) or swap to a 1:8 / 1:16 splitter or Class C+ OLT optics until status is PASS.',
      });
      break;
    }

    case 'lab-26-trunking': {
      const sw1 = findDevice(project, 'SW1');
      const sw2 = findDevice(project, 'SW2');
      const pc1 = findDevice(project, 'PC-1');
      const pc2 = findDevice(project, 'PC-2');
      const pc3 = findDevice(project, 'PC-3');
      const pc4 = findDevice(project, 'PC-4');
      const g1 = sw1?.interfaces.find((i) => i.name === 'GigabitEthernet0/1');
      const g2 = sw2?.interfaces.find((i) => i.name === 'GigabitEthernet0/1');
      const trunkOk =
        g1?.switchportMode === 'trunk' &&
        g2?.switchportMode === 'trunk' &&
        (!g1.trunkAllowedVlans?.length ||
          (g1.trunkAllowedVlans.includes(10) && g1.trunkAllowedVlans.includes(20))) &&
        (!g2.trunkAllowedVlans?.length ||
          (g2.trunkAllowedVlans.includes(10) && g2.trunkAllowedVlans.includes(20)));
      const p10 = runPingCheck(project, pc1, getPrimaryIp(pc3));
      const p20 = runPingCheck(project, pc2, getPrimaryIp(pc4));

      criteria.push({
        id: 'trunk-cfg',
        label: '802.1Q Trunks Configured Allowing VLANs 10 & 20',
        passed: trunkOk,
        detail: `SW1 Gi0/1=${g1?.switchportMode ?? '?'}, SW2 Gi0/1=${g2?.switchportMode ?? '?'}`,
        remediation: 'Set Gi0/1 on SW1 and SW2 to switchportMode=trunk permitting VLANs 10 and 20.',
      });
      criteria.push({
        id: 'trunk-v10',
        label: 'VLAN 10 Traverses Trunk (PC-1 -> PC-3)',
        passed: p10.ok,
        detail: p10.detail,
      });
      criteria.push({
        id: 'trunk-v20',
        label: 'VLAN 20 Traverses Trunk (PC-2 -> PC-4)',
        passed: p20.ok,
        detail: p20.detail,
      });
      break;
    }

    default: {
      const validDevices = project.devices.filter((d) =>
        d.interfaces.some((i) => maskToCidr(i.subnetMask ?? '') !== null || i.operationalState === 'up'),
      );
      criteria.push({
        id: 'generic-check',
        label: 'Active Topology State',
        passed: validDevices.length > 0 && project.connections.length > 0,
        detail: `${validDevices.length} operational devices, ${project.connections.length} links.`,
      });
    }
  }

  return makeReport(lab, mode, criteria);
}
