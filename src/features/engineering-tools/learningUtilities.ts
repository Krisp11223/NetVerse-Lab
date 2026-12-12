export interface OsiLayerInfo {
  number: number;
  name: string;
  pdu: string;
  tcpIpMapping: string;
  protocols: string;
  hardware: string;
  troubleshooting: string;
}

export const OSI_MODEL_LAYERS: OsiLayerInfo[] = [
  {
    number: 7,
    name: 'Application',
    pdu: 'Data / Message',
    tcpIpMapping: 'Application Layer',
    protocols: 'HTTP, HTTPS, DNS, DHCP, FTP, SSH, SNMP',
    hardware: 'Servers, Endpoints, Proxy/WAF',
    troubleshooting: 'Wrong DNS record, disabled HTTP service, mismatched DHCP pool options',
  },
  {
    number: 6,
    name: 'Presentation',
    pdu: 'Data',
    tcpIpMapping: 'Application Layer',
    protocols: 'TLS/SSL, JSON, UTF-8, JPEG/MPEG compression',
    hardware: 'Endpoints, TLS Gateways',
    troubleshooting: 'Certificate mismatch, cipher suite rejection, encoding corruption',
  },
  {
    number: 5,
    name: 'Session',
    pdu: 'Data',
    tcpIpMapping: 'Application Layer',
    protocols: 'RPC, NetBIOS, SIP call control, Keepalives',
    hardware: 'Endpoints, Session Firewalls',
    troubleshooting: 'Idle timeout drops, auth token expiration',
  },
  {
    number: 4,
    name: 'Transport',
    pdu: 'Segment (TCP) / Datagram (UDP)',
    tcpIpMapping: 'Transport Layer',
    protocols: 'TCP (reliable 3-way handshake), UDP (low-overhead)',
    hardware: 'Firewalls, Load Balancers, Host Stacks',
    troubleshooting: 'Closed port RST, ACL port block, MTU/MSS blackhole',
  },
  {
    number: 3,
    name: 'Network',
    pdu: 'Packet',
    tcpIpMapping: 'Internet Layer',
    protocols: 'IPv4, IPv6, ICMP, OSPF, BGP, NAT',
    hardware: 'Routers, L3 Switches, Firewalls',
    troubleshooting: 'Missing route, wrong subnet mask, wrong gateway, TTL=0 loop',
  },
  {
    number: 2,
    name: 'Data Link',
    pdu: 'Frame',
    tcpIpMapping: 'Network Access Layer',
    protocols: 'Ethernet 802.3, 802.1Q VLAN, ARP, 802.11 Wi-Fi, GPON GEM',
    hardware: 'Switches, Bridges, APs, NICs, OLT/ONU',
    troubleshooting: 'VLAN mismatch, trunk pruning, duplicate MAC/IP, duplex/FCS errors',
  },
  {
    number: 1,
    name: 'Physical',
    pdu: 'Bits / Light Pulses / RF Waves',
    tcpIpMapping: 'Network Access Layer',
    protocols: '1000BASE-T, 10GBASE-SR/LR, G.984 Optical 1490/1310nm',
    hardware: 'Cat6, SMF/MMF Fiber, Splitters, SFPs, Patch Panels',
    troubleshooting: 'Cable unplugged, shutdown port, fiber cut, excessive optical attenuation',
  },
];

export const TCPIP_MODEL_LAYERS = [
  {
    id: 'app',
    name: '4. Application',
    osiEquivalent: 'OSI L5 + L6 + L7',
    role: 'End-user applications, name resolution, dynamic addressing, and TLS encryption.',
    examples: 'HTTP/HTTPS, DNS (53), DHCP (67/68), FTP (21), SSH (22)',
  },
  {
    id: 'transport',
    name: '3. Transport',
    osiEquivalent: 'OSI L4',
    role: 'Process-to-process port multiplexing, flow control, and reliable sequencing (TCP) or stateless datagrams (UDP).',
    examples: 'TCP, UDP',
  },
  {
    id: 'internet',
    name: '2. Internet',
    osiEquivalent: 'OSI L3',
    role: 'Logical addressing, hierarchical longest-prefix routing, TTL decrement, and ICMP diagnostics.',
    examples: 'IPv4, IPv6, ICMP, OSPF, BGP',
  },
  {
    id: 'link',
    name: '1. Network Access (Link)',
    osiEquivalent: 'OSI L1 + L2',
    role: 'Framing bits onto copper, optical, or wireless media within a local broadcast domain.',
    examples: 'Ethernet 802.3, 802.1Q, ARP, Wi-Fi 802.11, GPON ODN',
  },
] as const;

export interface MacFormatResult {
  ok: boolean;
  error?: string;
  colon: string;
  dash: string;
  ciscoDot: string;
  bareHex: string;
  oui: string;
  nicSpecific: string;
  transmissionType: 'Unicast' | 'Multicast' | 'Broadcast';
  administration: 'Universal (OUI Burned-In)' | 'Locally Administered';
  eui64InterfaceId: string;
}

export function formatAndAnalyzeMac(input: string): MacFormatResult {
  const cleaned = input.trim().replace(/[:\-. \t]/g, '').toLowerCase();
  if (!/^[0-9a-f]{12}$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Enter a valid 48-bit MAC address (12 hex digits, e.g. 00:1A:2B:3C:4D:5E or 001a.2b3c.4d5e).',
      colon: '',
      dash: '',
      ciscoDot: '',
      bareHex: '',
      oui: '',
      nicSpecific: '',
      transmissionType: 'Unicast',
      administration: 'Universal (OUI Burned-In)',
      eui64InterfaceId: '',
    };
  }

  const upper = cleaned.toUpperCase();
  const pairs = upper.match(/.{2}/g)!;
  const quads = upper.match(/.{4}/g)!;
  const firstByte = parseInt(pairs[0], 16);
  const isMulticast = (firstByte & 0x01) === 1;
  const isLocal = (firstByte & 0x02) === 2;
  const isBroadcast = upper === 'FFFFFFFFFFFF';

  // EUI-64 flips the 7th bit (0x02) of first byte and inserts FF:FE in the middle
  const flippedFirst = (firstByte ^ 0x02).toString(16).padStart(2, '0');
  const euiBytes = [flippedFirst, pairs[1], pairs[2], 'ff', 'fe', pairs[3], pairs[4], pairs[5]].map(
    (x) => x.toLowerCase(),
  );
  const eui64InterfaceId = `${euiBytes[0]}${euiBytes[1]}:${euiBytes[2]}${euiBytes[3]}:${euiBytes[4]}${euiBytes[5]}:${euiBytes[6]}${euiBytes[7]}`;

  return {
    ok: true,
    colon: pairs.join(':'),
    dash: pairs.join('-'),
    ciscoDot: quads.join('.').toLowerCase(),
    bareHex: upper,
    oui: pairs.slice(0, 3).join(':'),
    nicSpecific: pairs.slice(3).join(':'),
    transmissionType: isBroadcast ? 'Broadcast' : isMulticast ? 'Multicast' : 'Unicast',
    administration: isLocal ? 'Locally Administered' : 'Universal (OUI Burned-In)',
    eui64InterfaceId,
  };
}

export interface NumberConversionResult {
  ok: boolean;
  error?: string;
  decimal: string;
  binary: string;
  hexadecimal: string;
  ipv4Dotted?: string;
}

export function convertNumberBase(
  rawInput: string,
  base: 'dec' | 'bin' | 'hex',
): NumberConversionResult {
  const trimmed = rawInput.trim().replace(/\s+/g, '');
  if (!trimmed) {
    return { ok: false, error: 'Enter a non-negative integer value to convert.', decimal: '', binary: '', hexadecimal: '' };
  }

  let val = 0n;
  try {
    if (base === 'dec') {
      if (!/^\d+$/.test(trimmed)) return { ok: false, error: 'Decimal input accepts digits 0–9 only.', decimal: '', binary: '', hexadecimal: '' };
      val = BigInt(trimmed);
    } else if (base === 'bin') {
      const bits = trimmed.replace(/[._]/g, '');
      if (!/^[01]+$/.test(bits)) return { ok: false, error: 'Binary input accepts 0 and 1 bits only.', decimal: '', binary: '', hexadecimal: '' };
      val = BigInt(`0b${bits}`);
    } else {
      const hex = trimmed.replace(/^0x/i, '');
      if (!/^[0-9a-fA-F]+$/.test(hex)) return { ok: false, error: 'Hexadecimal input accepts 0–9 and A–F only.', decimal: '', binary: '', hexadecimal: '' };
      val = BigInt(`0x${hex}`);
    }
  } catch {
    return { ok: false, error: 'Invalid numeric value.', decimal: '', binary: '', hexadecimal: '' };
  }

  if (val > 0xffffffffn) {
    return { ok: false, error: 'Value exceeds 32-bit unsigned integer maximum (4,294,967,295).', decimal: '', binary: '', hexadecimal: '' };
  }

  const num32 = Number(val);
  const bin32 = val.toString(2).padStart(32, '0');
  const dotted = [24, 16, 8, 0].map((s) => (num32 >>> s) & 255).join('.');

  return {
    ok: true,
    decimal: val.toString(10),
    binary: `${bin32.slice(0, 8)} ${bin32.slice(8, 16)} ${bin32.slice(16, 24)} ${bin32.slice(24)}`,
    hexadecimal: `0x${val.toString(16).toUpperCase().padStart(8, '0')}`,
    ipv4Dotted: dotted,
  };
}
