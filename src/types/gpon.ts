export type OpticalBudgetStatus = 'pass' | 'warning' | 'fail';

export type OpticalSplitterRatio = '1:2' | '1:4' | '1:8' | '1:16' | '1:32';

export interface OpticalBudgetInput {
  oltTransmitPowerDbm: number;
  fiberLengthKm: number;
  fiberAttenuationDbPerKm: number;
  connectorCount: number;
  lossPerConnectorDb: number;
  spliceCount: number;
  lossPerSpliceDb: number;
  splitterInsertionLossDb: number;
  additionalOpticalLossesDb: number;
  onuReceiverSensitivityDbm: number;
  passMarginDb?: number;
  warningMarginDb?: number;
  overloadMaxDbm?: number;
}

export interface OpticalBudgetResult {
  valid: boolean;
  error?: string;
  fiberLossDb: number;
  connectorLossesDb: number;
  spliceLossesDb: number;
  splitterInsertionLossDb: number;
  additionalOpticalLossesDb: number;
  totalOpticalLossDb: number;
  estimatedReceivedPowerDbm: number;
  opticalMarginDb: number;
  status: OpticalBudgetStatus;
  statusReason: string;
}

export type OnuLifecycleState =
  | 'discovered'
  | 'authorized'
  | 'registered'
  | 'los'
  | 'offline';

export type OnuAuthStage =
  | 'discovered'
  | 'ploam-ranging'
  | 'omci-mib-sync'
  | 'service-active';

export interface PonLineProfile {
  id: string;
  name: string;
  tcontId: number;
  gemPortId: number;
  bandwidthProfileId: string;
  description: string;
}

export interface PonServiceProfile {
  id: string;
  name: string;
  mode: 'bridge' | 'router';
  uniPortCount: number;
  serviceType: 'internet' | 'voip' | 'iptv' | 'triple-play';
  description: string;
}

export interface PonBandwidthProfile {
  id: string;
  name: string;
  assuredMbps: number;
  maxDownstreamMbps: number;
  maxUpstreamMbps: number;
  dbaType: 'Type 1 (Fixed)' | 'Type 2 (Assured)' | 'Type 3 (Non-Assured)' | 'Type 4 (Best-Effort)';
}

export interface PonVlanMapping {
  customerVlan: number;
  serviceVlan: number;
  gemPortId: number;
  cosPriority: number;
}

export interface OnuRegistrationRecord {
  id: string;
  deviceId?: string;
  deviceName: string;
  serialNumber: string;
  expectedSerialNumber?: string;
  loid?: string;
  vendorId: string;
  ponPortName: string;
  onuId: number;
  state: OnuLifecycleState;
  authStage: OnuAuthStage;
  authorized: boolean;
  lineProfileId: string;
  serviceProfileId: string;
  bandwidthProfileId: string;
  vlanMapping: PonVlanMapping;
  txOpticalDbm: number;
  rxOpticalDbm: number | null;
  distanceKm: number;
  lastUpdatedAt: string;
  faultFlag?: GponFaultKind | null;
}

export interface GponOltConfigState {
  txPowerDbm: number;
  rxSensitivityDbm: number;
  overloadMaxDbm: number;
  ponPorts: Record<
    string,
    {
      adminState: 'up' | 'down';
      wavelengthNm: '1490nm DS / 1310nm US';
      maxSplitRatio: '1:32' | '1:64' | '1:128';
      description: string;
    }
  >;
  lineProfiles: PonLineProfile[];
  serviceProfiles: PonServiceProfile[];
  bandwidthProfiles: PonBandwidthProfile[];
  onus: OnuRegistrationRecord[];
}

export interface GponOpticalPathHop {
  deviceId: string;
  deviceName: string;
  modelId: string;
  role: string;
  lossAddedDb: number;
  cumulativeLossDb: number;
  connectionId?: string;
  linkStatus?: string;
  distanceKm?: number;
}

export interface GponOnuOpticalPathReport {
  oltDeviceId: string;
  oltName: string;
  oltPonPort: string;
  onuDeviceId: string;
  onuName: string;
  onuModelId: string;
  continuityOk: boolean;
  continuityIssue?: string;
  hops: GponOpticalPathHop[];
  totalDistanceKm: number;
  totalSplitterLossDb: number;
  totalFiberAndConnectorLossDb: number;
  totalOpticalLossDb: number;
  oltTxPowerDbm: number;
  estimatedRxPowerDbm: number | null;
  onuSensitivityDbm: number;
  opticalMarginDb: number | null;
  budgetStatus: OpticalBudgetStatus;
  budgetSummary: string;
}

export type GponFaultKind =
  | 'loss-of-signal'
  | 'high-attenuation'
  | 'unregistered-onu'
  | 'incorrect-serial-number'
  | 'wrong-vlan'
  | 'incorrect-service-profile'
  | 'fiber-cut'
  | 'splitter-loss'
  | 'connector-problems';
