import type {
  Device,
  GponFaultKind,
  GponOltConfigState,
  GponOnuOpticalPathReport,
  NetworkProject,
  OnuRegistrationRecord,
  PonBandwidthProfile,
  PonLineProfile,
  PonServiceProfile,
  PonVlanMapping,
} from '../../types';
import { runPingSimulation } from '../simulation/engine';
import { createId } from '../../utilities';
import { analyzeProjectOpticalPaths } from './opticalBudget';

export const DEFAULT_BANDWIDTH_PROFILES: PonBandwidthProfile[] = [
  {
    id: 'bw-100m',
    name: 'RES-100M-BEST',
    assuredMbps: 20,
    maxDownstreamMbps: 100,
    maxUpstreamMbps: 50,
    dbaType: 'Type 3 (Non-Assured)',
  },
  {
    id: 'bw-500m',
    name: 'FTTH-500M-HOME',
    assuredMbps: 100,
    maxDownstreamMbps: 500,
    maxUpstreamMbps: 250,
    dbaType: 'Type 3 (Non-Assured)',
  },
  {
    id: 'bw-1g-biz',
    name: 'ENT-1G-ASSURED',
    assuredMbps: 500,
    maxDownstreamMbps: 1000,
    maxUpstreamMbps: 1000,
    dbaType: 'Type 2 (Assured)',
  },
  {
    id: 'bw-voice-fixed',
    name: 'VOIP-FIXED-10M',
    assuredMbps: 10,
    maxDownstreamMbps: 10,
    maxUpstreamMbps: 10,
    dbaType: 'Type 1 (Fixed)',
  },
];

export const DEFAULT_LINE_PROFILES: PonLineProfile[] = [
  {
    id: 'line-hsi-default',
    name: 'LP-HSI-500M',
    tcontId: 1,
    gemPortId: 101,
    bandwidthProfileId: 'bw-500m',
    description: 'Single T-CONT / GEM Port 101 for high-speed residential Internet.',
  },
  {
    id: 'line-biz-sym',
    name: 'LP-BIZ-1G',
    tcontId: 2,
    gemPortId: 102,
    bandwidthProfileId: 'bw-1g-biz',
    description: 'Assured DBA T-CONT 2 + GEM Port 102 for business/MDU trunking.',
  },
  {
    id: 'line-triple-play',
    name: 'LP-TRIPLE-PLAY',
    tcontId: 3,
    gemPortId: 103,
    bandwidthProfileId: 'bw-100m',
    description: 'Multi-service GEM mapping for HSI + VoIP + IPTV delivery.',
  },
];

export const DEFAULT_SERVICE_PROFILES: PonServiceProfile[] = [
  {
    id: 'svc-internet-router',
    name: 'SP-ONT-ROUTER-NAT',
    mode: 'router',
    uniPortCount: 4,
    serviceType: 'internet',
    description: 'OMCI WAN IP/PPPoE router mode with NAT and 4 local LAN UNI ports.',
  },
  {
    id: 'svc-l2-bridge',
    name: 'SP-ONU-L2-BRIDGE',
    mode: 'bridge',
    uniPortCount: 4,
    serviceType: 'internet',
    description: 'Transparent OMCI Layer 2 bridge passing customer VLAN toward Home Router.',
  },
  {
    id: 'svc-triple-play',
    name: 'SP-TRIPLE-PLAY',
    mode: 'router',
    uniPortCount: 4,
    serviceType: 'triple-play',
    description: 'OMCI profile binding HSI (VLAN 100), VoIP (VLAN 200), and IPTV (VLAN 300).',
  },
];

export interface GponFaultCatalogItem {
  kind: GponFaultKind;
  title: string;
  category: 'optical' | 'provisioning' | 'service';
  symptom: string;
  diagnosticCause: string;
  correctiveActions: string[];
}

export const GPON_FAULT_CATALOG: GponFaultCatalogItem[] = [
  {
    kind: 'loss-of-signal',
    title: 'Loss of Signal (LOS)',
    category: 'optical',
    symptom: 'ONU transitions to LOS state; Rx optical power drops to N/A; PON ranging fails.',
    diagnosticCause:
      'OLT PON port is shut down, ONU is powered off, or physical optical carrier is disconnected.',
    correctiveActions: [
      'Verify OLT PON port admin state (`no shutdown`).',
      'Check ONU power and SC/APC patch cord seating.',
      'Re-run optical path discovery after restoring carrier.',
    ],
  },
  {
    kind: 'high-attenuation',
    title: 'High Fiber Attenuation',
    category: 'optical',
    symptom: 'Rx optical power falls near or below -28 dBm sensitivity; marginal or failing budget.',
    diagnosticCause:
      'Macro-bends, long feeder span, or degraded fiber splice adds excessive dB loss.',
    correctiveActions: [
      'Inspect feeder/distribution cable attenuation (dB/km) and splice losses.',
      'Shorten span, repair macro-bend, or upgrade OLT SFP to Class C+ (+5.0 dBm).',
    ],
  },
  {
    kind: 'unregistered-onu',
    title: 'Unregistered ONU',
    category: 'provisioning',
    symptom: 'ONU receives optical signal but subscriber passes zero traffic.',
    diagnosticCause:
      'OLT detected the ONU serial via PLOAM discovery, but ONU has not been authorized/registered.',
    correctiveActions: [
      'Authorize the discovered ONU serial number on the OLT PON port.',
      'Assign an ONU-ID and complete PLOAM ranging + OMCI MIB sync.',
    ],
  },
  {
    kind: 'incorrect-serial-number',
    title: 'Incorrect Serial Number (SN Mismatch)',
    category: 'provisioning',
    symptom: 'Provisioned ONU slot stays offline while an unauthorized serial appears in discovery.',
    diagnosticCause:
      'Configured OLT whitelist serial does not match the physical ONU/ONT hardware serial.',
    correctiveActions: [
      'Compare OLT expected serial against physical ONU serial (e.g. NVTC-xxxx).',
      'Update the OLT authorization entry with the verified hardware serial.',
    ],
  },
  {
    kind: 'wrong-vlan',
    title: 'Wrong C-VLAN / S-VLAN Mapping',
    category: 'service',
    symptom: 'ONU registers cleanly with healthy optical power, but DHCP/Internet pings fail.',
    diagnosticCause:
      'OMCI service-port VLAN translation maps the wrong customer/service VLAN ID.',
    correctiveActions: [
      'Inspect OLT service-port C-VLAN <-> S-VLAN mapping against the Aggregation Switch trunk.',
      'Set the VLAN mapping back to the active subscriber service VLAN (e.g. VLAN 100).',
    ],
  },
  {
    kind: 'incorrect-service-profile',
    title: 'Incorrect Service Profile',
    category: 'service',
    symptom: 'ONT/ONU UNI ports are mismatched (bridge vs. router) or unmapped to active T-CONT.',
    diagnosticCause:
      'OMCI service profile does not match the downstream Home Router / CPE deployment mode.',
    correctiveActions: [
      'Apply the proper OMCI service profile (`SP-ONU-L2-BRIDGE` for external router, `SP-ONT-ROUTER-NAT` for gateway ONT).',
    ],
  },
  {
    kind: 'fiber-cut',
    title: 'Feeder / Drop Fiber Cut',
    category: 'optical',
    symptom: 'Sudden LOS alarm across one subscriber (drop cut) or an entire splitter tree (feeder cut).',
    diagnosticCause:
      'Physical break in feeder, distribution, or drop fiber connection (`disconnected`).',
    correctiveActions: [
      'Locate fault boundary in Optical Path Trace (single ONU = drop; all ONUs on splitter = feeder).',
      'Restore or splice the broken fiber segment and re-verify Rx power.',
    ],
  },
  {
    kind: 'splitter-loss',
    title: 'Excessive Splitter Loss',
    category: 'optical',
    symptom: 'Total ODN loss exceeds 28–32 dB budget due to high split ratio or cascaded splitters.',
    diagnosticCause:
      'Cascaded 1:8 + 1:16 splitters or misconfigured 1:32/1:64 split adds > 17–24 dB insertion loss.',
    correctiveActions: [
      'Reduce split ratio (e.g. 1:32 -> 1:8 or 1:16) or shorten distribution distance.',
      'Use Class C+ optics if long-reach high-split topology is required.',
    ],
  },
  {
    kind: 'connector-problems',
    title: 'Contaminated / Damaged Connector',
    category: 'optical',
    symptom: 'High insertion loss (+4 to +9 dB spike) across an ODF or FDB patch point.',
    diagnosticCause:
      'Dirty SC/APC ferrule, PC-to-APC mismatch, or unseated adapter introduces heavy reflectance and loss.',
    correctiveActions: [
      'Clean SC/APC connector ferrules with optical swab and verify APC/APC mating.',
      'Reset fiber link attenuation back to nominal 0.3 dB per mated connector pair.',
    ],
  },
];

export function deterministicOnuSerial(device: Device): string {
  const explicit = device.config?.onuSerial;
  if (typeof explicit === 'string' && explicit.trim()) {
    return explicit.trim().toUpperCase();
  }
  let hash = 0x811c9dc5;
  for (let i = 0; i < device.id.length; i += 1) {
    hash ^= device.id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const suffix = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 8);
  return `NVTC-${suffix}`;
}

export function getOrInitOltConfigState(oltDevice: Device): GponOltConfigState {
  const raw = oltDevice.config?.gponOlt as Partial<GponOltConfigState> | undefined;
  const ponPorts: GponOltConfigState['ponPorts'] = {};

  for (const iface of oltDevice.interfaces) {
    if (iface.medium !== 'pon') continue;
    const existingPort = raw?.ponPorts?.[iface.name];
    ponPorts[iface.name] = existingPort ?? {
      adminState: iface.adminState,
      wavelengthNm: '1490nm DS / 1310nm US',
      maxSplitRatio: '1:32',
      description: iface.description || `GPON Access Port ${iface.name}`,
    };
  }

  return {
    txPowerDbm:
      typeof raw?.txPowerDbm === 'number'
        ? raw.txPowerDbm
        : typeof oltDevice.config?.txPowerDbm === 'number'
          ? (oltDevice.config.txPowerDbm as number)
          : 3.5,
    rxSensitivityDbm: typeof raw?.rxSensitivityDbm === 'number' ? raw.rxSensitivityDbm : -28.0,
    overloadMaxDbm: typeof raw?.overloadMaxDbm === 'number' ? raw.overloadMaxDbm : -8.0,
    ponPorts,
    lineProfiles:
      raw?.lineProfiles && raw.lineProfiles.length > 0
        ? raw.lineProfiles
        : DEFAULT_LINE_PROFILES,
    serviceProfiles:
      raw?.serviceProfiles && raw.serviceProfiles.length > 0
        ? raw.serviceProfiles
        : DEFAULT_SERVICE_PROFILES,
    bandwidthProfiles:
      raw?.bandwidthProfiles && raw.bandwidthProfiles.length > 0
        ? raw.bandwidthProfiles
        : DEFAULT_BANDWIDTH_PROFILES,
    onus: raw?.onus ?? [],
  };
}

export function discoverOnusForOlt(
  oltDevice: Device,
  project: NetworkProject,
): {
  nextState: GponOltConfigState;
  discoveredCount: number;
  opticalReports: GponOnuOpticalPathReport[];
} {
  const baseState = getOrInitOltConfigState(oltDevice);
  const opticalReports = analyzeProjectOpticalPaths(project.devices, project.connections).filter(
    (r) => r.oltDeviceId === oltDevice.id,
  );
  const deviceMap = new Map(project.devices.map((d) => [d.id, d]));

  const existingByDeviceId = new Map<string, OnuRegistrationRecord>();
  for (const rec of baseState.onus) {
    if (rec.deviceId) existingByDeviceId.set(rec.deviceId, rec);
  }

  let nextOnuId =
    baseState.onus.reduce((max, item) => Math.max(max, item.onuId), -1) + 1;
  let discoveredCount = 0;

  const updatedOnus: OnuRegistrationRecord[] = [...baseState.onus];

  for (const report of opticalReports) {
    const onuDevice = deviceMap.get(report.onuDeviceId);
    if (!onuDevice) continue;
    const hwSerial = deterministicOnuSerial(onuDevice);
    const existing = existingByDeviceId.get(onuDevice.id);
    const nowIso = new Date().toISOString();

    if (!existing) {
      discoveredCount += 1;
      const defaultSvc =
        onuDevice.modelId === 'gpon-onu' ? 'svc-l2-bridge' : 'svc-internet-router';
      const newRec: OnuRegistrationRecord = {
        id: createId('onu-reg'),
        deviceId: onuDevice.id,
        deviceName: onuDevice.hostname,
        serialNumber: hwSerial,
        expectedSerialNumber: hwSerial,
        loid: `LOID-${onuDevice.hostname.toUpperCase()}`,
        vendorId: 'NVTC',
        ponPortName: report.oltPonPort,
        onuId: nextOnuId++,
        state: report.continuityOk ? 'discovered' : 'los',
        authStage: 'discovered',
        authorized: false,
        lineProfileId: DEFAULT_LINE_PROFILES[0].id,
        serviceProfileId: defaultSvc,
        bandwidthProfileId: DEFAULT_BANDWIDTH_PROFILES[1].id,
        vlanMapping: {
          customerVlan: 100,
          serviceVlan: 100,
          gemPortId: 101,
          cosPriority: 0,
        },
        txOpticalDbm: 2.0,
        rxOpticalDbm: report.estimatedRxPowerDbm,
        distanceKm: report.totalDistanceKm,
        lastUpdatedAt: nowIso,
        faultFlag: report.continuityOk ? null : 'loss-of-signal',
      };
      updatedOnus.push(newRec);
    } else {
      const idx = updatedOnus.findIndex((item) => item.id === existing.id);
      if (idx >= 0) {
        const serialMatches =
          !existing.expectedSerialNumber ||
          existing.expectedSerialNumber.toUpperCase() === hwSerial.toUpperCase();
        const nextStateValue =
          !report.continuityOk || report.budgetStatus === 'fail'
            ? 'los'
            : !serialMatches
              ? 'offline'
              : existing.authorized
                ? 'registered'
                : 'discovered';

        updatedOnus[idx] = {
          ...existing,
          deviceName: onuDevice.hostname,
          serialNumber: hwSerial,
          ponPortName: report.oltPonPort,
          rxOpticalDbm: report.estimatedRxPowerDbm,
          distanceKm: report.totalDistanceKm,
          state: nextStateValue,
          lastUpdatedAt: nowIso,
          faultFlag: !report.continuityOk
            ? 'loss-of-signal'
            : !serialMatches
              ? 'incorrect-serial-number'
              : existing.faultFlag ?? null,
        };
      }
    }
  }

  return {
    nextState: {
      ...baseState,
      onus: updatedOnus,
    },
    discoveredCount,
    opticalReports,
  };
}

export interface GponServiceVerificationResult {
  passed: boolean;
  steps: Array<{
    step: string;
    ok: boolean;
    detail: string;
  }>;
  summary: string;
  pingSummary?: string;
}

export function verifyGponOnuService(
  project: NetworkProject,
  oltDevice: Device,
  onuRecord: OnuRegistrationRecord,
): GponServiceVerificationResult {
  const oltState = getOrInitOltConfigState(oltDevice);
  const opticalReports = analyzeProjectOpticalPaths(project.devices, project.connections);
  const opticalReport = opticalReports.find(
    (r) => r.oltDeviceId === oltDevice.id && r.onuDeviceId === onuRecord.deviceId,
  );
  const onuDevice = project.devices.find((d) => d.id === onuRecord.deviceId);
  const hwSerial = onuDevice ? deterministicOnuSerial(onuDevice) : onuRecord.serialNumber;
  const serialMatch =
    !onuRecord.expectedSerialNumber ||
    onuRecord.expectedSerialNumber.toUpperCase() === hwSerial.toUpperCase();

  const lineProfile = oltState.lineProfiles.find((p) => p.id === onuRecord.lineProfileId);
  const svcProfile = oltState.serviceProfiles.find((p) => p.id === onuRecord.serviceProfileId);

  const steps: GponServiceVerificationResult['steps'] = [];

  // 1. Optical link continuity & power budget
  const opticalOk = Boolean(
    opticalReport && opticalReport.continuityOk && opticalReport.budgetStatus !== 'fail',
  );
  steps.push({
    step: 'Optical Path & Power Budget',
    ok: opticalOk,
    detail: opticalReport
      ? opticalReport.budgetSummary
      : 'No optical fiber path traced from OLT to this ONU.',
  });

  // 2. PLOAM serial authorization & registration
  const regOk = onuRecord.authorized && serialMatch && onuRecord.state === 'registered';
  steps.push({
    step: 'PLOAM Authorization & Ranging',
    ok: regOk,
    detail: !serialMatch
      ? `Serial mismatch: OLT expects ${onuRecord.expectedSerialNumber}, hardware reports ${hwSerial}.`
      : !onuRecord.authorized
        ? 'ONU serial is not authorized on OLT PON port.'
        : `ONU-ID ${onuRecord.onuId} registered on ${onuRecord.ponPortName} (${hwSerial}).`,
  });

  // 3. OMCI line & service profiles
  const hasServiceProfileMismatch = onuRecord.faultFlag === 'incorrect-service-profile';
  const profilesOk = Boolean(lineProfile && svcProfile && !hasServiceProfileMismatch);
  steps.push({
    step: 'OMCI Line & Service Profiles',
    ok: profilesOk,
    detail: hasServiceProfileMismatch
      ? 'Service profile mismatch: ONU UNI port mode does not match subscriber CPE.'
      : lineProfile && svcProfile
        ? `Applied ${lineProfile.name} (T-CONT ${lineProfile.tcontId}/GEM ${lineProfile.gemPortId}) + ${svcProfile.name} (${svcProfile.mode}).`
        : 'Assign both a Line Profile and Service Profile.',
  });

  // 4. VLAN Mapping
  const vlanOk =
    onuRecord.vlanMapping.customerVlan >= 1 &&
    onuRecord.vlanMapping.serviceVlan >= 1 &&
    onuRecord.faultFlag !== 'wrong-vlan';
  steps.push({
    step: 'Service Port VLAN Mapping',
    ok: vlanOk,
    detail:
      onuRecord.faultFlag === 'wrong-vlan'
        ? `Wrong VLAN mapping (S-VLAN ${onuRecord.vlanMapping.serviceVlan} isolated from ISP uplink).`
        : `C-VLAN ${onuRecord.vlanMapping.customerVlan} <-> S-VLAN ${onuRecord.vlanMapping.serviceVlan} (CoS ${onuRecord.vlanMapping.cosPriority}).`,
  });

  // 5. Upstream IP reachability check using deterministic simulation engine if endpoints have IPv4
  let pingSummary: string | undefined;
  let ipOk = true;
  if (opticalOk && regOk && profilesOk && vlanOk) {
    // Find an upstream core/ISP router or OLT management/uplink IP and downstream host/router IP
    const upstreamTargets = project.devices.filter(
      (d) =>
        (d.modelId === 'rtr-core' || d.modelId === 'rtr-isp' || d.modelId === 'rtr-edge') &&
        d.interfaces.some((i) => Boolean(i.ipAddress)),
    );
    const upstreamIp = upstreamTargets[0]?.interfaces.find((i) => Boolean(i.ipAddress))?.ipAddress;

    // Walk downstream from ONU to find a customer device / home router with IP
    const downstreamHost = findNearestIpDeviceFrom(project, onuDevice?.id);
    if (downstreamHost && upstreamIp) {
      const simRes = runPingSimulation(project, {
        sourceDeviceId: downstreamHost.id,
        target: upstreamIp,
        count: 1,
      });
      ipOk = simRes.status === 'completed';
      pingSummary = simRes.summary;
      steps.push({
        step: 'End-to-End Service Connectivity (Deterministic Simulator)',
        ok: ipOk,
        detail: `${downstreamHost.hostname} -> ${upstreamTargets[0].hostname} (${upstreamIp}): ${simRes.summary}`,
      });
    } else {
      steps.push({
        step: 'End-to-End Service Verification',
        ok: true,
        detail:
          'Simulated GPON control-plane & optical bearer verified ready (no downstream/upstream IPv4 pair configured for ICMP probe).',
      });
    }
  } else {
    ipOk = false;
    steps.push({
      step: 'End-to-End Service Connectivity',
      ok: false,
      detail: 'Blocked until optical path, PLOAM registration, OMCI profile, and VLAN mapping pass.',
    });
  }

  const passed = steps.every((s) => s.ok);
  return {
    passed,
    steps,
    pingSummary,
    summary: passed
      ? `Service verified for ${onuRecord.deviceName} (${onuRecord.serialNumber}) on ${onuRecord.ponPortName}.`
      : `Service verification failed for ${onuRecord.deviceName}: resolve failed optical/provisioning steps.`,
  };
}

function findNearestIpDeviceFrom(project: NetworkProject, startId?: string): Device | undefined {
  if (!startId) return undefined;
  const deviceMap = new Map(project.devices.map((d) => [d.id, d]));
  const visited = new Set<string>([startId]);
  const queue: string[] = [startId];

  while (queue.length > 0) {
    const id = queue.shift()!;
    const dev = deviceMap.get(id);
    if (!dev) continue;
    if (
      dev.id !== startId &&
      dev.category !== 'isp-gpon' &&
      dev.category !== 'switch' &&
      dev.interfaces.some((i) => Boolean(i.ipAddress))
    ) {
      return dev;
    }
    for (const conn of project.connections) {
      if (conn.status !== 'active') continue;
      const peerId =
        conn.source.deviceId === id
          ? conn.target.deviceId
          : conn.target.deviceId === id
            ? conn.source.deviceId
            : null;
      if (!peerId || visited.has(peerId)) continue;
      const peer = deviceMap.get(peerId);
      if (!peer) continue;
      // Only walk toward downstream customer gear (not back up toward OLT)
      if (peer.modelId === 'gpon-olt' || peer.modelId.startsWith('gpon-splitter') || peer.modelId === 'gpon-fdb') {
        continue;
      }
      visited.add(peerId);
      queue.push(peerId);
    }
  }
  return undefined;
}

export function applyOnuVlanAndProfileDefaults(
  record: OnuRegistrationRecord,
  patch: Partial<{
    authorized: boolean;
    state: OnuRegistrationRecord['state'];
    authStage: OnuRegistrationRecord['authStage'];
    expectedSerialNumber: string;
    lineProfileId: string;
    serviceProfileId: string;
    bandwidthProfileId: string;
    vlanMapping: PonVlanMapping;
    faultFlag: GponFaultKind | null;
  }>,
): OnuRegistrationRecord {
  return {
    ...record,
    ...patch,
    lastUpdatedAt: new Date().toISOString(),
  };
}
