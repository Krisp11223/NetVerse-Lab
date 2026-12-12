import {
  Activity,
  Cable,
  CopyPlus,
  Cpu,
  FileCode2,
  Lock,
  Power,
  RotateCcw,
  Route,
  Server,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Unlock,
  Unplug,
  Wand2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getDeviceModelById, getDeviceTotalInterfaces } from '../../features/devices';
import { getCableDescriptor } from '../../features/workspace';
import {
  useProjectsStore,
  useSelectionStore,
  useWorkspaceStore,
} from '../../store';
import type { ConnectionStatus, InspectorTabId } from '../../types';
import { cn } from '../../utilities';
import { DeviceIllustration } from '../devices';
import {
  DeviceCliTerminal,
  DeviceGeneralConfigPanel,
  DeviceInterfacesPanel,
  DeviceLogsPanel,
  DeviceRoutingPanel,
  DeviceServicesPanel,
} from './device-config';

const INSPECTOR_TABS: Array<{ id: InspectorTabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'interfaces', label: 'Interfaces' },
  { id: 'configuration', label: 'Configuration' },
  { id: 'routing', label: 'Routing' },
  { id: 'services', label: 'Services' },
  { id: 'cli', label: 'CLI' },
  { id: 'logs', label: 'Logs' },
];

const CONNECTION_STATUS_BADGE: Record<
  ConnectionStatus,
  { label: string; colorClass: string }
> = {
  active: {
    label: 'Active',
    colorClass: 'text-emerald-700 dark:text-emerald-400',
  },
  disconnected: {
    label: 'Disconnected',
    colorClass: 'text-slate-600 dark:text-slate-400',
  },
  negotiating: {
    label: 'Negotiating',
    colorClass: 'text-amber-700 dark:text-amber-400',
  },
  fault: {
    label: 'Fault',
    colorClass: 'text-red-600 dark:text-red-400',
  },
};

export function WorkspaceInspector() {
  const activeTab = useWorkspaceStore((state) => state.activeInspectorTab);
  const setActiveTab = useWorkspaceStore((state) => state.setActiveInspectorTab);
  const previewModelId = useWorkspaceStore((state) => state.previewModelId);
  const setPreviewModelId = useWorkspaceStore((state) => state.setPreviewModelId);
  const activeCableType = useWorkspaceStore((state) => state.activeCableType);
  const setActiveTool = useWorkspaceStore((state) => state.setActiveTool);
  const setPendingConnectionSource = useWorkspaceStore(
    (state) => state.setPendingConnectionSource,
  );
  const setReconnectingEndpoint = useWorkspaceStore(
    (state) => state.setReconnectingEndpoint,
  );
  const setConnectionBanner = useWorkspaceStore((state) => state.setConnectionBanner);
  const openDeviceConfigModal = useWorkspaceStore(
    (state) => state.openDeviceConfigModal,
  );

  const activeProject = useProjectsStore((state) => state.activeProject);
  const toggleDevicesLock = useProjectsStore((state) => state.toggleDevicesLock);
  const duplicateDevicesInActiveProject = useProjectsStore(
    (state) => state.duplicateDevicesInActiveProject,
  );
  const deleteDevicesFromActiveProject = useProjectsStore(
    (state) => state.deleteDevicesFromActiveProject,
  );
  const autoConnectDevices = useProjectsStore((state) => state.autoConnectDevices);
  const deleteConnections = useProjectsStore((state) => state.deleteConnections);
  const setConnectionStatus = useProjectsStore((state) => state.setConnectionStatus);
  const resetConnectionRouting = useProjectsStore(
    (state) => state.resetConnectionRouting,
  );
  const updateConnectionLabel = useProjectsStore((state) => state.updateConnectionLabel);
  const updateDeviceGeneralConfig = useProjectsStore(
    (state) => state.updateDeviceGeneralConfig,
  );

  const selectedDeviceIds = useSelectionStore((state) => state.selectedDeviceIds);
  const primarySelectedDeviceId = useSelectionStore(
    (state) => state.primarySelectedDeviceId,
  );
  const selectedConnectionId = useSelectionStore((state) => state.selectedConnectionId);
  const selectDevices = useSelectionStore((state) => state.selectDevices);
  const selectConnection = useSelectionStore((state) => state.selectConnection);
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const devices = activeProject?.devices ?? [];
  const connections = activeProject?.connections ?? [];
  const deviceMap = new Map(devices.map((d) => [d.id, d]));

  const selectedDevices = devices.filter((d) => selectedDeviceIds.includes(d.id));
  const primaryDevice =
    selectedDevices.find((d) => d.id === primarySelectedDeviceId) ?? selectedDevices[0];
  const primaryModel = primaryDevice ? getDeviceModelById(primaryDevice.modelId) : undefined;
  const selectedConnection =
    !primaryDevice && selectedConnectionId
      ? connections.find((c) => c.id === selectedConnectionId)
      : undefined;
  const previewModel =
    !primaryDevice && !selectedConnection && previewModelId
      ? getDeviceModelById(previewModelId)
      : undefined;

  const [cableLabelInput, setCableLabelInput] = useState('');
  useEffect(() => {
    setCableLabelInput(selectedConnection?.label ?? '');
  }, [selectedConnection?.id, selectedConnection?.label]);

  const allSelectedLocked =
    selectedDevices.length > 0 && selectedDevices.every((d) => Boolean(d.locked));
  const removableSelectedCount = selectedDevices.filter((d) => !d.locked).length;

  const connSourceDev = selectedConnection
    ? deviceMap.get(selectedConnection.source.deviceId)
    : undefined;
  const connTargetDev = selectedConnection
    ? deviceMap.get(selectedConnection.target.deviceId)
    : undefined;
  const connSourceIface = connSourceDev?.interfaces.find(
    (i) => i.id === selectedConnection?.source.interfaceId,
  );
  const connTargetIface = connTargetDev?.interfaces.find(
    (i) => i.id === selectedConnection?.target.interfaceId,
  );

  return (
    <aside
      aria-label="Device inspector"
      className="flex w-full lg:w-72 xl:w-80 shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] min-h-0 max-h-48 lg:max-h-none lg:h-full overflow-hidden"
    >
      <div className="shrink-0 flex items-center justify-between border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
        <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
          {selectedConnection ? 'Cable Inspector' : 'Device Inspector'}
        </h2>
        {primaryDevice || selectedConnection ? (
          <button
            type="button"
            onClick={clearSelection}
            className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            Deselect
          </button>
        ) : previewModel ? (
          <button
            type="button"
            onClick={() => setPreviewModelId(null)}
            className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            Clear preview
          </button>
        ) : null}
      </div>

      {/* Cable Inspector View when a connection is selected */}
      {selectedConnection && connSourceDev && connTargetDev && connSourceIface && connTargetIface ? (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 text-xs space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1120] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {getCableDescriptor(selectedConnection.cableType).label}
              </span>
              <span
                className={cn(
                  'font-mono text-[11px] font-semibold',
                  CONNECTION_STATUS_BADGE[selectedConnection.status].colorClass,
                )}
              >
                {CONNECTION_STATUS_BADGE[selectedConnection.status].label}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {getCableDescriptor(selectedConnection.cableType).description}
            </p>
          </div>

          {/* Link State Controls */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Link Operational State
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(['active', 'disconnected', 'negotiating', 'fault'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setConnectionStatus(selectedConnection.id, status)}
                  className={cn(
                    'rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors',
                    selectedConnection.status === status
                      ? 'border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-400 dark:bg-sky-950/60 dark:text-sky-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800',
                  )}
                >
                  {CONNECTION_STATUS_BADGE[status].label}
                </button>
              ))}
            </div>
          </div>

          {/* Endpoints + Reconnect */}
          <div className="space-y-2">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Endpoints
            </p>
            <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900 dark:text-white">
                    {connSourceDev.name}
                  </p>
                  <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {connSourceIface.name} · {connSourceIface.interfaceType}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTool('connect');
                    setReconnectingEndpoint({
                      connectionId: selectedConnection.id,
                      end: 'source',
                      anchor: selectedConnection.target,
                    });
                    setConnectionBanner({
                      kind: 'info',
                      message: `Click a compatible free port to reconnect the ${connSourceDev.name} end (Esc to cancel).`,
                    });
                  }}
                  className="shrink-0 rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Reconnect
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900 dark:text-white">
                    {connTargetDev.name}
                  </p>
                  <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {connTargetIface.name} · {connTargetIface.interfaceType}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTool('connect');
                    setReconnectingEndpoint({
                      connectionId: selectedConnection.id,
                      end: 'target',
                      anchor: selectedConnection.source,
                    });
                    setConnectionBanner({
                      kind: 'info',
                      message: `Click a compatible free port to reconnect the ${connTargetDev.name} end (Esc to cancel).`,
                    });
                  }}
                  className="shrink-0 rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Reconnect
                </button>
              </div>
            </div>
          </div>

          {/* Cable Label */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateConnectionLabel(selectedConnection.id, cableLabelInput);
            }}
            className="space-y-1.5"
          >
            <label
              htmlFor="cable-label-input"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
            >
              Cable Label
            </label>
            <div className="flex gap-1.5">
              <input
                id="cable-label-input"
                type="text"
                value={cableLabelInput}
                onChange={(e) => setCableLabelInput(e.target.value)}
                placeholder="e.g. Uplink-Core-01"
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
              <button
                type="submit"
                className="rounded-md bg-sky-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
              >
                Save
              </button>
            </div>
          </form>

          {/* Metrics & Routing */}
          <dl className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1120]">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Link Speed</dt>
              <dd className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                {selectedConnection.bandwidthMbps
                  ? selectedConnection.bandwidthMbps >= 1000
                    ? `${selectedConnection.bandwidthMbps / 1000} Gbps`
                    : `${selectedConnection.bandwidthMbps} Mbps`
                  : 'N/A'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Routing</dt>
              <dd className="mt-0.5 capitalize font-medium text-slate-900 dark:text-white">
                {selectedConnection.bendPoints?.length
                  ? `Manual (${selectedConnection.bendPoints.length} bend)`
                  : 'Auto'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2">
            {Boolean(selectedConnection.bendPoints?.length) && (
              <button
                type="button"
                onClick={() => resetConnectionRouting(selectedConnection.id)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Auto-Route</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                deleteConnections([selectedConnection.id]);
                clearSelection();
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
            >
              <Unplug className="h-3.5 w-3.5" />
              <span>Delete Cable</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 7 Inspector Tabs */}
          <div
            role="tablist"
            aria-label="Inspector sections"
            className="shrink-0 flex items-center gap-1 overflow-x-auto border-b border-slate-200 px-2 py-1.5 dark:border-slate-800"
          >
            {INSPECTOR_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors',
                    active
                      ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 text-xs">
            {activeTab === 'overview' && (
              primaryDevice && primaryModel ? (
                <div className="space-y-4">
                  {selectedDevices.length > 1 && (
                    <div className="space-y-2 rounded-lg border border-sky-300/70 bg-sky-50/70 px-3 py-2 text-[11px] text-sky-900 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
                      <p>
                        <span className="font-mono font-semibold tabular-nums">
                          {selectedDevices.length}
                        </span>{' '}
                        devices selected on canvas · showing primary node
                      </p>
                      {selectedDevices.length === 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const res = autoConnectDevices(
                              selectedDevices[0].id,
                              selectedDevices[1].id,
                              activeCableType,
                            );
                            if (res.ok) {
                              selectConnection(res.connection.id);
                              setConnectionBanner({
                                kind: 'success',
                                message: `Connected ${res.sourceDeviceName} (${res.sourceInterfaceName}) ↔ ${res.targetDeviceName} (${res.targetInterfaceName}) via ${res.cableLabel}.`,
                              });
                            } else {
                              setConnectionBanner({ kind: 'error', message: res.reason });
                            }
                          }}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-sky-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          <span>Auto-Connect Selected Pair</span>
                        </button>
                      )}
                    </div>
                  )}

                  <DeviceIllustration
                    model={primaryModel}
                    state={primaryDevice.locked ? 'locked' : 'selected'}
                    size="lg"
                    showLabels
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        openDeviceConfigModal(primaryDevice.id, 'physical')
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Open Device Configuration Window</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        toggleDevicesLock(
                          selectedDevices.map((d) => d.id),
                          !allSelectedLocked,
                        )
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      {allSelectedLocked ? (
                        <>
                          <Unlock className="h-3.5 w-3.5 text-sky-500" />
                          <span>Unlock</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>Lock</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const created = duplicateDevicesInActiveProject(
                          selectedDevices.map((d) => d.id),
                        );
                        if (created.length > 0) {
                          selectDevices(created.map((d) => d.id));
                        }
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <CopyPlus className="h-3.5 w-3.5" />
                      <span>Duplicate</span>
                    </button>

                    <button
                      type="button"
                      disabled={removableSelectedCount === 0}
                      onClick={() => {
                        const ids = selectedDevices.map((d) => d.id);
                        const removed = deleteDevicesFromActiveProject(ids);
                        if (removed.length > 0) {
                          const removedSet = new Set(removed);
                          selectDevices(ids.filter((id) => !removedSet.has(id)));
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>

                  <dl className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1120]">
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Name</dt>
                      <dd className="mt-0.5 truncate font-medium text-slate-900 dark:text-white">
                        {primaryDevice.name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Hostname</dt>
                      <dd className="mt-0.5 truncate font-mono font-medium text-slate-900 dark:text-white">
                        {primaryDevice.hostname}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Model</dt>
                      <dd className="mt-0.5 truncate font-mono font-medium text-slate-900 dark:text-white">
                        {primaryModel.modelName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Device Type</dt>
                      <dd className="mt-0.5 truncate capitalize font-medium text-slate-900 dark:text-white">
                        {primaryModel.deviceType.replace(/-/g, ' ')}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Status</dt>
                      <dd className="mt-0.5 flex items-center gap-1.5 font-medium">
                        <span
                          className={cn(
                            primaryDevice.powerState === 'on'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400',
                          )}
                        >
                          {primaryDevice.powerState === 'on' ? 'Online' : 'Powered Off'}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {primaryDevice.locked ? 'Locked' : 'Unlocked'}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Position</dt>
                      <dd className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                        ({primaryDevice.position.x}, {primaryDevice.position.y})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Interfaces</dt>
                      <dd className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                        {primaryDevice.interfaces.filter((i) => i.connectionState === 'connected').length}
                        /{primaryDevice.interfaces.length} connected
                      </dd>
                    </div>
                    <div className="flex items-end justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          updateDeviceGeneralConfig(
                            primaryDevice.id,
                            {
                              powerState:
                                primaryDevice.powerState === 'on' ? 'off' : 'on',
                            },
                            'system',
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[10px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Power className="h-3 w-3" />
                        <span>
                          {primaryDevice.powerState === 'on' ? 'Power Off' : 'Power On'}
                        </span>
                      </button>
                    </div>
                  </dl>

                  <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                    {primaryModel.description}
                  </p>
                </div>
              ) : previewModel ? (
                <div className="space-y-4">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-300">
                    Catalog preview — drag this device from the left palette onto the canvas to place it.
                  </div>
                  <DeviceIllustration model={previewModel} size="lg" showLabels />
                  <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                    {previewModel.description}
                  </p>
                  <dl className="grid grid-cols-2 gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1120]">
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Category</dt>
                      <dd className="mt-0.5 capitalize font-medium text-slate-900 dark:text-white">
                        {previewModel.category}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Ports</dt>
                      <dd className="mt-0.5 font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                        {getDeviceTotalInterfaces(previewModel)}
                      </dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <EmptyInspectorState
                  icon={Cpu}
                  title="No device selected"
                  description="Drag a device onto the canvas, click a placed node or cable to inspect it, or click a catalog item to preview specs."
                />
              )
            )}

            {activeTab === 'interfaces' && (
              primaryDevice ? (
                <DeviceInterfacesPanel device={primaryDevice} compact />
              ) : previewModel ? (
                <div className="space-y-3">
                  <p className="text-slate-500 dark:text-slate-400">
                    Template interface definitions for{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {previewModel.modelName}
                    </span>
                    :
                  </p>
                  <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                    {previewModel.interfaceTemplates.map((tpl) => (
                      <div
                        key={`${tpl.namePrefix}-${tpl.medium}`}
                        className="flex items-center justify-between px-3 py-2"
                      >
                        <div>
                          <p className="font-mono font-medium text-slate-900 dark:text-slate-100">
                            {tpl.namePrefix}
                          </p>
                          <p className="capitalize text-[11px] text-slate-500 dark:text-slate-400">
                            {tpl.medium} · {tpl.defaultMode ?? 'standard'}
                          </p>
                        </div>
                        <div className="text-right font-mono tabular-nums text-[11px] text-slate-700 dark:text-slate-300">
                          <p>{tpl.count}× ports</p>
                          <p className="text-slate-500 dark:text-slate-400">
                            {tpl.speedMbps >= 1000
                              ? `${tpl.speedMbps / 1000} Gbps`
                              : `${tpl.speedMbps} Mbps`}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <EmptyInspectorState
                  icon={Cable}
                  title="No interfaces to display"
                  description="Port statuses, supported media, and IP settings appear here when a device is selected."
                />
              )
            )}

            {activeTab === 'configuration' && (
              primaryDevice ? (
                <DeviceGeneralConfigPanel device={primaryDevice} compact />
              ) : previewModel?.defaultConfig ? (
                <div className="space-y-2">
                  <p className="text-slate-500 dark:text-slate-400">
                    Default baseline configuration for {previewModel.name}:
                  </p>
                  <pre className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-800 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200">
                    {JSON.stringify(previewModel.defaultConfig, null, 2)}
                  </pre>
                </div>
              ) : (
                <EmptyInspectorState
                  icon={FileCode2}
                  title="No device selected"
                  description="Select a placed device to edit its hostname, gateway, DNS, VLANs, and startup-config."
                />
              )
            )}

            {activeTab === 'routing' && (
              primaryDevice ? (
                <DeviceRoutingPanel device={primaryDevice} compact />
              ) : (
                <EmptyInspectorState
                  icon={Route}
                  title="No device selected"
                  description="Select a placed device to inspect its routing table and manage static or default routes."
                />
              )
            )}

            {activeTab === 'services' && (
              primaryDevice ? (
                <DeviceServicesPanel device={primaryDevice} compact />
              ) : (
                <EmptyInspectorState
                  icon={Server}
                  title="No device selected"
                  description="Select a placed device to configure DHCP pools, DNS records, HTTP/HTTPS, and FTP services."
                />
              )
            )}

            {activeTab === 'cli' && (
              primaryDevice ? (
                <DeviceCliTerminal device={primaryDevice} compact />
              ) : (
                <EmptyInspectorState
                  icon={Terminal}
                  title="No device selected"
                  description="Select a placed device on the canvas to attach an interactive CLI console."
                />
              )
            )}

            {activeTab === 'logs' && (
              primaryDevice ? (
                <DeviceLogsPanel device={primaryDevice} />
              ) : (
                <EmptyInspectorState
                  icon={Activity}
                  title="No device selected"
                  description="Interface state transitions, configuration edits, and CLI actions will appear here."
                />
              )
            )}
          </div>
        </>
      )}
    </aside>
  );
}

interface EmptyInspectorStateProps {
  icon: typeof Cpu;
  title: string;
  description: string;
}

function EmptyInspectorState({ icon: Icon, title, description }: EmptyInspectorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-[#0B1120]">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-xs font-semibold text-slate-900 dark:text-white">{title}</h3>
      <p className="mt-1.5 max-w-[230px] text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {description}
      </p>
    </div>
  );
}
