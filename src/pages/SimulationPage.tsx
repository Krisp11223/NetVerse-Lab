import {
  Clock,
  Eye,
  ExternalLink,
  Layers,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  Send,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  useProjectsStore,
  useSimulationStore,
  type TrafficOperationType,
} from '../store';
import type { SimulationMode, SimulationPlaybackSpeed } from '../types';
import { cn } from '../utilities';

type TimelineFilter = 'all' | 'creation' | 'arp-mac' | 'routing' | 'delivery' | 'drops';

export function SimulationPage() {
  const navigate = useNavigate();
  const activeProject = useProjectsStore((state) => state.activeProject);
  const createProjectFromTemplate = useProjectsStore(
    (state) => state.createProjectFromTemplate,
  );

  const simMode = useSimulationStore((state) => state.mode);
  const simStatus = useSimulationStore((state) => state.status);
  const playbackSpeed = useSimulationStore((state) => state.playbackSpeed);
  const hops = useSimulationStore((state) => state.hops);
  const currentHopIndex = useSimulationStore((state) => state.currentHopIndex);
  const selectedHopIndex = useSimulationStore((state) => state.selectedHopIndex);
  const lastResult = useSimulationStore((state) => state.lastResult);
  const runHistory = useSimulationStore((state) => state.runHistory);
  const trafficDraft = useSimulationStore((state) => state.trafficDraft);

  const setMode = useSimulationStore((state) => state.setMode);
  const setPlaybackSpeed = useSimulationStore((state) => state.setPlaybackSpeed);
  const setTrafficDraft = useSimulationStore((state) => state.setTrafficDraft);
  const selectHop = useSimulationStore((state) => state.selectHop);
  const runTrafficDraft = useSimulationStore((state) => state.runTrafficDraft);
  const executeDns = useSimulationStore((state) => state.executeDns);
  const stepForward = useSimulationStore((state) => state.stepForward);
  const stepBackward = useSimulationStore((state) => state.stepBackward);
  const pauseSimulation = useSimulationStore((state) => state.pauseSimulation);
  const resumeSimulation = useSimulationStore((state) => state.resumeSimulation);
  const stopSimulation = useSimulationStore((state) => state.stopSimulation);
  const resetSimulationState = useSimulationStore((state) => state.resetSimulationState);
  const syncActiveProject = useSimulationStore((state) => state.syncActiveProject);

  const [dnsRecordType, setDnsRecordType] = useState<'A' | 'CNAME' | 'PTR'>('A');
  const [trafficError, setTrafficError] = useState<string | null>(null);
  const [timelineFilter, setTimelineFilter] = useState<TimelineFilter>('all');

  useEffect(() => {
    syncActiveProject(activeProject?.metadata.id ?? null);
  }, [activeProject?.metadata.id, syncActiveProject]);

  useEffect(() => {
    if (simMode !== 'simulation' || simStatus !== 'running') return;
    const intervalMs = Math.max(120, Math.round(650 / playbackSpeed));
    const timer = window.setInterval(() => {
      useSimulationStore.getState().stepForward(true);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [simMode, simStatus, playbackSpeed]);

  const devices = useMemo(() => activeProject?.devices ?? [], [activeProject]);
  const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);

  useEffect(() => {
    if (devices.length === 0) return;
    if (!devices.some((d) => d.id === trafficDraft.sourceDeviceId)) {
      const preferred =
        devices.find((d) => d.interfaces.some((i) => i.ipAddress))?.id ?? devices[0].id;
      setTrafficDraft({ sourceDeviceId: preferred });
    }
  }, [devices, trafficDraft.sourceDeviceId, setTrafficDraft]);

  const effectiveSourceDevice =
    devices.find((d) => d.id === trafficDraft.sourceDeviceId) ?? devices[0];

  const targetSuggestions = useMemo(() => {
    return devices
      .filter((d) => d.id !== effectiveSourceDevice?.id)
      .map((dev) => {
        const ip = dev.interfaces.find((i) => i.ipAddress)?.ipAddress;
        const mac =
          dev.interfaces.find((i) => i.connectionState === 'connected')?.macAddress ??
          dev.interfaces[0]?.macAddress;
        return {
          deviceId: dev.id,
          label: ip ? `${dev.hostname} (${ip})` : `${dev.hostname} (L2)`,
          value: ip ?? mac ?? dev.hostname,
          mac,
        };
      });
  }, [devices, effectiveSourceDevice?.id]);

  const dnsHostSuggestions = useMemo(() => {
    const hosts = new Set<string>();
    for (const dev of devices) {
      for (const rec of dev.services?.dns?.records ?? []) {
        if (rec.hostname) hosts.add(rec.hostname);
      }
    }
    return Array.from(hosts);
  }, [devices]);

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

  const filteredTimeline = useMemo(() => {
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
      } else if (hop.action === 'delivered') category = 'delivery';
      else if (hop.action === 'dropped') category = 'drops';

      return { hop, category };
    });
    if (timelineFilter === 'all') return rows;
    return rows.filter((r) => r.category === timelineFilter);
  }, [hops, timelineFilter]);

  const tracerouteHops =
    lastResult?.operation === 'traceroute'
      ? ((lastResult.details?.hops as
          | Array<{
              hopNumber: number;
              deviceHostname: string;
              ipAddress: string;
              rttMs?: number;
              status: 'ttl-exceeded' | 'reached' | 'dropped' | 'timeout';
              summary: string;
            }>
          | undefined) ?? [])
      : [];

  const handleLoadTemplate = (templateId: string) => {
    const created = createProjectFromTemplate(templateId);
    if (created) {
      syncActiveProject(created.metadata.id);
    }
  };

  const handleRunTraffic = (event: FormEvent) => {
    event.preventDefault();
    if (!effectiveSourceDevice) {
      setTrafficError('Load a topology template or open a project with devices first.');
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
      setTrafficError('Could not run simulation with the current source and target inputs.');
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
    <section className="space-y-6">
      {/* Page Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                Packet Simulation &amp; Diagnostics
              </span>
              {activeProject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeProject.metadata.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {devices.length} devices / {activeProject.connections.length} links
                  </span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Simulation Workbench
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Generate deterministic Ethernet, ARP, ICMP Ping, Traceroute, DHCP, DNS, TCP, UDP, and HTTP traffic against your active topology and inspect every packet hop.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to="/workspace"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <span>Open in Workspace</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/monitoring"
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 whitespace-nowrap shrink-0"
            >
              <span>View Monitoring</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Empty Topology Banner */}
      {(!activeProject || devices.length === 0) && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#111827]">
          <PlayCircle className="mx-auto h-7 w-7 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            No Active Topology Loaded
          </h2>
          <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-500 dark:text-slate-400">
            Load a starter network topology below or build your own in the Network Workspace to generate packets and trace hop-by-hop delivery.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => handleLoadTemplate('small-office')}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
            >
              Load Small Office LAN
            </button>
            <button
              type="button"
              onClick={() => handleLoadTemplate('static-routing')}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Load Static Routing WAN
            </button>
            <button
              type="button"
              onClick={() => handleLoadTemplate('dhcp-dns-network')}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Load DHCP / DNS Services
            </button>
            <button
              type="button"
              onClick={() => navigate('/templates')}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Browse All Templates
            </button>
          </div>
        </div>
      )}

      {activeProject && devices.length > 0 && (
        <>
          {/* Playback Control & Traffic Generator Grid */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Traffic Generator &amp; Playback Controls
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Configure protocol, source/destination endpoints, packet size, count, interval, and playback speed.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <select
                  aria-label="Simulation mode"
                  value={simMode}
                  onChange={(e) => setMode(e.target.value as SimulationMode)}
                  className="h-8 rounded-md border border-slate-300 bg-slate-50 px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200"
                >
                  <option value="realtime">Realtime Mode</option>
                  <option value="simulation">Simulation Mode</option>
                </select>
                <select
                  aria-label="Playback speed"
                  value={playbackSpeed}
                  onChange={(e) =>
                    setPlaybackSpeed(Number(e.target.value) as SimulationPlaybackSpeed)
                  }
                  className="h-8 rounded-md border border-slate-300 bg-slate-50 px-2 text-xs font-medium tabular-nums text-slate-800 dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200"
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
                  aria-label="Previous hop"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <SkipBack className="h-3.5 w-3.5" />
                </button>
                {simStatus === 'running' ? (
                  <button
                    type="button"
                    onClick={pauseSimulation}
                    aria-label="Pause simulation"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 px-2.5 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Pause className="h-3.5 w-3.5" />
                    <span>Pause</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resumeSimulation}
                    aria-label="Play or resume simulation"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 px-2.5 text-sky-700 hover:bg-sky-50 dark:border-slate-700 dark:text-sky-300 dark:hover:bg-sky-950/50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{simStatus === 'paused' ? 'Resume' : 'Run'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={hops.length === 0 || currentHopIndex >= hops.length - 1}
                  onClick={() => stepForward(false)}
                  aria-label="Step forward"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={simStatus !== 'running' && simStatus !== 'paused'}
                  onClick={stopSimulation}
                  aria-label="Stop simulation"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Square className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={resetSimulationState}
                  aria-label="Reset simulation"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <form onSubmit={handleRunTraffic} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-400">
                    Protocol / Operation
                  </span>
                  <select
                    value={trafficDraft.operation}
                    onChange={(e) =>
                      setTrafficDraft({
                        operation: e.target.value as TrafficOperationType,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  >
                    <option value="ping">ICMP Echo (Ping)</option>
                    <option value="traceroute">Traceroute</option>
                    <option value="arp">ARP Request</option>
                    <option value="ethernet">Ethernet Frame</option>
                    <option value="dns">DNS Query</option>
                    <option value="dhcp">DHCP Discovery (DORA)</option>
                    <option value="tcp">TCP Probe</option>
                    <option value="udp">UDP Probe</option>
                    <option value="http">HTTP Probe</option>
                  </select>
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-400">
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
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
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-400">
                      Destination Device
                    </span>
                    <select
                      value={trafficDraft.destinationDeviceId}
                      onChange={(e) => {
                        const chosen = targetSuggestions.find(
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
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    >
                      <option value="">Custom Target...</option>
                      {targetSuggestions.map((item) => (
                        <option key={item.deviceId} value={item.deviceId}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {trafficDraft.operation === 'dns' ? (
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-400">
                      Hostname
                    </span>
                    <input
                      type="text"
                      list="sim-dns-hosts"
                      value={trafficDraft.hostname}
                      onChange={(e) => setTrafficDraft({ hostname: e.target.value })}
                      placeholder="e.g. portal.corp.netverse.local"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    />
                    <datalist id="sim-dns-hosts">
                      {dnsHostSuggestions.map((h) => (
                        <option key={h} value={h} />
                      ))}
                    </datalist>
                  </label>
                ) : trafficDraft.operation !== 'dhcp' ? (
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-400">
                      Target IP / Hostname / MAC
                    </span>
                    <input
                      type="text"
                      value={trafficDraft.target}
                      onChange={(e) =>
                        setTrafficDraft({ target: e.target.value, destinationDeviceId: '' })
                      }
                      placeholder="e.g. 192.168.1.10"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    />
                  </label>
                ) : (
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-400">
                      Client Interface
                    </span>
                    <select
                      value={trafficDraft.clientInterfaceId}
                      onChange={(e) =>
                        setTrafficDraft({ clientInterfaceId: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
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

                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-400">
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-400">
                    Packet Size (bytes)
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
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-400">
                    Interval (ms) / Rate (pps)
                  </span>
                  <div className="grid grid-cols-2 gap-2">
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
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    />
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
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs tabular-nums text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    />
                  </div>
                </label>

                {trafficDraft.operation === 'dns' ? (
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-400">
                      Record Type
                    </span>
                    <select
                      value={dnsRecordType}
                      onChange={(e) =>
                        setDnsRecordType(e.target.value as 'A' | 'CNAME' | 'PTR')
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                    >
                      <option value="A">A (IPv4 Host)</option>
                      <option value="CNAME">CNAME</option>
                      <option value="PTR">PTR</option>
                    </select>
                  </label>
                ) : (
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 whitespace-nowrap"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Generate Traffic</span>
                    </button>
                  </div>
                )}
              </div>

              {trafficDraft.operation === 'dns' && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Run DNS Lookup</span>
                  </button>
                </div>
              )}

              {trafficError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400">
                  {trafficError}
                </p>
              )}
            </form>

            {/* Live Run Summary Metrics */}
            <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-4 font-mono sm:grid-cols-6 dark:border-slate-800">
              <MetricCell label="Packets Sent" value={String(lastResult?.packetsTransmitted ?? 0)} />
              <MetricCell
                label="Received"
                value={String(lastResult?.packetsDelivered ?? 0)}
                tone="emerald"
              />
              <MetricCell label="Failed" value={String(lastFailedCount)} tone="amber" />
              <MetricCell
                label="Dropped"
                value={String(lastResult?.packetsDropped ?? 0)}
                tone="red"
              />
              <MetricCell label="Success Rate" value={`${lastSuccessRate}%`} tone="sky" />
              <MetricCell
                label="Avg Response"
                value={
                  lastResult?.averageLatencyMs !== undefined
                    ? `${lastResult.averageLatencyMs} ms`
                    : '—'
                }
              />
            </div>
          </div>

          {/* Traceroute Path Summary (when active) */}
          {tracerouteHops.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Traceroute Path Summary
              </h2>
              <div className="overflow-x-auto font-mono text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-4">TTL</th>
                      <th className="py-2 pr-4">Device</th>
                      <th className="py-2 pr-4">Responder IP</th>
                      <th className="py-2 pr-4">RTT</th>
                      <th className="py-2">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {tracerouteHops.map((row) => (
                      <tr key={`tr-${row.hopNumber}`}>
                        <td className="py-2 pr-4 tabular-nums text-slate-500">{row.hopNumber}</td>
                        <td className="py-2 pr-4 font-semibold text-slate-900 dark:text-white">
                          {row.deviceHostname}
                        </td>
                        <td className="py-2 pr-4 tabular-nums text-sky-600 dark:text-sky-400">
                          {row.ipAddress}
                        </td>
                        <td className="py-2 pr-4 tabular-nums text-slate-600 dark:text-slate-300">
                          {row.rttMs !== undefined ? `${row.rttMs} ms` : '—'}
                        </td>
                        <td
                          className={cn(
                            'py-2',
                            row.status === 'reached'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : row.status === 'dropped' || row.status === 'timeout'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-600 dark:text-slate-300',
                          )}
                        >
                          {row.summary}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Split Section: Simulation Timeline & Packet Inspector */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Simulation Timeline */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Simulation Timeline
                  </h2>
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {filteredTimeline.length} events
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'creation', label: 'Creation' },
                    { id: 'arp-mac', label: 'ARP / MAC' },
                    { id: 'routing', label: 'Routing / ACL' },
                    { id: 'delivery', label: 'Delivery' },
                    { id: 'drops', label: 'Drops' },
                  ] as const
                ).map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setTimelineFilter(flt.id)}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
                      timelineFilter === flt.id
                        ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
                    )}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>

              {filteredTimeline.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Run a simulation above to trace chronological packet creation, ARP/MAC resolution, forwarding, delivery, and drops.
                </p>
              ) : (
                <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-100 font-mono text-xs dark:divide-slate-800/80">
                  {filteredTimeline.map(({ hop }) => {
                    const selected = hop.stepIndex === effectiveHopIdx;
                    return (
                      <button
                        key={`tl-${hop.stepIndex}-${hop.packetId}`}
                        type="button"
                        onClick={() => {
                          pauseSimulation();
                          selectHop(hop.stepIndex);
                        }}
                        className={cn(
                          'flex w-full items-start justify-between gap-3 py-2.5 px-2 text-left transition-colors',
                          selected
                            ? 'bg-sky-50 dark:bg-sky-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40',
                        )}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="tabular-nums text-slate-400">
                              #{hop.stepIndex + 1}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {hop.deviceHostname}
                            </span>
                            <span
                              className={cn(
                                'font-semibold',
                                hop.action === 'dropped'
                                  ? 'text-red-600 dark:text-red-400'
                                  : hop.action === 'delivered'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-sky-600 dark:text-sky-400',
                              )}
                            >
                              {hop.protocol} · {hop.action}
                            </span>
                          </div>
                          <p className="font-sans text-xs text-slate-600 dark:text-slate-300">
                            {hop.summary}
                          </p>
                        </div>
                        <span className="shrink-0 tabular-nums text-[11px] text-slate-400">
                          +{hop.timestampMs}ms
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Packet Inspector */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Packet Inspector
                  </h2>
                </div>
                {inspectedHop && (
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    Hop {effectiveHopIdx + 1}/{hops.length}
                  </span>
                )}
              </div>

              {!inspectedHop ? (
                <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  Select any hop in the Simulation Timeline to inspect L2/L3/L4 headers and processing history.
                </p>
              ) : (
                <div className="space-y-4 font-mono text-xs">
                  <div className="grid grid-cols-2 gap-3 border-b border-slate-200 pb-3 sm:grid-cols-3 dark:border-slate-800">
                    <DetailField label="Packet ID" value={inspectedHop.packetSnapshot.id} />
                    <DetailField
                      label="Source Device"
                      value={
                        deviceMap.get(inspectedHop.packetSnapshot.sourceDeviceId)
                          ?.hostname ?? inspectedHop.packetSnapshot.sourceDeviceId
                      }
                    />
                    <DetailField
                      label="Dest Device"
                      value={
                        inspectedHop.packetSnapshot.targetDeviceId
                          ? deviceMap.get(inspectedHop.packetSnapshot.targetDeviceId)
                              ?.hostname ??
                            inspectedHop.packetSnapshot.targetDeviceId
                          : 'Broadcast / N/A'
                      }
                    />
                    <DetailField
                      label="Source IP"
                      value={
                        inspectedHop.packetSnapshot.ipv4?.sourceIp ??
                        inspectedHop.packetSnapshot.arp?.senderIp ??
                        'N/A'
                      }
                    />
                    <DetailField
                      label="Dest IP"
                      value={
                        inspectedHop.packetSnapshot.ipv4?.destinationIp ??
                        inspectedHop.packetSnapshot.arp?.targetIp ??
                        'N/A'
                      }
                    />
                    <DetailField
                      label="Source MAC"
                      value={
                        inspectedHop.packetSnapshot.ethernet?.sourceMac ??
                        inspectedHop.packetSnapshot.arp?.senderMac ??
                        'N/A'
                      }
                    />
                    <DetailField
                      label="Dest MAC"
                      value={
                        inspectedHop.packetSnapshot.ethernet?.destinationMac ??
                        inspectedHop.packetSnapshot.arp?.targetMac ??
                        'N/A'
                      }
                    />
                    <DetailField label="Protocol" value={inspectedHop.protocol} />
                    <DetailField
                      label="Packet Size"
                      value={`${inspectedHop.packetSnapshot.sizeBytes} bytes`}
                    />
                    <DetailField
                      label="Current Hop"
                      value={`#${inspectedHop.stepIndex + 1} (${inspectedHop.deviceHostname})`}
                    />
                    <DetailField
                      label="Interface"
                      value={
                        [inspectedHop.ingressInterfaceName, inspectedHop.egressInterfaceName]
                          .filter(Boolean)
                          .join(' -> ') || 'local'
                      }
                    />
                    <DetailField
                      label="Status / Drop"
                      value={`${inspectedHop.packetSnapshot.status ?? inspectedHop.action}${
                        inspectedHop.failureReason ? ` (${inspectedHop.failureReason})` : ''
                      }`}
                    />
                  </div>

                  <div>
                    <h3 className="mb-2 font-sans text-xs font-semibold text-slate-900 dark:text-white">
                      Packet Processing History ({packetHistoryHops.length} hops)
                    </h3>
                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                      {packetHistoryHops.map((step) => (
                        <button
                          key={`ph-${step.stepIndex}`}
                          type="button"
                          onClick={() => selectHop(step.stepIndex)}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 py-1.5 text-left',
                            step.stepIndex === effectiveHopIdx
                              ? 'text-sky-600 dark:text-sky-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-300',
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
              )}
            </div>
          </div>

          {/* Recent Run History */}
          {runHistory.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Recent Simulation Runs ({runHistory.length})
                </h2>
              </div>
              <div className="overflow-x-auto font-mono text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-4">Time</th>
                      <th className="py-2 pr-4">Operation</th>
                      <th className="py-2 pr-4 text-right">TX</th>
                      <th className="py-2 pr-4 text-right">Delivered</th>
                      <th className="py-2 pr-4 text-right">Dropped</th>
                      <th className="py-2 pr-4 text-right">Bytes</th>
                      <th className="py-2">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {[...runHistory].reverse().slice(0, 10).map((run) => (
                      <tr key={run.id} className="text-slate-700 dark:text-slate-300">
                        <td className="py-2 pr-4 whitespace-nowrap tabular-nums text-slate-500">
                          {new Date(run.timestamp).toLocaleTimeString()}
                        </td>
                        <td className="py-2 pr-4 font-semibold uppercase text-sky-600 dark:text-sky-400">
                          {run.operation}
                        </td>
                        <td className="py-2 pr-4 text-right tabular-nums">
                          {run.packetsTransmitted}
                        </td>
                        <td className="py-2 pr-4 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                          {run.packetsDelivered}
                        </td>
                        <td className="py-2 pr-4 text-right tabular-nums text-red-600 dark:text-red-400">
                          {run.packetsDropped}
                        </td>
                        <td className="py-2 pr-4 text-right tabular-nums">
                          {run.totalBytes}
                        </td>
                        <td className="py-2 font-sans text-xs">{run.summary ?? run.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function MetricCell({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'emerald' | 'amber' | 'red' | 'sky';
}) {
  const toneClass =
    tone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'amber'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'red'
          ? 'text-red-600 dark:text-red-400'
          : tone === 'sky'
            ? 'text-sky-600 dark:text-sky-400'
            : 'text-slate-900 dark:text-white';

  return (
    <div className="space-y-0.5">
      <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">{label}</p>
      <p className={cn('text-lg font-semibold tabular-nums', toneClass)}>{value}</p>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">{label}</p>
      <p className="truncate font-semibold text-slate-900 dark:text-white tabular-nums">
        {value}
      </p>
    </div>
  );
}
