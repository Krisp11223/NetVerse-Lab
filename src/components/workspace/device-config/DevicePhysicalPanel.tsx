import { Cpu, HardDrive, Power } from 'lucide-react';
import { useState } from 'react';
import {
  getDeviceModelById,
  getHardwareModuleSlotsForModel,
} from '../../../features/devices';
import { isInterfaceOccupied } from '../../../features/workspace';
import { useProjectsStore, useWorkspaceStore } from '../../../store';
import type { Device, DeviceInterface } from '../../../types';
import { cn } from '../../../utilities';

interface DevicePhysicalPanelProps {
  device: Device;
  onJumpToInterface?: (interfaceId: string) => void;
}

function getPortLedClass(device: Device, iface: DeviceInterface): string {
  if (device.powerState !== 'on') return 'bg-slate-700';
  if (iface.adminState === 'down') return 'bg-slate-600';
  if (iface.operationalState === 'up') return 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.75)]';
  if (iface.operationalState === 'negotiating') return 'bg-amber-400';
  if (iface.operationalState === 'fault') return 'bg-red-500';
  return 'bg-slate-500';
}

export function DevicePhysicalPanel({
  device,
  onJumpToInterface,
}: DevicePhysicalPanelProps) {
  const activeProject = useProjectsStore((state) => state.activeProject);
  const updateDeviceGeneralConfig = useProjectsStore(
    (state) => state.updateDeviceGeneralConfig,
  );
  const toggleInterfaceAdminState = useProjectsStore(
    (state) => state.toggleInterfaceAdminState,
  );
  const updateDeviceModuleSlot = useProjectsStore(
    (state) => state.updateDeviceModuleSlot,
  );
  const setDeviceConfigModalTab = useWorkspaceStore(
    (state) => state.setDeviceConfigModalTab,
  );

  const model = getDeviceModelById(device.modelId);
  const moduleSlots = model ? getHardwareModuleSlotsForModel(model) : [];
  const allDevices = activeProject?.devices ?? [device];
  const deviceMap = new Map(allDevices.map((d) => [d.id, d]));

  const [selectedPortId, setSelectedPortId] = useState<string>(
    device.interfaces[0]?.id ?? '',
  );

  const selectedPort =
    device.interfaces.find((i) => i.id === selectedPortId) ?? device.interfaces[0];
  const peerDevice = selectedPort?.connectedDeviceId
    ? deviceMap.get(selectedPort.connectedDeviceId)
    : undefined;
  const peerIface = peerDevice?.interfaces.find(
    (p) => p.id === selectedPort?.connectedInterfaceId,
  );

  const isPoweredOn = device.powerState === 'on';

  return (
    <div className="space-y-5">
      {/* Realistic Hardware Front Chassis */}
      <div className="overflow-hidden rounded-xl border border-slate-700 bg-[#0B1120] text-slate-100 shadow-inner">
        {/* Chassis Bezel Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/90 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'h-2.5 w-2.5 rounded-full',
                  isPoweredOn
                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                    : 'bg-red-500',
                )}
              />
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                PWR
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  'h-2 w-2 rounded-full',
                  isPoweredOn ? 'bg-sky-400' : 'bg-slate-700',
                )}
              />
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                SYS
              </span>
            </div>
            <div className="h-4 w-px bg-slate-700" />
            <div>
              <p className="font-mono text-xs font-semibold text-white">
                {model?.vendor ?? 'NetVerse'} {model?.modelName ?? device.modelId}
              </p>
              <p className="font-mono text-[11px] text-slate-400">
                {device.hostname} · {device.interfaces.length} physical interfaces
              </p>
            </div>
          </div>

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
              'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors',
              isPoweredOn
                ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-900/60'
                : 'border-red-500/40 bg-red-950/60 text-red-300 hover:bg-red-900/60',
            )}
          >
            <Power className="h-3.5 w-3.5" />
            <span>{isPoweredOn ? 'Power On' : 'Power Off'}</span>
          </button>
        </div>

        {/* Front Panel Port Array */}
        <div className="p-4">
          <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-medium text-slate-300">Front Panel Interfaces</span>
            <span className="font-mono">
              Click a port to inspect · Green = Link Up · Amber = Negotiating · Red = Fault
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {device.interfaces.map((iface) => {
              const selected = selectedPort?.id === iface.id;
              const occupied = isInterfaceOccupied(iface);
              const isOptical =
                iface.medium === 'fiber' || iface.medium === 'pon';
              const isConsole = iface.medium === 'console';
              const isWireless = iface.medium === 'wireless';

              return (
                <button
                  key={iface.id}
                  type="button"
                  onClick={() => setSelectedPortId(iface.id)}
                  title={`${iface.name} · ${iface.interfaceType} · ${iface.adminState}/${iface.operationalState}`}
                  className={cn(
                    'flex flex-col items-center justify-between rounded-lg border p-2 text-center transition-colors',
                    selected
                      ? 'border-sky-400 bg-sky-950/50'
                      : 'border-slate-700/80 bg-slate-900/70 hover:border-slate-500',
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={cn('h-2 w-2 rounded-full', getPortLedClass(device, iface))}
                    />
                    <span className="font-mono text-[9px] text-slate-400">
                      {iface.speedMbps >= 1000
                        ? `${iface.speedMbps / 1000}G`
                        : `${iface.speedMbps}M`}
                    </span>
                  </div>

                  {/* Port Jack Shape */}
                  <div
                    className={cn(
                      'my-2 flex h-7 w-10 items-center justify-center rounded border',
                      isConsole
                        ? 'border-sky-500/60 bg-sky-950/60'
                        : isOptical
                          ? 'border-cyan-500/60 bg-cyan-950/50'
                          : isWireless
                            ? 'border-indigo-500/60 bg-indigo-950/50'
                            : 'border-slate-600 bg-slate-950',
                    )}
                  >
                    <div
                      className={cn(
                        'h-3 w-5 rounded-sm',
                        occupied
                          ? 'bg-emerald-500/40 ring-1 ring-emerald-400/60'
                          : 'bg-slate-800',
                      )}
                    />
                  </div>

                  <span className="w-full truncate font-mono text-[10px] font-medium text-slate-200">
                    {iface.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Port Hardware Detail Strip */}
        {selectedPort && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs">
            <div className="space-y-0.5">
              <p className="font-mono font-semibold text-white">
                {selectedPort.name}{' '}
                <span className="text-slate-400 font-normal">
                  ({selectedPort.interfaceType})
                </span>
              </p>
              <p className="font-mono text-[11px] text-slate-400">
                Admin: <span className="text-slate-200">{selectedPort.adminState}</span> · Oper:{' '}
                <span className="text-slate-200">{selectedPort.operationalState}</span>
                {selectedPort.ipAddress ? ` · IP: ${selectedPort.ipAddress}` : ''}
                {peerDevice && peerIface
                  ? ` · Linked to ${peerDevice.hostname} (${peerIface.name})`
                  : ' · Unconnected'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleInterfaceAdminState(device.id, selectedPort.id)}
                className="rounded-md border border-slate-600 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
              >
                {selectedPort.adminState === 'up' ? 'Shut Down Port' : 'Enable Port'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onJumpToInterface) {
                    onJumpToInterface(selectedPort.id);
                  } else {
                    setDeviceConfigModalTab('interfaces');
                  }
                }}
                className="rounded-md bg-sky-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-sky-400"
              >
                Edit IP / Mode
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Hardware Module Bays */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-sky-500" />
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Hardware Module Slots & Expansion Bays
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {moduleSlots.length} bay{moduleSlots.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {moduleSlots.map((slot) => {
            const installed =
              device.installedModules?.[slot.slotId] ?? slot.defaultModule;
            const isEmpty = installed.toLowerCase().includes('empty');

            return (
              <div
                key={slot.slotId}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1120]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cpu
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isEmpty ? 'text-slate-400' : 'text-emerald-500',
                      )}
                    />
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {slot.label}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {slot.slotId}
                  </span>
                </div>

                <label className="mt-2 block text-[11px] text-slate-500 dark:text-slate-400">
                  Installed Module
                  <select
                    value={installed}
                    onChange={(e) =>
                      updateDeviceModuleSlot(device.id, slot.slotId, e.target.value)
                    }
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
                  >
                    {slot.compatibleModules.map((mod) => (
                      <option key={mod} value={mod}>
                        {mod}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
