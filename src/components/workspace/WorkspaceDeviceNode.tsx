import { Lock } from 'lucide-react';
import { useState } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { getDeviceModelById } from '../../features/devices';
import { DEVICE_NODE_WIDTH } from '../../features/workspace';
import type { Device, DeviceInterface, DeviceVisualState } from '../../types';
import { cn } from '../../utilities';
import { DeviceIllustration } from '../devices';
import { WorkspacePortTray } from './WorkspacePortTray';

export interface WorkspaceDeviceNodeProps {
  device: Device;
  allDevices: Device[];
  isSelected: boolean;
  isDragging: boolean;
  isDeleteTool: boolean;
  isConnectionMode: boolean;
  showPortTray: boolean;
  onPointerDown: (event: ReactPointerEvent<HTMLDivElement>, device: Device) => void;
  onDoubleClick: (device: Device) => void;
  onContextMenu: (event: ReactMouseEvent<HTMLDivElement>, device: Device) => void;
  onHoverChange: (deviceId: string, hovered: boolean) => void;
  onStartDragConnect: (
    event: ReactPointerEvent<HTMLButtonElement>,
    device: Device,
    iface: DeviceInterface,
  ) => void;
  onPortClick: (device: Device, iface: DeviceInterface) => void;
}

export function WorkspaceDeviceNode({
  device,
  allDevices,
  isSelected,
  isDragging,
  isDeleteTool,
  isConnectionMode,
  showPortTray,
  onPointerDown,
  onDoubleClick,
  onContextMenu,
  onHoverChange,
  onStartDragConnect,
  onPortClick,
}: WorkspaceDeviceNodeProps) {
  const [isHovered, setIsHovered] = useState(false);
  const model = getDeviceModelById(device.modelId);
  if (!model) return null;

  const visualState: DeviceVisualState = isDragging
    ? 'dragging'
    : device.powerState !== 'on'
      ? 'offline'
      : isSelected
        ? 'selected'
        : device.locked
          ? 'locked'
          : isHovered
            ? 'hover'
            : 'default';

  const activePorts = device.interfaces.filter((i) => i.connectionState === 'connected').length;
  const freePorts = device.interfaces.filter((i) => !i.connectedConnectionId).length;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${device.name} (${model.modelName})${device.locked ? ', locked' : ''}`}
      aria-pressed={isSelected}
      data-device-id={device.id}
      data-locked={device.locked ? 'true' : 'false'}
      onPointerDown={(e) => onPointerDown(e, device)}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onDoubleClick(device);
      }}
      onContextMenu={(e) => onContextMenu(e, device)}
      onPointerEnter={() => {
        setIsHovered(true);
        onHoverChange(device.id, true);
      }}
      onPointerLeave={() => {
        setIsHovered(false);
        onHoverChange(device.id, false);
      }}
      style={{
        left: `${device.position.x}px`,
        top: `${device.position.y}px`,
        width: `${DEVICE_NODE_WIDTH}px`,
        transform: 'translate(-50%, -50%)',
      }}
      className={cn(
        'group absolute select-none touch-none rounded-xl p-1.5 transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
        isDeleteTool && !device.locked
          ? 'cursor-pointer hover:ring-2 hover:ring-red-500/60'
          : isConnectionMode
            ? 'cursor-crosshair'
            : device.locked
              ? 'cursor-not-allowed'
              : isDragging
                ? 'z-30 cursor-grabbing'
                : 'z-10 cursor-grab',
        (isSelected || showPortTray) && !isDragging && 'z-20',
      )}
    >
      <div className="relative">
        <DeviceIllustration
          model={model}
          state={visualState}
          size="sm"
          className="w-full shadow-xs"
        />

        {device.locked && (
          <span
            title="Position locked"
            aria-label="Locked"
            className="absolute top-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded border border-slate-300 bg-white/95 text-slate-700 shadow-2xs dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
          >
            <Lock className="h-3 w-3" />
          </span>
        )}
      </div>

      <div className="mt-1 rounded-md border border-slate-200/90 bg-white/95 px-2 py-1 text-center shadow-2xs dark:border-slate-800 dark:bg-[#0F172A]/95">
        <p className="truncate text-[11px] font-semibold leading-tight text-slate-900 dark:text-slate-100">
          {device.name}
        </p>
        <p className="truncate font-mono text-[10px] leading-tight text-slate-500 dark:text-slate-400">
          {model.modelName} ·{' '}
          <span className="tabular-nums">
            {activePorts} up / {freePorts} free
          </span>
        </p>
      </div>

      {showPortTray && (
        <div className="flex justify-center">
          <WorkspacePortTray
            device={device}
            allDevices={allDevices}
            isConnectionMode={isConnectionMode}
            onStartDragConnect={onStartDragConnect}
            onPortClick={onPortClick}
          />
        </div>
      )}
    </div>
  );
}
