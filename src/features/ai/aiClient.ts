import { DEVICE_CATALOG, instantiateDeviceFromModel } from '../devices';
import type {
  CableType,
  Device,
  InjectedFaultRecord,
  NetworkProject,
  SimulationResult,
} from '../../types';

export interface AiStatusResponse {
  configured: boolean;
  message: string;
}

export interface AiProposedDevice {
  hostname: string;
  modelId: string;
  role: string;
  x: number;
  y: number;
  primaryIp: string;
  subnetMask: string;
}

export interface AiProposedConnection {
  sourceHostname: string;
  targetHostname: string;
  cableType: CableType;
}

export interface AiDesignProposal {
  projectName: string;
  summary: string;
  devices: AiProposedDevice[];
  connections: AiProposedConnection[];
  vlans: Array<{ id: number; name: string }>;
  configNotes: string[];
}

export interface AiTroubleshootAnalysis {
  summary: string;
  probableCauses: string[];
  affectedDevices: string[];
  recommendedFixes: string[];
  verificationSteps: string[];
}

export async function fetchAiAssistantStatus(): Promise<AiStatusResponse> {
  try {
    const res = await fetch('/api/ai/status');
    if (!res.ok) {
      return {
        configured: false,
        message: 'AI assistant backend endpoint did not respond cleanly.',
      };
    }
    return (await res.json()) as AiStatusResponse;
  } catch {
    return {
      configured: false,
      message: 'AI assistant server route is unreachable.',
    };
  }
}

export async function requestAiDesignProposal(
  prompt: string,
): Promise<{ ok: true; proposal: AiDesignProposal } | { ok: false; error: string }> {
  const catalogSummary = DEVICE_CATALOG.slice(0, 35)
    .map((m) => `${m.id} (${m.category}: ${m.name})`)
    .join('\n');

  try {
    const res = await fetch('/api/ai/design', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, catalogSummary }),
    });
    const data = (await res.json()) as { proposal?: AiDesignProposal; error?: string };
    if (!res.ok || !data.proposal) {
      return {
        ok: false,
        error: data.error ?? `AI design assistant returned status ${res.status}.`,
      };
    }
    return { ok: true, proposal: data.proposal };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error calling AI Design Assistant.',
    };
  }
}

export function buildTopologyTroubleshootingSnapshot(
  project: NetworkProject | null,
  injectedFaults: InjectedFaultRecord[],
  lastResult: SimulationResult | null,
): string {
  if (!project) return 'No active topology project loaded.';
  return JSON.stringify(
    {
      projectName: project.metadata.name,
      devices: project.devices.map((d) => ({
        hostname: d.hostname,
        category: d.category,
        powerState: d.powerState,
        ipRouting: Boolean(d.ipRouting),
        defaultGateway: d.defaultGateway,
        natEnabled: Boolean(d.natConfig?.enabled),
        staticRoutes: d.staticRoutes ?? [],
        interfaces: d.interfaces.map((i) => ({
          name: i.name,
          adminState: i.adminState,
          operationalState: i.operationalState,
          ip: i.ipAddress,
          mask: i.subnetMask,
          vlanId: i.vlanId,
          mode: i.switchportMode,
        })),
      })),
      connections: project.connections.map((c) => {
        const src = project.devices.find((d) => d.id === c.source.deviceId);
        const dst = project.devices.find((d) => d.id === c.target.deviceId);
        return {
          from: src?.hostname ?? c.source.deviceId,
          to: dst?.hostname ?? c.target.deviceId,
          cableType: c.cableType,
          status: c.status,
          fiberLengthKm: c.lengthMeters !== undefined ? Number((c.lengthMeters / 1000).toFixed(2)) : undefined,
        };
      }),
      activeFaults: injectedFaults.map((f) => ({
        type: f.faultType,
        title: f.title,
        description: f.description,
      })),
      lastSimulationResult: lastResult
        ? {
            operation: lastResult.operation,
            status: lastResult.status,
            failureReason: lastResult.failureReason,
            summary: lastResult.summary,
          }
        : null,
    },
    null,
    2,
  );
}

export async function requestAiTroubleshootAnalysis(params: {
  question: string;
  project: NetworkProject | null;
  injectedFaults: InjectedFaultRecord[];
  lastResult: SimulationResult | null;
}): Promise<{ ok: true; analysis: AiTroubleshootAnalysis } | { ok: false; error: string }> {
  const topologySnapshot = buildTopologyTroubleshootingSnapshot(
    params.project,
    params.injectedFaults,
    params.lastResult,
  );

  try {
    const res = await fetch('/api/ai/troubleshoot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: params.question, topologySnapshot }),
    });
    const data = (await res.json()) as { analysis?: AiTroubleshootAnalysis; error?: string };
    if (!res.ok || !data.analysis) {
      return {
        ok: false,
        error: data.error ?? `AI troubleshooting assistant returned status ${res.status}.`,
      };
    }
    return { ok: true, analysis: data.analysis };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Network error calling AI Troubleshooting Assistant.',
    };
  }
}

export function instantiateAiProposedDevice(
  item: AiProposedDevice,
  existing: Device[],
): Device {
  const model =
    DEVICE_CATALOG.find((m) => m.id === item.modelId) ??
    DEVICE_CATALOG.find((m) => m.category === 'router') ??
    DEVICE_CATALOG[0];

  const dev = instantiateDeviceFromModel(
    model,
    { x: Math.round(item.x || 240), y: Math.round(item.y || 240) },
    existing,
  );

  const cleanHost = item.hostname.trim() || dev.hostname;
  dev.name = cleanHost;
  dev.hostname = cleanHost;
  if (item.primaryIp?.trim()) {
    const firstEth =
      dev.interfaces.find((i) => i.medium === 'copper' || i.medium === 'fiber') ??
      dev.interfaces[0];
    if (firstEth) {
      firstEth.ipAddress = item.primaryIp.trim();
      firstEth.subnetMask = item.subnetMask?.trim() || '255.255.255.0';
    }
  }
  return dev;
}
