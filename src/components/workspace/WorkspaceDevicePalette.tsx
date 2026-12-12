import { GripVertical, Plus, Search, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  DEVICE_CATALOG,
  DEVICE_CATEGORY_LIST,
  filterDeviceCatalog,
  getDeviceModelById,
  getDeviceTotalInterfaces,
  instantiateDeviceFromModel,
} from '../../features/devices';
import {
  clampWorldPosition,
  screenToWorld,
  snapPointToGrid,
} from '../../features/workspace';
import {
  usePreferencesStore,
  useProjectsStore,
  useSelectionStore,
  useWorkspaceStore,
} from '../../store';
import type { DeviceCategory } from '../../types';
import { cn } from '../../utilities';
import { DeviceIllustration } from '../devices';

export function WorkspaceDevicePalette() {
  const [category, setCategory] = useState<DeviceCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const suppressClickRef = useRef(false);

  const previewModelId = useWorkspaceStore((state) => state.previewModelId);
  const setPreviewModelId = useWorkspaceStore((state) => state.setPreviewModelId);
  const startPaletteDrag = useWorkspaceStore((state) => state.startPaletteDrag);
  const paletteDrag = useWorkspaceStore((state) => state.paletteDrag);
  const addDeviceToActiveProject = useProjectsStore(
    (state) => state.addDeviceToActiveProject,
  );
  const selectDevice = useSelectionStore((state) => state.selectDevice);
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const models = useMemo(
    () => filterDeviceCatalog({ category, searchQuery }),
    [category, searchQuery],
  );

  const addDeviceAtVisibleCenter = (modelId: string) => {
    const model = getDeviceModelById(modelId);
    if (!model) return;

    const ws = useWorkspaceStore.getState();
    const prefs = usePreferencesStore.getState().preferences;
    const existingDevices = useProjectsStore.getState().activeProject?.devices ?? [];

    const visibleCenterWorld = screenToWorld(
      { x: ws.canvasSize.width / 2, y: ws.canvasSize.height / 2 },
      ws.canvasSize,
      ws.viewport,
    );

    const step = prefs.snapToGrid ? Math.max(24, prefs.gridSizePx * 2) : 36;
    let candidate = visibleCenterWorld;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const ring = Math.floor((attempt + 1) / 2);
      const offsetX = attempt === 0 ? 0 : (attempt % 2 === 1 ? 1 : -1) * ring * step;
      const offsetY = attempt === 0 ? 0 : ((attempt % 4) - 1.5) * (step * 0.5);
      const rawPoint = {
        x: visibleCenterWorld.x + offsetX,
        y: visibleCenterWorld.y + offsetY,
      };
      const snapped = prefs.snapToGrid
        ? snapPointToGrid(rawPoint, prefs.gridSizePx)
        : rawPoint;
      const clamped = clampWorldPosition(snapped);
      const collides = existingDevices.some(
        (d) =>
          Math.abs(d.position.x - clamped.x) < 42 &&
          Math.abs(d.position.y - clamped.y) < 36,
      );
      candidate = clamped;
      if (!collides) break;
    }

    const created = instantiateDeviceFromModel(model, candidate, existingDevices);
    addDeviceToActiveProject(created);
    setPreviewModelId(null);
    selectDevice(created.id);
  };

  const beginPointerCandidate = (
    event: ReactPointerEvent<HTMLElement>,
    modelId: string,
    immediate: boolean,
  ) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.pointerType === 'touch' && !immediate) {
      // Allow vertical scrolling on touch unless initiated from the dedicated drag handle.
      return;
    }

    const startX = event.clientX;
    const startY = event.clientY;
    let started = false;

    const activateDrag = (clientX: number, clientY: number) => {
      started = true;
      suppressClickRef.current = true;
      startPaletteDrag({ modelId, clientX, clientY });
    };

    if (immediate && event.pointerType === 'touch') {
      event.preventDefault();
      activateDrag(startX, startY);
      return;
    }

    const handleMove = (moveEvent: PointerEvent) => {
      if (started) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (Math.hypot(dx, dy) >= 5) {
        activateDrag(moveEvent.clientX, moveEvent.clientY);
        cleanup();
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', cleanup);
      window.removeEventListener('pointercancel', cleanup);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', cleanup);
    window.addEventListener('pointercancel', cleanup);
  };

  return (
    <aside
      aria-label="Device palette"
      className="flex w-full lg:w-64 xl:w-72 shrink-0 flex-col border-b lg:border-b-0 lg:border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A] min-h-0 max-h-48 lg:max-h-none lg:h-full overflow-hidden"
    >
      <div className="shrink-0 border-b border-slate-200 p-3 space-y-2.5 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
            Device Palette
          </h2>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {models.length}/{DEVICE_CATALOG.length}
          </span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter catalog..."
            aria-label="Filter device palette"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white dark:placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <select
          aria-label="Filter by device category"
          value={category}
          onChange={(e) => setCategory(e.target.value as DeviceCategory | 'all')}
          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200"
        >
          <option value="all">All Categories ({DEVICE_CATALOG.length})</option>
          {DEVICE_CATEGORY_LIST.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 space-y-1.5">
        {models.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No matching devices found.
          </p>
        ) : (
          models.map((model) => {
            const active = previewModelId === model.id;
            const isBeingDragged = paletteDrag?.modelId === model.id;
            const ifaceCount = getDeviceTotalInterfaces(model);
            return (
              <div
                key={model.id}
                role="button"
                tabIndex={0}
                data-palette-model-id={model.id}
                onPointerDown={(e) => beginPointerCandidate(e, model.id, false)}
                onClick={() => {
                  if (suppressClickRef.current) {
                    suppressClickRef.current = false;
                    return;
                  }
                  clearSelection();
                  setPreviewModelId(active ? null : model.id);
                }}
                onDoubleClick={() => addDeviceAtVisibleCenter(model.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    clearSelection();
                    setPreviewModelId(active ? null : model.id);
                  }
                }}
                className={cn(
                  'group flex w-full cursor-grab items-center gap-2 rounded-lg border p-2 text-left transition-colors select-none active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500',
                  isBeingDragged
                    ? 'border-sky-500/70 bg-sky-50/40 opacity-60 dark:border-sky-400/70 dark:bg-sky-950/30'
                    : active
                      ? 'border-sky-500 bg-sky-50/60 dark:border-sky-500 dark:bg-sky-950/40'
                      : 'border-slate-200 bg-slate-50/50 hover:border-sky-400 dark:border-slate-800 dark:bg-[#0B1120]/70 dark:hover:border-sky-600',
                )}
              >
                <span
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    beginPointerCandidate(e, model.id, true);
                  }}
                  title="Drag onto canvas"
                  className="flex h-8 w-4 shrink-0 touch-none items-center justify-center rounded text-slate-400 group-hover:text-sky-600 dark:text-slate-500 dark:group-hover:text-sky-400"
                >
                  <GripVertical className="h-3.5 w-3.5" />
                </span>

                <DeviceIllustration
                  model={model}
                  state={active ? 'selected' : 'default'}
                  size="sm"
                  className="shrink-0 p-1 pointer-events-none"
                />

                <div className="min-w-0 flex-1 pointer-events-none">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {model.name}
                  </p>
                  <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {model.modelName}
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                    {ifaceCount} {ifaceCount === 1 ? 'port' : 'ports'}
                  </p>
                </div>

                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    addDeviceAtVisibleCenter(model.id);
                  }}
                  title={`Add ${model.name} to canvas center`}
                  aria-label={`Add ${model.name} to canvas center`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 opacity-75 transition-all hover:border-sky-500 hover:text-sky-600 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-sky-400 dark:hover:text-sky-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="shrink-0 border-t border-slate-200 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Drag onto canvas, click + to add at center, or click to inspect.
      </div>
    </aside>
  );
}
