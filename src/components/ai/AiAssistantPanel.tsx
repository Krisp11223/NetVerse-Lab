import { AlertCircle, CheckCircle2, Cpu, Loader2, Sparkles, Stethoscope, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  fetchAiAssistantStatus,
  instantiateAiProposedDevice,
  requestAiDesignProposal,
  requestAiTroubleshootAnalysis,
  type AiDesignProposal,
  type AiStatusResponse,
  type AiTroubleshootAnalysis,
} from '../../features/ai/aiClient';
import { useProjectsStore, useSimulationStore } from '../../store';
import type { CableType, Device } from '../../types';

interface AiAssistantPanelProps {
  mode: 'design' | 'troubleshoot';
}

export function AiAssistantPanel({ mode }: AiAssistantPanelProps) {
  const navigate = useNavigate();

  const activeProject = useProjectsStore((state) => state.activeProject);
  const createProject = useProjectsStore((state) => state.createProject);
  const addDeviceToActiveProject = useProjectsStore((state) => state.addDeviceToActiveProject);
  const autoConnectDevices = useProjectsStore((state) => state.autoConnectDevices);
  const upsertDeviceVlan = useProjectsStore((state) => state.upsertDeviceVlan);

  const injectedFaults = useSimulationStore((state) => state.injectedFaults);
  const lastResult = useSimulationStore((state) => state.lastResult);
  const syncActiveProject = useSimulationStore((state) => state.syncActiveProject);

  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [promptInput, setPromptInput] = useState(
    mode === 'design'
      ? 'Small enterprise office with 1 core router, 1 L2 switch, DHCP/DNS server, and 3 PCs across VLAN 10 and 20'
      : 'Why are endpoints failing to reach the server or experiencing packet drops in this topology?',
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [proposal, setProposal] = useState<AiDesignProposal | null>(null);
  const [analysis, setAnalysis] = useState<AiTroubleshootAnalysis | null>(null);

  useEffect(() => {
    let mounted = true;
    void fetchAiAssistantStatus().then((res) => {
      if (mounted) setStatus(res);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleRunDesign = async () => {
    setLoading(true);
    setErrorMsg(null);
    const result = await requestAiDesignProposal(promptInput);
    setLoading(false);
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }
    setProposal(result.proposal);
  };

  const handleRunTroubleshoot = async () => {
    setLoading(true);
    setErrorMsg(null);
    const result = await requestAiTroubleshootAnalysis({
      question: promptInput,
      project: activeProject,
      injectedFaults,
      lastResult,
    });
    setLoading(false);
    if (!result.ok) {
      setErrorMsg(result.error);
      return;
    }
    setAnalysis(result.analysis);
  };

  const handleApproveAndInsert = () => {
    if (!proposal || proposal.devices.length === 0) return;

    const project = createProject({
      name: proposal.projectName.trim() || 'AI Proposed Topology',
      description: proposal.summary || 'Created from editable AI Design Assistant proposal.',
      difficulty: 'intermediate',
      tags: ['ai-assisted'],
    });

    const instantiatedByHost = new Map<string, Device>();
    const createdList: Device[] = [];

    for (const item of proposal.devices) {
      const dev = instantiateAiProposedDevice(item, createdList);
      addDeviceToActiveProject(dev);
      createdList.push(dev);
      instantiatedByHost.set(item.hostname.trim().toLowerCase(), dev);
      instantiatedByHost.set(dev.hostname.toLowerCase(), dev);

      if (dev.category === 'switch' && Array.isArray(proposal.vlans)) {
        for (const v of proposal.vlans) {
          if (v.id >= 2 && v.id <= 4094) {
            upsertDeviceVlan(
              dev.id,
              { id: v.id, name: v.name || `VLAN${v.id}`, status: 'active' },
              'config',
            );
          }
        }
      }
    }

    for (const conn of proposal.connections ?? []) {
      const src = instantiatedByHost.get(conn.sourceHostname.trim().toLowerCase());
      const dst = instantiatedByHost.get(conn.targetHostname.trim().toLowerCase());
      if (src && dst && src.id !== dst.id) {
        autoConnectDevices(src.id, dst.id, conn.cableType as CableType);
      }
    }

    syncActiveProject(project.metadata.id);
    navigate('/workspace');
  };

  const updateProposalDevice = (
    idx: number,
    patch: Partial<AiDesignProposal['devices'][number]>,
  ) => {
    setProposal((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        devices: prev.devices.map((d, i) => (i === idx ? { ...d, ...patch } : d)),
      };
    });
  };

  const removeProposalDevice = (idx: number) => {
    setProposal((prev) => {
      if (!prev) return null;
      const targetHost = prev.devices[idx]?.hostname;
      return {
        ...prev,
        devices: prev.devices.filter((_, i) => i !== idx),
        connections: prev.connections.filter(
          (c) => c.sourceHostname !== targetHost && c.targetHostname !== targetHost,
        ),
      };
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600 dark:text-sky-400">
            {mode === 'design' ? (
              <Sparkles className="h-4 w-4" />
            ) : (
              <Stethoscope className="h-4 w-4" />
            )}
            <span>
              {mode === 'design'
                ? 'Optional AI Design Assistant'
                : 'Optional AI Troubleshooting Assistant'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {mode === 'design'
              ? 'Draft an editable network topology proposal before approving insertion into the workspace.'
              : 'Inspect current device configs, active faults, links, and simulation results via the server-side assistant.'}
          </p>
        </div>

        <span
          className={`font-mono text-[11px] font-semibold ${
            status?.configured
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-amber-600 dark:text-amber-400'
          }`}
        >
          {status === null
            ? 'Checking server status...'
            : status.configured
              ? 'Server Enabled'
              : 'Server Key Not Configured'}
        </span>
      </div>

      {status && !status.configured && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          {status.message} All simulator, GPON, academy, and engineering features operate 100% locally without AI configuration.
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={promptInput}
          onChange={(e) => setPromptInput(e.target.value)}
          placeholder={
            mode === 'design'
              ? 'Describe required routers, switches, VLANs, servers, or FTTH nodes...'
              : 'Ask about connectivity drops, VLAN mismatch, routes, or optical loss...'
          }
          className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
        />
        <button
          type="button"
          disabled={loading || !status?.configured}
          onClick={mode === 'design' ? handleRunDesign : handleRunTroubleshoot}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 whitespace-nowrap"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Cpu className="h-3.5 w-3.5" />
          )}
          <span>{mode === 'design' ? 'Generate Proposal' : 'Analyze Topology'}</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Editable Design Proposal (requires explicit user approval before creation) */}
      {mode === 'design' && proposal && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1120] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1 flex-1 min-w-[220px]">
              <label className="text-[11px] font-medium text-slate-500">
                Proposed Project Name (Editable)
              </label>
              <input
                type="text"
                value={proposal.projectName}
                onChange={(e) =>
                  setProposal((prev) => (prev ? { ...prev, projectName: e.target.value } : null))
                }
                className="h-8 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-[#111827]"
              />
            </div>
            <div className="flex items-center gap-2 pt-4">
              <button
                type="button"
                onClick={() => setProposal(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={proposal.devices.length === 0}
                onClick={handleApproveAndInsert}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Approve &amp; Insert into Workspace</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300">{proposal.summary}</p>

          <div className="overflow-x-auto font-mono text-xs">
            <table className="w-full text-left">
              <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-1 pr-2">Hostname</th>
                  <th className="py-1 pr-2">Catalog Model</th>
                  <th className="py-1 pr-2">Primary IP</th>
                  <th className="py-1 pr-2">Mask</th>
                  <th className="py-1 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {proposal.devices.map((dev, idx) => (
                  <tr key={`${dev.modelId}-${idx}`}>
                    <td className="py-1 pr-2">
                      <input
                        type="text"
                        value={dev.hostname}
                        onChange={(e) => updateProposalDevice(idx, { hostname: e.target.value })}
                        className="h-7 w-28 rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#111827]"
                      />
                    </td>
                    <td className="py-1 pr-2 text-slate-500">{dev.modelId}</td>
                    <td className="py-1 pr-2">
                      <input
                        type="text"
                        value={dev.primaryIp}
                        onChange={(e) => updateProposalDevice(idx, { primaryIp: e.target.value })}
                        className="h-7 w-28 rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#111827]"
                      />
                    </td>
                    <td className="py-1 pr-2">
                      <input
                        type="text"
                        value={dev.subnetMask}
                        onChange={(e) => updateProposalDevice(idx, { subnetMask: e.target.value })}
                        className="h-7 w-28 rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#111827]"
                      />
                    </td>
                    <td className="py-1 text-right">
                      <button
                        type="button"
                        onClick={() => removeProposalDevice(idx)}
                        aria-label={`Remove ${dev.hostname}`}
                        className="rounded p-1 text-red-600 hover:bg-red-50 dark:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Troubleshooting Analysis Output */}
      {mode === 'troubleshoot' && analysis && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1120] space-y-3 text-xs">
          <p className="font-semibold text-slate-900 dark:text-white">{analysis.summary}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <p className="font-semibold text-red-600 dark:text-red-400">Probable Causes</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
                {analysis.probableCauses.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
            <div>
              <p className="font-semibold text-emerald-600 dark:text-emerald-400">Recommended Fixes</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
                {analysis.recommendedFixes.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
