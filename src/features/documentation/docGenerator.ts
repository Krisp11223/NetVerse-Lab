import { runSimulatedNetworkDiscovery, type NetworkDiscoveryReport } from '../discovery/networkDiscovery';
import { getDeviceModelById } from '../devices';
import { analyzeProjectOpticalPaths } from '../gpon';
import type {
  GponOnuOpticalPathReport,
  NetworkProject,
  SimulationResult,
  SimulationRunRecord,
} from '../../types';

export interface DocumentationDeviceRow {
  hostname: string;
  modelId: string;
  modelName: string;
  category: string;
  powerState: string;
  defaultGateway: string;
  ipRouting: boolean;
  natEnabled: boolean;
  interfaceCount: number;
}

export interface DocumentationInterfaceRow {
  deviceHostname: string;
  interfaceName: string;
  medium: string;
  speedMbps: number;
  adminState: string;
  operationalState: string;
  ipAddress: string;
  subnetMask: string;
  vlanMode: string;
  macAddress: string;
}

export interface DocumentationConnectionRow {
  sourceDevice: string;
  sourcePort: string;
  targetDevice: string;
  targetPort: string;
  cableType: string;
  speedMbps: number;
  status: string;
  fiberKm: string;
}

export interface DocumentationVlanRow {
  deviceHostname: string;
  vlanId: number;
  vlanName: string;
  status: string;
  assignedPorts: string[];
}

export interface DocumentationServiceRow {
  deviceHostname: string;
  dhcpEnabled: boolean;
  dhcpPoolCount: number;
  dnsEnabled: boolean;
  dnsRecordCount: number;
  httpEnabled: boolean;
  ftpEnabled: boolean;
}

export interface DocumentationConfigRow {
  deviceHostname: string;
  modelName: string;
  domainName: string;
  defaultGateway: string;
  dnsServer: string;
  ipRouting: boolean;
  natEnabled: boolean;
  aclRuleCount: number;
  staticRouteCount: number;
}

export interface NetworkDocumentationReport {
  generatedAt: string;
  projectId: string;
  projectName: string;
  description: string;
  deviceCount: number;
  connectionCount: number;
  devices: DocumentationDeviceRow[];
  interfaces: DocumentationInterfaceRow[];
  connections: DocumentationConnectionRow[];
  ipAllocations: Array<{
    deviceHostname: string;
    interfaceName: string;
    ipAddress: string;
    subnetMask: string;
    gateway: string;
  }>;
  vlans: DocumentationVlanRow[];
  staticRoutes: Array<{
    deviceHostname: string;
    destination: string;
    mask: string;
    nextHop: string;
    metric: number;
  }>;
  services: DocumentationServiceRow[];
  configurations: DocumentationConfigRow[];
  opticalPaths: GponOnuOpticalPathReport[];
  discovery: NetworkDiscoveryReport | null;
  simulationSummary: {
    recentRunCount: number;
    lastOperation?: string;
    lastStatus?: string;
    lastSummary?: string;
    lastFailureReason?: string;
    packetsProcessed?: number;
  };
}

export function buildNetworkDocumentationReport(
  project: NetworkProject,
  options?: {
    lastResult?: SimulationResult | null;
    runHistory?: SimulationRunRecord[];
    discoverySeedDeviceId?: string;
  },
): NetworkDocumentationReport {
  const deviceMap = new Map(project.devices.map((d) => [d.id, d]));

  const devices: DocumentationDeviceRow[] = project.devices.map((d) => {
    const modelName = getDeviceModelById(d.modelId)?.modelName ?? d.modelId;
    return {
      hostname: d.hostname,
      modelId: d.modelId,
      modelName,
      category: d.category,
      powerState: d.powerState,
      defaultGateway: d.defaultGateway ?? '-',
      ipRouting: Boolean(d.ipRouting),
      natEnabled: Boolean(d.natConfig?.enabled),
      interfaceCount: d.interfaces.length,
    };
  });

  const interfaces: DocumentationInterfaceRow[] = [];
  const ipAllocations: NetworkDocumentationReport['ipAllocations'] = [];
  const staticRoutes: NetworkDocumentationReport['staticRoutes'] = [];
  const vlans: DocumentationVlanRow[] = [];
  const services: DocumentationServiceRow[] = [];
  const configurations: DocumentationConfigRow[] = [];

  for (const dev of project.devices) {
    const modelName = getDeviceModelById(dev.modelId)?.modelName ?? dev.modelId;

    for (const iface of dev.interfaces) {
      interfaces.push({
        deviceHostname: dev.hostname,
        interfaceName: iface.name,
        medium: iface.medium,
        speedMbps: iface.speedMbps,
        adminState: iface.adminState,
        operationalState: iface.operationalState,
        ipAddress: iface.ipAddress ?? '-',
        subnetMask: iface.subnetMask ?? '-',
        vlanMode:
          iface.switchportMode === 'trunk'
            ? `trunk (${(iface.trunkAllowedVlans ?? []).join(',') || 'all'})`
            : `access VLAN ${iface.vlanId ?? 1}`,
        macAddress: iface.macAddress ?? '-',
      });

      if (iface.ipAddress) {
        ipAllocations.push({
          deviceHostname: dev.hostname,
          interfaceName: iface.name,
          ipAddress: iface.ipAddress,
          subnetMask: iface.subnetMask ?? '-',
          gateway: dev.defaultGateway ?? '-',
        });
      }
    }

    for (const v of dev.vlans ?? []) {
      const assignedPorts = dev.interfaces
        .filter(
          (i) =>
            i.vlanId === v.id ||
            (i.switchportMode === 'trunk' && (i.trunkAllowedVlans ?? []).includes(v.id)),
        )
        .map((i) => i.name);
      vlans.push({
        deviceHostname: dev.hostname,
        vlanId: v.id,
        vlanName: v.name,
        status: v.status,
        assignedPorts,
      });
    }

    for (const rt of dev.staticRoutes ?? []) {
      staticRoutes.push({
        deviceHostname: dev.hostname,
        destination: rt.destination,
        mask: rt.subnetMask,
        nextHop: rt.nextHop,
        metric: rt.metric ?? 1,
      });
    }

    if (dev.services) {
      const anyServiceEnabled =
        dev.services.dhcp.enabled ||
        dev.services.dns.enabled ||
        dev.services.http.enabled ||
        dev.services.ftp.enabled;
      if (anyServiceEnabled || dev.category === 'server' || dev.category === 'router') {
        services.push({
          deviceHostname: dev.hostname,
          dhcpEnabled: dev.services.dhcp.enabled,
          dhcpPoolCount: dev.services.dhcp.pools.length,
          dnsEnabled: dev.services.dns.enabled,
          dnsRecordCount: dev.services.dns.records.length,
          httpEnabled: dev.services.http.enabled,
          ftpEnabled: dev.services.ftp.enabled,
        });
      }
    }

    configurations.push({
      deviceHostname: dev.hostname,
      modelName,
      domainName: dev.domainName ?? 'netverse.local',
      defaultGateway: dev.defaultGateway ?? '-',
      dnsServer: dev.dnsServer ?? '-',
      ipRouting: Boolean(dev.ipRouting),
      natEnabled: Boolean(dev.natConfig?.enabled),
      aclRuleCount: dev.aclRules?.length ?? 0,
      staticRouteCount: dev.staticRoutes?.length ?? 0,
    });
  }

  const connections: DocumentationConnectionRow[] = project.connections.map((c) => {
    const src = deviceMap.get(c.source.deviceId);
    const dst = deviceMap.get(c.target.deviceId);
    const sIf = src?.interfaces.find((i) => i.id === c.source.interfaceId);
    const dIf = dst?.interfaces.find((i) => i.id === c.target.interfaceId);
    const speedMbps =
      c.bandwidthMbps ?? Math.min(sIf?.speedMbps || 1000, dIf?.speedMbps || 1000);
    return {
      sourceDevice: src?.hostname ?? c.source.deviceId,
      sourcePort: sIf?.name ?? c.source.interfaceId,
      targetDevice: dst?.hostname ?? c.target.deviceId,
      targetPort: dIf?.name ?? c.target.interfaceId,
      cableType: c.cableType,
      speedMbps,
      status: c.status,
      fiberKm:
        c.lengthMeters !== undefined && (c.cableType.startsWith('pon') || c.cableType.startsWith('fiber'))
          ? `${(c.lengthMeters / 1000).toFixed(2)} km`
          : '-',
    };
  });

  const opticalPaths = analyzeProjectOpticalPaths(project.devices, project.connections);
  const discovery = runSimulatedNetworkDiscovery(project, options?.discoverySeedDeviceId);

  return {
    generatedAt: new Date().toISOString(),
    projectId: project.metadata.id,
    projectName: project.metadata.name,
    description: project.metadata.description,
    deviceCount: project.devices.length,
    connectionCount: project.connections.length,
    devices,
    interfaces,
    connections,
    ipAllocations,
    vlans,
    staticRoutes,
    services,
    configurations,
    opticalPaths,
    discovery,
    simulationSummary: {
      recentRunCount: options?.runHistory?.length ?? 0,
      lastOperation: options?.lastResult?.operation,
      lastStatus: options?.lastResult?.status,
      lastSummary: options?.lastResult?.summary,
      lastFailureReason: options?.lastResult?.failureReason,
      packetsProcessed: options?.lastResult?.packets.length,
    },
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateTopologySvg(project: NetworkProject): string {
  if (project.devices.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="300" viewBox="0 0 800 300"><rect width="800" height="300" fill="#0F172A"/><text x="400" y="150" text-anchor="middle" fill="#94A3B8" font-family="monospace" font-size="14">Empty Topology (${escapeXml(project.metadata.name)})</text></svg>`;
  }

  const minX = Math.min(...project.devices.map((d) => d.position.x)) - 110;
  const maxX = Math.max(...project.devices.map((d) => d.position.x)) + 150;
  const minY = Math.min(...project.devices.map((d) => d.position.y)) - 90;
  const maxY = Math.max(...project.devices.map((d) => d.position.y)) + 110;
  const width = Math.max(680, Math.round(maxX - minX));
  const height = Math.max(380, Math.round(maxY - minY));

  const deviceMap = new Map(project.devices.map((d) => [d.id, d]));

  const linesSvg = project.connections
    .map((conn) => {
      const a = deviceMap.get(conn.source.deviceId);
      const b = deviceMap.get(conn.target.deviceId);
      if (!a || !b) return '';
      const x1 = Math.round(a.position.x - minX + 38);
      const y1 = Math.round(a.position.y - minY + 26);
      const x2 = Math.round(b.position.x - minX + 38);
      const y2 = Math.round(b.position.y - minY + 26);
      const color =
        conn.status !== 'active'
          ? '#EF4444'
          : conn.cableType.startsWith('pon') || conn.cableType.startsWith('fiber')
            ? '#F59E0B'
            : conn.cableType === 'wireless'
              ? '#06B6D4'
              : '#38BDF8';
      const dash = conn.cableType === 'wireless' ? 'stroke-dasharray="6 4"' : '';
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="2.2" ${dash} />`;
    })
    .join('\n  ');

  const nodesSvg = project.devices
    .map((dev) => {
      const x = Math.round(dev.position.x - minX);
      const y = Math.round(dev.position.y - minY);
      const primaryIp = dev.interfaces.find((i) => i.ipAddress)?.ipAddress ?? '';
      const fill =
        dev.category === 'router'
          ? '#0369A1'
          : dev.category === 'switch'
            ? '#1E293B'
            : dev.category === 'security'
              ? '#991B1B'
              : dev.category === 'isp-gpon'
                ? '#B45309'
                : '#0F766E';
      return `<g transform="translate(${x}, ${y})">
    <rect width="78" height="52" rx="8" fill="${fill}" stroke="#94A3B8" stroke-width="1.2" />
    <text x="39" y="23" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="10.5" font-weight="700">${escapeXml(dev.hostname.slice(0, 14))}</text>
    <text x="39" y="38" text-anchor="middle" fill="#CBD5E1" font-family="monospace" font-size="8.5">${escapeXml(primaryIp || dev.category)}</text>
  </g>`;
    })
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="#0B1120" />
  <text x="20" y="26" fill="#E2E8F0" font-family="sans-serif" font-size="13" font-weight="700">${escapeXml(project.metadata.name)} — Topology Schematic</text>
  <text x="20" y="42" fill="#94A3B8" font-family="monospace" font-size="10">${project.devices.length} devices · ${project.connections.length} links · Generated ${new Date().toISOString()}</text>
  ${linesSvg}
  ${nodesSvg}
</svg>`;
}

export async function renderSvgToPngBlob(svgMarkup: string): Promise<Blob> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('PNG rendering requires browser canvas environment.');
  }
  const svgBlob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Failed to decode SVG for PNG export.'));
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = (img.width || 800) * 2;
    canvas.height = (img.height || 450) * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.scale(2, 2);
    ctx.drawImage(img, 0, 0);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode PNG blob.'));
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function csvCell(val: string | number | boolean): string {
  const s = String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function generateDocumentationCsv(report: NetworkDocumentationReport): string {
  const lines: string[] = [];
  lines.push(['# NetVerse Lab Network Documentation', report.projectName, report.generatedAt].map(csvCell).join(','));
  lines.push('');

  lines.push('SECTION: DEVICE INVENTORY');
  lines.push(['Hostname', 'Model', 'Category', 'Power', 'Default Gateway', 'IP Routing', 'NAT', 'Interfaces'].map(csvCell).join(','));
  for (const d of report.devices) {
    lines.push([d.hostname, d.modelName, d.category, d.powerState, d.defaultGateway, d.ipRouting, d.natEnabled, d.interfaceCount].map(csvCell).join(','));
  }
  lines.push('');

  lines.push('SECTION: IP ALLOCATION TABLE');
  lines.push(['Device', 'Interface', 'IPv4 Address', 'Subnet Mask', 'Gateway'].map(csvCell).join(','));
  for (const ip of report.ipAllocations) {
    lines.push([ip.deviceHostname, ip.interfaceName, ip.ipAddress, ip.subnetMask, ip.gateway].map(csvCell).join(','));
  }
  lines.push('');

  lines.push('SECTION: INTERFACES');
  lines.push(['Device', 'Interface', 'Medium', 'Speed Mbps', 'Admin', 'Operational', 'IP', 'Mask', 'VLAN', 'MAC'].map(csvCell).join(','));
  for (const i of report.interfaces) {
    lines.push([i.deviceHostname, i.interfaceName, i.medium, i.speedMbps, i.adminState, i.operationalState, i.ipAddress, i.subnetMask, i.vlanMode, i.macAddress].map(csvCell).join(','));
  }
  lines.push('');

  lines.push('SECTION: CONNECTIONS');
  lines.push(['Source Device', 'Source Port', 'Target Device', 'Target Port', 'Cable Type', 'Speed Mbps', 'Status', 'Fiber km'].map(csvCell).join(','));
  for (const c of report.connections) {
    lines.push([c.sourceDevice, c.sourcePort, c.targetDevice, c.targetPort, c.cableType, c.speedMbps, c.status, c.fiberKm].map(csvCell).join(','));
  }
  lines.push('');

  lines.push('SECTION: VLAN INFORMATION');
  lines.push(['Device', 'VLAN ID', 'Name', 'Status', 'Assigned Ports'].map(csvCell).join(','));
  for (const v of report.vlans) {
    lines.push([v.deviceHostname, v.vlanId, v.vlanName, v.status, v.assignedPorts.join(' ')].map(csvCell).join(','));
  }
  lines.push('');

  lines.push('SECTION: STATIC ROUTES');
  lines.push(['Device', 'Destination', 'Subnet Mask', 'Next Hop', 'Metric'].map(csvCell).join(','));
  for (const r of report.staticRoutes) {
    lines.push([r.deviceHostname, r.destination, r.mask, r.nextHop, r.metric].map(csvCell).join(','));
  }
  lines.push('');

  lines.push('SECTION: SERVICES & CONFIGURATION SUMMARY');
  lines.push(['Device', 'DHCP', 'Pools', 'DNS', 'Records', 'HTTP', 'FTP'].map(csvCell).join(','));
  for (const s of report.services) {
    lines.push([s.deviceHostname, s.dhcpEnabled, s.dhcpPoolCount, s.dnsEnabled, s.dnsRecordCount, s.httpEnabled, s.ftpEnabled].map(csvCell).join(','));
  }

  if (report.discovery) {
    lines.push('');
    lines.push('SECTION: SIMULATED NETWORK DISCOVERY');
    lines.push(['Seed Device', report.discovery.seedHostname, 'Discovered', report.discovery.discoveredCount, 'Unreachable', report.discovery.unreachableCount].map(csvCell).join(','));
    lines.push(['Device', 'Category', 'Hops', 'L3 Reachable', 'Method', 'Path'].map(csvCell).join(','));
    for (const n of report.discovery.discoveredNodes) {
      lines.push([n.hostname, n.category, n.hopDistance, n.l3Reachable, n.discoveryMethod, n.pathFromSeed.join(' -> ')].map(csvCell).join(','));
    }
  }

  return lines.join('\n');
}

export function generateDocumentationJson(report: NetworkDocumentationReport): string {
  return JSON.stringify(report, null, 2);
}

function pdfEscapeText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Deterministic pure-TypeScript valid %PDF-1.4 document builder (single or multi-page).
 * Uses standard Type1 Helvetica & Courier fonts with clean line wrapping and exact xref offsets.
 */
export function generateDocumentationPdfBytes(report: NetworkDocumentationReport): Uint8Array {
  const lines: Array<{ text: string; bold?: boolean }> = [];
  const push = (text: string, bold = false) => {
    const maxCols = 88;
    if (text.length <= maxCols) {
      lines.push({ text, bold });
      return;
    }
    let rest = text;
    while (rest.length > maxCols) {
      lines.push({ text: rest.slice(0, maxCols), bold });
      rest = '  ' + rest.slice(maxCols);
    }
    if (rest.trim()) lines.push({ text: rest, bold });
  };

  push(`NETVERSE LAB — ENGINEERING DOCUMENTATION REPORT`, true);
  push(`Project: ${report.projectName} (${report.projectId})`);
  push(`Generated: ${report.generatedAt}`);
  push(`Summary: ${report.deviceCount} Devices | ${report.connectionCount} Connections | ${report.vlans.length} VLAN entries`);
  if (report.description) push(`Notes: ${report.description}`);
  push('');

  push('1. DEVICE INVENTORY & CONFIGURATION SUMMARY', true);
  for (const d of report.devices) {
    const cfg = report.configurations.find((c) => c.deviceHostname === d.hostname);
    push(
      `  - ${d.hostname} | ${d.modelName} (${d.category}) | Power: ${d.powerState} | GW: ${d.defaultGateway} | Routing:${d.ipRouting ? 'ON' : 'OFF'} NAT:${d.natEnabled ? 'ON' : 'OFF'} ACLs:${cfg?.aclRuleCount ?? 0}`,
    );
  }
  push('');

  push('2. IP ADDRESS ALLOCATION TABLE', true);
  if (report.ipAllocations.length === 0) {
    push('  No IPv4 addresses configured.');
  } else {
    for (const ip of report.ipAllocations) {
      push(`  - ${ip.deviceHostname} [${ip.interfaceName}] -> ${ip.ipAddress} / ${ip.subnetMask} (GW: ${ip.gateway})`);
    }
  }
  push('');

  push('3. PHYSICAL & LOGICAL CONNECTIONS', true);
  if (report.connections.length === 0) {
    push('  No connections defined.');
  } else {
    for (const c of report.connections) {
      push(
        `  - ${c.sourceDevice}:${c.sourcePort} <--> ${c.targetDevice}:${c.targetPort} [${c.cableType}, ${c.speedMbps}Mbps, ${c.status}${c.fiberKm !== '-' ? `, ${c.fiberKm}` : ''}]`,
      );
    }
  }
  push('');

  push('4. VLAN & SWITCHING SUMMARY', true);
  if (report.vlans.length === 0) {
    push('  No custom VLANs defined.');
  } else {
    for (const v of report.vlans) {
      push(
        `  - ${v.deviceHostname}: VLAN ${v.vlanId} (${v.vlanName}) [${v.status}] Ports: ${v.assignedPorts.join(', ') || 'none'}`,
      );
    }
  }
  push('');

  push('5. STATIC & DEFAULT ROUTES', true);
  if (report.staticRoutes.length === 0) {
    push('  No static routes configured.');
  } else {
    for (const r of report.staticRoutes) {
      push(`  - ${r.deviceHostname}: ${r.destination} / ${r.mask} via ${r.nextHop} (metric ${r.metric})`);
    }
  }
  push('');

  push('6. NETWORK SERVICES & SIMULATION RESULTS', true);
  if (report.services.length === 0) {
    push('  No DHCP/DNS/HTTP/FTP server or router services configured.');
  } else {
    for (const s of report.services) {
      push(
        `  - ${s.deviceHostname}: DHCP=${s.dhcpEnabled ? `ON(${s.dhcpPoolCount})` : 'OFF'} DNS=${s.dnsEnabled ? `ON(${s.dnsRecordCount})` : 'OFF'} HTTP=${s.httpEnabled ? 'ON' : 'OFF'} FTP=${s.ftpEnabled ? 'ON' : 'OFF'}`,
      );
    }
  }
  push(
    `  Simulation History: ${report.simulationSummary.recentRunCount} run(s) | Last: ${report.simulationSummary.lastOperation ?? 'none'} (${report.simulationSummary.lastStatus ?? 'n/a'}) ${report.simulationSummary.lastSummary ?? ''}`,
  );
  push('');

  if (report.opticalPaths.length > 0) {
    push('7. GPON OPTICAL BUDGET SUMMARY', true);
    for (const op of report.opticalPaths) {
      const rxTxt = op.estimatedRxPowerDbm !== null ? `${op.estimatedRxPowerDbm.toFixed(2)}dBm` : 'LOS';
      push(
        `  - ${op.oltName}:${op.oltPonPort} -> ${op.onuName} | Dist: ${op.totalDistanceKm.toFixed(2)}km | Loss: ${op.totalOpticalLossDb.toFixed(2)}dB | Rx: ${rxTxt} | ${op.budgetStatus.toUpperCase()}`,
      );
    }
    push('');
  }

  if (report.discovery) {
    push('8. SIMULATED NETWORK DISCOVERY', true);
    push(
      `  Seed: ${report.discovery.seedHostname} | Reachable: ${report.discovery.discoveredCount}/${report.discovery.totalProjectDevices} | Unreachable: ${report.discovery.unreachableCount}`,
    );
    for (const n of report.discovery.discoveredNodes) {
      push(
        `  + [Hop ${n.hopDistance}] ${n.hostname} (${n.discoveryMethod}, L3=${n.l3Reachable ? 'UP' : 'L2-only'}) Path: ${n.pathFromSeed.join(' -> ')}`,
      );
    }
    for (const u of report.discovery.unreachableNodes) {
      push(`  ! [UNREACHABLE] ${u.hostname}: ${u.reason}`);
    }
  }

  // Paginate lines (52 lines per US Letter page)
  const linesPerPage = 52;
  const pages: Array<Array<{ text: string; bold?: boolean }>> = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([{ text: 'Empty Project', bold: true }]);

  // Build PDF Objects:
  // 1: Catalog, 2: Pages, 3: Regular Font (Courier), 4: Bold Font (Helvetica-Bold), 5+: Page & Content pairs
  const objects: string[] = [];
  const pageObjNums: number[] = [];

  for (let p = 0; p < pages.length; p += 1) {
    const pageNum = 5 + p * 2;
    const contentNum = pageNum + 1;
    pageObjNums.push(pageNum);

    const streamOps: string[] = ['BT'];
    let y = 748;
    for (const line of pages[p]) {
      const font = line.bold ? '/F2 10.5 Tf' : '/F1 8.8 Tf';
      streamOps.push(`${font} 44 ${y} Td (${pdfEscapeText(line.text)}) Tj 0 0 Td`);
      streamOps.push('1 0 0 1 0 0 Tm');
      y -= 13.5;
    }
    streamOps.push('ET');
    const streamStr = streamOps.join('\n');

    objects[pageNum - 1] =
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`;
    objects[contentNum - 1] =
      `${contentNum} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream\nendobj\n`;
  }

  objects[0] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`;
  objects[2] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n`;
  objects[3] = `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(pdf.length);
    pdf += objects[i];
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}
