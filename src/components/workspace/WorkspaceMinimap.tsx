import { useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { WORKSPACE_WORLD_BOUNDS } from '../../features/workspace';
import { useProjectsStore, useSelectionStore, useWorkspaceStore } from '../../store';
import type { ConnectionStatus } from '../../types';

export interface WorkspaceMinimapProps {
  viewportSize: { width: number; height: number };
}

const MAP_WIDTH = 176;
const MAP_HEIGHT = 116;

const MINIMAP_LINK_COLORS: Record<ConnectionStatus, string> = {
  active: '#16A34A',
  disconnected: '#64748B',
  negotiating: '#D97706',
  fault: '#DC2626',
};

export function WorkspaceMinimap({ viewportSize }: WorkspaceMinimapProps) {
  const isDraggingRef = useRef(false);

  const viewport = useWorkspaceStore((state) => state.viewport);
  const setViewport = useWorkspaceStore((state) => state.setViewport);
  const activeProject = useProjectsStore((state) => state.activeProject);
  const selectedDeviceIds = useSelectionStore((state) => state.selectedDeviceIds);
  const selectedConnectionId = useSelectionStore((state) => state.selectedConnectionId);

  const scaleX = MAP_WIDTH / WORKSPACE_WORLD_BOUNDS.width;
  const scaleY = MAP_HEIGHT / WORKSPACE_WORLD_BOUNDS.height;

  const visibleWorldW = (viewportSize.width || 800) / viewport.zoom;
  const visibleWorldH = (viewportSize.height || 500) / viewport.zoom;

  const worldCenterX = -viewport.panX / viewport.zoom;
  const worldCenterY = -viewport.panY / viewport.zoom;

  const rectW = Math.min(MAP_WIDTH - 4, Math.max(18, visibleWorldW * scaleX));
  const rectH = Math.min(MAP_HEIGHT - 4, Math.max(14, visibleWorldH * scaleY));

  const rectCenterX = (worldCenterX - WORKSPACE_WORLD_BOUNDS.minX) * scaleX;
  const rectCenterY = (worldCenterY - WORKSPACE_WORLD_BOUNDS.minY) * scaleY;

  const rectX = Math.max(2, Math.min(MAP_WIDTH - rectW - 2, rectCenterX - rectW / 2));
  const rectY = Math.max(2, Math.min(MAP_HEIGHT - rectH - 2, rectCenterY - rectH / 2));

  const panToSvgPoint = (svgEl: SVGSVGElement, clientX: number, clientY: number) => {
    const bounds = svgEl.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(MAP_WIDTH, clientX - bounds.left));
    const clickY = Math.max(0, Math.min(MAP_HEIGHT, clientY - bounds.top));

    const targetWorldX = WORKSPACE_WORLD_BOUNDS.minX + clickX / scaleX;
    const targetWorldY = WORKSPACE_WORLD_BOUNDS.minY + clickY / scaleY;

    setViewport({
      panX: Math.round(-targetWorldX * viewport.zoom),
      panY: Math.round(-targetWorldY * viewport.zoom),
    });
  };

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    isDraggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    panToSvgPoint(event.currentTarget, event.clientX, event.clientY);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!isDraggingRef.current) return;
    panToSvgPoint(event.currentTarget, event.clientX, event.clientY);
  };

  const handlePointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const selectedSet = new Set(selectedDeviceIds);
  const devices = activeProject?.devices ?? [];
  const connections = activeProject?.connections ?? [];
  const deviceMap = new Map(devices.map((d) => [d.id, d]));

  return (
    <div
      aria-label="Topology minimap"
      className="rounded-lg border border-slate-200 bg-white/95 p-1.5 shadow-sm backdrop-blur-xs dark:border-slate-700 dark:bg-[#0F172A]/95"
    >
      <div className="mb-1 flex items-center justify-between px-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
        <span>Minimap</span>
        <span className="font-mono tabular-nums">{Math.round(viewport.zoom * 100)}%</span>
      </div>

      <svg
        width={MAP_WIDTH}
        height={MAP_HEIGHT}
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="cursor-pointer touch-none rounded border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-[#0B1120]"
        role="img"
        aria-label="Minimap viewport indicator; click or drag to pan"
      >
        {/* Origin crosshairs */}
        <line
          x1={MAP_WIDTH / 2}
          y1={0}
          x2={MAP_WIDTH / 2}
          y2={MAP_HEIGHT}
          className="stroke-slate-200 dark:stroke-slate-800"
          strokeWidth="1"
        />
        <line
          x1={0}
          y1={MAP_HEIGHT / 2}
          x2={MAP_WIDTH}
          y2={MAP_HEIGHT / 2}
          className="stroke-slate-200 dark:stroke-slate-800"
          strokeWidth="1"
        />

        {/* Placed Connections */}
        {connections.map((conn) => {
          const src = deviceMap.get(conn.source.deviceId);
          const dst = deviceMap.get(conn.target.deviceId);
          if (!src || !dst) return null;
          const x1 = (src.position.x - WORKSPACE_WORLD_BOUNDS.minX) * scaleX;
          const y1 = (src.position.y - WORKSPACE_WORLD_BOUNDS.minY) * scaleY;
          const x2 = (dst.position.x - WORKSPACE_WORLD_BOUNDS.minX) * scaleX;
          const y2 = (dst.position.y - WORKSPACE_WORLD_BOUNDS.minY) * scaleY;
          const isSelected = selectedConnectionId === conn.id;
          return (
            <line
              key={conn.id}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={isSelected ? '#38BDF8' : MINIMAP_LINK_COLORS[conn.status]}
              strokeWidth={isSelected ? 1.8 : 1.1}
              strokeOpacity={0.85}
            />
          );
        })}

        {/* Placed Devices */}
        {devices.map((device) => {
          const mx = (device.position.x - WORKSPACE_WORLD_BOUNDS.minX) * scaleX;
          const my = (device.position.y - WORKSPACE_WORLD_BOUNDS.minY) * scaleY;
          const selected = selectedSet.has(device.id);
          return (
            <rect
              key={device.id}
              x={mx - 4}
              y={my - 3}
              width={8}
              height={6}
              rx={1}
              className={
                selected
                  ? 'fill-sky-500 stroke-sky-200 dark:fill-sky-400 dark:stroke-slate-900'
                  : 'fill-slate-500 dark:fill-slate-400'
              }
              strokeWidth={selected ? 0.8 : 0}
            />
          );
        })}

        {/* Current Viewport Window */}
        <rect
          x={rectX}
          y={rectY}
          width={rectW}
          height={rectH}
          rx="2"
          className="fill-sky-500/15 stroke-sky-500 dark:fill-sky-400/15 dark:stroke-sky-400"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}
