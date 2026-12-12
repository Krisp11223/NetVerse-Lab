import { Activity, ExternalLink, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useProjectsStore, useSimulationStore } from '../store';
import { cn } from '../utilities';

type EventFilterType = 'all' | 'packet' | 'interface' | 'config' | 'routing' | 'warning';

export function MonitoringPage() {
  const activeProject = useProjectsStore((state) => state.activeProject);
  const createProjectFromTemplate = useProjectsStore(
    (state) => state.createProjectFromTemplate,
  );

  const networkState = useSimulationStore((state) => state.networkState);
  const runHistory = useSimulationStore((state) => state.runHistory);
  const events = useSimulationStore((state) => state.events);
  const syncActiveProject = useSimulationStore((state) => state.syncActiveProject);
  const runTrafficDraft = useSimulationStore((state) => state.runTrafficDraft);

  const [ifaceSearch, setIfaceSearch] = useState('');
  const [deviceFilter, setDeviceFilter] = useState('all');
  const [eventSearch, setEventSearch] = useState('');
  const [eventFilter, setEventFilter] = useState<EventFilterType>('all');

  const devices = useMemo(() => activeProject?.devices ?? [], [activeProject]);
  const connections = useMemo(() => activeProject?.connections ?? [], [activeProject]);

  // Network Overview Counts (strictly from live topology and simulation counters)
  const overviewStats = useMemo(() => {
    const totalDevices = devices.length;
    const onlineDevices = devices.filter(
      (d) =>
        d.powerState !== 'off' &&
        d.interfaces.some((i) => i.operationalState === 'up'),
    ).length;
    const offlineDevices = Math.max(0, totalDevices - onlineDevices);
    const activeConnections = connections.filter((c) => c.status === 'active').length;
    const failedConnections = connections.filter((c) => c.status !== 'active').length;

    let packetsTransmitted = 0;
    let packetsReceived = 0;
    let packetsDropped = 0;

    if (runHistory.length > 0) {
      for (const run of runHistory) {
        packetsTransmitted += run.packetsTransmitted;
        packetsReceived += run.packetsDelivered;
        packetsDropped += run.packetsDropped;
      }
    } else {
      for (const st of Object.values(networkState.interfaceStatsByKey)) {
        packetsTransmitted += st.txPackets;
        packetsReceived += st.rxPackets;
        packetsDropped += st.droppedPackets;
      }
    }

    return {
      totalDevices,
      onlineDevices,
      offlineDevices,
      activeConnections,
      failedConnections,
      packetsTransmitted,
      packetsReceived,
      packetsDropped,
    };
  }, [devices, connections, runHistory, networkState.interfaceStatsByKey]);

  // Interface Statistics Table Rows
  const interfaceRows = useMemo(() => {
    const rows: Array<{
      key: string;
      deviceId: string;
      deviceHostname: string;
      ifaceName: string;
      speedMbps: number;
      adminState: string;
      operationalState: string;
      rxPackets: number;
      txPackets: number;
      rxBytes: number;
      txBytes: number;
      drops: number;
      errors: number;
      utilizationPct: number;
    }> = [];

    for (const dev of devices) {
      for (const iface of dev.interfaces) {
        if (iface.medium === 'console') continue;
        const statKey = `${dev.id}:${iface.id}`;
        const st = networkState.interfaceStatsByKey[statKey];
        const rxPackets = st?.rxPackets ?? 0;
        const txPackets = st?.txPackets ?? 0;
        const rxBytes = st?.rxBytes ?? 0;
        const txBytes = st?.txBytes ?? 0;
        const drops = st?.droppedPackets ?? 0;
        const errors = st?.errorPackets ?? 0;
        const speedMbps = iface.speedMbps || 1000;
        // Deterministic link utilization derived strictly from simulated bytes over a 10ms window
        const bitsMoved = (rxBytes + txBytes) * 8;
        const capacityPerWindowBits = speedMbps * 1000;
        const utilizationPct =
          bitsMoved > 0 && capacityPerWindowBits > 0
            ? Math.min(100, Number(((bitsMoved / capacityPerWindowBits) * 100).toFixed(2)))
            : 0;

        rows.push({
          key: statKey,
          deviceId: dev.id,
          deviceHostname: dev.hostname,
          ifaceName: iface.name,
          speedMbps,
          adminState: iface.adminState,
          operationalState: iface.operationalState,
          rxPackets,
          txPackets,
          rxBytes,
          txBytes,
          drops,
          errors,
          utilizationPct,
        });
      }
    }

    return rows.filter((row) => {
      if (deviceFilter !== 'all' && row.deviceId !== deviceFilter) return false;
      if (!ifaceSearch.trim()) return true;
      const q = ifaceSearch.trim().toLowerCase();
      return (
        row.deviceHostname.toLowerCase().includes(q) ||
        row.ifaceName.toLowerCase().includes(q) ||
        row.operationalState.toLowerCase().includes(q)
      );
    });
  }, [devices, networkState.interfaceStatsByKey, deviceFilter, ifaceSearch]);

  // Top Interface Utilization Bars (strictly sorted by bytes moved)
  const topInterfaces = useMemo(() => {
    return [...interfaceRows]
      .filter((r) => r.rxBytes + r.txBytes + r.drops > 0)
      .sort((a, b) => b.rxBytes + b.txBytes - (a.rxBytes + a.txBytes))
      .slice(0, 6);
  }, [interfaceRows]);

  // Device Activity Bars (strictly summed from simulated interface counters)
  const deviceActivity = useMemo(() => {
    return devices
      .map((dev) => {
        let totalPkts = 0;
        let drops = 0;
        for (const iface of dev.interfaces) {
          const st = networkState.interfaceStatsByKey[`${dev.id}:${iface.id}`];
          if (st) {
            totalPkts += st.rxPackets + st.txPackets;
            drops += st.droppedPackets;
          }
        }
        return { id: dev.id, hostname: dev.hostname, totalPkts, drops };
      })
      .filter((d) => d.totalPkts > 0 || d.drops > 0)
      .sort((a, b) => b.totalPkts - a.totalPkts)
      .slice(0, 6);
  }, [devices, networkState.interfaceStatsByKey]);

  // Combined Event Monitoring Feed
  const eventFeed = useMemo(() => {
    const items: Array<{
      id: string;
      timestamp: string;
      category: EventFilterType;
      sourceLabel: string;
      severity: 'info' | 'warning' | 'error';
      message: string;
    }> = [];

    for (const evt of events) {
      let category: EventFilterType = 'packet';
      if (evt.type === 'link-state-changed') category = 'interface';
      else if (evt.type === 'error' || evt.type === 'packet-dropped') category = 'warning';

      items.push({
        id: `evt-${evt.id}`,
        timestamp: new Date(Date.now()).toISOString(),
        category,
        sourceLabel: evt.type,
        severity:
          evt.type === 'packet-dropped' || evt.type === 'error'
            ? 'error'
            : evt.type === 'link-state-changed'
              ? 'warning'
              : 'info',
        message: evt.message,
      });
    }

    for (const nlog of networkState.networkLogs) {
      const cat: EventFilterType =
        nlog.source === 'interface'
          ? 'interface'
          : nlog.source === 'routing'
            ? 'routing'
            : nlog.severity === 'error' || nlog.severity === 'warning'
              ? 'warning'
              : 'config';
      items.push({
        id: `nlog-${nlog.id}`,
        timestamp: nlog.timestamp,
        category: cat,
        sourceLabel: `${nlog.deviceHostname} · ${nlog.source}`,
        severity: nlog.severity,
        message: nlog.message,
      });
    }

    for (const dev of devices) {
      for (const dlog of dev.logs ?? []) {
        const cat: EventFilterType =
          dlog.source === 'interface'
            ? 'interface'
            : dlog.source === 'routing'
              ? 'routing'
              : dlog.severity === 'error' || dlog.severity === 'warning'
                ? 'warning'
                : 'config';
        items.push({
          id: `dlog-${dlog.id}`,
          timestamp: dlog.timestamp,
          category: cat,
          sourceLabel: `${dev.hostname} · ${dlog.source}`,
          severity: dlog.severity,
          message: dlog.message,
        });
      }
    }

    return items
      .filter((row) => {
        if (eventFilter !== 'all' && row.category !== eventFilter) return false;
        if (!eventSearch.trim()) return true;
        const q = eventSearch.trim().toLowerCase();
        return (
          row.sourceLabel.toLowerCase().includes(q) ||
          row.message.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 120);
  }, [events, networkState.networkLogs, devices, eventFilter, eventSearch]);

  const handleLoadStarter = () => {
    const created = createProjectFromTemplate('small-office');
    if (created) {
      syncActiveProject(created.metadata.id);
    }
  };

  return (
    <section className="space-y-6">
      {/* Page Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                Telemetry &amp; Visibility
              </span>
              {activeProject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeProject.metadata.name}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Network Monitoring
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Live interface counters, packet transmission and drop history, link utilization, and event monitoring computed directly from your active topology and simulation runs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeProject && devices.length > 0 && (
              <button
                type="button"
                onClick={() => runTrafficDraft()}
                className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 whitespace-nowrap"
              >
                Sample Traffic Probe
              </button>
            )}
            <Link
              to="/simulation"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <span>Simulation Workbench</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {!activeProject || devices.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#111827]">
          <Activity className="mx-auto h-7 w-7 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            No Topology Open for Monitoring
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
            Open an existing project or load a starter topology to inspect device availability, interface counters, and traffic charts.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={handleLoadStarter}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
            >
              Load Small Office Topology
            </button>
            <Link
              to="/projects"
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Open My Projects
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* 1. Network Overview Cards */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
            <OverviewStat label="Total Devices" value={overviewStats.totalDevices} />
            <OverviewStat
              label="Online Devices"
              value={overviewStats.onlineDevices}
              tone="emerald"
            />
            <OverviewStat
              label="Offline Devices"
              value={overviewStats.offlineDevices}
              tone={overviewStats.offlineDevices > 0 ? 'amber' : 'neutral'}
            />
            <OverviewStat
              label="Active Links"
              value={overviewStats.activeConnections}
              tone="emerald"
            />
            <OverviewStat
              label="Failed Links"
              value={overviewStats.failedConnections}
              tone={overviewStats.failedConnections > 0 ? 'red' : 'neutral'}
            />
            <OverviewStat
              label="Packets TX"
              value={overviewStats.packetsTransmitted}
              tone="sky"
            />
            <OverviewStat
              label="Packets RX"
              value={overviewStats.packetsReceived}
              tone="emerald"
            />
            <OverviewStat
              label="Packets Dropped"
              value={overviewStats.packetsDropped}
              tone={overviewStats.packetsDropped > 0 ? 'red' : 'neutral'}
            />
          </div>

          {/* 2. Simulation-Derived Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Traffic History & Packet Transmission */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Traffic &amp; Packet Transmission History
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Delivered vs. dropped packets and total bytes across simulation runs
                  </p>
                </div>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {runHistory.length} runs
                </span>
              </div>

              {runHistory.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 text-center dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No simulation traffic recorded yet for this project.
                  </p>
                  <button
                    type="button"
                    onClick={() => runTrafficDraft()}
                    className="mt-2.5 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
                  >
                    Run Initial Traffic Probe
                  </button>
                </div>
              ) : (
                <SimulationHistorySvgChart runs={runHistory.slice(-12)} />
              )}
            </div>

            {/* Interface Utilization & Device Activity */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Interface Utilization &amp; Device Activity
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Measured byte throughput and packet processing per node
                </p>
              </div>

              {topInterfaces.length === 0 && deviceActivity.length === 0 ? (
                <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  Interface utilization and device activity bars populate once simulated packets traverse interfaces.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Busiest Interfaces (Bytes)
                    </h3>
                    <div className="space-y-2 font-mono text-[11px]">
                      {(() => {
                        const maxBytes = Math.max(
                          1,
                          ...topInterfaces.map((i) => i.rxBytes + i.txBytes),
                        );
                        return topInterfaces.map((row) => {
                          const bytes = row.rxBytes + row.txBytes;
                          const pct = Math.max(4, Math.round((bytes / maxBytes) * 100));
                          return (
                            <div key={row.key} className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-slate-700 dark:text-slate-200">
                                  {row.deviceHostname} · {row.ifaceName}
                                </span>
                                <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                                  {bytes} B ({row.utilizationPct}%)
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-sky-500"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Device Activity (Packets)
                    </h3>
                    <div className="space-y-2 font-mono text-[11px]">
                      {(() => {
                        const maxPkts = Math.max(
                          1,
                          ...deviceActivity.map((d) => d.totalPkts + d.drops),
                        );
                        return deviceActivity.map((dev) => {
                          const total = dev.totalPkts + dev.drops;
                          const pct = Math.max(4, Math.round((total / maxPkts) * 100));
                          return (
                            <div key={dev.id} className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-slate-700 dark:text-slate-200">
                                  {dev.hostname}
                                </span>
                                <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                                  {dev.totalPkts} pkts
                                  {dev.drops > 0 ? ` · ${dev.drops} drop` : ''}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                  className={cn(
                                    'h-full rounded-full',
                                    dev.drops > 0 && dev.totalPkts === 0
                                      ? 'bg-red-500'
                                      : 'bg-emerald-500',
                                  )}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3. Interface Statistics Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Interface Statistics ({interfaceRows.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real per-interface link state, speed, RX/TX counters, drops, errors, and utilization
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="search"
                    value={ifaceSearch}
                    onChange={(e) => setIfaceSearch(e.target.value)}
                    placeholder="Filter interface..."
                    className="h-8 rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                </div>
                <select
                  aria-label="Filter by device"
                  value={deviceFilter}
                  onChange={(e) => setDeviceFilter(e.target.value)}
                  className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                >
                  <option value="all">All Devices</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.hostname}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto font-mono text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Device</th>
                    <th className="py-2 pr-3">Interface</th>
                    <th className="py-2 pr-3 text-right">Speed</th>
                    <th className="py-2 pr-3">Admin</th>
                    <th className="py-2 pr-3">Operational</th>
                    <th className="py-2 pr-3 text-right">RX Pkts</th>
                    <th className="py-2 pr-3 text-right">TX Pkts</th>
                    <th className="py-2 pr-3 text-right">RX Bytes</th>
                    <th className="py-2 pr-3 text-right">TX Bytes</th>
                    <th className="py-2 pr-3 text-right">Drops</th>
                    <th className="py-2 pr-3 text-right">Errors</th>
                    <th className="py-2 text-right">Util %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {interfaceRows.map((row) => (
                    <tr
                      key={row.key}
                      className="text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-white">
                        {row.deviceHostname}
                      </td>
                      <td className="py-2 pr-3 text-sky-600 dark:text-sky-400">
                        {row.ifaceName}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {row.speedMbps} Mbps
                      </td>
                      <td
                        className={cn(
                          'py-2 pr-3',
                          row.adminState === 'up'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400',
                        )}
                      >
                        {row.adminState}
                      </td>
                      <td
                        className={cn(
                          'py-2 pr-3',
                          row.operationalState === 'up'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400',
                        )}
                      >
                        {row.operationalState}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.rxPackets}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.txPackets}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.rxBytes}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{row.txBytes}</td>
                      <td
                        className={cn(
                          'py-2 pr-3 text-right tabular-nums',
                          row.drops > 0 && 'font-semibold text-red-600 dark:text-red-400',
                        )}
                      >
                        {row.drops}
                      </td>
                      <td
                        className={cn(
                          'py-2 pr-3 text-right tabular-nums',
                          row.errors > 0 && 'font-semibold text-red-600 dark:text-red-400',
                        )}
                      >
                        {row.errors}
                      </td>
                      <td className="py-2 text-right tabular-nums">
                        {row.utilizationPct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. Event Monitoring */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Event Monitoring ({eventFeed.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real simulation events, interface carrier changes, routing updates, and configuration warnings
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'packet', label: 'Packets' },
                      { id: 'interface', label: 'Links' },
                      { id: 'config', label: 'Config' },
                      { id: 'routing', label: 'Routing' },
                      { id: 'warning', label: 'Warnings/Drops' },
                    ] as const
                  ).map((flt) => (
                    <button
                      key={flt.id}
                      type="button"
                      onClick={() => setEventFilter(flt.id)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
                        eventFilter === flt.id
                          ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                          : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
                      )}
                    >
                      {flt.label}
                    </button>
                  ))}
                </div>
                <input
                  type="search"
                  value={eventSearch}
                  onChange={(e) => setEventSearch(e.target.value)}
                  placeholder="Search events..."
                  className="h-8 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                />
              </div>
            </div>

            {eventFeed.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No matching events recorded yet. Interface toggles, fault injections, CLI edits, and packet simulations append events here.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 font-mono text-xs dark:divide-slate-800/80">
                {eventFeed.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 py-2"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <span
                        className={cn(
                          'mr-2 font-semibold',
                          entry.severity === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : entry.severity === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-sky-600 dark:text-sky-400',
                        )}
                      >
                        {entry.sourceLabel}
                      </span>
                      <span className="font-sans text-slate-700 dark:text-slate-300">
                        {entry.message}
                      </span>
                    </div>
                    <span className="shrink-0 tabular-nums text-[11px] text-slate-400">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function OverviewStat({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  tone?: 'neutral' | 'emerald' | 'amber' | 'red' | 'sky';
}) {
  const valueColor =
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
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
      <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
      <p className={cn('mt-1 font-mono text-2xl font-semibold tabular-nums', valueColor)}>
        {value}
      </p>
    </div>
  );
}

function SimulationHistorySvgChart({
  runs,
}: {
  runs: Array<{
    id: string;
    operation: string;
    packetsDelivered: number;
    packetsDropped: number;
    totalBytes: number;
  }>;
}) {
  const width = 560;
  const height = 180;
  const padX = 28;
  const padY = 20;
  const chartW = width - padX * 2;
  const chartH = height - padY * 2;

  const maxPkts = Math.max(
    1,
    ...runs.map((r) => r.packetsDelivered + r.packetsDropped),
  );
  const maxBytes = Math.max(1, ...runs.map((r) => r.totalBytes));
  const stepX = chartW / Math.max(1, runs.length);
  const barW = Math.min(24, Math.max(10, stepX * 0.48));

  const bytesPolyline = runs
    .map((r, i) => {
      const cx = padX + stepX * i + stepX / 2;
      const cy = padY + chartH - (r.totalBytes / maxBytes) * chartH;
      return `${cx},${cy}`;
    })
    .join(' ');

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-48 overflow-visible"
        role="img"
        aria-label="Simulation packets delivered vs dropped and bytes history chart"
      >
        {[0.25, 0.5, 0.75, 1].map((frac) => {
          const y = padY + chartH * (1 - frac);
          return (
            <line
              key={frac}
              x1={padX}
              x2={width - padX}
              y1={y}
              y2={y}
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-800"
              strokeDasharray="3 3"
            />
          );
        })}

        {runs.map((run, i) => {
          const cx = padX + stepX * i + stepX / 2;
          const delH = (run.packetsDelivered / maxPkts) * chartH;
          const drpH = (run.packetsDropped / maxPkts) * chartH;
          return (
            <g key={run.id}>
              {delH > 0 && (
                <rect
                  x={cx - barW / 2}
                  y={padY + chartH - delH}
                  width={barW}
                  height={delH}
                  rx={2}
                  fill="#10B981"
                  fillOpacity={0.85}
                >
                  <title>{`${run.operation.toUpperCase()}: ${run.packetsDelivered} delivered`}</title>
                </rect>
              )}
              {drpH > 0 && (
                <rect
                  x={cx - barW / 2}
                  y={padY + chartH - delH - drpH}
                  width={barW}
                  height={drpH}
                  rx={2}
                  fill="#EF4444"
                  fillOpacity={0.85}
                >
                  <title>{`${run.operation.toUpperCase()}: ${run.packetsDropped} dropped`}</title>
                </rect>
              )}
              <text
                x={cx}
                y={height - 4}
                textAnchor="middle"
                fontSize={9}
                className="fill-slate-500 font-mono"
              >
                {run.operation.toUpperCase().slice(0, 4)}
              </text>
            </g>
          );
        })}

        {runs.length > 1 && (
          <polyline
            fill="none"
            stroke="#0EA5E9"
            strokeWidth={2}
            points={bytesPolyline}
          />
        )}
      </svg>

      <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
          Delivered Packets
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
          Dropped Packets
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 bg-sky-500" />
          Total Bytes (scaled to max {maxBytes} B)
        </span>
      </div>
    </div>
  );
}
