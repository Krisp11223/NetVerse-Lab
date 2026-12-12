import {
  Activity,
  Cable,
  Cpu,
  Power,
  Route,
  Save,
  Server,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getDeviceModelById } from '../../../features/devices';
import { useProjectsStore, useWorkspaceStore } from '../../../store';
import type { DeviceConfigTabId } from '../../../types';
import { cn } from '../../../utilities';
import { DeviceIllustration } from '../../devices';
import { DeviceCliTerminal } from './DeviceCliTerminal';
import { DeviceGeneralConfigPanel } from './DeviceGeneralConfigPanel';
import { DeviceInterfacesPanel } from './DeviceInterfacesPanel';
import { DeviceLogsPanel } from './DeviceLogsPanel';
import { DevicePhysicalPanel } from './DevicePhysicalPanel';
import { DeviceRoutingPanel } from './DeviceRoutingPanel';
import { DeviceServicesPanel } from './DeviceServicesPanel';

const MODAL_TABS: Array<{
  id: DeviceConfigTabId;
  label: string;
  icon: typeof Cpu;
}> = [
  { id: 'physical', label: 'Physical', icon: Cpu },
  { id: 'config', label: 'Config', icon: SlidersHorizontal },
  { id: 'interfaces', label: 'Interfaces', icon: Cable },
  { id: 'cli', label: 'CLI', icon: Terminal },
  { id: 'routing', label: 'Routing', icon: Route },
  { id: 'services', label: 'Services', icon: Server },
  { id: 'logs', label: 'Logs', icon: Activity },
];

export function DeviceConfigModal() {
  const modalDeviceId = useWorkspaceStore((state) => state.deviceConfigModalId);
  const activeTab = useWorkspaceStore((state) => state.deviceConfigModalTab);
  const setActiveTab = useWorkspaceStore((state) => state.setDeviceConfigModalTab);
  const closeModal = useWorkspaceStore((state) => state.closeDeviceConfigModal);

  const activeProject = useProjectsStore((state) => state.activeProject);
  const updateDeviceGeneralConfig = useProjectsStore(
    (state) => state.updateDeviceGeneralConfig,
  );
  const saveDeviceStartupConfig = useProjectsStore(
    (state) => state.saveDeviceStartupConfig,
  );

  const [focusedInterfaceId, setFocusedInterfaceId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const device = activeProject?.devices.find((d) => d.id === modalDeviceId);
  const model = device ? getDeviceModelById(device.modelId) : undefined;

  useEffect(() => {
    if (modalDeviceId && !device) {
      closeModal();
    }
  }, [modalDeviceId, device, closeModal]);

  useEffect(() => {
    setFocusedInterfaceId(null);
  }, [modalDeviceId]);

  if (!device || !model) {
    return null;
  }

  const isPoweredOn = device.powerState === 'on';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${device.name} device configuration`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          closeModal();
        }
      }}
    >
      <div className="flex h-[min(86vh,760px)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0F172A]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-800 dark:bg-[#0B1120]">
              <DeviceIllustration model={model} size="sm" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {device.name}
                </h2>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  ({device.hostname})
                </span>
              </div>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {model.vendor} {model.modelName} · {model.category} ·{' '}
                {isPoweredOn ? 'Online' : 'Powered Off'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateDeviceGeneralConfig(
                  device.id,
                  { powerState: isPoweredOn ? 'off' : 'on' },
                  'system',
                )
              }
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors',
                isPoweredOn
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300',
              )}
            >
              <Power className="h-3.5 w-3.5" />
              <span>{isPoweredOn ? 'Power On' : 'Power Off'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                saveDeviceStartupConfig(device.id);
                setSavedNotice(true);
                window.setTimeout(() => setSavedNotice(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savedNotice ? 'Saved NVRAM' : 'Save Startup'}</span>
            </button>

            <button
              type="button"
              onClick={closeModal}
              aria-label="Close device configuration window"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 7 Tabs */}
        <div
          role="tablist"
          aria-label="Device configuration window tabs"
          className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-4 py-2 dark:border-slate-800 dark:bg-[#0B1120]"
        >
          {MODAL_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
                  active
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'physical' && (
            <DevicePhysicalPanel
              device={device}
              onJumpToInterface={(ifaceId) => {
                setFocusedInterfaceId(ifaceId);
                setActiveTab('interfaces');
              }}
            />
          )}
          {activeTab === 'config' && <DeviceGeneralConfigPanel device={device} />}
          {activeTab === 'interfaces' && (
            <DeviceInterfacesPanel
              device={device}
              initialExpandedInterfaceId={focusedInterfaceId}
            />
          )}
          {activeTab === 'cli' && (
            <div className="h-full min-h-[420px]">
              <DeviceCliTerminal device={device} autoFocus className="h-full min-h-[420px]" />
            </div>
          )}
          {activeTab === 'routing' && <DeviceRoutingPanel device={device} />}
          {activeTab === 'services' && <DeviceServicesPanel device={device} />}
          {activeTab === 'logs' && <DeviceLogsPanel device={device} />}
        </div>
      </div>
    </div>
  );
}
