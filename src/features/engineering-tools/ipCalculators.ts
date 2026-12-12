import { intToIpv4, ipv4ToInt, isValidIpv4, maskToCidr } from '../devices/deviceConfig';
import { cidrToMask } from '../simulation/ipUtils';

export interface Ipv4CalculationResult {
  ok: boolean;
  error?: string;
  ip: string;
  cidr: number;
  subnetMask: string;
  wildcardMask: string;
  networkAddress: string;
  broadcastAddress: string;
  firstUsableHost: string;
  lastUsableHost: string;
  totalAddresses: number;
  usableHosts: number;
  binaryIp: string;
  binaryMask: string;
  binaryNetwork: string;
  scopeLabel: string;
}

export interface SubnetSplitBlock {
  index: number;
  network: string;
  cidr: number;
  mask: string;
  firstHost: string;
  lastHost: string;
  broadcast: string;
  usableHosts: number;
}

export interface VlsmRequest {
  name: string;
  hostsNeeded: number;
}

export interface VlsmAllocationRow {
  name: string;
  hostsNeeded: number;
  usableCapacity: number;
  wastedHosts: number;
  network: string;
  cidr: number;
  mask: string;
  wildcardMask: string;
  firstHost: string;
  lastHost: string;
  broadcast: string;
}

export interface Ipv6CalculationResult {
  ok: boolean;
  error?: string;
  expanded: string;
  compressed: string;
  prefix: number;
  networkPrefix: string;
  firstAddress: string;
  lastAddress: string;
  addressCountLabel: string;
  scopeLabel: string;
}

function to32BitDottedBinary(val: number): string {
  return [24, 16, 8, 0]
    .map((shift) => ((val >>> shift) & 255).toString(2).padStart(8, '0'))
    .join('.');
}

export function classifyIpv4Scope(ip: string): string {
  if (!isValidIpv4(ip)) return 'Invalid';
  const octets = ip.split('.').map(Number);
  const [a, b] = octets;
  if (a === 10) return 'RFC 1918 Private (Class A)';
  if (a === 172 && b >= 16 && b <= 31) return 'RFC 1918 Private (Class B)';
  if (a === 192 && b === 168) return 'RFC 1918 Private (Class C)';
  if (a === 100 && b >= 64 && b <= 127) return 'RFC 6598 Shared CGNAT';
  if (a === 127) return 'Loopback (127.0.0.0/8)';
  if (a === 169 && b === 254) return 'APIPA Link-Local (169.254.0.0/16)';
  if (a >= 224 && a <= 239) return 'Multicast (224.0.0.0/4)';
  if (a >= 240) return 'Reserved / Experimental';
  return 'Public Routable IPv4';
}

export function parseIpv4AndMaskInput(
  ipOrCidr: string,
  optionalMask?: string,
): { ok: true; ip: string; cidr: number; mask: string } | { ok: false; error: string } {
  const trimmed = ipOrCidr.trim();
  if (!trimmed) return { ok: false, error: 'Enter an IPv4 address or CIDR block (e.g. 192.168.10.5/26).' };

  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length !== 2) {
      return { ok: false, error: 'Malformed CIDR notation. Expected format a.b.c.d/prefix.' };
    }
    const [ipPart, prefixPart] = parts;
    if (!isValidIpv4(ipPart.trim())) {
      return { ok: false, error: `Invalid IPv4 address "${ipPart.trim()}".` };
    }
    if (!/^\d+$/.test(prefixPart.trim())) {
      return { ok: false, error: `Invalid CIDR prefix "/${prefixPart.trim()}". Must be an integer 0..32.` };
    }
    const cidr = Number(prefixPart.trim());
    if (cidr < 0 || cidr > 32) {
      return { ok: false, error: `CIDR prefix /${cidr} is out of range (must be 0..32).` };
    }
    return { ok: true, ip: ipPart.trim(), cidr, mask: cidrToMask(cidr) };
  }

  if (!isValidIpv4(trimmed)) {
    return { ok: false, error: `Invalid IPv4 address "${trimmed}".` };
  }

  const maskTrimmed = (optionalMask ?? '').trim();
  if (!maskTrimmed) {
    return { ok: false, error: 'Provide either /prefix CIDR notation or a dotted subnet mask.' };
  }

  if (/^\/?\d+$/.test(maskTrimmed)) {
    const cidr = Number(maskTrimmed.replace('/', ''));
    if (cidr < 0 || cidr > 32) {
      return { ok: false, error: `CIDR prefix /${cidr} must be between 0 and 32.` };
    }
    return { ok: true, ip: trimmed, cidr, mask: cidrToMask(cidr) };
  }

  const cidr = maskToCidr(maskTrimmed);
  if (cidr === null) {
    return { ok: false, error: `Invalid contiguous subnet mask "${maskTrimmed}".` };
  }
  return { ok: true, ip: trimmed, cidr, mask: maskTrimmed };
}

export function calculateIpv4Subnet(ipOrCidr: string, optionalMask?: string): Ipv4CalculationResult {
  const parsed = parseIpv4AndMaskInput(ipOrCidr, optionalMask);
  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error,
      ip: '',
      cidr: 0,
      subnetMask: '',
      wildcardMask: '',
      networkAddress: '',
      broadcastAddress: '',
      firstUsableHost: '',
      lastUsableHost: '',
      totalAddresses: 0,
      usableHosts: 0,
      binaryIp: '',
      binaryMask: '',
      binaryNetwork: '',
      scopeLabel: 'Invalid',
    };
  }

  const ipInt = ipv4ToInt(parsed.ip);
  const maskInt = ipv4ToInt(parsed.mask);
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;
  const totalAddresses = Math.pow(2, 32 - parsed.cidr);
  const usableHosts =
    parsed.cidr === 32 ? 1 : parsed.cidr === 31 ? 2 : Math.max(0, totalAddresses - 2);

  const firstInt =
    parsed.cidr >= 31 ? networkInt : (networkInt + 1) >>> 0;
  const lastInt =
    parsed.cidr >= 31 ? broadcastInt : (broadcastInt - 1) >>> 0;

  return {
    ok: true,
    ip: parsed.ip,
    cidr: parsed.cidr,
    subnetMask: parsed.mask,
    wildcardMask: intToIpv4(wildcardInt),
    networkAddress: intToIpv4(networkInt),
    broadcastAddress: intToIpv4(broadcastInt),
    firstUsableHost: intToIpv4(firstInt),
    lastUsableHost: intToIpv4(lastInt),
    totalAddresses,
    usableHosts,
    binaryIp: to32BitDottedBinary(ipInt),
    binaryMask: to32BitDottedBinary(maskInt),
    binaryNetwork: to32BitDottedBinary(networkInt),
    scopeLabel: classifyIpv4Scope(parsed.ip),
  };
}

export function calculateWildcardMask(maskOrCidr: string): {
  ok: boolean;
  error?: string;
  subnetMask?: string;
  cidr?: number;
  wildcardMask?: string;
  binaryWildcard?: string;
} {
  const trimmed = maskOrCidr.trim();
  if (!trimmed) return { ok: false, error: 'Enter a subnet mask (255.255.255.0) or CIDR (/24).' };
  let mask = trimmed;
  let cidr: number | null = null;
  if (/^\/?\d+$/.test(trimmed)) {
    const n = Number(trimmed.replace('/', ''));
    if (n < 0 || n > 32) return { ok: false, error: 'CIDR prefix must be 0..32.' };
    cidr = n;
    mask = cidrToMask(n);
  } else {
    cidr = maskToCidr(trimmed);
    if (cidr === null) {
      return { ok: false, error: `Invalid contiguous subnet mask "${trimmed}".` };
    }
  }
  const maskInt = ipv4ToInt(mask);
  const wildcardInt = (~maskInt) >>> 0;
  return {
    ok: true,
    subnetMask: mask,
    cidr,
    wildcardMask: intToIpv4(wildcardInt),
    binaryWildcard: to32BitDottedBinary(wildcardInt),
  };
}

export function splitSubnetByPrefix(
  baseCidr: string,
  newPrefix: number,
  maxPreview = 128,
): {
  ok: boolean;
  error?: string;
  baseNetwork?: string;
  totalSubnets?: number;
  truncated?: boolean;
  blocks?: SubnetSplitBlock[];
} {
  const base = calculateIpv4Subnet(baseCidr);
  if (!base.ok) return { ok: false, error: base.error };
  if (!Number.isInteger(newPrefix) || newPrefix < base.cidr || newPrefix > 32) {
    return {
      ok: false,
      error: `New prefix /${newPrefix} must be between base /${base.cidr} and /32.`,
    };
  }
  const totalSubnets = Math.pow(2, newPrefix - base.cidr);
  const blockSize = Math.pow(2, 32 - newPrefix);
  const baseNetInt = ipv4ToInt(base.networkAddress);
  const newMask = cidrToMask(newPrefix);
  const count = Math.min(totalSubnets, maxPreview);
  const blocks: SubnetSplitBlock[] = [];
  for (let i = 0; i < count; i += 1) {
    const netInt = (baseNetInt + i * blockSize) >>> 0;
    const bcastInt = (netInt + blockSize - 1) >>> 0;
    const usableHosts = newPrefix === 32 ? 1 : newPrefix === 31 ? 2 : Math.max(0, blockSize - 2);
    blocks.push({
      index: i + 1,
      network: intToIpv4(netInt),
      cidr: newPrefix,
      mask: newMask,
      firstHost: intToIpv4(newPrefix >= 31 ? netInt : (netInt + 1) >>> 0),
      lastHost: intToIpv4(newPrefix >= 31 ? bcastInt : (bcastInt - 1) >>> 0),
      broadcast: intToIpv4(bcastInt),
      usableHosts,
    });
  }
  return {
    ok: true,
    baseNetwork: `${base.networkAddress}/${base.cidr}`,
    totalSubnets,
    truncated: totalSubnets > maxPreview,
    blocks,
  };
}

export function calculateVlsmAllocations(
  baseCidr: string,
  requests: VlsmRequest[],
): {
  ok: boolean;
  error?: string;
  allocations?: VlsmAllocationRow[];
  baseCapacity?: number;
  allocatedAddresses?: number;
  utilizationPercent?: number;
} {
  const base = calculateIpv4Subnet(baseCidr);
  if (!base.ok) return { ok: false, error: base.error };
  if (requests.length === 0) {
    return { ok: false, error: 'Add at least one subnet requirement.' };
  }
  for (const r of requests) {
    if (!Number.isFinite(r.hostsNeeded) || r.hostsNeeded < 1) {
      return { ok: false, error: `Requirement "${r.name || 'Unnamed'}" must request at least 1 host.` };
    }
  }

  const sorted = [...requests].sort((a, b) => b.hostsNeeded - a.hostsNeeded);
  const baseStart = ipv4ToInt(base.networkAddress);
  const baseEnd = ipv4ToInt(base.broadcastAddress);
  let cursor = baseStart;
  const allocations: VlsmAllocationRow[] = [];

  for (const req of sorted) {
    let hostBits = 2;
    while (Math.pow(2, hostBits) - 2 < req.hostsNeeded && hostBits < 32) {
      hostBits += 1;
    }
    const cidr = 32 - hostBits;
    const blockSize = Math.pow(2, hostBits);
    // Align cursor cleanly on block boundary
    const rem = cursor % blockSize;
    if (rem !== 0) {
      cursor += blockSize - rem;
    }
    if (cursor + blockSize - 1 > baseEnd) {
      return {
        ok: false,
        error: `Insufficient address space in ${base.networkAddress}/${base.cidr} to allocate "${req.name}" (${req.hostsNeeded} hosts -> /${cidr}).`,
      };
    }

    const mask = cidrToMask(cidr);
    const wildcardMask = intToIpv4((~ipv4ToInt(mask)) >>> 0);
    const bcastInt = (cursor + blockSize - 1) >>> 0;
    const usableCapacity = blockSize - 2;

    allocations.push({
      name: req.name.trim() || `Subnet-${allocations.length + 1}`,
      hostsNeeded: req.hostsNeeded,
      usableCapacity,
      wastedHosts: usableCapacity - req.hostsNeeded,
      network: intToIpv4(cursor),
      cidr,
      mask,
      wildcardMask,
      firstHost: intToIpv4((cursor + 1) >>> 0),
      lastHost: intToIpv4((bcastInt - 1) >>> 0),
      broadcast: intToIpv4(bcastInt),
    });

    cursor = (bcastInt + 1) >>> 0;
  }

  const allocatedAddresses = allocations.reduce(
    (sum, row) => sum + Math.pow(2, 32 - row.cidr),
    0,
  );
  return {
    ok: true,
    allocations,
    baseCapacity: base.totalAddresses,
    allocatedAddresses,
    utilizationPercent: Number(((allocatedAddresses / base.totalAddresses) * 100).toFixed(1)),
  };
}

export function calculateCidrFromIpRange(startIp: string, endIp: string): {
  ok: boolean;
  error?: string;
  cidrs?: string[];
  totalIps?: number;
  supernetSummary?: string;
} {
  if (!isValidIpv4(startIp.trim()) || !isValidIpv4(endIp.trim())) {
    return { ok: false, error: 'Both Start IP and End IP must be valid IPv4 addresses.' };
  }
  const start = ipv4ToInt(startIp.trim());
  const end = ipv4ToInt(endIp.trim());
  if (end < start) {
    return { ok: false, error: 'End IP must be greater than or equal to Start IP.' };
  }

  const cidrs: string[] = [];
  let current = start;
  while (current <= end) {
    let maxBit = 32;
    while (maxBit > 0) {
      const candidatePrefix = maxBit - 1;
      const mask = candidatePrefix === 0 ? 0 : (0xffffffff << (32 - candidatePrefix)) >>> 0;
      if ((current & mask) >>> 0 !== current) break;
      const candidateEnd = (current + Math.pow(2, 32 - candidatePrefix) - 1) >>> 0;
      if (candidateEnd > end) break;
      maxBit -= 1;
    }
    cidrs.push(`${intToIpv4(current)}/${maxBit}`);
    const step = Math.pow(2, 32 - maxBit);
    current += step;
  }

  // Tightest single enclosing summary CIDR
  let prefix = 32;
  for (let p = 32; p >= 0; p -= 1) {
    const mask = p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0;
    if (((start & mask) >>> 0) === ((end & mask) >>> 0)) {
      prefix = p;
      break;
    }
  }
  const superMask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;

  return {
    ok: true,
    cidrs,
    totalIps: end - start + 1,
    supernetSummary: `${intToIpv4((start & superMask) >>> 0)}/${prefix}`,
  };
}

function parseIpv6ToBigInt(raw: string): { ok: true; value: bigint } | { ok: false; error: string } {
  const addr = raw.trim().toLowerCase();
  if (!addr) return { ok: false, error: 'IPv6 address cannot be empty.' };
  if (addr.includes('.')) {
    return { ok: false, error: 'IPv4-mapped IPv6 dotted syntax is not supported in this calculator.' };
  }
  const doubleColons = addr.split('::');
  if (doubleColons.length > 2) {
    return { ok: false, error: 'IPv6 address may contain at most one "::" compression.' };
  }

  let groups: string[] = [];
  if (doubleColons.length === 2) {
    const left = doubleColons[0] ? doubleColons[0].split(':') : [];
    const right = doubleColons[1] ? doubleColons[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 1) {
      return { ok: false, error: 'Invalid "::" expansion exceeds 8 IPv6 hextets.' };
    }
    groups = [...left, ...Array(missing).fill('0'), ...right];
  } else {
    groups = addr.split(':');
    if (groups.length !== 8) {
      return { ok: false, error: 'Uncompressed IPv6 address must have exactly 8 hex groups.' };
    }
  }

  let value = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) {
      return { ok: false, error: `Invalid IPv6 hex group "${g}".` };
    }
    value = (value << 16n) | BigInt(parseInt(g, 16));
  }
  return { ok: true, value };
}

function bigIntToExpandedIpv6(value: bigint): string {
  const groups: string[] = [];
  for (let i = 7; i >= 0; i -= 1) {
    const chunk = Number((value >> BigInt(i * 16)) & 0xffffn);
    groups.push(chunk.toString(16).padStart(4, '0'));
  }
  return groups.join(':');
}

function bigIntToCompressedIpv6(value: bigint): string {
  const parts: string[] = [];
  for (let i = 7; i >= 0; i -= 1) {
    const chunk = Number((value >> BigInt(i * 16)) & 0xffffn);
    parts.push(chunk.toString(16));
  }
  // Find longest run of "0"
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i += 1) {
    if (parts[i] === '0') {
      if (curStart === -1) curStart = i;
      curLen += 1;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) return parts.join(':');
  const left = parts.slice(0, bestStart).join(':');
  const right = parts.slice(bestStart + bestLen).join(':');
  return `${left}::${right}`;
}

export function calculateIpv6Prefix(input: string): Ipv6CalculationResult {
  const trimmed = input.trim();
  const [addrPart, prefixPart = '64'] = trimmed.split('/');
  if (!trimmed || trimmed.split('/').length > 2) {
    return {
      ok: false,
      error: 'Enter IPv6 address in format e.g. 2001:db8:acad::1/64.',
      expanded: '',
      compressed: '',
      prefix: 0,
      networkPrefix: '',
      firstAddress: '',
      lastAddress: '',
      addressCountLabel: '',
      scopeLabel: 'Invalid',
    };
  }
  if (!/^\d+$/.test(prefixPart.trim())) {
    return {
      ok: false,
      error: `Invalid IPv6 prefix "/${prefixPart}". Must be 0..128.`,
      expanded: '',
      compressed: '',
      prefix: 0,
      networkPrefix: '',
      firstAddress: '',
      lastAddress: '',
      addressCountLabel: '',
      scopeLabel: 'Invalid',
    };
  }
  const prefix = Number(prefixPart.trim());
  if (prefix < 0 || prefix > 128) {
    return {
      ok: false,
      error: `IPv6 prefix /${prefix} must be between 0 and 128.`,
      expanded: '',
      compressed: '',
      prefix: 0,
      networkPrefix: '',
      firstAddress: '',
      lastAddress: '',
      addressCountLabel: '',
      scopeLabel: 'Invalid',
    };
  }

  const parsed = parseIpv6ToBigInt(addrPart);
  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error,
      expanded: '',
      compressed: '',
      prefix: 0,
      networkPrefix: '',
      firstAddress: '',
      lastAddress: '',
      addressCountLabel: '',
      scopeLabel: 'Invalid',
    };
  }

  const allOnes = (1n << 128n) - 1n;
  const hostBits = BigInt(128 - prefix);
  const hostMask = (1n << hostBits) - 1n;
  const netMask = allOnes ^ hostMask;
  const networkVal = parsed.value & netMask;
  const lastVal = networkVal | hostMask;
  const count = 1n << hostBits;

  let scopeLabel = 'Global Unicast (2000::/3)';
  const top16 = Number((parsed.value >> 112n) & 0xffffn);
  if (parsed.value === 1n) scopeLabel = 'Loopback (::1/128)';
  else if (parsed.value === 0n) scopeLabel = 'Unspecified (::/128)';
  else if ((top16 & 0xffc0) === 0xfe80) scopeLabel = 'Link-Local (fe80::/10)';
  else if ((top16 & 0xfe00) === 0xfc00) scopeLabel = 'Unique Local ULA (fc00::/7)';
  else if ((top16 & 0xff00) === 0xff00) scopeLabel = 'Multicast (ff00::/8)';
  else if ((top16 & 0xffff) === 0x2001 && Number((parsed.value >> 96n) & 0xffffn) === 0x0db8) {
    scopeLabel = 'Documentation Prefix (2001:db8::/32)';
  }

  const countStr =
    count > 10n ** 15n
      ? `2^${128 - prefix} (~${count.toString().slice(0, 4)}e+${count.toString().length - 1})`
      : count.toLocaleString();

  return {
    ok: true,
    expanded: bigIntToExpandedIpv6(parsed.value),
    compressed: bigIntToCompressedIpv6(parsed.value),
    prefix,
    networkPrefix: `${bigIntToCompressedIpv6(networkVal)}/${prefix}`,
    firstAddress: bigIntToCompressedIpv6(networkVal),
    lastAddress: bigIntToCompressedIpv6(lastVal),
    addressCountLabel: countStr,
    scopeLabel,
  };
}
