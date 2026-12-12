import {
  Activity,
  ChevronDown,
  Clock,
  Eye,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Square,
  Terminal,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { FAULT_CATALOG } from '../../features/simulation';
import {
  MIN_BOTTOM_HEIGHT,
  MAX_BOTTOM_HEIGHT,
  useProjectsStore,
  useSelectionStore,
  useSimulationStore,
  useWorkspaceStore,
  type TrafficOperationType,
} from '../../store';
import type {
  BottomPanelTabId,
  FaultType,
  SimulationPlaybackSpeed,
} from '../../types';
import { cn } from '../../utilities';
import { DeviceCliTerminal } from './device-config';

const BOTTOM_TABS: Array<{ id: BottomPanelTabId; label: string; icon: typeof Terminal }> = [
  { id: 'cli-console', label: 'CLI Console', icon: Terminal },
  { id: 'packet-simulation', label: 'Packet Simulation', icon: PlayCircle },
  { id: 'packet-inspector', label: 'Packet Inspector', icon: Eye },
  { id: 'traffic-generator', label: 'Traffic Generator', icon: Send },
  { id: 'event-log', label: 'Event Log', icon: Activity },
  { id: 'fault-scenarios', label: 'Fault Scenarios', icon: ShieldAlert },
  { id: 'simulation-timeline', label: 'Simulation Timeline', icon: Clock },
];

type TimelineFilter = 'all' | 'creation' | 'arp-mac' | 'routing' | 'delivery' | 'drops';

export function WorkspaceBottomPanel() {
  const activeTab = useWorkspaceStore((state) => state.activeBottomTab);
  const setActiveTab = useWorkspaceStore((state) => state.setActiveBottomTab);
  const height = useWorkspaceStore((state) => state.bottomPanelHeight);
  const setHeight = useWorkspaceStore((state) => state.setBottomPanelHeight);
  const togglePanel = useWorkspaceStore((state) => state.togglePanel);

  const activeProject = useProjectsStore((state) => state.activeProject);
  const primarySelectedDeviceId = useSelectionStore(
    (state) => state.primarySelectedDeviceId,
  );
  const selectedDeviceIds = useSelectionStore((state) => state.selectedDeviceIds);
  const selectDevice = useSelectionStore((state) => state.selectDevice);

  const simStatus = useSimulationStore((state) => state.status);
  const playbackSpeed = useSimulationStore((state) => state.playbackSpeed);
  const setPlaybackSpeed = useSimulationStore((state) => state.setPlaybackSpeed);
  const hops = useSimulationStore((state) => state.hops);
  const currentHopIndex = useSimulationStore((state) => state.currentHopIndex);
  const selectedHopIndex = useSimulationStore((state) => state.selectedHopIndex);
  const lastResult = useSimulationStore((state) => state.lastResult);
  const networkState = useSimulationStore((state) => state.networkState);
  const injectedFaults = useSimulationStore((state) => state.injectedFaults);
  const trafficDraft = useSimulationStore((state) => state.trafficDraft);
  const setTrafficDraft = useSimulationStore((state) => state.setTrafficDraft);
  const selectHop = useSimulationStore((state) => state.selectHop);
  const runTrafficDraft = useSimulationStore((state) => state.runTrafficDraft);
  const executeDns = useSimulationStore((state) => state.executeDns);
  const injectFault = useSimulationStore((state) => state.injectFault);
  const restoreFault = useSimulationStore((state) => state.restoreFault);
  const restoreAllFaults = useSimulationStore((state) => state.restoreAllFaults);
  const pauseSimulation = useSimulationStore((state) => state.pauseSimulation);
  const resumeSimulation = useSimulationStore((state) => state.resumeSimulation);
  const stepForward = useSimulationStore((state) => state.stepForward);
  const stepBackward = useSimulationStore((state) => state.stepBackward);
  const stopSimulation = useSimulationStore((state) => state.stopSimulation);
  const resetSimulationState = useSimulationStore((state) => state.resetSimulationState);

  const devices = useMemo(() => activeProject?.devices ?? [], [activeProject]);
  const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);

  const [consoleDeviceId, setConsoleDeviceId] = useState<string>('');
  const [dnsRecordType, setDnsRecordType] = useState<'A' | 'CNAME' | 'PTR'>('A');
  const [trafficError, setTrafficError] = useState<string | null>(null);
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');
  const [faultNotice, setFaultNotice] = useState<string | null>(null);

  useEffect(() => {
    const preferred =
      primarySelectedDeviceId ?? selectedDeviceIds[0] ?? devices[0]?.id ?? '';
    if (preferred && devices.some((d) => d.id === preferred)) {
      setConsoleDeviceId(preferred);
    } else if (!devices.some((d) => d.id === consoleDeviceId)) {
      setConsoleDeviceId(devices[0]?.id ?? '');
    }
  }, [primarySelectedDeviceId, selectedDeviceIds, devices, consoleDeviceId]);

  useEffect(() => {
    if (devices.length === 0) return;
    if (!devices.some((d) => d.id === trafficDraft.sourceDeviceId)) {
      const preferred =
        (primarySelectedDeviceId &&
          devices.find((d) => d.id === primarySelectedDeviceId)?.id) ??
        devices.find((d) => d.interfaces.some((i) => i.ipAddress))?.id ??
        devices[0].id;
      setTrafficDraft({ sourceDeviceId: preferred });
    }
  }, [devices, primarySelectedDeviceId, trafficDraft.sourceDeviceId, setTrafficDraft]);

  const activeConsoleDevice =
    devices.find((d) => d.id === consoleDeviceId) ?? devices[0];

  const effectiveSourceDevice =
    devices.find((d) => d.id === trafficDraft.sourceDeviceId) ?? devices[0];

  const availableTargetSuggestions = useMemo(() => {
    const items: Array<{ deviceId: string; label: string; value: string; mac?: string }> = [];
    for (const dev of devices) {
      if (dev.id === effectiveSourceDevice?.id) continue;
      const ipIface = dev.interfaces.find((i) => i.ipAddress);
      const activeIface = dev.interfaces.find((i) => i.connectionState === 'connected') ?? dev.interfaces[0];
      const val = ipIface?.ipAddress ?? activeIface?.macAddress ?? dev.hostname;
      items.push({
        deviceId: dev.id,
        label: ipIface?.ipAddress
          ? `${dev.hostname} (${ipIface.ipAddress})`
          : `${dev.hostname} (L2)`,
        value: val,
        mac: activeIface?.macAddress,
      });
    }
    return items;
  }, [devices, effectiveSourceDevice?.id]);

  const availableDnsHostSuggestions = useMemo(() => {
    const hosts = new Set<string>();
    for (const dev of devices) {
      for (const rec of dev.services?.dns?.records ?? []) {
        if (rec.hostname) hosts.add(rec.hostname);
      }
    }
    return Array.from(hosts);
  }, [devices]);

  const aggregatedLogs = useMemo(() => {
    const deviceLogRows = devices.flatMap((device) =>
      (device.logs ?? []).map((entry) => ({
        id: entry.id,
        timestamp: entry.timestamp,
        deviceName: device.hostname,
        source: entry.source,
        severity: entry.severity,
        message: entry.message,
      })),
    );
    const simLogRows = (networkState.networkLogs ?? []).map((entry) => ({
      id: entry.id,
      timestamp: entry.timestamp,
      deviceName: entry.deviceHostname,
      source: entry.source,
      severity: entry.severity,
      message: entry.message,
    }));
    return [...simLogRows, ...deviceLogRows]
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 150);
  }, [devices, networkState.networkLogs]);

  const filteredTimelineEntries = useMemo(() => {
    const rows = hops.map((hop) => {
      let category: TimelineFilter = 'routing';
      if (hop.action === 'created') category = 'creation';
      else if (
        hop.action === 'arp-request' ||
        hop.action === 'arp-reply' ||
        hop.action === 'l2-learn' ||
        hop.action === 'l2-flood' ||
        hop.action === 'l2-forward'
      ) {
        category = 'arp-mac';
      } else if (hop.action === 'delivered') {
        category = 'delivery';
      } else if (hop.action === 'dropped') {
        category = 'drops';
      }

      return {
        key: `hop-${hop.stepIndex}-${hop.packetId}`,
        category,
        timestampMs: hop.timestampMs,
        deviceHostname: hop.deviceHostname,
        badge: hop.action,
        protocol: hop.protocol,
        interfaces: [hop.ingressInterfaceName, hop.egressInterfaceName]
          .filter(Boolean)
          .join(' -> '),
        detail: hop.summary,
        failureReason: hop.failureReason,
        hopIndex: hop.stepIndex,
      };
    });

    if (timelineFilter === 'all') return rows;
    return rows.filter((row) => row.category === timelineFilter);
  }, [hops, timelineFilter]);

  const effectiveHopIdx =
    selectedHopIndex !== null ? selectedHopIndex : currentHopIndex;
  const inspectedHop =
    effectiveHopIdx >= 0 && effectiveHopIdx < hops.length
      ? hops[effectiveHopIdx]
      : undefined;

  const packetHistoryHops = useMemo(() => {
    if (!inspectedHop) return [];
    return hops.filter((h) => h.packetId === inspectedHop.packetId);
  }, [hops, inspectedHop]);

  const sectionRef = useRef<HTMLElement | null>(null);
  const [parentHeight, setParentHeight] = useState<number>(0);

  useEffect(() => {
    const parent = sectionRef.current?.parentElement;
    if (!parent) return;

    const updateParentHeight = () => {
      setParentHeight(parent.clientHeight);
    };
    updateParentHeight();

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updateParentHeight)
        : null;
    observer?.observe(parent);
    window.addEventListener('resize', updateParentHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateParentHeight);
    };
  }, []);

  const maxAllowedHeight =
    parentHeight > 0
      ? Math.max(MIN_BOTTOM_HEIGHT, Math.min(MAX_BOTTOM_HEIGHT, parentHeight - 180))
      : MAX_BOTTOM_HEIGHT;
  const effectiveHeight = Math.min(height, maxAllowedHeight);

  const dragStartRef = useRef<{ startY: number; startHeight: number } | null>(null);

  const handleResizePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    document.body.classList.add('select-none');
    dragStartRef.current = {
      startY: event.clientY,
      startHeight: effectiveHeight,
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (!dragStartRef.current) return;
      const deltaY = dragStartRef.current.startY - moveEvent.clientY;
      const nextHeight = Math.max(
        MIN_BOTTOM_HEIGHT,
        Math.min(maxAllowedHeight, dragStartRef.current.startHeight + deltaY),
      );
      setHeight(nextHeight);
    };

    const handlePointerUp = () => {
      dragStartRef.current = null;
      document.body.classList.remove('select-none');
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
  };

  const handleRunTraffic = (event: FormEvent) => {
    event.preventDefault();
    if (!effectiveSourceDevice) {
      setTrafficError('Place at least one device on the topology canvas first.');
      return;
    }

    setTrafficError(null);

    if (trafficDraft.operation === 'dns') {
      const host = trafficDraft.hostname.trim();
      if (!host) {
        setTrafficError('Enter a hostname to resolve (e.g. portal.corp.netverse.local).');
        return;
      }
      executeDns({
        clientDeviceId: effectiveSourceDevice.id,
        hostname: host,
        recordType: dnsRecordType,
      });
      setActiveTab('packet-simulation');
      return;
    }

    if (
      trafficDraft.operation !== 'dhcp' &&
      trafficDraft.operation !== 'ethernet' &&
      !trafficDraft.target.trim() &&
      !trafficDraft.destinationDeviceId
    ) {
      setTrafficError('Select a destination device or enter a target IPv4 address / hostname.');
      return;
    }

    const res = runTrafficDraft();
    if (!res) {
      setTrafficError('Unable to run simulation with the current source and target settings.');
      return;
    }
    setActiveTab('packet-simulation');
  };

  const handleInjectFault = (faultType: FaultType) => {
    const targetId = primarySelectedDeviceId ?? selectedDeviceIds[0] ?? undefined;
    const outcome = injectFault(
      faultType,
      targetId ? { targetDeviceId: targetId } : undefined,
    );
    if (outcome.ok) {
      setFaultNotice(`Injected: ${outcome.fault.title}`);
    } else {
      setFaultNotice(outcome.reason);
    }
  };

  const lastSuccessRate =
    lastResult && lastResult.packetsTransmitted > 0
      ? Math.round((lastResult.packetsDelivered / lastResult.packetsTransmitted) * 100)
      : 0;
  const lastFailedCount = lastResult
    ? Math.max(0, lastResult.packetsTransmitted - lastResult.packetsDelivered)
    : 0;

  return (
    <section
      ref={sectionRef}
      aria-label="Workspace diagnostics and simulation panel"
      style={{ height: `${effectiveHeight}px` }}
      className="flex min-h-0 shrink-0 flex-col overflow-hidden border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]"
    >
      {/* Drag Resize Handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize bottom panel"
        onPointerDown={handleResizePointerDown}
        className="group flex h-2 shrink-0 touch-none cursor-ns-resize items-center justify-center bg-slate-100 hover:bg-sky-100 dark:bg-slate-900 dark:hover:bg-sky-950/60"
      >
        <span className="h-0.5 w-10 rounded-full bg-slate-300 group-hover:bg-sky-500 dark:bg-slate-700" />
      </div>

      {/* 7 Bottom Tabs + Collapse Button */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 py-1.5 dark:border-slate-800">
        <div
          role="tablist"
          aria-label="Bottom panel tabs"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {BOTTOM_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
                  active
                    ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => togglePanel('bottom')}
          aria-label="Collapse bottom panel"
          title="Collapse bottom panel"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {/* Tab Body: CLI Console */}
      {activeTab === 'cli-console' && (
        activeConsoleDevice ? (
          <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Target Device:
                </span>
                <select
                  aria-label="CLI target device"
                  value={activeConsoleDevice.id}
                  onChange={(e) => {
                    setConsoleDeviceId(e.target.value);
                    selectDevice(e.target.value);
                  }}
                  className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                >
                  {devices.map((dev) => (
                    <option key={dev.id} value={dev.id}>
                      {dev.hostname} ({dev.name})
                    </option>
                  ))}
                </select>
              </div>
              <span className="hidden sm:inline font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Try: ping &lt;ip&gt; · traceroute &lt;ip&gt; · nslookup &lt;host&gt; · renew dhcp
              </span>
            </div>
            <div className="min-h-0 flex-1">
              <DeviceCliTerminal
                device={activeConsoleDevice}
                className="h-full min-h-0"
              />
            </div>
          </div>
        ) : (
          <EmptyBottomState
            icon={Terminal}
            title="No Device Connected to Console"
            detail="Place a device on the topology canvas and select it to open an interactive CLI console."
          />
        )
      )}

      {/* Tab Body: Traffic Generator */}
      {activeTab === 'traffic-generator' && (
        devices.length === 0 ? (
          <EmptyBottomState
            icon={Send}
            title="No Devices in Topology"
            detail="Place devices and connect interfaces on the canvas before generating Ethernet, ARP, ICMP, DHCP, DNS, TCP, UDP, HTTP, or Traceroute traffic."
          />
        ) : (
          <form
            onSubmit={handleRunTraffic}
            className="flex-1 overflow-y-auto px-4 py-3 text-xs space-y-3"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Protocol / Operation
                </span>
                <select
                  value={trafficDraft.operation}
                  onChange={(e) =>
                    setTrafficDraft({
                      operation: e.target.value as TrafficOperationType,
                    })
                  }
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                >
                  <option value="ping">ICMP Echo (Ping)</option>
                  <option value="traceroute">Traceroute (TTL Trace)</option>
                  <option value="arp">ARP Request / Probe</option>
                  <option value="ethernet">Ethernet L2 Frame</option>
                  <option value="dns">DNS Lookup</option>
                  <option value="dhcp">DHCP Discovery (DORA)</option>
                  <option value="tcp">TCP Probe (Handshake)</option>
                  <option value="udp">UDP Datagram Probe</option>
                  <option value="http">HTTP Request (TCP/80)</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Source Device
                </span>
                <select
                  value={effectiveSourceDevice?.id ?? ''}
                  onChange={(e) =>
                    setTrafficDraft({
                      sourceDeviceId: e.target.value,
                      clientInterfaceId: '',
                    })
                  }
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                >
                  {devices.map((dev) => {
                    const primaryIp =
                      dev.interfaces.find((i) => i.ipAddress)?.ipAddress ?? 'L2';
                    return (
                      <option key={dev.id} value={dev.id}>
                        {dev.hostname} ({primaryIp})
                      </option>
                    );
                  })}
                </select>
              </label>

              {trafficDraft.operation !== 'dhcp' && trafficDraft.operation !== 'dns' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Destination Device
                  </span>
                  <select
                    value={trafficDraft.destinationDeviceId}
                    onChange={(e) => {
                      const chosen = availableTargetSuggestions.find(
                        (s) => s.deviceId === e.target.value,
                      );
                      setTrafficDraft({
                        destinationDeviceId: e.target.value,
                        target: chosen
                          ? trafficDraft.operation === 'ethernet'
                            ? chosen.mac || chosen.value
                            : chosen.value
                          : trafficDraft.target,
                      });
                    }}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  >
                    <option value="">Custom IP / Host / MAC...</option>
                    {availableTargetSuggestions.map((item) => (
                      <option key={item.deviceId} value={item.deviceId}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {trafficDraft.operation === 'dhcp' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Client Interface
                  </span>
                  <select
                    value={trafficDraft.clientInterfaceId}
                    onChange={(e) =>
                      setTrafficDraft({ clientInterfaceId: e.target.value })
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  >
                    <option value="">Auto (first active port)</option>
                    {(effectiveSourceDevice?.interfaces ?? [])
                      .filter((i) => i.medium !== 'console')
                      .map((iface) => (
                        <option key={iface.id} value={iface.id}>
                          {iface.name} ({iface.operationalState})
                        </option>
                      ))}
                  </select>
                </label>
              )}

              {trafficDraft.operation === 'dns' && (
                <>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Hostname to Resolve
                    </span>
                    <input
                      type="text"
                      list="dns-host-suggestions"
                      value={trafficDraft.hostname}
                      onChange={(e) => setTrafficDraft({ hostname: e.target.value })}
                      placeholder="e.g. portal.corp.netverse.local"
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    />
                    <datalist id="dns-host-suggestions">
                      {availableDnsHostSuggestions.map((host) => (
                        <option key={host} value={host} />
                      ))}
                    </datalist>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Record Type
                    </span>
                    <select
                      value={dnsRecordType}
                      onChange={(e) =>
                        setDnsRecordType(e.target.value as 'A' | 'CNAME' | 'PTR')
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    >
                      <option value="A">A (IPv4 Host)</option>
                      <option value="CNAME">CNAME (Alias)</option>
                      <option value="PTR">PTR (Reverse)</option>
                    </select>
                  </label>
                </>
              )}

              {trafficDraft.operation !== 'dhcp' && trafficDraft.operation !== 'dns' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    {trafficDraft.operation === 'ethernet'
                      ? 'Destination MAC / Host'
                      : 'Target IP or Hostname'}
                  </span>
                  <input
                    type="text"
                    list="traffic-target-suggestions"
                    value={trafficDraft.target}
                    onChange={(e) =>
                      setTrafficDraft({
                        target: e.target.value,
                        destinationDeviceId: '',
                      })
                    }
                    placeholder={
                      trafficDraft.operation === 'ethernet'
                        ? 'e.g. FF:FF:FF:FF:FF:FF'
                        : 'e.g. 192.168.1.10'
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                  <datalist id="traffic-target-suggestions">
                    {availableTargetSuggestions.map((item) => (
                      <option key={item.deviceId} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </datalist>
                </label>
              )}

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Packet Count
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={trafficDraft.count}
                    onChange={(e) =>
                      setTrafficDraft({
                        count: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                      })
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Size (bytes)
                  </span>
                  <input
                    type="number"
                    min={46}
                    max={1500}
                    value={trafficDraft.packetSizeBytes}
                    onChange={(e) =>
                      setTrafficDraft({
                        packetSizeBytes: Math.max(
                          46,
                          Math.min(1500, Number(e.target.value) || 64),
                        ),
                      })
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Interval (ms)
                </span>
                <input
                  type="number"
                  min={10}
                  max={2000}
                  value={trafficDraft.intervalMs}
                  onChange={(e) => {
                    const ms = Math.max(10, Math.min(2000, Number(e.target.value) || 100));
                    setTrafficDraft({
                      intervalMs: ms,
                      ratePps: Math.max(1, Math.round(1000 / ms)),
                    });
                  }}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Traffic Rate (pps)
                </span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={trafficDraft.ratePps}
                  onChange={(e) => {
                    const pps = Math.max(1, Math.min(100, Number(e.target.value) || 10));
                    setTrafficDraft({
                      ratePps: pps,
                      intervalMs: Math.max(10, Math.round(1000 / pps)),
                    });
                  }}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                />
              </label>

              {(trafficDraft.operation === 'tcp' ||
                trafficDraft.operation === 'udp' ||
                trafficDraft.operation === 'http') && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Destination Port
                  </span>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={65535}
                      value={trafficDraft.destinationPort}
                      onChange={(e) =>
                        setTrafficDraft({
                          destinationPort: Number(e.target.value) || 80,
                        })
                      }
                      className="w-24 rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    />
                    <select
                      aria-label="Port preset"
                      value=""
                      onChange={(e) => {
                        if (e.target.value) {
                          setTrafficDraft({ destinationPort: Number(e.target.value) });
                        }
                      }}
                      className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200"
                    >
                      <option value="">Preset...</option>
                      <option value="80">80 (HTTP)</option>
                      <option value="443">443 (HTTPS)</option>
                      <option value="21">21 (FTP)</option>
                      <option value="53">53 (DNS)</option>
                      <option value="67">67 (DHCP)</option>
                    </select>
                  </div>
                </label>
              )}

              {trafficDraft.operation === 'ping' && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Initial TTL
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={255}
                    value={trafficDraft.initialTtl}
                    onChange={(e) =>
                      setTrafficDraft({ initialTtl: Number(e.target.value) || 64 })
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                </label>
              )}
            </div>

            {lastResult && (
              <div className="flex flex-wrap items-center gap-4 border-y border-slate-200 py-2 font-mono text-[11px] tabular-nums dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Last Run ({lastResult.operation.toUpperCase()}):
                </span>
                <span className="text-slate-900 dark:text-white">
                  Sent: {lastResult.packetsTransmitted}
                </span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  Received: {lastResult.packetsDelivered}
                </span>
                <span className="text-amber-600 dark:text-amber-400">
                  Failed: {lastFailedCount}
                </span>
                <span className="text-red-600 dark:text-red-400">
                  Dropped: {lastResult.packetsDropped}
                </span>
                <span className="text-sky-600 dark:text-sky-400">
                  Success: {lastSuccessRate}%
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  Avg Response:{' '}
                  {lastResult.averageLatencyMs !== undefined
                    ? `${lastResult.averageLatencyMs} ms`
                    : 'N/A'}
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Runs deterministic traversal across live interfaces, links, VLANs, ARP caches, ACLs, NAT, and L3 routes.
              </p>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Generate Traffic</span>
              </button>
            </div>

            {trafficError && (
              <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
                {trafficError}
              </p>
            )}
          </form>
        )
      )}

      {/* Tab Body: Packet Simulation */}
      {activeTab === 'packet-simulation' && (
        hops.length === 0 ? (
          <EmptyBottomState
            icon={PlayCircle}
            title="Packet Simulation Ready"
            detail="Run an Ethernet, ARP, Ping, Traceroute, DHCP, DNS, TCP, UDP, or HTTP test from Traffic Generator or CLI console to trace every hop."
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-1.5 text-xs dark:border-slate-800 dark:bg-[#0B1120]">
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={cn(
                    'font-mono text-[11px] font-semibold uppercase',
                    lastResult?.status === 'failed' || simStatus === 'failed'
                      ? 'text-red-600 dark:text-red-400'
                      : simStatus === 'paused'
                        ? 'text-amber-600 dark:text-amber-400'
                        : simStatus === 'running'
                          ? 'text-sky-600 dark:text-sky-400'
                          : 'text-emerald-600 dark:text-emerald-400',
                  )}
                >
                  {lastResult?.operation.toUpperCase() ?? 'SIM'} · {simStatus}
                </span>
                <span className="text-[11px] text-slate-700 dark:text-slate-300">
                  {lastResult?.summary}
                </span>
                {lastResult?.failureReason && (
                  <span className="font-mono text-[11px] font-semibold text-red-600 dark:text-red-400">
                    {lastResult.failureReason}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 font-mono text-[11px]">
                <span className="mr-2 tabular-nums text-slate-500 dark:text-slate-400">
                  TX {lastResult?.packetsTransmitted ?? 0} · RX {lastResult?.packetsDelivered ?? 0} · Drop {lastResult?.packetsDropped ?? 0}
                  {lastResult?.averageLatencyMs !== undefined
                    ? ` · Avg ${lastResult.averageLatencyMs}ms`
                    : ''}
                </span>
                <select
                  aria-label="Playback speed"
                  value={playbackSpeed}
                  onChange={(e) =>
                    setPlaybackSpeed(Number(e.target.value) as SimulationPlaybackSpeed)
                  }
                  className="mr-1 h-6 rounded border border-slate-200 bg-white px-1.5 text-[11px] tabular-nums text-slate-700 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200"
                >
                  <option value={0.5}>0.5x</option>
                  <option value={1}>1x</option>
                  <option value={2}>2x</option>
                  <option value={4}>4x</option>
                </select>
                <button
                  type="button"
                  disabled={effectiveHopIdx <= 0}
                  onClick={stepBackward}
                  title="Previous hop"
                  aria-label="Previous hop"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-200 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <SkipBack className="h-3 w-3" />
                </button>
                {simStatus === 'running' ? (
                  <button
                    type="button"
                    onClick={pauseSimulation}
                    title="Pause playback"
                    aria-label="Pause playback"
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Pause className="h-3 w-3" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resumeSimulation}
                    title="Resume playback"
                    aria-label="Resume playback"
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Play className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={currentHopIndex >= hops.length - 1}
                  onClick={() => stepForward(false)}
                  title="Next hop"
                  aria-label="Next hop"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-200 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <SkipForward className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  disabled={simStatus !== 'running' && simStatus !== 'paused'}
                  onClick={stopSimulation}
                  title="Stop playback"
                  aria-label="Stop playback"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-200 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Square className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={resetSimulationState}
                  title="Clear simulation"
                  aria-label="Clear simulation"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('packet-inspector')}
                  className="ml-1 rounded bg-sky-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 whitespace-nowrap shrink-0"
                >
                  Inspect Packet
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-1.5 font-mono text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-2">Step</th>
                    <th className="py-1.5 pr-2">Time</th>
                    <th className="py-1.5 pr-2">Proto</th>
                    <th className="py-1.5 pr-2">Device</th>
                    <th className="py-1.5 pr-2">Action</th>
                    <th className="py-1.5 pr-2">Interface / Link</th>
                    <th className="py-1.5">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {hops.map((hop, idx) => {
                    const selected = idx === effectiveHopIdx;
                    return (
                      <tr
                        key={`${hop.stepIndex}-${hop.packetId}-${idx}`}
                        onClick={() => selectHop(idx)}
                        className={cn(
                          'cursor-pointer text-[11px] transition-colors',
                          selected
                            ? 'bg-sky-50 text-slate-900 dark:bg-sky-950/50 dark:text-white'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40',
                        )}
                      >
                        <td className="py-1.5 pr-2 tabular-nums text-slate-500">
                          #{hop.stepIndex + 1}
                        </td>
                        <td className="py-1.5 pr-2 whitespace-nowrap tabular-nums text-slate-500">
                          +{hop.timestampMs}ms
                        </td>
                        <td className="py-1.5 pr-2 font-semibold text-sky-600 dark:text-sky-400">
                          {hop.protocol}
                        </td>
                        <td className="py-1.5 pr-2 whitespace-nowrap font-semibold">
                          {hop.deviceHostname}
                        </td>
                        <td
                          className={cn(
                            'py-1.5 pr-2 whitespace-nowrap font-semibold',
                            hop.action === 'dropped'
                              ? 'text-red-600 dark:text-red-400'
                              : hop.action === 'delivered'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-700 dark:text-slate-200',
                          )}
                        >
                          {hop.action}
                        </td>
                        <td className="py-1.5 pr-2 whitespace-nowrap text-slate-500 dark:text-slate-400">
                          {[hop.ingressInterfaceName, hop.egressInterfaceName]
                            .filter(Boolean)
                            .join(' -> ') || 'local'}
                        </td>
                        <td className="py-1.5">
                          {hop.summary}
                          {hop.failureReason ? ` (${hop.failureReason})` : ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}

      {/* Tab Body: Packet Inspector */}
      {activeTab === 'packet-inspector' && (
        !inspectedHop ? (
          <EmptyBottomState
            icon={Eye}
            title="No Packet Selected"
            detail="Run a simulation and click any hop in Packet Simulation or Simulation Timeline to inspect headers and processing history."
          />
        ) : (
          <div className="flex-1 overflow-y-auto px-4 py-3 text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {inspectedHop.packetId} · Hop #{inspectedHop.stepIndex + 1} ({inspectedHop.deviceHostname})
                </span>
                <span className="text-sky-600 dark:text-sky-400">
                  {inspectedHop.protocol} · {inspectedHop.packetSnapshot.sizeBytes} bytes
                </span>
                <span
                  className={cn(
                    'font-semibold',
                    inspectedHop.packetSnapshot.status === 'dropped'
                      ? 'text-red-600 dark:text-red-400'
                      : inspectedHop.packetSnapshot.status === 'delivered'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400',
                  )}
                >
                  {inspectedHop.packetSnapshot.status ?? inspectedHop.action}
                  {inspectedHop.failureReason ? ` · ${inspectedHop.failureReason}` : ''}
                </span>
              </div>

              <div className="flex items-center gap-1.5 font-mono text-[11px]">
                <button
                  type="button"
                  disabled={effectiveHopIdx <= 0}
                  onClick={() => selectHop(effectiveHopIdx - 1)}
                  className="rounded border border-slate-300 px-2 py-0.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Prev
                </button>
                <span className="tabular-nums text-slate-500">
                  {effectiveHopIdx + 1}/{hops.length}
                </span>
                <button
                  type="button"
                  disabled={effectiveHopIdx >= hops.length - 1}
                  onClick={() => selectHop(effectiveHopIdx + 1)}
                  className="rounded border border-slate-300 px-2 py-0.5 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Next
                </button>
              </div>
            </div>

            {/* Required 14 Packet Metadata Summary */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 border-b border-slate-200 pb-2.5 font-mono text-[11px] sm:grid-cols-4 lg:grid-cols-7 dark:border-slate-800">
              <KvRow label="Packet ID" value={inspectedHop.packetSnapshot.id} />
              <KvRow
                label="Source Device"
                value={
                  deviceMap.get(inspectedHop.packetSnapshot.sourceDeviceId)?.hostname ??
                  inspectedHop.packetSnapshot.sourceDeviceId
                }
              />
              <KvRow
                label="Dest Device"
                value={
                  inspectedHop.packetSnapshot.targetDeviceId
                    ? deviceMap.get(inspectedHop.packetSnapshot.targetDeviceId)?.hostname ??
                      inspectedHop.packetSnapshot.targetDeviceId
                    : 'Broadcast / N/A'
                }
              />
              <KvRow
                label="Source IP"
                value={
                  inspectedHop.packetSnapshot.ipv4?.sourceIp ??
                  inspectedHop.packetSnapshot.arp?.senderIp ??
                  'N/A'
                }
              />
              <KvRow
                label="Dest IP"
                value={
                  inspectedHop.packetSnapshot.ipv4?.destinationIp ??
                  inspectedHop.packetSnapshot.arp?.targetIp ??
                  'N/A'
                }
              />
              <KvRow
                label="Source MAC"
                value={
                  inspectedHop.packetSnapshot.ethernet?.sourceMac ??
                  inspectedHop.packetSnapshot.arp?.senderMac ??
                  'N/A'
                }
              />
              <KvRow
                label="Dest MAC"
                value={
                  inspectedHop.packetSnapshot.ethernet?.destinationMac ??
                  inspectedHop.packetSnapshot.arp?.targetMac ??
                  'N/A'
                }
              />
              <KvRow label="Protocol" value={inspectedHop.protocol} />
              <KvRow
                label="Packet Size"
                value={`${inspectedHop.packetSnapshot.sizeBytes} bytes`}
              />
              <KvRow
                label="Current Hop"
                value={`#${inspectedHop.stepIndex + 1} (${inspectedHop.deviceHostname})`}
              />
              <KvRow
                label="Current Iface"
                value={
                  [inspectedHop.ingressInterfaceName, inspectedHop.egressInterfaceName]
                    .filter(Boolean)
                    .join(' -> ') || 'local'
                }
              />
              <KvRow
                label="Status"
                value={inspectedHop.packetSnapshot.status ?? inspectedHop.action}
              />
              <KvRow
                label="Drop Reason"
                value={
                  inspectedHop.failureReason ??
                  inspectedHop.packetSnapshot.failureReason ??
                  'None'
                }
              />
            </div>

            {/* OSI Header Cards */}
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-4 font-mono text-[11px]">
              {inspectedHop.packetSnapshot.ethernet && (
                <InspectorLayerCard title="L2 Ethernet Frame">
                  <KvRow
                    label="Src MAC"
                    value={inspectedHop.packetSnapshot.ethernet.sourceMac}
                  />
                  <KvRow
                    label="Dst MAC"
                    value={inspectedHop.packetSnapshot.ethernet.destinationMac}
                  />
                  <KvRow
                    label="EtherType"
                    value={inspectedHop.packetSnapshot.ethernet.etherType}
                  />
                  <KvRow
                    label="VLAN / Tag"
                    value={
                      inspectedHop.packetSnapshot.ethernet.vlanId
                        ? `VLAN ${inspectedHop.packetSnapshot.ethernet.vlanId} (${
                            inspectedHop.packetSnapshot.ethernet.tagged ? '802.1Q' : 'untagged'
                          })`
                        : 'untagged'
                    }
                  />
                </InspectorLayerCard>
              )}

              {inspectedHop.packetSnapshot.arp && (
                <InspectorLayerCard title="ARP Header">
                  <KvRow
                    label="Opcode"
                    value={inspectedHop.packetSnapshot.arp.opcode.toUpperCase()}
                  />
                  <KvRow
                    label="Sender"
                    value={`${inspectedHop.packetSnapshot.arp.senderIp} (${inspectedHop.packetSnapshot.arp.senderMac})`}
                  />
                  <KvRow
                    label="Target"
                    value={`${inspectedHop.packetSnapshot.arp.targetIp} (${inspectedHop.packetSnapshot.arp.targetMac})`}
                  />
                </InspectorLayerCard>
              )}

              {inspectedHop.packetSnapshot.ipv4 && (
                <InspectorLayerCard title="L3 IPv4 Header">
                  <KvRow
                    label="Src IP"
                    value={inspectedHop.packetSnapshot.ipv4.sourceIp}
                  />
                  <KvRow
                    label="Dst IP"
                    value={inspectedHop.packetSnapshot.ipv4.destinationIp}
                  />
                  <KvRow
                    label="Proto / TTL"
                    value={`${inspectedHop.packetSnapshot.ipv4.protocol} · TTL=${inspectedHop.packetSnapshot.ipv4.ttl}`}
                  />
                  {inspectedHop.packetSnapshot.ipv4.natTranslatedFromIp && (
                    <KvRow
                      label="NAT"
                      value={`${inspectedHop.packetSnapshot.ipv4.natTranslatedFromIp} -> ${inspectedHop.packetSnapshot.ipv4.natTranslatedToIp ?? ''}`}
                    />
                  )}
                </InspectorLayerCard>
              )}

              {inspectedHop.routingDecision && (
                <InspectorLayerCard title="Routing Lookup">
                  <KvRow
                    label="Route"
                    value={
                      inspectedHop.routingDecision.routeCode
                        ? `${inspectedHop.routingDecision.routeCode} ${inspectedHop.routingDecision.matchedPrefix}/${inspectedHop.routingDecision.matchedCidr}`
                        : 'No match'
                    }
                  />
                  <KvRow
                    label="Next Hop"
                    value={inspectedHop.routingDecision.nextHopIp ?? 'local'}
                  />
                  <KvRow
                    label="Exit Intf"
                    value={inspectedHop.routingDecision.outInterfaceName ?? '-'}
                  />
                  <KvRow
                    label="Decision"
                    value={inspectedHop.routingDecision.reason}
                  />
                </InspectorLayerCard>
              )}

              {inspectedHop.packetSnapshot.icmp && (
                <InspectorLayerCard title="ICMP Payload">
                  <KvRow
                    label="Type / Code"
                    value={`${inspectedHop.packetSnapshot.icmp.type} (${inspectedHop.packetSnapshot.icmp.code})`}
                  />
                  <KvRow
                    label="ID / Seq"
                    value={`${inspectedHop.packetSnapshot.icmp.identifier} / ${inspectedHop.packetSnapshot.icmp.sequence}`}
                  />
                </InspectorLayerCard>
              )}

              {inspectedHop.packetSnapshot.transport && (
                <InspectorLayerCard title={`L4 ${inspectedHop.packetSnapshot.transport.protocol}`}>
                  <KvRow
                    label="Ports"
                    value={`${inspectedHop.packetSnapshot.transport.sourcePort} -> ${inspectedHop.packetSnapshot.transport.destinationPort}`}
                  />
                  {inspectedHop.packetSnapshot.transport.flags && (
                    <KvRow
                      label="Flags"
                      value={inspectedHop.packetSnapshot.transport.flags.join(', ')}
                    />
                  )}
                  <KvRow
                    label="App"
                    value={
                      inspectedHop.packetSnapshot.transport.applicationProtocol ?? 'CUSTOM'
                    }
                  />
                </InspectorLayerCard>
              )}

              {inspectedHop.packetSnapshot.dhcp && (
                <InspectorLayerCard title="DHCP Message">
                  <KvRow
                    label="Type"
                    value={inspectedHop.packetSnapshot.dhcp.messageType}
                  />
                  <KvRow
                    label="XID"
                    value={inspectedHop.packetSnapshot.dhcp.transactionId}
                  />
                  <KvRow
                    label="Client MAC"
                    value={inspectedHop.packetSnapshot.dhcp.clientMac}
                  />
                  {inspectedHop.packetSnapshot.dhcp.offeredIp && (
                    <KvRow
                      label="Offered IP"
                      value={`${inspectedHop.packetSnapshot.dhcp.offeredIp} / ${inspectedHop.packetSnapshot.dhcp.subnetMask ?? ''}`}
                    />
                  )}
                </InspectorLayerCard>
              )}

              {inspectedHop.packetSnapshot.dns && (
                <InspectorLayerCard title="DNS Message">
                  <KvRow
                    label="Phase / RCODE"
                    value={`${inspectedHop.packetSnapshot.dns.phase} · ${inspectedHop.packetSnapshot.dns.rcode}`}
                  />
                  <KvRow
                    label="Query"
                    value={`${inspectedHop.packetSnapshot.dns.hostname} (${inspectedHop.packetSnapshot.dns.recordType})`}
                  />
                  {inspectedHop.packetSnapshot.dns.resolvedIp && (
                    <KvRow
                      label="Resolved IP"
                      value={inspectedHop.packetSnapshot.dns.resolvedIp}
                    />
                  )}
                </InspectorLayerCard>
              )}
            </div>

            {/* Packet Processing History */}
            <div className="border-t border-slate-200 pt-2.5 dark:border-slate-800">
              <h4 className="mb-1.5 text-[11px] font-semibold text-slate-900 dark:text-white">
                Packet Processing History ({packetHistoryHops.length} steps)
              </h4>
              <div className="divide-y divide-slate-100 font-mono text-[11px] dark:divide-slate-800/80">
                {packetHistoryHops.map((step) => (
                  <button
                    key={`hist-${step.stepIndex}`}
                    type="button"
                    onClick={() => selectHop(step.stepIndex)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 py-1 text-left transition-colors',
                      step.stepIndex === effectiveHopIdx
                        ? 'text-sky-700 dark:text-sky-300 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200',
                    )}
                  >
                    <span className="truncate">
                      #{step.stepIndex + 1} · {step.deviceHostname} · {step.action} — {step.summary}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-400">
                      +{step.timestampMs}ms
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )
      )}

      {/* Tab Body: Event Log */}
      {activeTab === 'event-log' && (
        aggregatedLogs.length > 0 ? (
          <div className="flex-1 overflow-y-auto px-4 py-2 font-mono text-xs">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-1.5 pr-3">Time</th>
                  <th className="py-1.5 pr-3">Device</th>
                  <th className="py-1.5 pr-3">Source</th>
                  <th className="py-1.5">Event</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {aggregatedLogs.map((entry) => (
                  <tr
                    key={entry.id}
                    className="text-[11px] text-slate-700 dark:text-slate-300"
                  >
                    <td className="py-1.5 pr-3 whitespace-nowrap text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-1.5 pr-3 whitespace-nowrap font-semibold text-slate-900 dark:text-white">
                      {entry.deviceName}
                    </td>
                    <td
                      className={cn(
                        'py-1.5 pr-3 whitespace-nowrap uppercase',
                        entry.severity === 'error'
                          ? 'text-red-600 dark:text-red-400'
                          : entry.severity === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-sky-600 dark:text-sky-400',
                      )}
                    >
                      {entry.source}
                    </td>
                    <td className="py-1.5">{entry.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyBottomState
            icon={Activity}
            title="Event Log Empty"
            detail="Device state transitions, interface updates, fault events, simulation logs, and CLI configuration events will appear here."
          />
        )
      )}

      {/* Tab Body: Fault Scenarios */}
      {activeTab === 'fault-scenarios' && (
        devices.length === 0 ? (
          <EmptyBottomState
            icon={ShieldAlert}
            title="Open or Build a Topology to Inject Faults"
            detail="Place connected devices on the canvas or visit the Troubleshooting Center to practice fault diagnosis."
          />
        ) : (
          <div className="flex-1 overflow-y-auto px-4 py-2.5 text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  Live Fault Injection ({injectedFaults.length} active)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {primarySelectedDeviceId
                    ? `Target device: ${deviceMap.get(primarySelectedDeviceId)?.hostname ?? 'Selected'}`
                    : 'Auto-selects an eligible device/link from topology'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {injectedFaults.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const count = restoreAllFaults();
                      setFaultNotice(`Restored ${count} active fault(s).`);
                    }}
                    className="rounded border border-emerald-500/40 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
                  >
                    Restore Normal Configuration
                  </button>
                )}
                <Link
                  to="/troubleshooting"
                  className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Open Guided Scenarios
                </Link>
              </div>
            </div>

            {faultNotice && (
              <p className="font-mono text-[11px] text-sky-600 dark:text-sky-400">
                {faultNotice}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {FAULT_CATALOG.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleInjectFault(item.type)}
                  title={item.summary}
                  className="flex flex-col items-start rounded-md border border-slate-200 bg-slate-50 p-2 text-left transition-colors hover:border-sky-400 hover:bg-sky-50/40 dark:border-slate-800 dark:bg-[#0B1120] dark:hover:border-sky-700"
                >
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {item.label}
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-[10px] text-slate-500 dark:text-slate-400">
                    {item.summary}
                  </span>
                </button>
              ))}
            </div>

            {injectedFaults.length > 0 && (
              <div className="divide-y divide-slate-200 border-t border-slate-200 pt-1 dark:divide-slate-800 dark:border-slate-800">
                {injectedFaults.map((fault) => (
                  <div
                    key={fault.id}
                    className="flex items-center justify-between gap-3 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-red-600 dark:text-red-400">
                        {fault.title}
                      </span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {fault.description}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => restoreFault(fault.id)}
                      className="shrink-0 rounded border border-slate-300 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      )}

      {/* Tab Body: Simulation Timeline */}
      {activeTab === 'simulation-timeline' && (
        hops.length === 0 ? (
          <EmptyBottomState
            icon={Clock}
            title="Simulation Timeline Empty"
            detail="Chronological packet creation, ARP resolution, MAC learning, routing decisions, forwarding, delivery, and drop milestones appear here."
          />
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-4 py-1.5 dark:border-slate-800 dark:bg-[#0B1120]">
              {(
                [
                  { id: 'all', label: 'All Events' },
                  { id: 'creation', label: 'Creation' },
                  { id: 'arp-mac', label: 'ARP & MAC' },
                  { id: 'routing', label: 'Routing & ACL' },
                  { id: 'delivery', label: 'Delivery' },
                  { id: 'drops', label: 'Drops' },
                ] as const
              ).map((flt) => (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => setTimelineFilter(flt.id)}
                  className={cn(
                    'rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors',
                    timelineFilter === flt.id
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800',
                  )}
                >
                  {flt.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-2 font-mono text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-3">Time</th>
                    <th className="py-1.5 pr-3">Device</th>
                    <th className="py-1.5 pr-3">Protocol / Action</th>
                    <th className="py-1.5 pr-3">Interface / Path</th>
                    <th className="py-1.5">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredTimelineEntries.map((item) => (
                    <tr
                      key={item.key}
                      onClick={() => {
                        pauseSimulation();
                        selectHop(item.hopIndex);
                        setActiveTab('packet-inspector');
                      }}
                      className="cursor-pointer text-[11px] text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums text-slate-500">
                        +{item.timestampMs} ms
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap font-semibold text-slate-900 dark:text-white">
                        {item.deviceHostname}
                      </td>
                      <td
                        className={cn(
                          'py-1.5 pr-3 whitespace-nowrap',
                          item.badge === 'dropped'
                            ? 'text-red-600 dark:text-red-400'
                            : item.badge === 'delivered'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-sky-600 dark:text-sky-400',
                        )}
                      >
                        {item.protocol} · {item.badge}
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap text-slate-500">
                        {item.interfaces || 'local'}
                      </td>
                      <td className="py-1.5">
                        {item.detail}
                        {item.failureReason ? ` [${item.failureReason}]` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      )}
    </section>
  );
}

function InspectorLayerCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#0B1120] space-y-1">
      <h4 className="font-sans text-[11px] font-semibold text-slate-900 dark:text-white">
        {title}
      </h4>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function KvRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-2 text-[10px]">
      <span className="shrink-0 text-slate-500 dark:text-slate-400">{label}</span>
      <span className="text-right break-all text-slate-900 dark:text-slate-100 tabular-nums">
        {value}
      </span>
    </div>
  );
}

function EmptyBottomState({
  icon: Icon,
  title,
  detail,
}: {
  icon: typeof Terminal;
  title: string;
  detail: string;
}) {
  return (
    <div className="flex flex-1 items-center justify-center overflow-y-auto px-6 py-4 text-center">
      <div className="max-w-md space-y-1.5">
        <Icon className="mx-auto h-5 w-5 text-slate-400" />
        <h3 className="text-xs font-semibold text-slate-900 dark:text-white">{title}</h3>
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {detail}
        </p>
      </div>
    </div>
  );
}
