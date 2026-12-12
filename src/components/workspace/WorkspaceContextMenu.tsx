import {
  Activity,
  Cable,
  CheckCircle2,
  CheckSquare,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Crosshair,
  Eye,
  Grid3X3,
  Lock,
  Magnet,
  Maximize2,
  PowerOff,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Unplug,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { CanvasPoint } from '../../features/workspace';
import type { ConnectionStatus } from '../../types';

export type ContextMenuState =
  | {
      kind: 'device';
      clientX: number;
      clientY: number;
      deviceIds: string[];
      primaryDeviceName: string;
      allLocked: boolean;
    }
  | {
      kind: 'canvas';
      clientX: number;
      clientY: number;
      worldPoint: CanvasPoint;
    }
  | {
      kind: 'cable';
      clientX: number;
      clientY: number;
      connectionId: string;
      summary: string;
      cableLabel: string;
      status: ConnectionStatus;
      hasBendPoints: boolean;
      sourceName: string;
      targetName: string;
    };

export interface WorkspaceContextMenuProps {
  menu: ContextMenuState | null;
  clipboardCount: number;
  deviceCount: number;
  showGrid: boolean;
  snapToGrid: boolean;
  onClose: () => void;
  onDuplicate: (deviceIds: string[]) => void;
  onCopy: (deviceIds: string[]) => void;
  onToggleLock: (deviceIds: string[], locked: boolean) => void;
  onInspect: (deviceId: string) => void;
  onConfigureDevice: (deviceId: string) => void;
  onDelete: (deviceIds: string[]) => void;
  onPasteAt: (worldPoint: CanvasPoint) => void;
  onSelectAll: () => void;
  onCenter: () => void;
  onFit: () => void;
  onToggleGrid: () => void;
  onToggleSnap: () => void;
  onInspectCable: (connectionId: string) => void;
  onReconnectCableEnd: (connectionId: string, end: 'source' | 'target') => void;
  onSetCableStatus: (connectionId: string, status: ConnectionStatus) => void;
  onResetCableRouting: (connectionId: string) => void;
  onDeleteCable: (connectionId: string) => void;
}

export function WorkspaceContextMenu({
  menu,
  clipboardCount,
  deviceCount,
  showGrid,
  snapToGrid,
  onClose,
  onDuplicate,
  onCopy,
  onToggleLock,
  onInspect,
  onConfigureDevice,
  onDelete,
  onPasteAt,
  onSelectAll,
  onCenter,
  onFit,
  onToggleGrid,
  onToggleSnap,
  onInspectCable,
  onReconnectCableEnd,
  onSetCableStatus,
  onResetCableRouting,
  onDeleteCable,
}: WorkspaceContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [menu, onClose]);

  if (!menu) return null;

  const left =
    typeof window !== 'undefined' ? Math.min(menu.clientX, window.innerWidth - 236) : menu.clientX;
  const top =
    typeof window !== 'undefined' ? Math.min(menu.clientY, window.innerHeight - 310) : menu.clientY;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={
        menu.kind === 'device'
          ? 'Device actions'
          : menu.kind === 'cable'
            ? 'Cable actions'
            : 'Canvas actions'
      }
      style={{ left: `${Math.max(8, left)}px`, top: `${Math.max(8, top)}px` }}
      className="fixed z-50 w-56 rounded-lg border border-slate-200 bg-white py-1.5 text-xs shadow-lg dark:border-slate-700 dark:bg-[#0F172A]"
    >
      {menu.kind === 'device' && (
        <>
          <div className="border-b border-slate-100 px-3 py-1.5 dark:border-slate-800">
            <p className="truncate font-semibold text-slate-900 dark:text-white">
              {menu.deviceIds.length > 1
                ? `${menu.deviceIds.length} devices selected`
                : menu.primaryDeviceName}
            </p>
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onDuplicate(menu.deviceIds);
              onClose();
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span className="inline-flex items-center gap-2">
              <CopyPlus className="h-3.5 w-3.5 text-slate-500" />
              Duplicate
            </span>
            <span className="font-mono text-[10px] text-slate-400">Ctrl+D</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCopy(menu.deviceIds);
              onClose();
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span className="inline-flex items-center gap-2">
              <Copy className="h-3.5 w-3.5 text-slate-500" />
              Copy
            </span>
            <span className="font-mono text-[10px] text-slate-400">Ctrl+C</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onToggleLock(menu.deviceIds, !menu.allLocked);
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {menu.allLocked ? (
              <>
                <Unlock className="h-3.5 w-3.5 text-sky-500" />
                <span>Unlock Position</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5 text-slate-500" />
                <span>Lock Position</span>
              </>
            )}
          </button>

          {menu.deviceIds.length === 1 && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onConfigureDevice(menu.deviceIds[0]);
                  onClose();
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-sky-500" />
                <span>Configure Device</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onInspect(menu.deviceIds[0]);
                  onClose();
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Eye className="h-3.5 w-3.5 text-slate-500" />
                <span>Inspect Device</span>
              </button>
            </>
          )}

          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

          <button
            type="button"
            role="menuitem"
            disabled={menu.allLocked}
            onClick={() => {
              onDelete(menu.deviceIds);
              onClose();
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-45 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <span className="inline-flex items-center gap-2">
              <Trash2 className="h-3.5 w-3.5" />
              <span>{menu.allLocked ? 'Delete (Locked)' : 'Delete'}</span>
            </span>
            <span className="font-mono text-[10px] opacity-75">Del</span>
          </button>
        </>
      )}

      {menu.kind === 'cable' && (
        <>
          <div className="border-b border-slate-100 px-3 py-1.5 dark:border-slate-800">
            <p className="truncate font-semibold text-slate-900 dark:text-white">
              {menu.summary}
            </p>
            <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
              {menu.cableLabel}
            </p>
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onInspectCable(menu.connectionId);
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Eye className="h-3.5 w-3.5 text-slate-500" />
            <span>Inspect Cable</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onReconnectCableEnd(menu.connectionId, 'source');
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Cable className="h-3.5 w-3.5 text-sky-500" />
            <span className="truncate">Reconnect {menu.sourceName} End</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onReconnectCableEnd(menu.connectionId, 'target');
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Cable className="h-3.5 w-3.5 text-sky-500" />
            <span className="truncate">Reconnect {menu.targetName} End</span>
          </button>

          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

          {menu.status !== 'active' && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onSetCableStatus(menu.connectionId, 'active');
                onClose();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Set Active</span>
            </button>
          )}

          {menu.status !== 'disconnected' && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onSetCableStatus(menu.connectionId, 'disconnected');
                onClose();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <PowerOff className="h-3.5 w-3.5 text-slate-500" />
              <span>Disconnect Link</span>
            </button>
          )}

          {menu.status !== 'negotiating' && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onSetCableStatus(menu.connectionId, 'negotiating');
                onClose();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-950/30"
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Set Negotiating</span>
            </button>
          )}

          {menu.status !== 'fault' && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onSetCableStatus(menu.connectionId, 'fault');
                onClose();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Mark Link Fault</span>
            </button>
          )}

          {menu.hasBendPoints && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onResetCableRouting(menu.connectionId);
                onClose();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" />
              <span>Reset Auto-Routing</span>
            </button>
          )}

          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onDeleteCable(menu.connectionId);
              onClose();
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <span className="inline-flex items-center gap-2">
              <Unplug className="h-3.5 w-3.5" />
              <span>Delete Cable</span>
            </span>
            <span className="font-mono text-[10px] opacity-75">Del</span>
          </button>
        </>
      )}

      {menu.kind === 'canvas' && (
        <>
          <button
            type="button"
            role="menuitem"
            disabled={clipboardCount === 0}
            onClick={() => {
              onPasteAt(menu.worldPoint);
              onClose();
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span className="inline-flex items-center gap-2">
              <ClipboardPaste className="h-3.5 w-3.5 text-slate-500" />
              Paste Here
            </span>
            <span className="font-mono text-[10px] text-slate-400">Ctrl+V</span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={deviceCount === 0}
            onClick={() => {
              onSelectAll();
              onClose();
            }}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <span className="inline-flex items-center gap-2">
              <CheckSquare className="h-3.5 w-3.5 text-slate-500" />
              Select All
            </span>
            <span className="font-mono text-[10px] text-slate-400">Ctrl+A</span>
          </button>

          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCenter();
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Crosshair className="h-3.5 w-3.5 text-slate-500" />
            <span>Center Topology</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onFit();
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Maximize2 className="h-3.5 w-3.5 text-slate-500" />
            <span>Fit to Screen</span>
          </button>

          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onToggleGrid();
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Grid3X3 className="h-3.5 w-3.5 text-slate-500" />
            <span>{showGrid ? 'Hide Grid' : 'Show Grid'}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onToggleSnap();
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Magnet className="h-3.5 w-3.5 text-slate-500" />
            <span>{snapToGrid ? 'Disable Snap-to-Grid' : 'Enable Snap-to-Grid'}</span>
          </button>
        </>
      )}
    </div>
  );
}
