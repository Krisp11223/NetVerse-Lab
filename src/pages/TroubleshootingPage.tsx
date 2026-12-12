import {
  CheckCircle2,
  ExternalLink,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AiAssistantPanel } from '../components/ai/AiAssistantPanel';
import { FAULT_CATALOG, TROUBLESHOOTING_SCENARIOS } from '../features/simulation';
import { useProjectsStore, useSimulationStore } from '../store';
import type { FaultType, TroubleshootingScenarioDefinition } from '../types';
import { cn } from '../utilities';

type ScenarioCategoryFilter =
  | 'all'
  | 'connectivity'
  | 'addressing'
  | 'switching'
  | 'services'
  | 'routing'
  | 'security'
  | 'optical';

export function TroubleshootingPage() {
  const activeProject = useProjectsStore((state) => state.activeProject);
  const createProjectFromTemplate = useProjectsStore(
    (state) => state.createProjectFromTemplate,
  );

  const injectedFaults = useSimulationStore((state) => state.injectedFaults);
  const lastResult = useSimulationStore((state) => state.lastResult);
  const injectFault = useSimulationStore((state) => state.injectFault);
  const restoreFault = useSimulationStore((state) => state.restoreFault);
  const restoreAllFaults = useSimulationStore((state) => state.restoreAllFaults);
  const executePing = useSimulationStore((state) => state.executePing);
  const executeTraceroute = useSimulationStore((state) => state.executeTraceroute);
  const executeDhcp = useSimulationStore((state) => state.executeDhcp);
  const executeDns = useSimulationStore((state) => state.executeDns);
  const executeTransport = useSimulationStore((state) => state.executeTransport);
  const executeArp = useSimulationStore((state) => state.executeArp);
  const executeEthernet = useSimulationStore((state) => state.executeEthernet);
  const syncActiveProject = useSimulationStore((state) => state.syncActiveProject);

  const [selectedTargetDeviceId, setSelectedTargetDeviceId] = useState<string>('');
  const [faultMessage, setFaultMessage] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<ScenarioCategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    TROUBLESHOOTING_SCENARIOS[0]?.id ?? '',
  );

  const devices = useMemo(() => activeProject?.devices ?? [], [activeProject]);
  const deviceMap = useMemo(() => new Map(devices.map((d) => [d.id, d])), [devices]);

  const filteredScenarios = useMemo(() => {
    return TROUBLESHOOTING_SCENARIOS.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        s.symptoms.some((sym) => sym.toLowerCase().includes(q)) ||
        s.category.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, searchQuery]);

  const activeScenario =
    TROUBLESHOOTING_SCENARIOS.find((s) => s.id === selectedScenarioId) ??
    filteredScenarios[0] ??
    TROUBLESHOOTING_SCENARIOS[0];

  const handleInject = (faultType: FaultType) => {
    const outcome = injectFault(
      faultType,
      selectedTargetDeviceId ? { targetDeviceId: selectedTargetDeviceId } : undefined,
    );
    if (outcome.ok) {
      setFaultMessage(`Injected: ${outcome.fault.title}`);
    } else {
      setFaultMessage(outcome.reason);
    }
  };

  const handleLoadPracticeTopology = (scenario: TroubleshootingScenarioDefinition) => {
    if (!scenario.templateId) return;
    const created = createProjectFromTemplate(
      scenario.templateId,
      `Lab: ${scenario.title}`,
    );
    if (created) {
      syncActiveProject(created.metadata.id);
      setFaultMessage(
        `Loaded topology "${created.metadata.name}". Click "Inject Scenario Fault" to simulate the issue.`,
      );
    }
  };

  const handleInjectScenarioFault = (scenario: TroubleshootingScenarioDefinition) => {
    if (!scenario.supported || !scenario.faultToInject) return;
    if (!activeProject || activeProject.devices.length === 0) {
      if (scenario.templateId) {
        handleLoadPracticeTopology(scenario);
      } else {
        setFaultMessage('Open or load a topology first.');
        return;
      }
    }
    const outcome = injectFault(scenario.faultToInject);
    if (outcome.ok) {
      setFaultMessage(`Scenario fault injected: ${outcome.fault.title}`);
    } else {
      setFaultMessage(outcome.reason);
    }
  };

  const handleRunSuggestedTest = (scenario: TroubleshootingScenarioDefinition) => {
    const project = useProjectsStore.getState().activeProject;
    if (!project || project.devices.length === 0) {
      setFaultMessage('Load a practice topology first before running verification.');
      return;
    }

    const src =
      project.devices.find(
        (d) =>
          (d.name.includes('PC') ||
            d.name.includes('Client') ||
            d.name.includes('Host') ||
            d.name.includes('WS')) &&
          d.interfaces.some((i) => i.ipAddress),
      ) ??
      project.devices.find((d) => d.interfaces.some((i) => i.ipAddress)) ??
      project.devices[0];

    const test = scenario.suggestedTest;
    if (!src || !test) return;

    const fallbackIp =
      project.devices
        .find((d) => d.id !== src.id && d.interfaces.some((i) => i.ipAddress))
        ?.interfaces.find((i) => i.ipAddress)?.ipAddress ?? '';

    const target = test.target || fallbackIp;

    switch (test.operation) {
      case 'dhcp':
        executeDhcp({ clientDeviceId: src.id });
        break;
      case 'dns':
        executeDns({
          clientDeviceId: src.id,
          hostname: test.hostname || 'portal.corp.netverse.local',
          recordType: 'A',
        });
        break;
      case 'traceroute':
        if (target) executeTraceroute({ sourceDeviceId: src.id, target });
        break;
      case 'tcp':
      case 'http':
        if (target)
          executeTransport({
            sourceDeviceId: src.id,
            target,
            protocol: 'TCP',
            operation: test.operation,
            destinationPort: 80,
          });
        break;
      case 'udp':
        if (target)
          executeTransport({
            sourceDeviceId: src.id,
            target,
            protocol: 'UDP',
            destinationPort: 53,
          });
        break;
      case 'arp':
        if (target) executeArp({ sourceDeviceId: src.id, targetIp: target });
        break;
      case 'ethernet':
        executeEthernet({
          sourceDeviceId: src.id,
          destinationMac: target && target.includes(':') ? target : 'FF:FF:FF:FF:FF:FF',
        });
        break;
      case 'ping':
      default:
        if (target) executePing({ sourceDeviceId: src.id, target, count: 4 });
        break;
    }
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                Fault Injection &amp; Diagnostics
              </span>
              {activeProject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{activeProject.metadata.name}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Troubleshooting Center
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Inject deterministic network faults into your active topology, trace packet failures, and practice root-cause diagnosis with one-click configuration restoration.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {injectedFaults.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const count = restoreAllFaults();
                  setFaultMessage(`Restored ${count} fault(s) to normal configuration.`);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restore Normal Configuration ({injectedFaults.length})</span>
              </button>
            )}
            <Link
              to="/workspace"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <span>Open Workspace</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Live Fault Injection Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Fault Injection Controls
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Inject real configuration or link faults onto the active project and inspect affected nodes
            </p>
          </div>

          {devices.length > 0 && (
            <select
              aria-label="Target device for fault injection"
              value={selectedTargetDeviceId}
              onChange={(e) => setSelectedTargetDeviceId(e.target.value)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            >
              <option value="">Auto-select target device</option>
              {devices.map((dev) => (
                <option key={dev.id} value={dev.id}>
                  {dev.hostname} ({dev.name})
                </option>
              ))}
            </select>
          )}
        </div>

        {faultMessage && (
          <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-medium text-sky-800 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200">
            {faultMessage}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FAULT_CATALOG.map((fault) => (
            <button
              key={fault.type}
              type="button"
              disabled={!activeProject || devices.length === 0}
              onClick={() => handleInject(fault.type)}
              className="flex flex-col items-start justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-left transition-colors hover:border-sky-500/60 hover:bg-sky-50/40 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-800 dark:bg-[#0B1120] dark:hover:border-sky-700"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {fault.label}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {fault.summary}
                </p>
              </div>
              <span className="mt-2.5 font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                Inject Fault
              </span>
            </button>
          ))}
        </div>

        {/* Active Faults List */}
        {injectedFaults.length > 0 && (
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-2">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Active Injected Faults ({injectedFaults.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {injectedFaults.map((fault) => {
                const affectedNames = fault.affectedDeviceIds
                  .map((id) => deviceMap.get(id)?.hostname ?? id)
                  .join(', ');
                return (
                  <div
                    key={fault.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-red-600 dark:text-red-400">
                          {fault.title}
                        </span>
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          Affected: {affectedNames || 'Topology link'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {fault.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        restoreFault(fault.id);
                        setFaultMessage(`Restored: ${fault.title}`);
                      }}
                      className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      Restore
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Latest Verification Result */}
        {lastResult && (
          <div className="border-t border-slate-200 pt-3 font-mono text-xs dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <span
              className={cn(
                'font-semibold',
                lastResult.status === 'completed'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400',
              )}
            >
              Last Verification ({lastResult.operation.toUpperCase()}):{' '}
              {lastResult.status}
              {lastResult.failureReason ? ` [${lastResult.failureReason}]` : ''}
            </span>
            <span className="font-sans text-xs text-slate-600 dark:text-slate-300">
              {lastResult.summary}
            </span>
          </div>
        )}
      </div>

      <AiAssistantPanel mode="troubleshoot" />

      {/* Troubleshooting Scenarios Catalog + Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Scenario Directory */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Troubleshooting Scenarios ({filteredScenarios.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search scenarios..."
                className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
            </div>
            <select
              aria-label="Filter scenarios by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ScenarioCategoryFilter)}
              className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            >
              <option value="all">All Categories</option>
              <option value="connectivity">Connectivity</option>
              <option value="addressing">Addressing</option>
              <option value="switching">Switching / VLAN</option>
              <option value="services">DHCP / DNS</option>
              <option value="routing">Routing</option>
              <option value="security">Security / ACL</option>
              <option value="optical">Optical (Deferred)</option>
            </select>
          </div>

          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto dark:divide-slate-800/80">
            {filteredScenarios.map((scenario) => {
              const selected = activeScenario?.id === scenario.id;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => setSelectedScenarioId(scenario.id)}
                  className={cn(
                    'flex w-full flex-col items-start gap-1 py-3 px-2.5 text-left transition-colors',
                    selected
                      ? 'bg-sky-50 dark:bg-sky-950/40'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40',
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {scenario.title}
                    </span>
                    <span
                      className={cn(
                        'font-mono text-[10px] font-semibold shrink-0',
                        scenario.supported
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400',
                      )}
                    >
                      {scenario.supported ? 'Interactive' : 'Not Implemented'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{scenario.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{scenario.difficulty}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scenario Detail & Actions */}
        {activeScenario && (
          <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-5">
            <div className="border-b border-slate-200 pb-4 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{activeScenario.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeScenario.difficulty}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={cn(
                      'font-semibold',
                      activeScenario.supported
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400',
                    )}
                  >
                    {activeScenario.supported ? 'Supported' : 'Deferred Feature'}
                  </span>
                </div>
              </div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {activeScenario.title}
              </h2>
              {!activeScenario.supported && activeScenario.unsupportedReason && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                  {activeScenario.unsupportedReason}
                </p>
              )}
            </div>

            {activeScenario.supported && (
              <div className="flex flex-wrap items-center gap-2">
                {activeScenario.templateId && (
                  <button
                    type="button"
                    onClick={() => handleLoadPracticeTopology(activeScenario)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>Load Practice Topology</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleInjectScenarioFault(activeScenario)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Inject Scenario Fault</span>
                </button>
                {activeScenario.suggestedTest && (
                  <button
                    type="button"
                    onClick={() => handleRunSuggestedTest(activeScenario)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>
                      Run Verification ({activeScenario.suggestedTest.operation.toUpperCase()})
                    </span>
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ScenarioListSection title="Symptoms" items={activeScenario.symptoms} />
              <ScenarioListSection
                title="Diagnostic Steps"
                items={activeScenario.diagnosticSteps}
                numbered
              />
              <ScenarioListSection
                title="Possible Causes"
                items={activeScenario.possibleCauses}
              />
              <div className="space-y-1.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Solution</span>
                </h3>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeScenario.solution}
                </p>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-800 space-y-1">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Engineering Explanation
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {activeScenario.explanation}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function ScenarioListSection({
  title,
  items,
  numbered = false,
}: {
  title: string;
  items: string[];
  numbered?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <h3 className="text-xs font-semibold text-slate-900 dark:text-white">{title}</h3>
      {numbered ? (
        <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      ) : (
        <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
