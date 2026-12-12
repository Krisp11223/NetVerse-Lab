import type {
  Connection,
  Device,
  GponFaultKind,
  GponOnuOpticalPathReport,
  GponOpticalPathHop,
  OpticalBudgetInput,
  OpticalBudgetResult,
  OpticalBudgetStatus,
} from '../../types';

export const STANDARD_SPLITTER_LOSS_DB: Record<string, number> = {
  '1:2': 3.7,
  '1:4': 7.3,
  '1:8': 10.5,
  '1:16': 13.8,
  '1:32': 17.2,
  '1:64': 20.5,
};

export const GPON_OPTICAL_CLASS_PRESETS: Array<{
  id: 'B+' | 'C+' | 'C++';
  label: string;
  txPowerDbm: number;
  onuSensitivityDbm: number;
  overloadMaxDbm: number;
  maxBudgetDb: number;
}> = [
  {
    id: 'B+',
    label: 'ITU-T G.984 Class B+ (28 dB budget)',
    txPowerDbm: 3.0,
    onuSensitivityDbm: -27.0,
    overloadMaxDbm: -8.0,
    maxBudgetDb: 28.0,
  },
  {
    id: 'C+',
    label: 'ITU-T G.984 Class C+ (32 dB budget)',
    txPowerDbm: 5.0,
    onuSensitivityDbm: -30.0,
    overloadMaxDbm: -8.0,
    maxBudgetDb: 32.0,
  },
  {
    id: 'C++',
    label: 'Extended Class C++ (35 dB budget)',
    txPowerDbm: 6.5,
    onuSensitivityDbm: -30.0,
    overloadMaxDbm: -8.0,
    maxBudgetDb: 35.0,
  },
];

export const DEFAULT_OPTICAL_BUDGET_INPUT: OpticalBudgetInput = {
  oltTransmitPowerDbm: 3.5,
  fiberLengthKm: 8.5,
  fiberAttenuationDbPerKm: 0.35,
  connectorCount: 4,
  lossPerConnectorDb: 0.3,
  spliceCount: 4,
  lossPerSpliceDb: 0.1,
  splitterInsertionLossDb: 10.5,
  additionalOpticalLossesDb: 1.5,
  onuReceiverSensitivityDbm: -28.0,
  passMarginDb: 3.0,
  warningMarginDb: 0.0,
  overloadMaxDbm: -8.0,
};

function round2(value: number): number {
  return Number(value.toFixed(2));
}

export function calculateOpticalBudget(input: OpticalBudgetInput): OpticalBudgetResult {
  const numericFields: Array<[string, number]> = [
    ['OLT transmit power', input.oltTransmitPowerDbm],
    ['Fiber length (km)', input.fiberLengthKm],
    ['Fiber attenuation (dB/km)', input.fiberAttenuationDbPerKm],
    ['Connector count', input.connectorCount],
    ['Loss per connector (dB)', input.lossPerConnectorDb],
    ['Splice count', input.spliceCount],
    ['Loss per splice (dB)', input.lossPerSpliceDb],
    ['Splitter insertion loss (dB)', input.splitterInsertionLossDb],
    ['Additional optical losses (dB)', input.additionalOpticalLossesDb],
    ['ONU receiver sensitivity (dBm)', input.onuReceiverSensitivityDbm],
  ];

  for (const [label, val] of numericFields) {
    if (!Number.isFinite(val)) {
      return {
        valid: false,
        error: `${label} must be a valid finite number.`,
        fiberLossDb: 0,
        connectorLossesDb: 0,
        spliceLossesDb: 0,
        splitterInsertionLossDb: 0,
        additionalOpticalLossesDb: 0,
        totalOpticalLossDb: 0,
        estimatedReceivedPowerDbm: 0,
        opticalMarginDb: 0,
        status: 'fail',
        statusReason: `Invalid input for ${label}.`,
      };
    }
  }

  if (
    input.fiberLengthKm < 0 ||
    input.fiberAttenuationDbPerKm < 0 ||
    input.connectorCount < 0 ||
    input.lossPerConnectorDb < 0 ||
    input.spliceCount < 0 ||
    input.lossPerSpliceDb < 0 ||
    input.splitterInsertionLossDb < 0 ||
    input.additionalOpticalLossesDb < 0
  ) {
    return {
      valid: false,
      error: 'Fiber distance, counts, and loss parameters cannot be negative.',
      fiberLossDb: 0,
      connectorLossesDb: 0,
      spliceLossesDb: 0,
      splitterInsertionLossDb: 0,
      additionalOpticalLossesDb: 0,
      totalOpticalLossDb: 0,
      estimatedReceivedPowerDbm: 0,
      opticalMarginDb: 0,
      status: 'fail',
      statusReason: 'Negative loss or length parameters are invalid.',
    };
  }

  if (input.oltTransmitPowerDbm < -10 || input.oltTransmitPowerDbm > 15) {
    return {
      valid: false,
      error: 'OLT transmit power should be between -10 dBm and +15 dBm.',
      fiberLossDb: 0,
      connectorLossesDb: 0,
      spliceLossesDb: 0,
      splitterInsertionLossDb: 0,
      additionalOpticalLossesDb: 0,
      totalOpticalLossDb: 0,
      estimatedReceivedPowerDbm: 0,
      opticalMarginDb: 0,
      status: 'fail',
      statusReason: 'OLT Tx power out of realistic GPON range (-10 to +15 dBm).',
    };
  }

  if (input.onuReceiverSensitivityDbm > -5 || input.onuReceiverSensitivityDbm < -40) {
    return {
      valid: false,
      error: 'ONU receiver sensitivity should be between -40 dBm and -5 dBm.',
      fiberLossDb: 0,
      connectorLossesDb: 0,
      spliceLossesDb: 0,
      splitterInsertionLossDb: 0,
      additionalOpticalLossesDb: 0,
      totalOpticalLossDb: 0,
      estimatedReceivedPowerDbm: 0,
      opticalMarginDb: 0,
      status: 'fail',
      statusReason: 'ONU sensitivity out of realistic GPON range (-40 to -5 dBm).',
    };
  }

  const fiberLossDb = round2(input.fiberLengthKm * input.fiberAttenuationDbPerKm);
  const connectorLossesDb = round2(input.connectorCount * input.lossPerConnectorDb);
  const spliceLossesDb = round2(input.spliceCount * input.lossPerSpliceDb);
  const splitterInsertionLossDb = round2(input.splitterInsertionLossDb);
  const additionalOpticalLossesDb = round2(input.additionalOpticalLossesDb);

  const totalOpticalLossDb = round2(
    fiberLossDb +
      connectorLossesDb +
      spliceLossesDb +
      splitterInsertionLossDb +
      additionalOpticalLossesDb,
  );

  const estimatedReceivedPowerDbm = round2(
    input.oltTransmitPowerDbm - totalOpticalLossDb,
  );
  const opticalMarginDb = round2(
    estimatedReceivedPowerDbm - input.onuReceiverSensitivityDbm,
  );

  const passMarginDb = input.passMarginDb ?? 3.0;
  const warningMarginDb = input.warningMarginDb ?? 0.0;
  const overloadMaxDbm = input.overloadMaxDbm ?? -8.0;

  let status: OpticalBudgetStatus = 'pass';
  let statusReason = `Rx power (${estimatedReceivedPowerDbm} dBm) exceeds sensitivity with +${opticalMarginDb} dB margin.`;

  if (estimatedReceivedPowerDbm > overloadMaxDbm) {
    status = 'fail';
    statusReason = `Optical overload risk: Rx power (${estimatedReceivedPowerDbm} dBm) exceeds overload ceiling (${overloadMaxDbm} dBm). Add optical attenuators.`;
  } else if (opticalMarginDb < warningMarginDb) {
    status = 'fail';
    statusReason = `Signal below ONU sensitivity (${estimatedReceivedPowerDbm} dBm < ${input.onuReceiverSensitivityDbm} dBm; margin ${opticalMarginDb} dB).`;
  } else if (opticalMarginDb < passMarginDb) {
    status = 'warning';
    statusReason = `Tight optical margin (+${opticalMarginDb} dB < +${passMarginDb} dB target). Aging or splice drift could cause LOS.`;
  }

  return {
    valid: true,
    fiberLossDb,
    connectorLossesDb,
    spliceLossesDb,
    splitterInsertionLossDb,
    additionalOpticalLossesDb,
    totalOpticalLossDb,
    estimatedReceivedPowerDbm,
    opticalMarginDb,
    status,
    statusReason,
  };
}

function isPassiveOpticalDevice(device: Device): boolean {
  return (
    device.modelId.startsWith('gpon-splitter') ||
    device.modelId === 'gpon-odf' ||
    device.modelId === 'gpon-fdb' ||
    device.modelId === 'gpon-ftp'
  );
}

function getDeviceOpticalInsertionLoss(device: Device): number {
  const cfg = device.config ?? {};
  if (typeof cfg.insertionLossDb === 'number' && Number.isFinite(cfg.insertionLossDb)) {
    return Math.max(0, cfg.insertionLossDb);
  }
  if (typeof cfg.connectorLossDb === 'number' && Number.isFinite(cfg.connectorLossDb)) {
    return Math.max(0, cfg.connectorLossDb);
  }
  if (device.modelId === 'gpon-splitter-1x2') return 3.7;
  if (device.modelId === 'gpon-splitter-1x4') return 7.3;
  if (device.modelId === 'gpon-splitter-1x8') return 10.5;
  if (device.modelId === 'gpon-splitter-1x16') return 13.8;
  if (device.modelId === 'gpon-splitter-1x32') return 17.2;
  if (device.modelId === 'gpon-odf') return 0.3;
  if (device.modelId === 'gpon-fdb') return 0.4;
  if (device.modelId === 'gpon-ftp') return 0.25;
  return 0;
}

function getConnectionOpticalLossAndDistance(conn: Connection): {
  lossDb: number;
  distanceKm: number;
} {
  const lengthMeters =
    typeof conn.lengthMeters === 'number' && Number.isFinite(conn.lengthMeters)
      ? Math.max(0, conn.lengthMeters)
      : conn.cableType === 'pon-feeder'
        ? 3500
        : conn.cableType === 'pon-distribution'
          ? 1200
          : conn.cableType === 'pon-drop'
            ? 250
            : 500;
  const distanceKm = round2(lengthMeters / 1000);
  const explicitAtten =
    typeof conn.attenuationDb === 'number' && Number.isFinite(conn.attenuationDb)
      ? Math.max(0, conn.attenuationDb)
      : null;

  // Use explicit attenuation override if configured higher than base or normal 0.35 dB/km + 0.3 dB connector
  const distanceLoss = round2(distanceKm * 0.35);
  const lossDb =
    explicitAtten !== null
      ? round2(Math.max(explicitAtten, distanceLoss))
      : round2(distanceLoss + 0.3);

  return { lossDb, distanceKm };
}

/**
 * Walks the actual workspace topology graph from every GPON OLT PON port across
 * feeder fiber, splitters, ODFs, FAT/FDB enclosures, and drop cables down to
 * every reachable or blocked ONU/ONT.
 */
export function analyzeProjectOpticalPaths(
  devices: Device[],
  connections: Connection[],
): GponOnuOpticalPathReport[] {
  const deviceMap = new Map(devices.map((d) => [d.id, d]));
  const olts = devices.filter((d) => d.modelId === 'gpon-olt');
  const onus = devices.filter(
    (d) => d.modelId === 'gpon-onu' || d.modelId === 'gpon-ont',
  );

  if (olts.length === 0 || onus.length === 0) {
    return [];
  }

  const reports: GponOnuOpticalPathReport[] = [];

  for (const olt of olts) {
    const oltCfg = (olt.config ?? {}) as Record<string, unknown>;
    const gponState = oltCfg.gponOlt as
      | { txPowerDbm?: number; rxSensitivityDbm?: number; overloadMaxDbm?: number }
      | undefined;
    const oltTxDbm =
      typeof gponState?.txPowerDbm === 'number'
        ? gponState.txPowerDbm
        : typeof oltCfg.txPowerDbm === 'number'
          ? oltCfg.txPowerDbm
          : 3.5;
    const onuSensitivityDbm =
      typeof gponState?.rxSensitivityDbm === 'number'
        ? gponState.rxSensitivityDbm
        : -28.0;
    const overloadMaxDbm =
      typeof gponState?.overloadMaxDbm === 'number' ? gponState.overloadMaxDbm : -8.0;

    const ponInterfaces = olt.interfaces.filter((i) => i.medium === 'pon');

    // BFS across all connections starting from each PON port
    const discoveredFromOlt = new Map<
      string,
      {
        oltPonPort: string;
        hops: GponOpticalPathHop[];
        continuityOk: boolean;
        continuityIssue?: string;
        totalDistanceKm: number;
        totalSplitterLossDb: number;
        totalFiberAndConnectorLossDb: number;
      }
    >();

    for (const ponIface of ponInterfaces) {
      const queue: Array<{
        device: Device;
        incomingIfaceId: string | null;
        hops: GponOpticalPathHop[];
        continuityOk: boolean;
        continuityIssue?: string;
        totalDistanceKm: number;
        totalSplitterLossDb: number;
        totalFiberAndConnectorLossDb: number;
        cumulativeLossDb: number;
        visited: Set<string>;
      }> = [
        {
          device: olt,
          incomingIfaceId: ponIface.id,
          hops: [
            {
              deviceId: olt.id,
              deviceName: olt.hostname,
              modelId: olt.modelId,
              role: `OLT (${ponIface.name})`,
              lossAddedDb: 0,
              cumulativeLossDb: 0,
            },
          ],
          continuityOk: olt.powerState === 'on' && ponIface.adminState === 'up',
          continuityIssue:
            olt.powerState !== 'on'
              ? `${olt.hostname} is powered off.`
              : ponIface.adminState !== 'up'
                ? `${olt.hostname} ${ponIface.name} is administratively shut down.`
                : undefined,
          totalDistanceKm: 0,
          totalSplitterLossDb: 0,
          totalFiberAndConnectorLossDb: 0,
          cumulativeLossDb: 0,
          visited: new Set([olt.id]),
        },
      ];

      while (queue.length > 0) {
        const cur = queue.shift()!;
        const attachedConnections = connections.filter((c) => {
          const isSrc = c.source.deviceId === cur.device.id;
          const isDst = c.target.deviceId === cur.device.id;
          if (!isSrc && !isDst) return false;
          if (cur.device.id === olt.id) {
            const myIfaceId = isSrc ? c.source.interfaceId : c.target.interfaceId;
            return myIfaceId === ponIface.id;
          }
          const myIfaceId = isSrc ? c.source.interfaceId : c.target.interfaceId;
          const myIface = cur.device.interfaces.find((i) => i.id === myIfaceId);
          if (!myIface || (myIface.medium !== 'pon' && myIface.medium !== 'fiber')) return false;
          return myIfaceId !== cur.incomingIfaceId;
        });

        for (const conn of attachedConnections) {
          const isSrc = conn.source.deviceId === cur.device.id;
          const peerId = isSrc ? conn.target.deviceId : conn.source.deviceId;
          const myIfaceId = isSrc ? conn.source.interfaceId : conn.target.interfaceId;
          const peerIfaceId = isSrc ? conn.target.interfaceId : conn.source.interfaceId;
          const myIface = cur.device.interfaces.find((i) => i.id === myIfaceId);
          const peerDev = deviceMap.get(peerId);
          const peerIface = peerDev?.interfaces.find((i) => i.id === peerIfaceId);
          if (!peerDev || !peerIface || cur.visited.has(peerDev.id)) continue;

          const isOpticalPeer =
            isPassiveOpticalDevice(peerDev) ||
            peerDev.modelId === 'gpon-onu' ||
            peerDev.modelId === 'gpon-ont';
          if (!isOpticalPeer) continue;

          const { lossDb: linkLossDb, distanceKm } = getConnectionOpticalLossAndDistance(conn);
          const nodeLossDb = getDeviceOpticalInsertionLoss(peerDev);
          const isSplitter = peerDev.modelId.startsWith('gpon-splitter');

          const nextFiberLoss = round2(cur.totalFiberAndConnectorLossDb + linkLossDb + (isSplitter ? 0 : nodeLossDb));
          const nextSplitterLoss = round2(cur.totalSplitterLossDb + (isSplitter ? nodeLossDb : 0));
          const nextCumLoss = round2(cur.cumulativeLossDb + linkLossDb + nodeLossDb);
          const nextDist = round2(cur.totalDistanceKm + distanceKm);

          let nextContinuity = cur.continuityOk;
          let nextIssue = cur.continuityIssue;

          if (nextContinuity) {
            if (conn.status !== 'active') {
              nextContinuity = false;
              nextIssue = `Fiber link ${cur.device.hostname} <-> ${peerDev.hostname} is ${conn.status}.`;
            } else if (myIface && myIface.adminState !== 'up') {
              nextContinuity = false;
              nextIssue = `Interface ${cur.device.hostname} ${myIface.name} is down.`;
            } else if (peerDev.powerState !== 'on') {
              nextContinuity = false;
              nextIssue = `${peerDev.hostname} is powered off.`;
            } else if (peerIface.adminState !== 'up') {
              nextContinuity = false;
              nextIssue = `Interface ${peerDev.hostname} ${peerIface.name} is down.`;
            }
          }

          const nextHops: GponOpticalPathHop[] = [
            ...cur.hops,
            {
              deviceId: peerDev.id,
              deviceName: peerDev.hostname,
              modelId: peerDev.modelId,
              role: isSplitter
                ? `Splitter (${String(peerDev.config?.splitRatio ?? 'PLC')})`
                : peerDev.modelId === 'gpon-odf'
                  ? 'ODF Patch'
                  : peerDev.modelId === 'gpon-fdb'
                    ? 'FAT / FDB'
                    : peerDev.modelId === 'gpon-ftp'
                      ? 'Wall FTP'
                      : 'Subscriber ONU/ONT',
              lossAddedDb: round2(linkLossDb + nodeLossDb),
              cumulativeLossDb: nextCumLoss,
              connectionId: conn.id,
              linkStatus: conn.status,
              distanceKm,
            },
          ];

          if (peerDev.modelId === 'gpon-onu' || peerDev.modelId === 'gpon-ont') {
            const existing = discoveredFromOlt.get(peerDev.id);
            if (!existing || (nextContinuity && !existing.continuityOk)) {
              discoveredFromOlt.set(peerDev.id, {
                oltPonPort: ponIface.name,
                hops: nextHops,
                continuityOk: nextContinuity,
                continuityIssue: nextIssue,
                totalDistanceKm: nextDist,
                totalSplitterLossDb: nextSplitterLoss,
                totalFiberAndConnectorLossDb: nextFiberLoss,
              });
            }
            continue;
          }

          const nextVisited = new Set(cur.visited);
          nextVisited.add(peerDev.id);
          queue.push({
            device: peerDev,
            incomingIfaceId: peerIface.id,
            hops: nextHops,
            continuityOk: nextContinuity,
            continuityIssue: nextIssue,
            totalDistanceKm: nextDist,
            totalSplitterLossDb: nextSplitterLoss,
            totalFiberAndConnectorLossDb: nextFiberLoss,
            cumulativeLossDb: nextCumLoss,
            visited: nextVisited,
          });
        }
      }
    }

    for (const onu of onus) {
      const found = discoveredFromOlt.get(onu.id);
      if (!found) continue;

      const onuFault = onu.config?.gponFault as GponFaultKind | undefined;
      const totalLoss = round2(found.totalSplitterLossDb + found.totalFiberAndConnectorLossDb);
      const rxPowerDbm = found.continuityOk ? round2(oltTxDbm - totalLoss) : null;
      const marginDb = rxPowerDbm !== null ? round2(rxPowerDbm - onuSensitivityDbm) : null;

      let status: OpticalBudgetStatus = 'pass';
      let summary = '';

      if (!found.continuityOk || rxPowerDbm === null || marginDb === null || onuFault === 'loss-of-signal' || onuFault === 'fiber-cut') {
        status = 'fail';
        summary = found.continuityIssue ?? 'Loss of Signal (LOS): optical carrier interrupted along ODN path.';
      } else if (rxPowerDbm > overloadMaxDbm) {
        status = 'fail';
        summary = `Optical overload (${rxPowerDbm} dBm > ${overloadMaxDbm} dBm ceiling).`;
      } else if (marginDb < 0) {
        status = 'fail';
        summary = `Rx ${rxPowerDbm} dBm below ONU sensitivity (${onuSensitivityDbm} dBm); margin ${marginDb} dB.`;
      } else if (marginDb < 3.0) {
        status = 'warning';
        summary = `Marginal optical budget: Rx ${rxPowerDbm} dBm (+${marginDb} dB margin < +3.0 dB target).`;
      } else {
        status = 'pass';
        summary = `Nominal optical link: Rx ${rxPowerDbm} dBm (+${marginDb} dB margin).`;
      }

      reports.push({
        oltDeviceId: olt.id,
        oltName: olt.hostname,
        oltPonPort: found.oltPonPort,
        onuDeviceId: onu.id,
        onuName: onu.hostname,
        onuModelId: onu.modelId,
        continuityOk: found.continuityOk && onuFault !== 'loss-of-signal' && onuFault !== 'fiber-cut',
        continuityIssue: found.continuityIssue,
        hops: found.hops,
        totalDistanceKm: found.totalDistanceKm,
        totalSplitterLossDb: found.totalSplitterLossDb,
        totalFiberAndConnectorLossDb: found.totalFiberAndConnectorLossDb,
        totalOpticalLossDb: totalLoss,
        oltTxPowerDbm: oltTxDbm,
        estimatedRxPowerDbm: rxPowerDbm,
        onuSensitivityDbm,
        opticalMarginDb: marginDb,
        budgetStatus: status,
        budgetSummary: summary,
      });
    }
  }

  return reports;
}
