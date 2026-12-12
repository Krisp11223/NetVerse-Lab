import { create } from 'zustand';
import {
  createEmptyNetworkState,
  injectFaultOnActiveProject,
  restoreFaultOnActiveProject,
  runArpProbeSimulation,
  runDhcpDiscoverySimulation,
  runDnsLookupSimulation,
  runEthernetFrameSimulation,
  runPingSimulation,
  runTracerouteSimulation,
  runTransportSimulation,
  type ArpSimulationOptions,
  type DhcpSimulationOptions,
  type DnsSimulationOptions,
  type EthernetSimulationOptions,
  type InjectFaultOutcome,
  type PingSimulationOptions,
  type TracerouteSimulationOptions,
  type TransportSimulationOptions,
} from '../features/simulation';
import type {
  FaultType,
  InjectedFaultRecord,
  NetworkProject,
  Packet,
  SimulationEvent,
  SimulationHopStep,
  SimulationMode,
  SimulationNetworkStateSnapshot,
  SimulationOperationKind,
  SimulationPlaybackSpeed,
  SimulationResult,
  SimulationRunRecord,
  SimulationStatus,
} from '../types';
import { createId } from '../utilities';
import { useProjectsStore } from './projectsStore';

export type TrafficOperationType = SimulationOperationKind;

export interface TrafficGeneratorDraft {
  operation: TrafficOperationType;
  sourceDeviceId: string;
  destinationDeviceId: string;
  target: string;
  count: number;
  packetSizeBytes: number;
  intervalMs: number;
  ratePps: number;
  initialTtl: number;
  destinationPort: number;
  hostname: string;
  clientInterfaceId: string;
}

export interface SimulationState {
  mode: SimulationMode;
  status: SimulationStatus;
  playbackSpeed: SimulationPlaybackSpeed;
  activeProjectId: string | null;
  activePackets: Packet[];
  events: SimulationEvent[];
  hops: SimulationHopStep[];
  currentHopIndex: number;
  selectedHopIndex: number | null;
  lastResult: SimulationResult | null;
  runHistory: SimulationRunRecord[];
  injectedFaults: InjectedFaultRecord[];
  networkState: SimulationNetworkStateSnapshot;
  trafficDraft: TrafficGeneratorDraft;
  setMode: (mode: SimulationMode) => void;
  setStatus: (status: SimulationStatus) => void;
  setPlaybackSpeed: (speed: SimulationPlaybackSpeed) => void;
  setActivePackets: (packets: Packet[]) => void;
  setEvents: (events: SimulationEvent[]) => void;
  setLastResult: (result: SimulationResult | null) => void;
  setTrafficDraft: (patch: Partial<TrafficGeneratorDraft>) => void;
  selectHop: (index: number | null) => void;
  executePing: (
    options: PingSimulationOptions,
    overrideProject?: Pick<NetworkProject, 'devices' | 'connections'>,
  ) => SimulationResult;
  executeTraceroute: (
    options: TracerouteSimulationOptions,
    overrideProject?: Pick<NetworkProject, 'devices' | 'connections'>,
  ) => SimulationResult;
  executeArp: (
    options: ArpSimulationOptions,
    overrideProject?: Pick<NetworkProject, 'devices' | 'connections'>,
  ) => SimulationResult;
  executeEthernet: (
    options: EthernetSimulationOptions,
    overrideProject?: Pick<NetworkProject, 'devices' | 'connections'>,
  ) => SimulationResult;
  executeDhcp: (
    options: DhcpSimulationOptions,
    overrideProject?: Pick<NetworkProject, 'devices' | 'connections'>,
  ) => SimulationResult;
  executeDns: (
    options: DnsSimulationOptions,
    overrideProject?: Pick<NetworkProject, 'devices' | 'connections'>,
  ) => SimulationResult;
  executeTransport: (
    options: TransportSimulationOptions,
    overrideProject?: Pick<NetworkProject, 'devices' | 'connections'>,
  ) => SimulationResult;
  ingestSimulationResult: (result: SimulationResult) => void;
  runTrafficDraft: () => SimulationResult | null;
  injectFault: (
    faultType: FaultType,
    options?: { targetDeviceId?: string; targetConnectionId?: string },
  ) => InjectFaultOutcome;
  restoreFault: (faultId: string) => boolean;
  restoreAllFaults: () => number;
  stepForward: (preserveRunning?: boolean) => void;
  stepBackward: () => void;
  pauseSimulation: () => void;
  resumeSimulation: () => void;
  stopSimulation: () => void;
  syncActiveProject: (projectId: string | null) => void;
  resetSimulationState: () => void;
}

const DEFAULT_TRAFFIC_DRAFT: TrafficGeneratorDraft = {
  operation: 'ping',
  sourceDeviceId: '',
  destinationDeviceId: '',
  target: '',
  count: 4,
  packetSizeBytes: 64,
  intervalMs: 100,
  ratePps: 10,
  initialTtl: 64,
  destinationPort: 80,
  hostname: '',
  clientInterfaceId: '',
};

function applyResultToStore(
  get: () => SimulationState,
  set: (partial: Partial<SimulationState>) => void,
  result: SimulationResult,
  projectId: string | null,
): SimulationResult {
  const { mode, events: prevEvents, runHistory: prevHistory } = get();

  // Apply any device state updates (e.g., DHCP address lease) to live topology state
  if (result.devicePatches && result.devicePatches.length > 0) {
    useProjectsStore
      .getState()
      .applySimulationDevicePatches(result.devicePatches, result.summary);
  }

  const totalHops = result.hops.length;
  const initialHopIndex =
    mode === 'simulation' ? (totalHops > 0 ? 0 : -1) : totalHops - 1;

  const finalStatus: SimulationStatus =
    mode === 'simulation' && totalHops > 1 ? 'running' : result.status;

  const activeHop =
    initialHopIndex >= 0 && initialHopIndex < totalHops
      ? result.hops[initialHopIndex]
      : undefined;

  const combinedEvents = [...prevEvents, ...result.events].slice(-250);
  const totalBytes = result.packets.reduce((sum, pkt) => sum + (pkt.sizeBytes || 0), 0);

  const runRecord: SimulationRunRecord = {
    id: result.id,
    operation: result.operation,
    timestamp: result.endedAt ?? result.startedAt,
    status: result.status,
    packetsTransmitted: result.packetsTransmitted,
    packetsDelivered: result.packetsDelivered,
    packetsDropped: result.packetsDropped,
    totalBytes,
    averageLatencyMs: result.averageLatencyMs,
    failureReason: result.failureReason,
    summary: result.summary,
  };

  set({
    activeProjectId: projectId,
    status: finalStatus,
    lastResult: result,
    hops: result.hops,
    currentHopIndex: initialHopIndex,
    selectedHopIndex: initialHopIndex >= 0 ? initialHopIndex : null,
    activePackets:
      mode === 'simulation' && activeHop
        ? [activeHop.packetSnapshot]
        : result.packets.slice(-8),
    events: combinedEvents,
    runHistory: [...prevHistory, runRecord].slice(-40),
    networkState: {
      ...result.networkState,
      routingDecisions: [
        ...get().networkState.routingDecisions,
        ...result.networkState.routingDecisions,
      ].slice(-120),
      deviceStateChanges: [
        ...get().networkState.deviceStateChanges,
        ...result.networkState.deviceStateChanges,
      ].slice(-120),
      networkLogs: [
        ...result.networkState.networkLogs,
        ...get().networkState.networkLogs,
      ].slice(0, 150),
    },
  });

  return result;
}

export const useSimulationStore = create<SimulationState>()((set, get) => ({
  mode: 'realtime',
  status: 'idle',
  playbackSpeed: 1,
  activeProjectId: null,
  activePackets: [],
  events: [],
  hops: [],
  currentHopIndex: -1,
  selectedHopIndex: null,
  lastResult: null,
  runHistory: [],
  injectedFaults: [],
  networkState: createEmptyNetworkState(),
  trafficDraft: DEFAULT_TRAFFIC_DRAFT,

  setMode: (mode) => set({ mode }),
  setStatus: (status) => set({ status }),
  setPlaybackSpeed: (playbackSpeed) => set({ playbackSpeed }),
  setActivePackets: (activePackets) => set({ activePackets }),
  setEvents: (events) => set({ events }),
  setLastResult: (lastResult) => set({ lastResult }),

  setTrafficDraft: (patch) =>
    set((state) => ({
      trafficDraft: { ...state.trafficDraft, ...patch },
    })),

  selectHop: (index) => {
    const { hops } = get();
    if (index === null || index < 0 || index >= hops.length) {
      set({ selectedHopIndex: null });
      return;
    }
    set({
      selectedHopIndex: index,
      currentHopIndex: index,
      activePackets: [hops[index].packetSnapshot],
    });
  },

  executePing: (options, overrideProject) => {
    const activeProject = useProjectsStore.getState().activeProject;
    const targetProj = overrideProject ?? activeProject ?? { devices: [], connections: [] };
    const result = runPingSimulation(targetProj, options, get().networkState);
    return applyResultToStore(get, set, result, activeProject?.metadata.id ?? null);
  },

  executeTraceroute: (options, overrideProject) => {
    const activeProject = useProjectsStore.getState().activeProject;
    const targetProj = overrideProject ?? activeProject ?? { devices: [], connections: [] };
    const result = runTracerouteSimulation(targetProj, options, get().networkState);
    return applyResultToStore(get, set, result, activeProject?.metadata.id ?? null);
  },

  executeArp: (options, overrideProject) => {
    const activeProject = useProjectsStore.getState().activeProject;
    const targetProj = overrideProject ?? activeProject ?? { devices: [], connections: [] };
    const result = runArpProbeSimulation(targetProj, options, get().networkState);
    return applyResultToStore(get, set, result, activeProject?.metadata.id ?? null);
  },

  executeEthernet: (options, overrideProject) => {
    const activeProject = useProjectsStore.getState().activeProject;
    const targetProj = overrideProject ?? activeProject ?? { devices: [], connections: [] };
    const result = runEthernetFrameSimulation(targetProj, options, get().networkState);
    return applyResultToStore(get, set, result, activeProject?.metadata.id ?? null);
  },

  executeDhcp: (options, overrideProject) => {
    const activeProject = useProjectsStore.getState().activeProject;
    const targetProj = overrideProject ?? activeProject ?? { devices: [], connections: [] };
    const result = runDhcpDiscoverySimulation(targetProj, options, get().networkState);
    return applyResultToStore(get, set, result, activeProject?.metadata.id ?? null);
  },

  executeDns: (options, overrideProject) => {
    const activeProject = useProjectsStore.getState().activeProject;
    const targetProj = overrideProject ?? activeProject ?? { devices: [], connections: [] };
    const result = runDnsLookupSimulation(targetProj, options, get().networkState);
    return applyResultToStore(get, set, result, activeProject?.metadata.id ?? null);
  },

  executeTransport: (options, overrideProject) => {
    const activeProject = useProjectsStore.getState().activeProject;
    const targetProj = overrideProject ?? activeProject ?? { devices: [], connections: [] };
    const result = runTransportSimulation(targetProj, options, get().networkState);
    return applyResultToStore(get, set, result, activeProject?.metadata.id ?? null);
  },

  ingestSimulationResult: (result) => {
    const activeProject = useProjectsStore.getState().activeProject;
    applyResultToStore(get, set, result, activeProject?.metadata.id ?? null);
  },

  runTrafficDraft: () => {
    const activeProject = useProjectsStore.getState().activeProject;
    if (!activeProject || activeProject.devices.length === 0) return null;

    const { trafficDraft } = get();
    const devices = activeProject.devices;
    const sourceDevice =
      devices.find((d) => d.id === trafficDraft.sourceDeviceId) ??
      devices.find((d) => d.interfaces.some((i) => i.ipAddress)) ??
      devices[0];

    if (!sourceDevice) return null;

    const destDevice = trafficDraft.destinationDeviceId
      ? devices.find((d) => d.id === trafficDraft.destinationDeviceId)
      : undefined;

    const fallbackPeer = devices.find(
      (d) => d.id !== sourceDevice.id && d.interfaces.some((i) => i.ipAddress),
    );

    const resolvedTargetIpOrHost =
      trafficDraft.target.trim() ||
      destDevice?.interfaces.find((i) => i.ipAddress)?.ipAddress ||
      destDevice?.hostname ||
      fallbackPeer?.interfaces.find((i) => i.ipAddress)?.ipAddress ||
      '';

    const intervalMs = Math.max(
      10,
      trafficDraft.intervalMs || Math.round(1000 / Math.max(1, trafficDraft.ratePps || 10)),
    );

    switch (trafficDraft.operation) {
      case 'dhcp':
        return get().executeDhcp({
          clientDeviceId: sourceDevice.id,
          clientInterfaceId: trafficDraft.clientInterfaceId || undefined,
        });
      case 'dns': {
        const host =
          trafficDraft.hostname.trim() ||
          trafficDraft.target.trim() ||
          'portal.corp.netverse.local';
        return get().executeDns({
          clientDeviceId: sourceDevice.id,
          hostname: host,
          recordType: 'A',
        });
      }
      case 'ethernet': {
        const macTarget =
          trafficDraft.target.trim() ||
          destDevice?.interfaces.find((i) => i.connectionState === 'connected')?.macAddress ||
          fallbackPeer?.interfaces.find((i) => i.connectionState === 'connected')?.macAddress ||
          'FF:FF:FF:FF:FF:FF';
        return get().executeEthernet({
          sourceDeviceId: sourceDevice.id,
          targetDeviceId: destDevice?.id,
          destinationMac: macTarget.includes(':') ? macTarget : undefined,
          count: Math.max(1, Math.min(20, trafficDraft.count || 1)),
          packetSizeBytes: trafficDraft.packetSizeBytes || 64,
          intervalMs,
        });
      }
      case 'arp': {
        if (!resolvedTargetIpOrHost) return null;
        return get().executeArp({
          sourceDeviceId: sourceDevice.id,
          targetIp: resolvedTargetIpOrHost,
        });
      }
      case 'traceroute': {
        if (!resolvedTargetIpOrHost) return null;
        return get().executeTraceroute({
          sourceDeviceId: sourceDevice.id,
          target: resolvedTargetIpOrHost,
          maxHops: 16,
        });
      }
      case 'tcp':
      case 'udp':
      case 'http': {
        if (!resolvedTargetIpOrHost) return null;
        return get().executeTransport({
          sourceDeviceId: sourceDevice.id,
          target: resolvedTargetIpOrHost,
          protocol: trafficDraft.operation === 'udp' ? 'UDP' : 'TCP',
          operation: trafficDraft.operation,
          destinationPort:
            trafficDraft.operation === 'http'
              ? trafficDraft.destinationPort || 80
              : trafficDraft.destinationPort || 80,
          count: Math.max(1, Math.min(20, trafficDraft.count || 1)),
          packetSizeBytes: trafficDraft.packetSizeBytes || 128,
          intervalMs,
        });
      }
      case 'ping':
      default: {
        if (!resolvedTargetIpOrHost) return null;
        return get().executePing({
          sourceDeviceId: sourceDevice.id,
          target: resolvedTargetIpOrHost,
          count: Math.max(1, Math.min(20, trafficDraft.count || 4)),
          initialTtl: trafficDraft.initialTtl || 64,
          packetSizeBytes: trafficDraft.packetSizeBytes || 64,
          intervalMs,
        });
      }
    }
  },

  injectFault: (faultType, options) => {
    const outcome = injectFaultOnActiveProject(faultType, options);
    if (!outcome.ok) return outcome;

    const fault = outcome.fault;
    const faultEvent: SimulationEvent = {
      id: createId('evt'),
      timestampMs: Date.now() % 100_000,
      type:
        fault.faultType === 'cable-disconnect' || fault.faultType === 'interface-shutdown'
          ? 'link-state-changed'
          : 'error',
      deviceId: fault.affectedDeviceIds[0],
      connectionId: fault.affectedConnectionIds[0],
      message: `Fault injected: ${fault.title} — ${fault.description}`,
    };

    const project = useProjectsStore.getState().activeProject;
    const affectedDev = project?.devices.find((d) => d.id === fault.affectedDeviceIds[0]);

    set((state) => ({
      injectedFaults: [fault, ...state.injectedFaults],
      events: [...state.events, faultEvent].slice(-250),
      networkState: {
        ...state.networkState,
        networkLogs: [
          {
            id: createId('log'),
            timestamp: fault.injectedAt,
            deviceId: affectedDev?.id ?? 'topology',
            deviceHostname: affectedDev?.hostname ?? 'Topology',
            severity: 'error' as const,
            source: 'config' as const,
            message: `${fault.title}: ${fault.description}`,
          },
          ...state.networkState.networkLogs,
        ].slice(0, 150),
      },
    }));

    return outcome;
  },

  restoreFault: (faultId) => {
    const target = get().injectedFaults.find((f) => f.id === faultId);
    if (!target) return false;
    const ok = restoreFaultOnActiveProject(target);
    if (!ok) return false;

    const clearEvent: SimulationEvent = {
      id: createId('evt'),
      timestampMs: Date.now() % 100_000,
      type:
        target.faultType === 'cable-disconnect' || target.faultType === 'interface-shutdown'
          ? 'link-state-changed'
          : 'protocol-state-changed',
      deviceId: target.affectedDeviceIds[0],
      connectionId: target.affectedConnectionIds[0],
      message: `Fault restored: ${target.title}`,
    };

    set((state) => ({
      injectedFaults: state.injectedFaults.filter((f) => f.id !== faultId),
      events: [...state.events, clearEvent].slice(-250),
    }));
    return true;
  },

  restoreAllFaults: () => {
    const faults = [...get().injectedFaults];
    let restoredCount = 0;
    for (const f of faults) {
      if (restoreFaultOnActiveProject(f)) {
        restoredCount += 1;
      }
    }
    if (restoredCount > 0) {
      const clearEvent: SimulationEvent = {
        id: createId('evt'),
        timestampMs: Date.now() % 100_000,
        type: 'protocol-state-changed',
        message: `Restored ${restoredCount} injected fault(s) to normal configuration.`,
      };
      set((state) => ({
        injectedFaults: [],
        events: [...state.events, clearEvent].slice(-250),
      }));
    }
    return restoredCount;
  },

  stepForward: (preserveRunning = false) => {
    const { hops, currentHopIndex, lastResult } = get();
    if (hops.length === 0) return;
    const nextIdx = Math.min(hops.length - 1, currentHopIndex + 1);
    const finished = nextIdx >= hops.length - 1;
    set({
      currentHopIndex: nextIdx,
      selectedHopIndex: nextIdx,
      activePackets: [hops[nextIdx].packetSnapshot],
      status: finished
        ? lastResult?.status ?? 'completed'
        : preserveRunning
          ? 'running'
          : 'paused',
    });
  },

  stepBackward: () => {
    const { hops, currentHopIndex } = get();
    if (hops.length === 0) return;
    const prevIdx = Math.max(0, currentHopIndex - 1);
    set({
      currentHopIndex: prevIdx,
      selectedHopIndex: prevIdx,
      activePackets: [hops[prevIdx].packetSnapshot],
      status: 'paused',
    });
  },

  pauseSimulation: () => {
    const { status } = get();
    if (status === 'running') {
      set({ status: 'paused' });
    }
  },

  resumeSimulation: () => {
    const { status, hops, currentHopIndex } = get();
    if (status === 'paused' && hops.length > 0 && currentHopIndex < hops.length - 1) {
      set({ status: 'running' });
    } else if (status === 'idle' || status === 'completed' || status === 'failed') {
      get().runTrafficDraft();
    }
  },

  stopSimulation: () => {
    const { hops, lastResult } = get();
    const endIdx = hops.length > 0 ? hops.length - 1 : -1;
    set({
      status: lastResult?.status ?? 'idle',
      currentHopIndex: endIdx,
      selectedHopIndex: endIdx >= 0 ? endIdx : null,
      activePackets: [],
    });
  },

  syncActiveProject: (projectId) => {
    if (get().activeProjectId !== projectId) {
      set({
        activeProjectId: projectId,
        status: 'idle',
        activePackets: [],
        events: [],
        hops: [],
        currentHopIndex: -1,
        selectedHopIndex: null,
        lastResult: null,
        runHistory: [],
        injectedFaults: [],
        networkState: createEmptyNetworkState(),
        trafficDraft: DEFAULT_TRAFFIC_DRAFT,
      });
    }
  },

  resetSimulationState: () =>
    set({
      status: 'idle',
      activePackets: [],
      events: [],
      hops: [],
      currentHopIndex: -1,
      selectedHopIndex: null,
      lastResult: null,
      runHistory: [],
      networkState: createEmptyNetworkState(),
    }),
}));
