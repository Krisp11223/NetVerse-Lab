import { AlertCircle, CheckCircle2, Lock, PlugZap } from 'lucide-react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  isInterfaceOccupied,
  validateConnectionAttempt,
} from '../../features/workspace';
import { useProjectsStore, useWorkspaceStore } from '../../store';
import type { Device, DeviceInterface } from '../../types';
import { cn } from '../../utilities';

export interface WorkspacePortTrayProps {
  device: Device;
  allDevices: Device[];
  isConnectionMode: boolean;
  onStartDragConnect: (
    event: ReactPointerEvent<HTMLButtonElement>,
    device: Device,
    iface: DeviceInterface,
  ) => void;
  onPortClick: (device: Device, iface: DeviceInterface) => void;
}

export function WorkspacePortTray({
  device,
  allDevices,
  isConnectionMode,
  onStartDragConnect,
  onPortClick,
}: WorkspacePortTrayProps) {
  const activeProject = useProjectsStore((state) => state.activeProject);
  const activeCableType = useWorkspaceStore((state) => state.activeCableType);
  const pendingConnectionSource = useWorkspaceStore(
    (state) => state.pendingConnectionSource,
  );
  const cableDragPreview = useWorkspaceStore((state) => state.cableDragPreview);
  const reconnectingEndpoint = useWorkspaceStore((state) => state.reconnectingEndpoint);

  const activeSourceEndpoint =
    cableDragPreview?.source ??
    reconnectingEndpoint?.anchor ??
    pendingConnectionSource;

  const sourceDevice = activeSourceEndpoint
    ? allDevices.find((d) => d.id === activeSourceEndpoint.deviceId)
    : undefined;
  const sourceInterface =
    sourceDevice && activeSourceEndpoint
      ? sourceDevice.interfaces.find((i) => i.id === activeSourceEndpoint.interfaceId)
      : undefined;

  const activeCableTypeToValidate = reconnectingEndpoint
    ? activeProject?.connections.find((c) => c.id === reconnectingEndpoint.connectionId)
        ?.cableType ?? activeCableType
    : activeCableType;

  const ignoreConnectionId = reconnectingEndpoint?.connectionId ?? null;
  const deviceMap = new Map(allDevices.map((d) => [d.id, d]));

  return (
    <div
      data-port-tray-device-id={device.id}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className={cn(
        'mt-1.5 rounded-lg border border-slate-200 bg-white/95 p-1.5 shadow-md backdrop-blur-xs dark:border-slate-700 dark:bg-[#0F172A]/95',
        device.interfaces.length > 6 ? 'w-[248px]' : 'w-[188px]',
      )}
    >
      <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
        <span>
          {activeSourceEndpoint && activeSourceEndpoint.deviceId !== device.id
            ? 'Select destination port'
            : isConnectionMode
              ? 'Click or drag a port'
              : 'Ports (drag to cable)'}
        </span>
        <span className="font-mono tabular-nums">{device.interfaces.length}</span>
      </div>

      <div
        className={cn(
          'grid gap-1 max-h-40 overflow-y-auto pr-0.5',
          device.interfaces.length > 6 ? 'grid-cols-2' : 'grid-cols-1',
        )}
      >
        {device.interfaces.map((iface) => {
          const occupied = isInterfaceOccupied(iface, ignoreConnectionId);
          const isCurrentSource =
            activeSourceEndpoint?.deviceId === device.id &&
            activeSourceEndpoint?.interfaceId === iface.id;

          const peerDevice = iface.connectedDeviceId
            ? deviceMap.get(iface.connectedDeviceId)
            : undefined;
          const peerIface = peerDevice?.interfaces.find(
            (i) => i.id === iface.connectedInterfaceId,
          );

          let targetCompatible = true;
          let incompatibilityReason = '';

          if (sourceDevice && sourceInterface && !isCurrentSource) {
            const check = validateConnectionAttempt({
              sourceDevice,
              sourceInterface,
              targetDevice: device,
              targetInterface: iface,
              cableType: activeCableTypeToValidate,
              existingConnections: activeProject?.connections ?? [],
              ignoreConnectionId,
            });
            targetCompatible = check.valid;
            incompatibilityReason = check.reason ?? '';
          } else if (!sourceDevice && isConnectionMode) {
            // Check if source port itself supports activeCableType
            if (occupied) {
              targetCompatible = false;
              incompatibilityReason = `Occupied (${peerDevice?.name ?? 'device'})`;
            } else if (!iface.supportedCableTypes.includes(activeCableType)) {
              targetCompatible = false;
              incompatibilityReason = `Does not support ${activeCableType}`;
            }
          }

          const tooltipText = occupied
            ? `${iface.name} · ${iface.interfaceType} · Connected to ${peerDevice?.name ?? 'device'} (${peerIface?.name ?? 'port'})`
            : incompatibilityReason
              ? `${iface.name} · ${incompatibilityReason}`
              : `${iface.name} · ${iface.interfaceType} · ${iface.speedMbps >= 1000 ? `${iface.speedMbps / 1000}G` : `${iface.speedMbps}M`} · ${iface.adminState === 'up' ? 'Admin Up' : 'Admin Down'}`;

          const statusDotColor =
            iface.connectionState === 'connected'
              ? 'bg-emerald-500'
              : iface.connectionState === 'negotiating'
                ? 'bg-amber-500'
                : iface.connectionState === 'fault'
                  ? 'bg-red-500'
                  : 'bg-slate-400';

          return (
            <button
              key={iface.id}
              type="button"
              data-port-device-id={device.id}
              data-port-interface-id={iface.id}
              title={tooltipText}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                onStartDragConnect(e, device, iface);
              }}
              onClick={(e) => {
                e.stopPropagation();
                onPortClick(device, iface);
              }}
              className={cn(
                'flex items-center justify-between gap-1 rounded border px-1.5 text-left font-mono text-[10px] transition-colors touch-none',
                isConnectionMode ? 'min-h-7 py-1' : 'min-h-6 py-0.5',
                isCurrentSource
                  ? 'border-sky-500 bg-sky-100 text-sky-900 dark:border-sky-400 dark:bg-sky-950 dark:text-sky-200'
                  : occupied
                    ? 'border-slate-200 bg-slate-100/80 text-slate-400 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-500'
                    : sourceDevice && targetCompatible
                      ? 'border-emerald-500/80 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/70 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-950/70'
                      : sourceDevice && !targetCompatible
                        ? 'border-red-300/80 bg-red-50/70 text-red-700/80 dark:border-red-900/60 dark:bg-red-950/25 dark:text-red-400/80'
                        : isConnectionMode && !targetCompatible
                          ? 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-500'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-sky-400 hover:bg-sky-50/60 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:border-sky-500',
              )}
            >
              <span className="flex min-w-0 items-center gap-1 pointer-events-none">
                <span
                  aria-hidden="true"
                  className={cn('h-1.5 w-1.5 shrink-0 rounded-full', statusDotColor)}
                />
                <span className="truncate">{iface.name}</span>
              </span>

              <span className="shrink-0 pointer-events-none">
                {occupied ? (
                  <Lock className="h-2.5 w-2.5 text-slate-400" />
                ) : sourceDevice && targetCompatible ? (
                  <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600 dark:text-emerald-400" />
                ) : sourceDevice && !targetCompatible ? (
                  <AlertCircle className="h-2.5 w-2.5 text-red-500" />
                ) : (
                  <PlugZap className="h-2.5 w-2.5 opacity-45" />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
