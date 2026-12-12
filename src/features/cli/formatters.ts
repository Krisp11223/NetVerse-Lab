import type { CliMode } from '../../store/cliStore';
import type {
  Device,
  DeviceInterface,
  DeviceModel,
  SimulationNetworkStateSnapshot,
} from '../../types';
import {
  computeEffectiveRoutingTable,
  normalizeDeviceRoutes,
  normalizeDeviceServices,
  normalizeDeviceVlans,
} from '../devices/deviceConfig';
import { getSpecsForMode } from './commandSpecs';
import { getModeLabel } from './types';

function padRight(value: string, width: number): string {
  if (value.length >= width) return `${value} `;
  return `${value}${' '.repeat(width - value.length)}`;
}

export function formatHelpForMode(mode: CliMode, filterPrefix?: string): string[] {
  const specs = getSpecsForMode(mode).filter((spec) => {
    if (!filterPrefix) return true;
    return spec.syntax.toLowerCase().startsWith(filterPrefix.toLowerCase());
  });

  if (specs.length === 0) {
    return [`No commands matching "${filterPrefix}" in ${getModeLabel(mode)} mode.`];
  }

  const lines: string[] = [`${getModeLabel(mode)} commands:`];
  for (const spec of specs) {
    lines.push(`  ${padRight(spec.syntax, 38)}${spec.description}`);
  }
  return lines;
}

export function formatRunningConfig(device: Device, model?: DeviceModel): string[] {
  const services = normalizeDeviceServices(device, model);
  const vlans = normalizeDeviceVlans(device);
  const routes = normalizeDeviceRoutes(device);

  const lines: string[] = [
    'Building configuration...',
    `Current configuration: ${device.interfaces.length} interfaces`,
    '!',
    `version NetVerse-OS 1.0 (${model?.modelName ?? device.modelId})`,
    `hostname ${device.hostname}`,
  ];

  if (device.domainName) {
    lines.push(`ip domain-name ${device.domainName}`);
  }
  if (device.dnsServer) {
    lines.push(`ip name-server ${device.dnsServer}`);
  }
  if (device.ipRouting === false) {
    lines.push('no ip routing');
  } else if (device.category === 'router' || device.ipRouting) {
    lines.push('ip routing');
  }

  if (vlans.some((v) => v.id !== 1)) {
    lines.push('!');
    for (const vlan of vlans) {
      if (vlan.id === 1) continue;
      lines.push(`vlan ${vlan.id}`);
      lines.push(` name ${vlan.name}`);
    }
  }

  for (const iface of device.interfaces) {
    lines.push('!');
    lines.push(`interface ${iface.name}`);
    if (iface.description) {
      lines.push(` description ${iface.description}`);
    }
    if (iface.switchportMode) {
      lines.push(` switchport mode ${iface.switchportMode}`);
    }
    if (iface.switchportMode === 'trunk' && iface.trunkAllowedVlans && iface.trunkAllowedVlans.length > 0) {
      lines.push(` switchport trunk allowed vlan ${iface.trunkAllowedVlans.join(',')}`);
    }
    if (iface.vlanId && iface.mode !== 'routed') {
      lines.push(` switchport access vlan ${iface.vlanId}`);
    }
    if (device.natConfig?.insideInterfaceIds.includes(iface.id)) {
      lines.push(' ip nat inside');
    }
    if (device.natConfig?.outsideInterfaceId === iface.id) {
      lines.push(' ip nat outside');
    }
    if (iface.dhcpEnabled) {
      lines.push(' ip address dhcp');
    } else if (iface.ipAddress && iface.subnetMask) {
      lines.push(` ip address ${iface.ipAddress} ${iface.subnetMask}`);
    } else if (iface.mode === 'routed') {
      lines.push(' no ip address');
    }
    if (iface.mtu && iface.mtu !== 1500) {
      lines.push(` mtu ${iface.mtu}`);
    }
    if (iface.adminState === 'down') {
      lines.push(' shutdown');
    } else {
      lines.push(' no shutdown');
    }
  }

  if (routes.length > 0 || device.defaultGateway) {
    lines.push('!');
    if (device.defaultGateway) {
      lines.push(`ip default-gateway ${device.defaultGateway}`);
    }
    for (const route of routes) {
      lines.push(
        `ip route ${route.destination} ${route.subnetMask} ${route.nextHop}${
          route.exitInterface ? ` ${route.exitInterface}` : ''
        }`,
      );
    }
  }

  if (
    services.dhcp.enabled ||
    services.dns.enabled ||
    services.http.enabled ||
    services.ftp.enabled
  ) {
    lines.push('!');
    if (services.dhcp.enabled) {
      lines.push('service dhcp');
      for (const pool of services.dhcp.pools) {
        lines.push(`ip dhcp pool ${pool.name}`);
        lines.push(` network ${pool.network} ${pool.subnetMask}`);
        if (pool.defaultRouter) {
          lines.push(` default-router ${pool.defaultRouter}`);
        }
        if (pool.dnsServer) {
          lines.push(` dns-server ${pool.dnsServer}`);
        }
      }
    }
    if (services.dns.enabled) {
      lines.push(`ip dns server (${services.dns.records.length} record(s))`);
    }
    if (services.http.enabled) {
      lines.push(`ip http server port ${services.http.port}`);
      if (services.http.httpsEnabled) {
        lines.push('ip http secure-server');
      }
    }
    if (services.ftp.enabled) {
      lines.push(`ip ftp server port ${services.ftp.port}`);
    }
  }

  if (device.natConfig?.enabled && device.natConfig.outsideInterfaceId) {
    const outIface = device.interfaces.find(
      (i) => i.id === device.natConfig?.outsideInterfaceId,
    );
    if (outIface) {
      lines.push('!');
      lines.push(`ip nat inside source overload ${outIface.name}`);
    }
  }

  if (device.aclRules && device.aclRules.length > 0) {
    lines.push('!');
    for (const rule of device.aclRules) {
      const portPart = rule.destinationPort !== undefined ? ` port ${rule.destinationPort}` : '';
      lines.push(
        `access-list ${rule.action} ${rule.protocol} ${rule.sourceNetwork ?? 'any'} ${rule.destinationNetwork ?? 'any'}${portPart} ${rule.direction ?? 'out'}`,
      );
    }
  }

  lines.push('!');
  lines.push('end');
  return lines;
}

export function formatStartupConfig(device: Device): string[] {
  const snap = device.startupConfig;
  if (!snap) {
    return ['% Startup configuration is not present (run "write memory" to save).'];
  }

  const lines: string[] = [
    `Using saved startup-config (${new Date(snap.savedAt).toLocaleString()})`,
    '!',
    `hostname ${snap.hostname}`,
  ];
  if (snap.domainName) {
    lines.push(`ip domain-name ${snap.domainName}`);
  }
  if (snap.dnsServer) {
    lines.push(`ip name-server ${snap.dnsServer}`);
  }
  if (snap.ipRouting) {
    lines.push('ip routing');
  }
  for (const vlan of snap.vlans) {
    if (vlan.id === 1) continue;
    lines.push(`vlan ${vlan.id} name ${vlan.name}`);
  }
  for (const iface of snap.interfaces) {
    lines.push('!');
    lines.push(`interface ${iface.name}`);
    if (iface.description) {
      lines.push(` description ${iface.description}`);
    }
    if (iface.dhcpEnabled) {
      lines.push(' ip address dhcp');
    } else if (iface.ipAddress && iface.subnetMask) {
      lines.push(` ip address ${iface.ipAddress} ${iface.subnetMask}`);
    }
    if (iface.vlanId) {
      lines.push(` switchport access vlan ${iface.vlanId}`);
    }
    lines.push(iface.adminState === 'down' ? ' shutdown' : ' no shutdown');
  }
  if (snap.defaultGateway) {
    lines.push('!');
    lines.push(`ip default-gateway ${snap.defaultGateway}`);
  }
  for (const route of snap.staticRoutes) {
    lines.push(`ip route ${route.destination} ${route.subnetMask} ${route.nextHop}`);
  }
  lines.push('!');
  lines.push('end');
  return lines;
}

export function formatShowIpInterfaceBrief(device: Device): string[] {
  const header = `${padRight('Interface', 24)}${padRight('IP-Address', 17)}${padRight('Method', 10)}${padRight('Admin', 10)}${padRight('Protocol', 12)}VLAN`;
  const divider = '-'.repeat(80);
  const rows = device.interfaces.map((iface) => {
    const ip = iface.ipAddress || 'unassigned';
    const method = iface.dhcpEnabled ? 'DHCP' : iface.ipAddress ? 'manual' : 'unset';
    const admin =
      device.powerState !== 'on'
        ? 'power-off'
        : iface.adminState === 'down'
          ? 'admin-dn'
          : 'up';
    const proto = iface.operationalState;
    const vlan = iface.vlanId ? `${iface.vlanId}` : '-';
    return `${padRight(iface.name, 24)}${padRight(ip, 17)}${padRight(method, 10)}${padRight(admin, 10)}${padRight(proto, 12)}${vlan}`;
  });
  return [header, divider, ...rows];
}

export function formatShowInterfaces(
  device: Device,
  specificInterface?: DeviceInterface,
  allDevices: Device[] = [],
  simulationNetworkState?: SimulationNetworkStateSnapshot,
): string[] {
  const list = specificInterface ? [specificInterface] : device.interfaces;
  if (list.length === 0) {
    return ['No interfaces present on this device.'];
  }

  const deviceMap = new Map(allDevices.map((d) => [d.id, d]));
  const lines: string[] = [];

  for (const iface of list) {
    const adminLabel =
      device.powerState !== 'on'
        ? 'power-off'
        : iface.adminState === 'down'
          ? 'administratively down'
          : 'up';
    const lineProto = iface.operationalState;
    lines.push(`${iface.name} is ${adminLabel}, line protocol is ${lineProto}`);
    lines.push(
      `  Hardware is ${iface.interfaceType} (${iface.medium}), address is ${iface.macAddress ?? '00:00:00:00:00:00'}`,
    );
    if (iface.description) {
      lines.push(`  Description: ${iface.description}`);
    }
    if (iface.ipAddress && iface.subnetMask) {
      lines.push(`  Internet address is ${iface.ipAddress}/${iface.subnetMask}`);
    } else if (iface.dhcpEnabled) {
      lines.push('  Internet address will be negotiated via DHCP');
    } else {
      lines.push('  Internet address is not assigned');
    }
    lines.push(
      `  MTU ${iface.mtu ?? 1500} bytes, BW ${iface.speedMbps * 1000} Kbit/sec, Duplex ${iface.duplex ?? 'auto'}`,
    );
    if (iface.connectedDeviceId) {
      const peerDev = deviceMap.get(iface.connectedDeviceId);
      const peerIface = peerDev?.interfaces.find(
        (p) => p.id === iface.connectedInterfaceId,
      );
      lines.push(
        `  Connected peer: ${peerDev?.hostname ?? iface.connectedDeviceId} (${peerIface?.name ?? 'port'})`,
      );
    } else {
      lines.push('  Connected peer: none');
    }

    const stats = simulationNetworkState?.interfaceStatsByKey[`${device.id}:${iface.id}`];
    const rxPkts = stats?.rxPackets ?? 0;
    const rxBytes = stats?.rxBytes ?? 0;
    const txPkts = stats?.txPackets ?? 0;
    const txBytes = stats?.txBytes ?? 0;
    const drops = stats?.droppedPackets ?? 0;
    const bcasts = stats?.broadcastPackets ?? 0;
    lines.push(
      `  ${rxPkts} packets input, ${rxBytes} bytes, ${bcasts} broadcasts`,
    );
    lines.push(
      `  ${txPkts} packets output, ${txBytes} bytes, ${drops} total drops`,
    );
  }

  return lines;
}

export function formatShowIpRoute(device: Device): string[] {
  const rows = computeEffectiveRoutingTable(device);
  const lines: string[] = [
    'Codes: C - connected, L - local, S - static, S* - candidate default',
    '',
  ];

  if (device.defaultGateway) {
    lines.push(`Gateway of last resort is ${device.defaultGateway} to network 0.0.0.0`);
  } else {
    const defaultStatic = (device.staticRoutes ?? []).find(
      (r) => r.destination === '0.0.0.0' && r.subnetMask === '0.0.0.0',
    );
    lines.push(
      defaultStatic
        ? `Gateway of last resort is ${defaultStatic.nextHop} to network 0.0.0.0`
        : 'Gateway of last resort is not set',
    );
  }
  lines.push('');

  if (rows.length === 0) {
    lines.push('Routing table is empty. Assign interface IP addresses or add static routes.');
    return lines;
  }

  for (const row of rows) {
    const statusNote = row.active ? '' : ' [link down]';
    if (row.nextHop === 'directly connected') {
      lines.push(
        `${padRight(row.code, 4)} ${padRight(`${row.prefix}/${row.cidr}`, 22)} is directly connected, ${row.interfaceName}${statusNote}`,
      );
    } else {
      lines.push(
        `${padRight(row.code, 4)} ${padRight(`${row.prefix}/${row.cidr}`, 22)} ${row.metric} via ${row.nextHop} (${row.interfaceName})${statusNote}`,
      );
    }
  }

  return lines;
}

export function formatShowVlanBrief(device: Device): string[] {
  const vlans = normalizeDeviceVlans(device);
  const lines: string[] = [
    `${padRight('VLAN', 6)}${padRight('Name', 24)}${padRight('Status', 12)}Ports`,
    '-'.repeat(72),
  ];

  for (const vlan of vlans) {
    const memberPorts = device.interfaces
      .filter((iface) => {
        if (iface.medium === 'console' || iface.medium === 'virtual') return false;
        if (iface.switchportMode === 'trunk') return false;
        return (iface.vlanId ?? 1) === vlan.id;
      })
      .map((iface) => iface.name);
    lines.push(
      `${padRight(String(vlan.id), 6)}${padRight(vlan.name, 24)}${padRight(vlan.status, 12)}${
        memberPorts.length > 0 ? memberPorts.join(', ') : '-'
      }`,
    );
  }

  return lines;
}

export function formatShowMacAddressTable(
  device: Device,
  _allDevices: Device[] = [],
  simulationNetworkState?: SimulationNetworkStateSnapshot,
): string[] {
  const learned = simulationNetworkState?.macTablesByDeviceId[device.id] ?? [];

  const lines: string[] = [
    '          Mac Address Table',
    '-------------------------------------------',
    `${padRight('Vlan', 8)}${padRight('Mac Address', 20)}${padRight('Type', 10)}Ports`,
    `${padRight('----', 8)}${padRight('-----------', 20)}${padRight('----', 10)}-----`,
  ];

  if (learned.length === 0) {
    lines.push(
      'No dynamic MAC entries learned yet (send traffic through the switch to populate).',
    );
    return lines;
  }

  for (const entry of learned) {
    lines.push(
      `${padRight(String(entry.vlanId), 8)}${padRight(entry.macAddress, 20)}${padRight(entry.type.toUpperCase(), 10)}${entry.interfaceName}`,
    );
  }
  lines.push(`Total Mac Addresses for this criterion: ${learned.length}`);
  return lines;
}

export function formatShowArp(
  device: Device,
  _allDevices: Device[] = [],
  simulationNetworkState?: SimulationNetworkStateSnapshot,
): string[] {
  const lines: string[] = [
    `${padRight('Protocol', 10)}${padRight('Address', 17)}${padRight('Age', 8)}${padRight('Hardware Addr', 20)}${padRight('State', 10)}Interface`,
  ];

  const seenIps = new Set<string>();
  let count = 0;

  // Local active interface IP entries
  for (const iface of device.interfaces) {
    if (iface.ipAddress && iface.adminState === 'up' && iface.macAddress) {
      seenIps.add(iface.ipAddress);
      count += 1;
      lines.push(
        `${padRight('Internet', 10)}${padRight(iface.ipAddress, 17)}${padRight('-', 8)}${padRight(iface.macAddress, 20)}${padRight('LOCAL', 10)}${iface.name}`,
      );
    }
  }

  // Real dynamic ARP cache entries populated by simulation
  const learned = simulationNetworkState?.arpCachesByDeviceId[device.id] ?? [];
  for (const entry of learned) {
    if (seenIps.has(entry.ipAddress)) continue;
    count += 1;
    const hwAddr = entry.state === 'failed' ? 'Incomplete' : entry.macAddress;
    lines.push(
      `${padRight('Internet', 10)}${padRight(entry.ipAddress, 17)}${padRight(`${Math.round(entry.updatedAtMs)}ms`, 8)}${padRight(hwAddr, 20)}${padRight(entry.state.toUpperCase(), 10)}${entry.interfaceName}`,
    );
  }

  if (count === 0) {
    lines.push('ARP cache is empty (assign IPs or run ping/simulation traffic to resolve ARP).');
  }
  return lines;
}

export function formatShowIpNatTranslations(
  device: Device,
  simulationNetworkState?: SimulationNetworkStateSnapshot,
): string[] {
  const entries = simulationNetworkState?.natTablesByDeviceId[device.id] ?? [];
  const header = `${padRight('Pro', 7)}${padRight('Inside global', 22)}${padRight('Inside local', 22)}Outside local/global`;
  const divider = '-'.repeat(74);

  if (entries.length === 0) {
    return [
      header,
      divider,
      '% No active NAT/PAT translations. Send inside->outside traffic through this router first.',
    ];
  }

  const rows = entries.map((e) => {
    const insideGlobal = `${e.insideGlobalIp}:${e.insideGlobalPort}`;
    const insideLocal = `${e.insideLocalIp}:${e.insideLocalPort}`;
    const outside = `${e.outsideIp}:${e.outsidePort}`;
    return `${padRight(e.protocol, 7)}${padRight(insideGlobal, 22)}${padRight(insideLocal, 22)}${outside}`;
  });
  return [header, divider, ...rows];
}

export function formatShowIpDhcpBinding(
  device: Device,
  allDevices: Device[] = [],
  simulationNetworkState?: SimulationNetworkStateSnapshot,
): string[] {
  const leases = simulationNetworkState?.dhcpLeasesByServerId[device.id] ?? [];
  const deviceMap = new Map(allDevices.map((d) => [d.id, d]));
  const header = `${padRight('IP address', 17)}${padRight('Client MAC', 20)}${padRight('Pool', 16)}${padRight('Lease', 10)}Client`;
  const divider = '-'.repeat(76);

  if (leases.length === 0) {
    return [
      header,
      divider,
      '% No active DHCP leases bound on this server yet.',
    ];
  }

  const rows = leases.map((l) => {
    const clientHost = deviceMap.get(l.clientDeviceId)?.hostname ?? l.clientDeviceId;
    return `${padRight(l.assignedIp, 17)}${padRight(l.clientMac, 20)}${padRight(l.poolName, 16)}${padRight(`${l.leaseDurationSec}s`, 10)}${clientHost}`;
  });
  return [header, divider, ...rows];
}
