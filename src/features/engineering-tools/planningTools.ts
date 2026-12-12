import { ipv4ToInt, isValidIpv4 } from '../devices/deviceConfig';
import { calculateIpv4Subnet } from './ipCalculators';

export interface VlanPlanInput {
  vlanId: number;
  name: string;
  subnetCidr: string;
  purpose: string;
}

export interface VlanPlanValidationReport {
  ok: boolean;
  warnings: string[];
  rows: Array<{
    vlanId: number;
    name: string;
    network: string;
    gatewayHint: string;
    usableHosts: number;
    purpose: string;
    valid: boolean;
    error?: string;
  }>;
}

export interface DhcpScopePlanInput {
  subnetCidr: string;
  gatewayIp: string;
  dnsServerIp?: string;
  reservedStartCount: number;
  reservedEndCount: number;
}

export interface DhcpScopePlanResult {
  ok: boolean;
  error?: string;
  network?: string;
  mask?: string;
  gatewayIp?: string;
  poolStartIp?: string;
  poolEndIp?: string;
  leaseCapacity?: number;
  excludedRanges?: string[];
}

export interface WellKnownPortEntry {
  port: string;
  protocol: 'TCP' | 'UDP' | 'TCP/UDP' | 'IP';
  service: string;
  layer: string;
  description: string;
}

export const WELL_KNOWN_PORTS: WellKnownPortEntry[] = [
  { port: '1', protocol: 'IP', service: 'ICMP', layer: 'Network (L3)', description: 'Echo Request/Reply (ping) & control messages' },
  { port: '20 / 21', protocol: 'TCP', service: 'FTP', layer: 'Application', description: 'File Transfer Protocol (control 21, active data 20)' },
  { port: '22', protocol: 'TCP', service: 'SSH / SFTP', layer: 'Application', description: 'Encrypted remote CLI terminal and secure copy' },
  { port: '23', protocol: 'TCP', service: 'Telnet', layer: 'Application', description: 'Unencrypted legacy remote terminal access' },
  { port: '25', protocol: 'TCP', service: 'SMTP', layer: 'Application', description: 'Mail transfer between MTA servers' },
  { port: '53', protocol: 'TCP/UDP', service: 'DNS', layer: 'Application', description: 'Domain name query resolution (UDP) & zone transfers (TCP)' },
  { port: '67 / 68', protocol: 'UDP', service: 'DHCP', layer: 'Application', description: 'Dynamic IP lease allocation (67 server, 68 client)' },
  { port: '69', protocol: 'UDP', service: 'TFTP', layer: 'Application', description: 'Trivial file transfer for firmware/PXE boot' },
  { port: '80', protocol: 'TCP', service: 'HTTP', layer: 'Application', description: 'Cleartext web server traffic' },
  { port: '89', protocol: 'IP', service: 'OSPF', layer: 'Network / Routing', description: 'OSPF link-state routing Hellos and LSAs' },
  { port: '123', protocol: 'UDP', service: 'NTP', layer: 'Application', description: 'Network Time Protocol clock synchronization' },
  { port: '161 / 162', protocol: 'UDP', service: 'SNMP', layer: 'Application', description: 'Network telemetry polling (161) and traps (162)' },
  { port: '179', protocol: 'TCP', service: 'BGP', layer: 'Routing / EGP', description: 'Border Gateway Protocol AS peering' },
  { port: '443', protocol: 'TCP', service: 'HTTPS', layer: 'Application', description: 'TLS-encrypted web traffic and REST APIs' },
  { port: '514', protocol: 'UDP', service: 'Syslog', layer: 'Application', description: 'Centralized device event log forwarding' },
  { port: '1812 / 1813', protocol: 'UDP', service: 'RADIUS', layer: 'AAA', description: '802.1X / PPPoE authentication & accounting' },
  { port: '4500', protocol: 'UDP', service: 'IPsec NAT-T', layer: 'Tunnel', description: 'NAT traversal for encrypted VPN tunnels' },
];

export function validateVlanAndIpPlan(entries: VlanPlanInput[]): VlanPlanValidationReport {
  const warnings: string[] = [];
  const seenVlans = new Set<number>();
  const intervals: Array<{ start: number; end: number; label: string }> = [];

  const rows = entries.map((e) => {
    if (!Number.isInteger(e.vlanId) || e.vlanId < 1 || e.vlanId > 4094) {
      return {
        vlanId: e.vlanId,
        name: e.name,
        network: '-',
        gatewayHint: '-',
        usableHosts: 0,
        purpose: e.purpose,
        valid: false,
        error: `VLAN ID ${e.vlanId} out of 1..4094 range.`,
      };
    }
    if (seenVlans.has(e.vlanId)) {
      warnings.push(`Duplicate VLAN ID ${e.vlanId} detected.`);
    }
    seenVlans.add(e.vlanId);

    const calc = calculateIpv4Subnet(e.subnetCidr);
    if (!calc.ok) {
      return {
        vlanId: e.vlanId,
        name: e.name,
        network: '-',
        gatewayHint: '-',
        usableHosts: 0,
        purpose: e.purpose,
        valid: false,
        error: calc.error,
      };
    }
    const start = ipv4ToInt(calc.networkAddress);
    const end = ipv4ToInt(calc.broadcastAddress);
    for (const prev of intervals) {
      if (Math.max(start, prev.start) <= Math.min(end, prev.end)) {
        warnings.push(`Subnet ${calc.networkAddress}/${calc.cidr} (VLAN ${e.vlanId}) overlaps with ${prev.label}.`);
      }
    }
    intervals.push({ start, end, label: `${calc.networkAddress}/${calc.cidr} (VLAN ${e.vlanId})` });

    return {
      vlanId: e.vlanId,
      name: e.name || `VLAN${e.vlanId}`,
      network: `${calc.networkAddress}/${calc.cidr}`,
      gatewayHint: calc.firstUsableHost,
      usableHosts: calc.usableHosts,
      purpose: e.purpose,
      valid: true,
    };
  });

  return {
    ok: warnings.length === 0 && rows.every((r) => r.valid),
    warnings,
    rows,
  };
}

export function calculateDhcpScope(input: DhcpScopePlanInput): DhcpScopePlanResult {
  const sub = calculateIpv4Subnet(input.subnetCidr);
  if (!sub.ok) return { ok: false, error: sub.error };
  if (sub.usableHosts < 3) {
    return { ok: false, error: `Subnet /${sub.cidr} is too small for a DHCP pool + gateway.` };
  }
  if (!isValidIpv4(input.gatewayIp.trim())) {
    return { ok: false, error: `Invalid gateway IP "${input.gatewayIp}".` };
  }
  if (input.dnsServerIp?.trim() && !isValidIpv4(input.dnsServerIp.trim())) {
    return { ok: false, error: `Invalid DNS Server IP "${input.dnsServerIp}".` };
  }

  const netInt = ipv4ToInt(sub.networkAddress);
  const bcastInt = ipv4ToInt(sub.broadcastAddress);
  const gwInt = ipv4ToInt(input.gatewayIp.trim());
  if (gwInt <= netInt || gwInt >= bcastInt) {
    return { ok: false, error: 'Gateway IP must be a usable host address inside the subnet.' };
  }

  const rStart = Math.max(0, Math.floor(input.reservedStartCount));
  const rEnd = Math.max(0, Math.floor(input.reservedEndCount));
  const firstInt = netInt + 1 + rStart;
  const lastInt = bcastInt - 1 - rEnd;

  if (lastInt < firstInt) {
    return {
      ok: false,
      error: 'Reserved head/tail exclusions leave zero usable addresses for DHCP leases.',
    };
  }

  // Ensure gateway isn't left unexcluded if it lies inside [firstInt..lastInt]
  const poolStartInt = gwInt === firstInt ? firstInt + 1 : firstInt;
  const poolEndInt = gwInt === lastInt ? lastInt - 1 : lastInt;
  if (poolEndInt < poolStartInt) {
    return { ok: false, error: 'Pool range collapses after excluding gateway.' };
  }

  const gwInside = gwInt > poolStartInt && gwInt < poolEndInt;
  const count = poolEndInt - poolStartInt + 1 - (gwInside ? 1 : 0);

  const intToIp = (n: number) =>
    [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');

  const excluded: string[] = [`Gateway: ${input.gatewayIp.trim()}`];
  if (rStart > 0) excluded.push(`Head reserved: ${rStart} IP(s) from ${sub.firstUsableHost}`);
  if (rEnd > 0) excluded.push(`Tail reserved: ${rEnd} IP(s) ending at ${sub.lastUsableHost}`);

  return {
    ok: true,
    network: `${sub.networkAddress}/${sub.cidr}`,
    mask: sub.subnetMask,
    gatewayIp: input.gatewayIp.trim(),
    poolStartIp: intToIp(poolStartInt),
    poolEndIp: intToIp(poolEndInt),
    leaseCapacity: count,
    excludedRanges: excluded,
  };
}
