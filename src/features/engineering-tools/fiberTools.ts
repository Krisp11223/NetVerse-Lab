import {
  DEFAULT_OPTICAL_BUDGET_INPUT,
  GPON_OPTICAL_CLASS_PRESETS,
  STANDARD_SPLITTER_LOSS_DB,
  calculateOpticalBudget,
} from '../gpon';
import type { OpticalSplitterRatio } from '../../types';

export {
  DEFAULT_OPTICAL_BUDGET_INPUT,
  GPON_OPTICAL_CLASS_PRESETS,
  STANDARD_SPLITTER_LOSS_DB,
  calculateOpticalBudget,
};

export interface FiberAttenuationInput {
  lengthKm: number;
  attenuationDbPerKm: number;
  spliceCount: number;
  spliceLossDb: number;
  connectorCount: number;
  connectorLossDb: number;
  extraMarginDb: number;
}

export interface FiberAttenuationResult {
  ok: boolean;
  error?: string;
  fiberLossDb: number;
  spliceLossTotalDb: number;
  connectorLossTotalDb: number;
  totalAttenuationDb: number;
}

export function calculateFiberAttenuation(input: FiberAttenuationInput): FiberAttenuationResult {
  const nums = [
    input.lengthKm,
    input.attenuationDbPerKm,
    input.spliceCount,
    input.spliceLossDb,
    input.connectorCount,
    input.connectorLossDb,
    input.extraMarginDb,
  ];
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
    return {
      ok: false,
      error: 'All fiber length, attenuation, splice, connector, and margin inputs must be >= 0.',
      fiberLossDb: 0,
      spliceLossTotalDb: 0,
      connectorLossTotalDb: 0,
      totalAttenuationDb: 0,
    };
  }
  const fiberLossDb = Number((input.lengthKm * input.attenuationDbPerKm).toFixed(3));
  const spliceLossTotalDb = Number((input.spliceCount * input.spliceLossDb).toFixed(3));
  const connectorLossTotalDb = Number((input.connectorCount * input.connectorLossDb).toFixed(3));
  const totalAttenuationDb = Number(
    (fiberLossDb + spliceLossTotalDb + connectorLossTotalDb + input.extraMarginDb).toFixed(3),
  );
  return {
    ok: true,
    fiberLossDb,
    spliceLossTotalDb,
    connectorLossTotalDb,
    totalAttenuationDb,
  };
}

export function calculateCascadedSplitterLoss(
  stage1: OpticalSplitterRatio,
  stage2?: OpticalSplitterRatio | 'none',
): {
  ok: boolean;
  totalSplitFactor: number;
  theoreticalIdealDb: number;
  practicalLossDb: number;
  perStageSummary: string;
} {
  const ratioMap: Record<OpticalSplitterRatio, number> = {
    '1:2': 2,
    '1:4': 4,
    '1:8': 8,
    '1:16': 16,
    '1:32': 32,
  };
  const f1 = ratioMap[stage1];
  const f2 = stage2 && stage2 !== 'none' ? ratioMap[stage2] : 1;
  const totalFactor = f1 * f2;
  const theoreticalIdealDb = Number((10 * Math.log10(totalFactor)).toFixed(2));
  const l1 = STANDARD_SPLITTER_LOSS_DB[stage1];
  const l2 = stage2 && stage2 !== 'none' ? STANDARD_SPLITTER_LOSS_DB[stage2] : 0;
  const practicalLossDb = Number((l1 + l2).toFixed(2));
  return {
    ok: true,
    totalSplitFactor: totalFactor,
    theoreticalIdealDb,
    practicalLossDb,
    perStageSummary:
      stage2 && stage2 !== 'none'
        ? `${stage1} (${l1} dB) + ${stage2} (${l2} dB) = 1:${totalFactor}`
        : `${stage1} (${l1} dB)`,
  };
}

export function convertDbmToMw(dbm: number): { ok: boolean; error?: string; mw?: number } {
  if (!Number.isFinite(dbm) || dbm < -80 || dbm > 40) {
    return { ok: false, error: 'Optical power (dBm) must be a finite number between -80 and +40 dBm.' };
  }
  const mw = Math.pow(10, dbm / 10);
  return { ok: true, mw };
}

export function convertMwToDbm(mw: number): { ok: boolean; error?: string; dbm?: number } {
  if (!Number.isFinite(mw) || mw <= 0 || mw > 10000) {
    return { ok: false, error: 'Optical power (mW) must be strictly > 0 and <= 10,000 mW.' };
  }
  const dbm = 10 * Math.log10(mw);
  return { ok: true, dbm: Number(dbm.toFixed(4)) };
}
