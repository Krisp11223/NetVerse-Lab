import {
  CheckCircle2,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Network,
  Radar,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { runSimulatedNetworkDiscovery } from '../features/discovery/networkDiscovery';
import {
  buildNetworkDocumentationReport,
  generateDocumentationCsv,
  generateDocumentationJson,
  generateDocumentationPdfBytes,
  generateTopologySvg,
  renderSvgToPngBlob,
} from '../features/documentation/docGenerator';
import { useProjectsStore, useSimulationStore } from '../store';
import { cn } from '../utilities';

type DocsTab = 'documentation' | 'discovery';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DocumentationPage() {
  const activeProject = useProjectsStore((state) => state.activeProject);
  const createProjectFromTemplate = useProjectsStore(
    (state) => state.createProjectFromTemplate,
  );
  const lastResult = useSimulationStore((state) => state.lastResult);
  const runHistory = useSimulationStore((state) => state.runHistory);
  const syncActiveProject = useSimulationStore((state) => state.syncActiveProject);

  const [activeTab, setActiveTab] = useState<DocsTab>('documentation');
  const [seedDeviceId, setSeedDeviceId] = useState('');
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [discoveryVersion, setDiscoveryVersion] = useState(0);

  const discovery = useMemo(
    () => {
      void discoveryVersion;
      return runSimulatedNetworkDiscovery(activeProject, seedDeviceId || undefined);
    },
    [activeProject, seedDeviceId, discoveryVersion],
  );

  const report = useMemo(
    () =>
      activeProject
        ? buildNetworkDocumentationReport(activeProject, {
            lastResult,
            runHistory,
            discoverySeedDeviceId: seedDeviceId || undefined,
          })
        : null,
    [activeProject, lastResult, runHistory, seedDeviceId, discoveryVersion],
  );

  const topologySvg = useMemo(
    () => (activeProject ? generateTopologySvg(activeProject) : ''),
    [activeProject],
  );

  const safeFileBase = (activeProject?.metadata.name ?? 'netverse-topology')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const handleExportPdf = () => {
    if (!report) return;
    const bytes = generateDocumentationPdfBytes(report);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    triggerDownload(new Blob([buffer], { type: 'application/pdf' }), `${safeFileBase}-report.pdf`);
    setExportStatus(`Exported ${safeFileBase}-report.pdf (${bytes.byteLength} bytes).`);
  };

  const handleExportCsv = () => {
    if (!report) return;
    const csv = generateDocumentationCsv(report);
    triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${safeFileBase}-inventory.csv`);
    setExportStatus(`Exported ${safeFileBase}-inventory.csv.`);
  };

  const handleExportJson = () => {
    if (!report) return;
    const json = generateDocumentationJson(report);
    triggerDownload(new Blob([json], { type: 'application/json' }), `${safeFileBase}-documentation.json`);
    setExportStatus(`Exported ${safeFileBase}-documentation.json.`);
  };

  const handleExportSvg = () => {
    if (!topologySvg) return;
    triggerDownload(new Blob([topologySvg], { type: 'image/svg+xml' }), `${safeFileBase}-topology.svg`);
    setExportStatus(`Exported ${safeFileBase}-topology.svg.`);
  };

  const handleExportPng = async () => {
    if (!topologySvg) return;
    try {
      const pngBlob = await renderSvgToPngBlob(topologySvg);
      triggerDownload(pngBlob, `${safeFileBase}-topology.png`);
      setExportStatus(`Exported ${safeFileBase}-topology.png (${pngBlob.size} bytes).`);
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'PNG export failed.');
    }
  };

  const handleLoadStarter = () => {
    const created = createProjectFromTemplate('enterprise-network');
    if (created) syncActiveProject(created.metadata.id);
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                Topology Reports &amp; Reachability Discovery
              </span>
              {activeProject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeProject.metadata.name}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Network Discovery &amp; Documentation
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Run topology-driven simulated network discovery from any seed device and export live documentation in PDF, CSV, JSON, PNG, and SVG formats.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-[#0B1120]">
            <button
              type="button"
              onClick={() => setActiveTab('documentation')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors',
                activeTab === 'documentation'
                  ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400',
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Documentation &amp; Exports</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('discovery')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors',
                activeTab === 'discovery'
                  ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400',
              )}
            >
              <Radar className="h-3.5 w-3.5" />
              <span>Simulated Discovery</span>
            </button>
          </div>
        </div>
      </div>

      {!activeProject || !report ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#111827]">
          <Network className="mx-auto h-7 w-7 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            No Active Topology Open
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-slate-500 dark:text-slate-400">
            Open an existing project or load a starter enterprise topology to run discovery and export live documentation.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={handleLoadStarter}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
            >
              Load Enterprise Starter Topology
            </button>
            <Link
              to="/projects"
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Open My Projects
            </Link>
          </div>
        </div>
      ) : activeTab === 'documentation' ? (
        <div className="space-y-6">
          {/* Export Toolbar */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Export Topology Documentation
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All exports reflect current live devices, interfaces, cables, IP allocations, routes, optical budgets, and discovery results
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <FileCode2 className="h-3.5 w-3.5 text-amber-600" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-sky-600" />
                  <span>Export PNG</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export SVG</span>
                </button>
              </div>
            </div>

            {exportStatus && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 font-mono text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                {exportStatus}
              </p>
            )}
          </div>

          {/* Live Topology SVG Preview */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Topology Diagram Preview (Vector SVG / PNG Source)
            </h2>
            <div
              className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B1120] p-2"
              dangerouslySetInnerHTML={{ __html: topologySvg }}
            />
          </div>

          {/* Inventory & IP Table */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Device Inventory ({report.devices.length})
              </h2>
              <div className="max-h-72 overflow-y-auto font-mono text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-2">Hostname</th>
                      <th className="py-1.5 pr-2">Model</th>
                      <th className="py-1.5 pr-2">Role</th>
                      <th className="py-1.5 text-right">Ports</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {report.devices.map((d) => (
                      <tr key={d.hostname}>
                        <td className="py-1.5 pr-2 font-semibold">{d.hostname}</td>
                        <td className="py-1.5 pr-2 font-sans text-slate-600 dark:text-slate-300">{d.modelName}</td>
                        <td className="py-1.5 pr-2">{d.category}</td>
                        <td className="py-1.5 text-right">{d.interfaceCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                IP Allocation Table ({report.ipAllocations.length})
              </h2>
              <div className="max-h-72 overflow-y-auto font-mono text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-2">Device</th>
                      <th className="py-1.5 pr-2">Port</th>
                      <th className="py-1.5 pr-2">IPv4 / Mask</th>
                      <th className="py-1.5">Gateway</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {report.ipAllocations.map((ip, i) => (
                      <tr key={i}>
                        <td className="py-1.5 pr-2 font-semibold">{ip.deviceHostname}</td>
                        <td className="py-1.5 pr-2 text-sky-600 dark:text-sky-400">{ip.interfaceName}</td>
                        <td className="py-1.5 pr-2">{ip.ipAddress} ({ip.subnetMask})</td>
                        <td className="py-1.5">{ip.gateway}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Connections Table */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Connections &amp; Cable Schedule ({report.connections.length})
            </h2>
            <div className="overflow-x-auto font-mono text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-1.5 pr-3">Endpoint A</th>
                    <th className="py-1.5 pr-3">Endpoint B</th>
                    <th className="py-1.5 pr-3">Media</th>
                    <th className="py-1.5 pr-3 text-right">Speed</th>
                    <th className="py-1.5 pr-3">Fiber Span</th>
                    <th className="py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {report.connections.map((c, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 pr-3">{c.sourceDevice}:{c.sourcePort}</td>
                      <td className="py-1.5 pr-3">{c.targetDevice}:{c.targetPort}</td>
                      <td className="py-1.5 pr-3">{c.cableType}</td>
                      <td className="py-1.5 pr-3 text-right">{c.speedMbps} Mbps</td>
                      <td className="py-1.5 pr-3">{c.fiberKm}</td>
                      <td
                        className={cn(
                          'py-1.5 font-semibold',
                          c.status === 'active'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400',
                        )}
                      >
                        {c.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* VLANs & Routing */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                VLAN Information ({report.vlans.length})
              </h2>
              {report.vlans.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No switch VLAN database entries configured in this topology.
                </p>
              ) : (
                <div className="max-h-64 overflow-y-auto font-mono text-xs">
                  <table className="w-full text-left">
                    <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 pr-2">Device</th>
                        <th className="py-1.5 pr-2">VLAN</th>
                        <th className="py-1.5 pr-2">Name</th>
                        <th className="py-1.5">Assigned Ports</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {report.vlans.map((v, i) => (
                        <tr key={i}>
                          <td className="py-1.5 pr-2 font-semibold">{v.deviceHostname}</td>
                          <td className="py-1.5 pr-2 text-sky-600 dark:text-sky-400">{v.vlanId}</td>
                          <td className="py-1.5 pr-2 font-sans">{v.vlanName}</td>
                          <td className="py-1.5 text-slate-500">{v.assignedPorts.join(', ') || 'none'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Routing Information ({report.staticRoutes.length} static routes)
              </h2>
              {report.staticRoutes.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No explicit static or default routes configured (connected subnet routing active on L3 routers).
                </p>
              ) : (
                <div className="max-h-64 overflow-y-auto font-mono text-xs">
                  <table className="w-full text-left">
                    <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 pr-2">Router</th>
                        <th className="py-1.5 pr-2">Destination / Mask</th>
                        <th className="py-1.5 pr-2">Next Hop</th>
                        <th className="py-1.5 text-right">Metric</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {report.staticRoutes.map((rt, i) => (
                        <tr key={i}>
                          <td className="py-1.5 pr-2 font-semibold">{rt.deviceHostname}</td>
                          <td className="py-1.5 pr-2">{rt.destination} / {rt.mask}</td>
                          <td className="py-1.5 pr-2 text-sky-600 dark:text-sky-400">{rt.nextHop}</td>
                          <td className="py-1.5 text-right">{rt.metric}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Services, Config Summary & Simulation Results */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Network Services &amp; Configuration Summary
              </h2>
              <div className="max-h-64 overflow-y-auto font-mono text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-2">Device</th>
                      <th className="py-1.5 pr-2">L3 / NAT</th>
                      <th className="py-1.5 pr-2">Services (DHCP / DNS / HTTP / FTP)</th>
                      <th className="py-1.5 text-right">ACLs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {report.configurations.map((cfg) => {
                      const svc = report.services.find((s) => s.deviceHostname === cfg.deviceHostname);
                      const enabledServices = [
                        svc?.dhcpEnabled ? `DHCP(${svc.dhcpPoolCount})` : null,
                        svc?.dnsEnabled ? `DNS(${svc.dnsRecordCount})` : null,
                        svc?.httpEnabled ? 'HTTP' : null,
                        svc?.ftpEnabled ? 'FTP' : null,
                      ]
                        .filter(Boolean)
                        .join(', ');
                      return (
                        <tr key={cfg.deviceHostname}>
                          <td className="py-1.5 pr-2 font-semibold">{cfg.deviceHostname}</td>
                          <td className="py-1.5 pr-2">
                            {cfg.ipRouting ? 'Routing' : 'Host'}
                            {cfg.natEnabled ? ' · NAT' : ''}
                          </td>
                          <td className="py-1.5 pr-2 text-slate-500">
                            {enabledServices || '-'}
                          </td>
                          <td className="py-1.5 text-right">{cfg.aclRuleCount}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Simulation Results &amp; GPON Optical Budget
              </h2>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-slate-800 dark:bg-[#0B1120] space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Recent Simulation Runs: {report.simulationSummary.recentRunCount}
                </p>
                {report.simulationSummary.lastOperation ? (
                  <>
                    <p>
                      Last Run: {report.simulationSummary.lastOperation.toUpperCase()} ·{' '}
                      <span
                        className={
                          report.simulationSummary.lastStatus === 'completed'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'text-red-600 dark:text-red-400 font-semibold'
                        }
                      >
                        {report.simulationSummary.lastStatus}
                      </span>
                    </p>
                    {report.simulationSummary.lastSummary && (
                      <p className="font-sans text-slate-600 dark:text-slate-300">
                        {report.simulationSummary.lastSummary}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="font-sans text-slate-500">
                    Run a Ping, Traceroute, DHCP, or DNS test in Workspace or Simulation Center to attach live results to this report.
                  </p>
                )}
              </div>

              {report.opticalPaths.length > 0 && (
                <div className="max-h-40 overflow-y-auto font-mono text-xs">
                  <table className="w-full text-left">
                    <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-1 pr-2">OLT -&gt; ONU</th>
                        <th className="py-1 pr-2 text-right">Loss</th>
                        <th className="py-1 pr-2 text-right">Rx</th>
                        <th className="py-1 text-right">Budget</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {report.opticalPaths.map((op) => (
                        <tr key={op.onuDeviceId}>
                          <td className="py-1 pr-2">{op.oltName} -&gt; {op.onuName}</td>
                          <td className="py-1 pr-2 text-right">{op.totalOpticalLossDb.toFixed(2)} dB</td>
                          <td className="py-1 pr-2 text-right">
                            {op.estimatedRxPowerDbm !== null ? `${op.estimatedRxPowerDbm.toFixed(2)} dBm` : 'LOS'}
                          </td>
                          <td className="py-1 text-right uppercase font-semibold">{op.budgetStatus}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* TAB 2: SIMULATED NETWORK DISCOVERY */
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Topology-Driven Discovery Scan
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Traverses active physical/wireless/PON links and verifies L3 ICMP reachability from the chosen seed device
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select discovery seed device"
                value={seedDeviceId || discovery?.seedDeviceId || ''}
                onChange={(e) => setSeedDeviceId(e.target.value)}
                className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1120]"
              >
                {activeProject.devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    Seed: {d.hostname} ({d.category})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setDiscoveryVersion((v) => v + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Run Discovery Scan</span>
              </button>
            </div>
          </div>

          {discovery && (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 font-mono">
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <p className="font-sans text-xs text-slate-500">Seed Device</p>
                  <p className="mt-1 text-base font-semibold text-slate-900 dark:text-white">{discovery.seedHostname}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <p className="font-sans text-xs text-slate-500">Discovered Nodes</p>
                  <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                    {discovery.discoveredCount} / {discovery.totalProjectDevices}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <p className="font-sans text-xs text-slate-500">Unreachable Nodes</p>
                  <p
                    className={cn(
                      'mt-1 text-2xl font-semibold',
                      discovery.unreachableCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white',
                    )}
                  >
                    {discovery.unreachableCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <p className="font-sans text-xs text-slate-500">Active Links Traversed</p>
                  <p className="mt-1 text-2xl font-semibold text-sky-600 dark:text-sky-400">
                    {discovery.discoveredLinks.length}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Discovered Topology Nodes ({discovery.discoveredNodes.length})
                </h3>
                <div className="overflow-x-auto font-mono text-xs">
                  <table className="w-full text-left">
                    <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 pr-3">Device</th>
                        <th className="py-1.5 pr-3">Hops</th>
                        <th className="py-1.5 pr-3">Method</th>
                        <th className="py-1.5 pr-3">L3 Ping</th>
                        <th className="py-1.5 pr-3">IPs</th>
                        <th className="py-1.5">Traversed Path</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {discovery.discoveredNodes.map((n) => (
                        <tr key={n.deviceId}>
                          <td className="py-1.5 pr-3 font-semibold">{n.hostname}</td>
                          <td className="py-1.5 pr-3">{n.hopDistance}</td>
                          <td className="py-1.5 pr-3 font-sans">{n.discoveryMethod}</td>
                          <td className="py-1.5 pr-3">
                            {n.l3Reachable ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="h-3.5 w-3.5" /> Reachable
                              </span>
                            ) : (
                              <span className="text-slate-400">L2 / No IP</span>
                            )}
                          </td>
                          <td className="py-1.5 pr-3">{n.ipAddresses.join(', ') || '-'}</td>
                          <td className="py-1.5 text-slate-600 dark:text-slate-300">{n.pathFromSeed.join(' -> ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {discovery.unreachableNodes.length > 0 && (
                <div className="rounded-xl border border-red-200 bg-white p-5 dark:border-red-900/60 dark:bg-[#111827] space-y-3">
                  <h3 className="text-sm font-semibold text-red-700 dark:text-red-400">
                    Unreachable / Isolated Devices ({discovery.unreachableNodes.length})
                  </h3>
                  <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
                    {discovery.unreachableNodes.map((u) => (
                      <div key={u.deviceId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-white">
                          <XCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                          {u.hostname} ({u.category})
                        </span>
                        <span className="text-slate-600 dark:text-slate-300">{u.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
