import {
  Activity,
  AlertTriangle,
  Cable,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Layers,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  DEFAULT_OPTICAL_BUDGET_INPUT,
  GPON_FAULT_CATALOG,
  GPON_OPTICAL_CLASS_PRESETS,
  STANDARD_SPLITTER_LOSS_DB,
  analyzeProjectOpticalPaths,
  applyOnuVlanAndProfileDefaults,
  calculateOpticalBudget,
  deterministicOnuSerial,
  discoverOnusForOlt,
  getOrInitOltConfigState,
  verifyGponOnuService,
  type GponServiceVerificationResult,
} from '../features/gpon';
import { useProjectsStore, useSimulationStore } from '../store';
import type { GponFaultKind, GponOltConfigState, OpticalBudgetInput } from '../types';
import { cn, createId } from '../utilities';

type GponTabId =
  | 'topology'
  | 'olt'
  | 'provisioning'
  | 'budget'
  | 'troubleshooting';

const GPON_TABS: Array<{ id: GponTabId; label: string }> = [
  { id: 'topology', label: 'Topology & Optical Paths' },
  { id: 'olt', label: 'OLT Management' },
  { id: 'provisioning', label: 'ONU Provisioning' },
  { id: 'budget', label: 'Optical Budget Calculator' },
  { id: 'troubleshooting', label: 'GPON Troubleshooting' },
];

export function GponStudioPage() {
  const navigate = useNavigate();
  const activeProject = useProjectsStore((state) => state.activeProject);
  const createProjectFromTemplate = useProjectsStore(
    (state) => state.createProjectFromTemplate,
  );
  const updateDeviceConfigRecord = useProjectsStore(
    (state) => state.updateDeviceConfigRecord,
  );
  const updateDeviceInterfaceConfig = useProjectsStore(
    (state) => state.updateDeviceInterfaceConfig,
  );
  const updateConnectionOpticalSpecs = useProjectsStore(
    (state) => state.updateConnectionOpticalSpecs,
  );
  const setConnectionStatus = useProjectsStore((state) => state.setConnectionStatus);
  const syncActiveProject = useSimulationStore((state) => state.syncActiveProject);

  const [activeTab, setActiveTab] = useState<GponTabId>('topology');
  const [selectedOltId, setSelectedOltId] = useState<string>('');
  const [selectedOnuRegId, setSelectedOnuRegId] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);
  const [verificationResult, setVerificationResult] =
    useState<GponServiceVerificationResult | null>(null);

  const [budgetInput, setBudgetInput] = useState<OpticalBudgetInput>(
    DEFAULT_OPTICAL_BUDGET_INPUT,
  );
  const [selectedFaultKind, setSelectedFaultKind] =
    useState<GponFaultKind>('loss-of-signal');
  const [activeGponFaults, setActiveGponFaults] = useState<
    Array<{
      kind: GponFaultKind;
      title: string;
      connectionId?: string;
      prevConnStatus?: 'active' | 'disconnected' | 'negotiating' | 'fault';
      prevAttenDb?: number;
      deviceId?: string;
      ifaceId?: string;
      prevAdminState?: 'up' | 'down';
      onuRegId?: string;
    }>
  >([]);

  // New Profile quick-creator inputs
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcMode, setNewSvcMode] = useState<'bridge' | 'router'>('bridge');
  const [newBwName, setNewBwName] = useState('');
  const [newBwDownMbps, setNewBwDownMbps] = useState('1000');

  const devices = useMemo(() => activeProject?.devices ?? [], [activeProject]);
  const connections = useMemo(() => activeProject?.connections ?? [], [activeProject]);

  const oltDevices = useMemo(
    () => devices.filter((d) => d.modelId === 'gpon-olt'),
    [devices],
  );
  const onuDevices = useMemo(
    () => devices.filter((d) => d.modelId === 'gpon-onu' || d.modelId === 'gpon-ont'),
    [devices],
  );
  const splitterDevices = useMemo(
    () => devices.filter((d) => d.modelId.startsWith('gpon-splitter')),
    [devices],
  );
  const opticalLinks = useMemo(
    () =>
      connections.filter((c) =>
        ['pon-feeder', 'pon-distribution', 'pon-drop', 'fiber-single-mode'].includes(
          c.cableType,
        ),
      ),
    [connections],
  );

  useEffect(() => {
    if (oltDevices.length === 0) {
      setSelectedOltId('');
      return;
    }
    if (!oltDevices.some((d) => d.id === selectedOltId)) {
      setSelectedOltId(oltDevices[0].id);
    }
  }, [oltDevices, selectedOltId]);

  const selectedOlt = useMemo(
    () => oltDevices.find((d) => d.id === selectedOltId) ?? oltDevices[0],
    [oltDevices, selectedOltId],
  );

  const oltState = useMemo<GponOltConfigState | null>(
    () => (selectedOlt ? getOrInitOltConfigState(selectedOlt) : null),
    [selectedOlt],
  );

  useEffect(() => {
    if (!oltState || oltState.onus.length === 0) {
      setSelectedOnuRegId('');
      return;
    }
    if (!oltState.onus.some((o) => o.id === selectedOnuRegId)) {
      setSelectedOnuRegId(oltState.onus[0].id);
    }
  }, [oltState, selectedOnuRegId]);

  const selectedOnuReg = useMemo(
    () => oltState?.onus.find((o) => o.id === selectedOnuRegId) ?? oltState?.onus[0],
    [oltState, selectedOnuRegId],
  );

  const opticalReports = useMemo(
    () => analyzeProjectOpticalPaths(devices, connections),
    [devices, connections],
  );

  const budgetResult = useMemo(
    () => calculateOpticalBudget(budgetInput),
    [budgetInput],
  );

  const saveOltState = (
    oltId: string,
    nextState: GponOltConfigState,
    summary?: string,
  ) => {
    updateDeviceConfigRecord(
      oltId,
      { gponOlt: nextState, txPowerDbm: nextState.txPowerDbm },
      summary,
      'config',
    );
  };

  const handleLoadFtthTemplate = (templateId: 'ftth-end-to-end' | 'gpon-ftth') => {
    const created = createProjectFromTemplate(templateId);
    if (created) {
      syncActiveProject(created.metadata.id);
      setActiveGponFaults([]);
      setVerificationResult(null);
      setNotice(`Loaded "${created.metadata.name}" into active project workspace.`);
    }
  };

  const handleDiscoverOnus = () => {
    if (!selectedOlt || !activeProject) return;
    const result = discoverOnusForOlt(selectedOlt, activeProject);
    saveOltState(
      selectedOlt.id,
      result.nextState,
      `PLOAM Discovery ran on ${selectedOlt.hostname}: ${result.opticalReports.length} optical ONU path(s) evaluated.`,
    );
    if (result.nextState.onus[0] && !selectedOnuRegId) {
      setSelectedOnuRegId(result.nextState.onus[0].id);
    }
    setNotice(
      `PLOAM Discovery complete on ${selectedOlt.hostname}: ${result.discoveredCount} new ONU(s), ${result.nextState.onus.length} total tracked.`,
    );
  };

  const updateSelectedOnu = (
    updater: (cur: NonNullable<typeof selectedOnuReg>) => NonNullable<typeof selectedOnuReg>,
    summary: string,
  ) => {
    if (!selectedOlt || !oltState || !selectedOnuReg) return;
    const nextOnus = oltState.onus.map((item) =>
      item.id === selectedOnuReg.id ? updater(item) : item,
    );
    saveOltState(selectedOlt.id, { ...oltState, onus: nextOnus }, summary);
  };

  const handleAuthorizeAndRegister = () => {
    if (!selectedOnuReg) return;
    updateSelectedOnu(
      (cur) =>
        applyOnuVlanAndProfileDefaults(cur, {
          authorized: true,
          state: cur.state === 'los' ? 'los' : 'registered',
          authStage: cur.state === 'los' ? 'discovered' : 'service-active',
          faultFlag: cur.faultFlag === 'unregistered-onu' ? null : cur.faultFlag,
        }),
      `Authorized & registered ONU ${selectedOnuReg.deviceName} (${selectedOnuReg.serialNumber}) via PLOAM/OMCI.`,
    );
    setNotice(`Authorized and registered ${selectedOnuReg.deviceName} (ONU-ID ${selectedOnuReg.onuId}).`);
  };

  const handleRunServiceVerify = () => {
    if (!activeProject || !selectedOlt || !selectedOnuReg) return;
    const res = verifyGponOnuService(activeProject, selectedOlt, selectedOnuReg);
    setVerificationResult(res);
    setNotice(res.summary);
  };

  const handleSyncBudgetFromPath = (onuDeviceId: string) => {
    const rep = opticalReports.find((r) => r.onuDeviceId === onuDeviceId);
    if (!rep) return;
    setBudgetInput((prev) => ({
      ...prev,
      oltTransmitPowerDbm: rep.oltTxPowerDbm,
      fiberLengthKm: rep.totalDistanceKm,
      splitterInsertionLossDb: rep.totalSplitterLossDb,
      connectorCount: Math.max(2, rep.hops.length),
      lossPerConnectorDb: 0.3,
      spliceCount: 2,
      lossPerSpliceDb: 0.1,
      additionalOpticalLossesDb: 0,
      onuReceiverSensitivityDbm: rep.onuSensitivityDbm,
    }));
    setNotice(`Synced optical budget calculator from ${rep.oltName} -> ${rep.onuName} path.`);
  };

  const handleInjectGponFault = (kind: GponFaultKind) => {
    if (!activeProject || !selectedOlt) {
      setNotice('Load a GPON topology with an OLT before injecting faults.');
      return;
    }

    // Ensure ONUs are discovered so provisioning faults have a record
    let currentOltState = oltState ?? getOrInitOltConfigState(selectedOlt);
    if (currentOltState.onus.length === 0) {
      const disc = discoverOnusForOlt(selectedOlt, activeProject);
      currentOltState = disc.nextState;
    }
    const targetOnu = currentOltState.onus[0];

    if (kind === 'loss-of-signal') {
      const ponIface = selectedOlt.interfaces.find((i) => i.medium === 'pon');
      if (!ponIface) return;
      updateDeviceInterfaceConfig(
        selectedOlt.id,
        ponIface.id,
        { adminState: 'down' },
        'interface',
      );
      setActiveGponFaults((prev) => [
        ...prev,
        {
          kind,
          title: `LOS (${selectedOlt.hostname} ${ponIface.name} shutdown)`,
          deviceId: selectedOlt.id,
          ifaceId: ponIface.id,
          prevAdminState: ponIface.adminState,
        },
      ]);
      setNotice(`Injected LOS: shut down ${selectedOlt.hostname} ${ponIface.name}.`);
      return;
    }

    if (kind === 'fiber-cut') {
      const ponConn =
        connections.find((c) => c.status === 'active' && c.cableType.startsWith('pon-')) ??
        connections.find((c) => c.status === 'active');
      if (!ponConn) {
        setNotice('No active fiber connection available to cut.');
        return;
      }
      setConnectionStatus(ponConn.id, 'disconnected');
      setActiveGponFaults((prev) => [
        ...prev,
        {
          kind,
          title: `Fiber Cut (${ponConn.label ?? ponConn.cableType})`,
          connectionId: ponConn.id,
          prevConnStatus: ponConn.status,
        },
      ]);
      setNotice(`Injected Fiber Cut on ${ponConn.label ?? ponConn.cableType}.`);
      return;
    }

    if (kind === 'high-attenuation' || kind === 'connector-problems') {
      const ponConn =
        connections.find((c) => c.cableType.startsWith('pon-')) ?? connections[0];
      if (!ponConn) return;
      const prevAtten = ponConn.attenuationDb;
      const injectedLoss = kind === 'high-attenuation' ? 28.5 : 18.0;
      updateConnectionOpticalSpecs(ponConn.id, { attenuationDb: injectedLoss });
      setActiveGponFaults((prev) => [
        ...prev,
        {
          kind,
          title:
            kind === 'high-attenuation'
              ? `High Attenuation (+${injectedLoss} dB on ${ponConn.label ?? ponConn.cableType})`
              : `Contaminated Connector (+${injectedLoss} dB spike)`,
          connectionId: ponConn.id,
          prevAttenDb: prevAtten ?? 0.4,
        },
      ]);
      setNotice(`Injected ${kind} (+${injectedLoss} dB) on ${ponConn.label ?? ponConn.cableType}.`);
      return;
    }

    if (kind === 'splitter-loss') {
      const splitter = splitterDevices[0];
      if (!splitter) {
        setNotice('No optical splitter found in topology.');
        return;
      }
      const prevLoss =
        typeof splitter.config?.insertionLossDb === 'number' ? splitter.config.insertionLossDb : 10.5;
      updateDeviceConfigRecord(
        splitter.id,
        { insertionLossDb: 29.0, splitRatio: '1:64 (Over-Split)' },
        `GPON Fault: Excessive 29.0 dB split loss applied on ${splitter.hostname}.`,
      );
      setActiveGponFaults((prev) => [
        ...prev,
        {
          kind,
          title: `Excessive Splitter Loss (${splitter.hostname}: 29 dB)`,
          deviceId: splitter.id,
          prevAttenDb: prevLoss,
        },
      ]);
      setNotice(`Injected excessive splitter loss (29.0 dB) on ${splitter.hostname}.`);
      return;
    }

    if (!targetOnu) {
      setNotice('Run ONU discovery first so an ONU registration exists.');
      return;
    }

    const nextOnus = currentOltState.onus.map((item) => {
      if (item.id !== targetOnu.id) return item;
      if (kind === 'unregistered-onu') {
        return applyOnuVlanAndProfileDefaults(item, {
          authorized: false,
          state: 'discovered',
          authStage: 'discovered',
          faultFlag: 'unregistered-onu',
        });
      }
      if (kind === 'incorrect-serial-number') {
        return applyOnuVlanAndProfileDefaults(item, {
          expectedSerialNumber: 'NVTC-DEAD0000',
          state: 'offline',
          faultFlag: 'incorrect-serial-number',
        });
      }
      if (kind === 'wrong-vlan') {
        return applyOnuVlanAndProfileDefaults(item, {
          vlanMapping: { ...item.vlanMapping, serviceVlan: 999 },
          faultFlag: 'wrong-vlan',
        });
      }
      return applyOnuVlanAndProfileDefaults(item, {
        faultFlag: 'incorrect-service-profile',
      });
    });

    saveOltState(selectedOlt.id, { ...currentOltState, onus: nextOnus }, `Injected GPON fault: ${kind}.`);
    setActiveGponFaults((prev) => [
      ...prev,
      {
        kind,
        title: `${kind} on ${targetOnu.deviceName}`,
        onuRegId: targetOnu.id,
      },
    ]);
    setNotice(`Injected GPON provisioning fault (${kind}) on ${targetOnu.deviceName}.`);
  };

  const handleRestoreAllGponFaults = () => {
    if (!selectedOlt) return;
    for (const f of activeGponFaults) {
      if (f.connectionId && f.prevConnStatus) {
        setConnectionStatus(f.connectionId, f.prevConnStatus);
      }
      if (f.connectionId && f.prevAttenDb !== undefined) {
        updateConnectionOpticalSpecs(f.connectionId, { attenuationDb: f.prevAttenDb });
      }
      if (f.deviceId && f.ifaceId && f.prevAdminState) {
        updateDeviceInterfaceConfig(
          f.deviceId,
          f.ifaceId,
          { adminState: f.prevAdminState },
          'interface',
        );
      }
      if (f.kind === 'splitter-loss' && f.deviceId && f.prevAttenDb !== undefined) {
        updateDeviceConfigRecord(f.deviceId, { insertionLossDb: f.prevAttenDb, splitRatio: '1:8' });
      }
    }

    if (oltState) {
      const repairedOnus = oltState.onus.map((item) => {
        const hwDev = devices.find((d) => d.id === item.deviceId);
        const hwSerial = hwDev ? deterministicOnuSerial(hwDev) : item.serialNumber;
        return applyOnuVlanAndProfileDefaults(item, {
          authorized: true,
          expectedSerialNumber: hwSerial,
          state: 'registered',
          authStage: 'service-active',
          vlanMapping: { ...item.vlanMapping, serviceVlan: 100 },
          faultFlag: null,
        });
      });
      saveOltState(selectedOlt.id, { ...oltState, onus: repairedOnus }, 'Restored all GPON provisioning & optical defaults.');
    }

    setActiveGponFaults([]);
    setNotice('All GPON optical and provisioning faults restored.');
  };

  const currentFaultInfo =
    GPON_FAULT_CATALOG.find((f) => f.kind === selectedFaultKind) ?? GPON_FAULT_CATALOG[0];

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                Optical Access Engineering
              </span>
              <span aria-hidden="true">·</span>
              <span>Simulated PLOAM / OMCI Educational Workflow</span>
              {activeProject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeProject.metadata.name}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              GPON &amp; FTTH Studio
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Design end-to-end fiber access topologies, manage OLT PON ports and profiles, provision ONUs through guided PLOAM/OMCI steps, calculate optical link budgets, and diagnose FTTH faults.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleLoadFtthTemplate('ftth-end-to-end')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Load Full FTTH Chain</span>
            </button>
            <button
              type="button"
              onClick={() => handleLoadFtthTemplate('gpon-ftth')}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Load GPON Lab 6
            </button>
            <button
              type="button"
              onClick={() => navigate('/workspace')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <span>Workspace</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Summary KPI strip */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">OLTs in Project</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {oltDevices.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">ONUs / ONTs</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {onuDevices.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Optical Splitters &amp; Links</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {splitterDevices.length} / {opticalLinks.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Registered ONUs</p>
            <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {oltState?.onus.filter((o) => o.state === 'registered').length ?? 0}
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-[#111827]">
        {GPON_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors',
              activeTab === tab.id
                ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: TOPOLOGY & OPTICAL PATHS */}
      {activeTab === 'topology' && (
        <div className="space-y-6">
          {/* Reference FTTH Architecture Schematic */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  End-to-End GPON &amp; FTTH Signal Chain
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Backed by real workspace devices and fiber connections in your active topology.
                </p>
              </div>
              <Link
                to="/workspace"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                <span>Edit Topology in Canvas</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-4 overflow-x-auto pb-2">
              <div className="flex min-w-[920px] items-center justify-between gap-2 text-center text-[11px]">
                {[
                  { label: 'Internet', sub: 'Upstream Peer' },
                  { label: 'ISP Core Router', sub: 'BNG / L3 Core' },
                  { label: 'Aggregation SW', sub: '10G Trunk' },
                  { label: 'OLT', sub: '1490nm / 1310nm' },
                  { label: 'Feeder Fiber', sub: 'ODF -> Primary' },
                  { label: 'PLC Splitter', sub: '1:8 / 1:16 / 1:32' },
                  { label: 'Dist. Fiber', sub: 'ODN Trunk' },
                  { label: 'FAT / FDB', sub: 'Access Terminal' },
                  { label: 'Drop Cable', sub: 'Last-Mile' },
                  { label: 'ONU / ONT', sub: 'OMCI / UNI' },
                  { label: 'Home Router', sub: 'NAT / Wi-Fi' },
                  { label: 'Customer Devices', sub: 'PC / Laptop' },
                ].map((stage, idx, arr) => (
                  <div key={stage.label} className="flex items-center gap-1.5">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-[#0B1120]">
                      <p className="font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {stage.label}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {stage.sub}
                      </p>
                    </div>
                    {idx < arr.length - 1 && (
                      <span className="text-slate-400 font-mono" aria-hidden="true">
                        →
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {opticalReports.length === 0 ? (
              <div className="mt-6 rounded-lg border border-dashed border-slate-300 py-10 text-center dark:border-slate-700">
                <Radio className="mx-auto h-7 w-7 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-900 dark:text-white">
                  No OLT-to-ONU optical path found in active project
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                  Load the Full FTTH Chain template above or connect an OLT PON port through optical splitters and fiber links to an ONU or ONT.
                </p>
                <button
                  type="button"
                  onClick={() => handleLoadFtthTemplate('ftth-end-to-end')}
                  className="mt-4 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
                >
                  Load Full FTTH Chain Topology
                </button>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                {opticalReports.map((report) => (
                  <div
                    key={`${report.oltDeviceId}:${report.onuDeviceId}`}
                    className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {report.oltName} ({report.oltPonPort}) → {report.onuName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          Distance: {report.totalDistanceKm} km · Total Loss: {report.totalOpticalLossDb} dB · Rx Power:{' '}
                          {report.estimatedRxPowerDbm !== null ? `${report.estimatedRxPowerDbm} dBm` : 'LOS'} · Margin:{' '}
                          {report.opticalMarginDb !== null ? `${report.opticalMarginDb} dB` : 'N/A'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 text-xs font-semibold',
                            report.budgetStatus === 'pass'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : report.budgetStatus === 'warning'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400',
                          )}
                        >
                          {report.budgetStatus === 'pass' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : report.budgetStatus === 'warning' ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          <span className="uppercase">{report.budgetStatus}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            handleSyncBudgetFromPath(report.onuDeviceId);
                            setActiveTab('budget');
                          }}
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Open in Calculator
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      {report.hops.map((hop, idx) => (
                        <div key={`${hop.deviceId}-${idx}`} className="flex items-center gap-1.5">
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] dark:border-slate-800 dark:bg-[#0B1120]">
                            {hop.deviceName} ({hop.role} · -{hop.lossAddedDb} dB)
                          </span>
                          {idx < report.hops.length - 1 && (
                            <span className="text-slate-400">→</span>
                          )}
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      {report.budgetSummary}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Fiber Link Distance & Attenuation Editor */}
          {opticalLinks.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Fiber Span Lengths &amp; Link Attenuation
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Adjust physical fiber span distances (meters) and measured insertion attenuation (dB) on live workspace links.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">Link</th>
                      <th className="py-2 pr-3 font-medium">Cable Type</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Length (m)</th>
                      <th className="py-2 pr-3 font-medium">Attenuation (dB)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {opticalLinks.map((conn) => {
                      const src = devices.find((d) => d.id === conn.source.deviceId);
                      const dst = devices.find((d) => d.id === conn.target.deviceId);
                      return (
                        <tr key={conn.id}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                            {src?.hostname ?? 'Node'} ↔ {dst?.hostname ?? 'Node'}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300">
                            {conn.cableType}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={
                                conn.status === 'active'
                                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  : 'text-red-600 dark:text-red-400 font-medium'
                              }
                            >
                              {conn.status}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3">
                            <input
                              type="number"
                              min={0}
                              step={50}
                              value={conn.lengthMeters ?? 1000}
                              onChange={(e) =>
                                updateConnectionOpticalSpecs(conn.id, {
                                  lengthMeters: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-24 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono tabular-nums text-xs dark:border-slate-700 dark:bg-slate-900"
                            />
                          </td>
                          <td className="py-2.5 pr-3">
                            <input
                              type="number"
                              min={0}
                              step={0.1}
                              value={conn.attenuationDb ?? 0.4}
                              onChange={(e) =>
                                updateConnectionOpticalSpecs(conn.id, {
                                  attenuationDb: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              className="w-24 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono tabular-nums text-xs dark:border-slate-700 dark:bg-slate-900"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: OLT MANAGEMENT */}
      {activeTab === 'olt' && (
        <div className="space-y-6">
          {!selectedOlt || !oltState ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#111827]">
              <Cpu className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                No OLT device in active project
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Add a GPON OLT (`NV-OLT-5600`) in Workspace or load the Full FTTH Chain template.
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      OLT Inventory &amp; PON Port Management
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Configure OLT optical laser power, PON port admin state, and split capacity.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Select OLT device"
                      value={selectedOlt.id}
                      onChange={(e) => setSelectedOltId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      {oltDevices.map((olt) => (
                        <option key={olt.id} value={olt.id}>
                          {olt.hostname} ({olt.modelId})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Optical transceiver preset"
                      value={String(oltState.txPowerDbm)}
                      onChange={(e) => {
                        const tx = Number(e.target.value);
                        const preset = GPON_OPTICAL_CLASS_PRESETS.find((p) => p.txPowerDbm === tx);
                        saveOltState(
                          selectedOlt.id,
                          {
                            ...oltState,
                            txPowerDbm: tx,
                            rxSensitivityDbm: preset?.onuSensitivityDbm ?? oltState.rxSensitivityDbm,
                          },
                          `Updated ${selectedOlt.hostname} SFP Tx power to ${tx} dBm.`,
                        );
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="3.5">Default SFP (+3.5 dBm)</option>
                      {GPON_OPTICAL_CLASS_PRESETS.map((p) => (
                        <option key={p.id} value={String(p.txPowerDbm)}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2 pr-3 font-medium">PON Port</th>
                        <th className="py-2 pr-3 font-medium">Link State</th>
                        <th className="py-2 pr-3 font-medium">Wavelength</th>
                        <th className="py-2 pr-3 font-medium">Max Split</th>
                        <th className="py-2 pr-3 font-medium">ONUs</th>
                        <th className="py-2 pr-3 font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {selectedOlt.interfaces
                        .filter((i) => i.medium === 'pon')
                        .map((iface) => {
                          const portCfg = oltState.ponPorts[iface.name];
                          const onuCount = oltState.onus.filter(
                            (o) => o.ponPortName === iface.name,
                          ).length;
                          return (
                            <tr key={iface.id}>
                              <td className="py-2.5 pr-3 font-mono font-medium text-slate-900 dark:text-white">
                                {iface.name}
                              </td>
                              <td className="py-2.5 pr-3">
                                <span
                                  className={
                                    iface.adminState === 'up' && iface.operationalState === 'up'
                                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                      : iface.adminState === 'down'
                                        ? 'text-red-600 dark:text-red-400 font-medium'
                                        : 'text-slate-500 dark:text-slate-400'
                                  }
                                >
                                  {iface.adminState === 'down'
                                    ? 'admin-down'
                                    : iface.operationalState}
                                </span>
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300">
                                {portCfg?.wavelengthNm ?? '1490nm DS / 1310nm US'}
                              </td>
                              <td className="py-2.5 pr-3 font-mono tabular-nums">
                                {portCfg?.maxSplitRatio ?? '1:32'}
                              </td>
                              <td className="py-2.5 pr-3 font-mono tabular-nums">{onuCount}</td>
                              <td className="py-2.5 pr-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDeviceInterfaceConfig(
                                      selectedOlt.id,
                                      iface.id,
                                      { adminState: iface.adminState === 'up' ? 'down' : 'up' },
                                      'interface',
                                    )
                                  }
                                  className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                                >
                                  {iface.adminState === 'up' ? 'Shutdown' : 'No Shutdown'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Profiles Grid */}
              <div className="grid gap-6 lg:grid-cols-3">
                {/* Line Profiles */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Line Profiles (T-CONT / GEM)
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {oltState.lineProfiles.map((lp) => (
                      <div key={lp.id} className="py-2.5 first:pt-0 text-xs">
                        <p className="font-mono font-semibold text-slate-900 dark:text-white">
                          {lp.name}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          T-CONT {lp.tcontId} · GEM {lp.gemPortId} · {lp.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Service Profiles */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    OMCI Service Profiles
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {oltState.serviceProfiles.map((sp) => (
                      <div key={sp.id} className="py-2.5 first:pt-0 text-xs">
                        <p className="font-mono font-semibold text-slate-900 dark:text-white">
                          {sp.name} ({sp.mode})
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {sp.uniPortCount} UNI ports · {sp.description}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                    <input
                      type="text"
                      value={newSvcName}
                      onChange={(e) => setNewSvcName(e.target.value)}
                      placeholder="SP-CUSTOM-VLAN"
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <select
                      value={newSvcMode}
                      onChange={(e) => setNewSvcMode(e.target.value as 'bridge' | 'router')}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="bridge">Bridge</option>
                      <option value="router">Router</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSvcName.trim()) return;
                        saveOltState(
                          selectedOlt.id,
                          {
                            ...oltState,
                            serviceProfiles: [
                              ...oltState.serviceProfiles,
                              {
                                id: createId('svc'),
                                name: newSvcName.trim().toUpperCase(),
                                mode: newSvcMode,
                                uniPortCount: 4,
                                serviceType: 'internet',
                                description: `Custom ${newSvcMode} OMCI profile`,
                              },
                            ],
                          },
                          `Added OLT service profile ${newSvcName.trim().toUpperCase()}.`,
                        );
                        setNewSvcName('');
                      }}
                      className="rounded-md bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Bandwidth Profiles */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    DBA Bandwidth Profiles
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {oltState.bandwidthProfiles.map((bp) => (
                      <div key={bp.id} className="py-2.5 first:pt-0 text-xs">
                        <p className="font-mono font-semibold text-slate-900 dark:text-white">
                          {bp.name}
                        </p>
                        <p className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {bp.maxDownstreamMbps}M DS / {bp.maxUpstreamMbps}M US · {bp.dbaType}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                    <input
                      type="text"
                      value={newBwName}
                      onChange={(e) => setNewBwName(e.target.value)}
                      placeholder="BW-2G-FIBER"
                      className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <input
                      type="number"
                      min={10}
                      max={2488}
                      value={newBwDownMbps}
                      onChange={(e) => setNewBwDownMbps(e.target.value)}
                      className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newBwName.trim()) return;
                        const maxDown = Math.max(10, Math.min(2488, Number(newBwDownMbps) || 500));
                        saveOltState(
                          selectedOlt.id,
                          {
                            ...oltState,
                            bandwidthProfiles: [
                              ...oltState.bandwidthProfiles,
                              {
                                id: createId('bw'),
                                name: newBwName.trim().toUpperCase(),
                                assuredMbps: Math.round(maxDown * 0.2),
                                maxDownstreamMbps: maxDown,
                                maxUpstreamMbps: Math.round(maxDown * 0.5),
                                dbaType: 'Type 3 (Non-Assured)',
                              },
                            ],
                          },
                          `Added DBA bandwidth profile ${newBwName.trim().toUpperCase()}.`,
                        );
                        setNewBwName('');
                      }}
                      className="rounded-md bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: ONU PROVISIONING WORKFLOW */}
      {activeTab === 'provisioning' && (
        <div className="space-y-6">
          {/* Educational PLOAM / OMCI Note */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] grid gap-4 md:grid-cols-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                PLOAM (Physical Layer OAM)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Manages optical-layer discovery, serial number broadcasts, round-trip delay ranging (equalization delay), ONU-ID assignment (0–127), and encryption key exchange on the shared PON tree.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                OMCI (ONU Management &amp; Control Interface)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Runs over a dedicated OMCC channel once ranging succeeds to push T-CONT bandwidth containers, GEM ports, Ethernet UNI bridging/routing state, and C-VLAN/S-VLAN service tags.
              </p>
              <p className="mt-1.5 text-[11px] font-medium text-sky-700 dark:text-sky-400">
                Educational note: PLOAM/OMCI state transitions here are simulated learning workflows; optical losses and IP forwarding follow real project topology state.
              </p>
            </div>
          </div>

          {!selectedOlt || !oltState ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#111827]">
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Load an FTTH topology first to discover and register ONUs.
              </p>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left: Discovered ONU Table */}
              <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    ONU Inventory on {selectedOlt.hostname}
                  </h3>
                  <button
                    type="button"
                    onClick={handleDiscoverOnus}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Discover ONUs</span>
                  </button>
                </div>

                {oltState.onus.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Click &quot;Discover ONUs&quot; to run simulated PLOAM serial discovery across connected PON fiber paths.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {oltState.onus.map((onu) => (
                      <button
                        key={onu.id}
                        type="button"
                        onClick={() => {
                          setSelectedOnuRegId(onu.id);
                          setVerificationResult(null);
                        }}
                        className={cn(
                          'w-full text-left rounded-lg border p-3 transition-colors',
                          selectedOnuReg?.id === onu.id
                            ? 'border-sky-500 bg-sky-50/70 dark:border-sky-500 dark:bg-sky-950/30'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {onu.deviceName}
                          </span>
                          <span
                            className={cn(
                              'font-mono text-[11px] font-semibold uppercase',
                              onu.state === 'registered'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : onu.state === 'los' || onu.state === 'offline'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-600 dark:text-amber-400',
                            )}
                          >
                            {onu.state}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          SN: {onu.serialNumber} · {onu.ponPortName} · ONU-ID {onu.onuId} · Rx:{' '}
                          {onu.rxOpticalDbm !== null ? `${onu.rxOpticalDbm} dBm` : 'LOS'}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Right: 9-Step Provisioning Console */}
              <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-5">
                {!selectedOnuReg ? (
                  <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    Discover and select an ONU to step through the 9-stage provisioning workflow.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          9-Step Provisioning: {selectedOnuReg.deviceName}
                        </h3>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          Hardware SN: {selectedOnuReg.serialNumber} · Stage: {selectedOnuReg.authStage}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAuthorizeAndRegister}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Authorize &amp; Register ONU</span>
                      </button>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 text-xs">
                      <label className="space-y-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Step 2 &amp; 3: Whitelisted Serial Number
                        </span>
                        <input
                          type="text"
                          value={selectedOnuReg.expectedSerialNumber ?? selectedOnuReg.serialNumber}
                          onChange={(e) =>
                            updateSelectedOnu(
                              (cur) =>
                                applyOnuVlanAndProfileDefaults(cur, {
                                  expectedSerialNumber: e.target.value.toUpperCase(),
                                }),
                              `Updated expected SN for ${selectedOnuReg.deviceName}.`,
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Step 5: Line Profile (T-CONT / GEM)
                        </span>
                        <select
                          value={selectedOnuReg.lineProfileId}
                          onChange={(e) =>
                            updateSelectedOnu(
                              (cur) =>
                                applyOnuVlanAndProfileDefaults(cur, {
                                  lineProfileId: e.target.value,
                                }),
                              `Applied line profile ${e.target.value} to ${selectedOnuReg.deviceName}.`,
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {oltState.lineProfiles.map((lp) => (
                            <option key={lp.id} value={lp.id}>
                              {lp.name} (T-CONT {lp.tcontId})
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Step 6: OMCI Service Profile
                        </span>
                        <select
                          value={selectedOnuReg.serviceProfileId}
                          onChange={(e) =>
                            updateSelectedOnu(
                              (cur) =>
                                applyOnuVlanAndProfileDefaults(cur, {
                                  serviceProfileId: e.target.value,
                                  faultFlag:
                                    cur.faultFlag === 'incorrect-service-profile'
                                      ? null
                                      : cur.faultFlag,
                                }),
                              `Applied service profile ${e.target.value} to ${selectedOnuReg.deviceName}.`,
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {oltState.serviceProfiles.map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              {sp.name} ({sp.mode})
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          DBA Bandwidth Profile
                        </span>
                        <select
                          value={selectedOnuReg.bandwidthProfileId}
                          onChange={(e) =>
                            updateSelectedOnu(
                              (cur) =>
                                applyOnuVlanAndProfileDefaults(cur, {
                                  bandwidthProfileId: e.target.value,
                                }),
                              `Assigned bandwidth profile ${e.target.value} to ${selectedOnuReg.deviceName}.`,
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {oltState.bandwidthProfiles.map((bp) => (
                            <option key={bp.id} value={bp.id}>
                              {bp.name} ({bp.maxDownstreamMbps}M)
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Step 7: Customer VLAN (C-VLAN)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={4094}
                          value={selectedOnuReg.vlanMapping.customerVlan}
                          onChange={(e) => {
                            const cvlan = Math.max(1, Math.min(4094, Number(e.target.value) || 100));
                            updateSelectedOnu(
                              (cur) =>
                                applyOnuVlanAndProfileDefaults(cur, {
                                  vlanMapping: { ...cur.vlanMapping, customerVlan: cvlan },
                                }),
                              `Updated C-VLAN to ${cvlan} for ${selectedOnuReg.deviceName}.`,
                            );
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Step 7: Service VLAN (S-VLAN)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={4094}
                          value={selectedOnuReg.vlanMapping.serviceVlan}
                          onChange={(e) => {
                            const svlan = Math.max(1, Math.min(4094, Number(e.target.value) || 100));
                            updateSelectedOnu(
                              (cur) =>
                                applyOnuVlanAndProfileDefaults(cur, {
                                  vlanMapping: { ...cur.vlanMapping, serviceVlan: svlan },
                                  faultFlag: cur.faultFlag === 'wrong-vlan' ? null : cur.faultFlag,
                                }),
                              `Updated S-VLAN to ${svlan} for ${selectedOnuReg.deviceName}.`,
                            );
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </label>
                    </div>

                    {/* Steps 8 & 9 Verification */}
                    <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          Steps 8 &amp; 9: Verify Optical Status &amp; Service Connectivity
                        </span>
                        <button
                          type="button"
                          onClick={handleRunServiceVerify}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Verify Optical &amp; Service Path</span>
                        </button>
                      </div>

                      {verificationResult && (
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0B1120] space-y-2">
                          <p
                            className={cn(
                              'text-xs font-semibold',
                              verificationResult.passed
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400',
                            )}
                          >
                            {verificationResult.summary}
                          </p>
                          <ul className="space-y-1.5 text-xs">
                            {verificationResult.steps.map((st) => (
                              <li key={st.step} className="flex items-start gap-2">
                                {st.ok ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
                                )}
                                <div>
                                  <span className="font-semibold text-slate-900 dark:text-white">
                                    {st.step}:{' '}
                                  </span>
                                  <span className="text-slate-600 dark:text-slate-300">
                                    {st.detail}
                                  </span>
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: OPTICAL BUDGET CALCULATOR */}
      {activeTab === 'budget' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Optical Power Budget Parameters
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Deterministic ITU-T G.984 ODN insertion loss &amp; margin calculation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBudgetInput(DEFAULT_OPTICAL_BUDGET_INPUT)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  OLT Transmit Power (dBm)
                </span>
                <input
                  type="number"
                  step={0.1}
                  value={budgetInput.oltTransmitPowerDbm}
                  onChange={(e) =>
                    setBudgetInput((p) => ({ ...p, oltTransmitPowerDbm: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  ONU Receiver Sensitivity (dBm)
                </span>
                <input
                  type="number"
                  step={0.5}
                  value={budgetInput.onuReceiverSensitivityDbm}
                  onChange={(e) =>
                    setBudgetInput((p) => ({
                      ...p,
                      onuReceiverSensitivityDbm: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Fiber Length (km)
                </span>
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  value={budgetInput.fiberLengthKm}
                  onChange={(e) =>
                    setBudgetInput((p) => ({ ...p, fiberLengthKm: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Fiber Attenuation (dB/km)
                </span>
                <input
                  type="number"
                  step={0.01}
                  min={0}
                  value={budgetInput.fiberAttenuationDbPerKm}
                  onChange={(e) =>
                    setBudgetInput((p) => ({
                      ...p,
                      fiberAttenuationDbPerKm: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Connector Count
                </span>
                <input
                  type="number"
                  min={0}
                  value={budgetInput.connectorCount}
                  onChange={(e) =>
                    setBudgetInput((p) => ({ ...p, connectorCount: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Loss per Connector (dB)
                </span>
                <input
                  type="number"
                  step={0.05}
                  min={0}
                  value={budgetInput.lossPerConnectorDb}
                  onChange={(e) =>
                    setBudgetInput((p) => ({ ...p, lossPerConnectorDb: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Fusion Splice Count
                </span>
                <input
                  type="number"
                  min={0}
                  value={budgetInput.spliceCount}
                  onChange={(e) =>
                    setBudgetInput((p) => ({ ...p, spliceCount: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Loss per Splice (dB)
                </span>
                <input
                  type="number"
                  step={0.05}
                  min={0}
                  value={budgetInput.lossPerSpliceDb}
                  onChange={(e) =>
                    setBudgetInput((p) => ({ ...p, lossPerSpliceDb: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Splitter Insertion Loss (dB)
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    value={budgetInput.splitterInsertionLossDb}
                    onChange={(e) =>
                      setBudgetInput((p) => ({
                        ...p,
                        splitterInsertionLossDb: Number(e.target.value),
                      }))
                    }
                    className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                  />
                  <select
                    aria-label="Splitter ratio preset"
                    value=""
                    onChange={(e) => {
                      if (e.target.value && STANDARD_SPLITTER_LOSS_DB[e.target.value]) {
                        setBudgetInput((p) => ({
                          ...p,
                          splitterInsertionLossDb: STANDARD_SPLITTER_LOSS_DB[e.target.value],
                        }));
                      }
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="">Preset Split...</option>
                    {Object.entries(STANDARD_SPLITTER_LOSS_DB).map(([ratio, loss]) => (
                      <option key={ratio} value={ratio}>
                        {ratio} ({loss} dB)
                      </option>
                    ))}
                  </select>
                </div>
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Additional Losses / Margin (dB)
                </span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  value={budgetInput.additionalOpticalLossesDb}
                  onChange={(e) =>
                    setBudgetInput((p) => ({
                      ...p,
                      additionalOpticalLossesDb: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Pass Margin Threshold (dB)
                </span>
                <input
                  type="number"
                  step={0.5}
                  value={budgetInput.passMarginDb ?? 3.0}
                  onChange={(e) =>
                    setBudgetInput((p) => ({ ...p, passMarginDb: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono tabular-nums dark:border-slate-700 dark:bg-slate-900"
                />
              </label>
            </div>
          </div>

          {/* Computed Result */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Calculated Optical Link Budget
              </h2>
              <span
                className={cn(
                  'font-mono text-xs font-semibold uppercase',
                  !budgetResult.valid || budgetResult.status === 'fail'
                    ? 'text-red-600 dark:text-red-400'
                    : budgetResult.status === 'warning'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400',
                )}
              >
                {budgetResult.valid ? budgetResult.status : 'INVALID'}
              </span>
            </div>

            {!budgetResult.valid ? (
              <p className="text-xs text-red-600 dark:text-red-400">{budgetResult.error}</p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Loss</p>
                    <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                      {budgetResult.totalOpticalLossDb} dB
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Est. Rx Power</p>
                    <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                      {budgetResult.estimatedReceivedPowerDbm} dBm
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Optical Margin</p>
                    <p
                      className={cn(
                        'mt-1 font-mono text-lg font-semibold tabular-nums',
                        budgetResult.status === 'pass'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : budgetResult.status === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400',
                      )}
                    >
                      {budgetResult.opticalMarginDb >= 0
                        ? `+${budgetResult.opticalMarginDb}`
                        : budgetResult.opticalMarginDb}{' '}
                      dB
                    </p>
                  </div>
                </div>

                <dl className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500 dark:text-slate-400">Fiber Span Attenuation</dt>
                    <dd className="font-mono tabular-nums">{budgetResult.fiberLossDb} dB</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500 dark:text-slate-400">Connector Losses</dt>
                    <dd className="font-mono tabular-nums">{budgetResult.connectorLossesDb} dB</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500 dark:text-slate-400">Splice Losses</dt>
                    <dd className="font-mono tabular-nums">{budgetResult.spliceLossesDb} dB</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500 dark:text-slate-400">Splitter Insertion Loss</dt>
                    <dd className="font-mono tabular-nums">
                      {budgetResult.splitterInsertionLossDb} dB
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500 dark:text-slate-400">Additional Losses</dt>
                    <dd className="font-mono tabular-nums">
                      {budgetResult.additionalOpticalLossesDb} dB
                    </dd>
                  </div>
                </dl>

                <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 dark:bg-[#0B1120] dark:text-slate-300">
                  {budgetResult.statusReason}
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: GPON TROUBLESHOOTING */}
      {activeTab === 'troubleshooting' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                GPON Diagnostic Scenarios (9)
              </h2>
              {activeGponFaults.length > 0 && (
                <button
                  type="button"
                  onClick={handleRestoreAllGponFaults}
                  className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Restore All ({activeGponFaults.length})
                </button>
              )}
            </div>

            <div className="space-y-1.5">
              {GPON_FAULT_CATALOG.map((item) => (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => setSelectedFaultKind(item.kind)}
                  className={cn(
                    'w-full text-left rounded-lg border px-3 py-2.5 text-xs transition-colors',
                    selectedFaultKind === item.kind
                      ? 'border-sky-500 bg-sky-50/70 dark:border-sky-500 dark:bg-sky-950/30'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40',
                  )}
                >
                  <p className="font-semibold text-slate-900 dark:text-white">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.category} · {item.symptom}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium uppercase text-sky-600 dark:text-sky-400">
                  {currentFaultInfo.category} Diagnostics
                </p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                  {currentFaultInfo.title}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleInjectGponFault(currentFaultInfo.kind)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Inject Fault</span>
                </button>
                <button
                  type="button"
                  onClick={handleRestoreAllGponFaults}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Apply Corrective Fix</span>
                </button>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white">Observed Symptom</h4>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {currentFaultInfo.symptom}
                </p>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white">Root Cause Analysis</h4>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {currentFaultInfo.diagnosticCause}
                </p>
              </div>

              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  Supported Corrective Actions
                </h4>
                <ul className="mt-1.5 list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                  {currentFaultInfo.correctiveActions.map((act) => (
                    <li key={act}>{act}</li>
                  ))}
                </ul>
              </div>

              {activeGponFaults.length > 0 && (
                <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                  <h4 className="font-semibold text-amber-700 dark:text-amber-400">
                    Active Faults in Current Topology ({activeGponFaults.length})
                  </h4>
                  <ul className="mt-2 space-y-1 text-xs text-slate-700 dark:text-slate-200">
                    {activeGponFaults.map((f, idx) => (
                      <li key={`${f.kind}-${idx}`} className="font-mono">
                        • {f.title}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
