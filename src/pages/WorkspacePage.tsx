import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ImportProjectModal,
  ProjectEditorModal,
  ProjectHistoryModal,
} from '../components/projects';
import {
  DeviceConfigModal,
  PaletteDragGhost,
  WorkspaceBottomPanel,
  WorkspaceCanvas,
  WorkspaceDevicePalette,
  WorkspaceInspector,
  WorkspaceToolbar,
  type DropPreviewState,
} from '../components/workspace';
import { getDeviceModelById, instantiateDeviceFromModel } from '../features/devices';
import {
  clampWorldPosition,
  computeAlignmentGuides,
  getCableDescriptor,
  screenToWorld,
  snapPointToGrid,
} from '../features/workspace';
import {
  usePreferencesStore,
  useProjectsStore,
  useSelectionStore,
  useSimulationStore,
  useWorkspaceStore,
} from '../store';
import { cn } from '../utilities';

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return Boolean(
    el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable ||
      el.closest('[data-cli-input="true"]'),
  );
}

export function WorkspacePage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasElementRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteTone, setNoteTone] = useState<'slate' | 'sky' | 'amber' | 'emerald'>('sky');

  const openPanels = useWorkspaceStore((state) => state.openPanels);
  const paletteDrag = useWorkspaceStore((state) => state.paletteDrag);
  const cableDragPreview = useWorkspaceStore((state) => state.cableDragPreview);
  const viewport = useWorkspaceStore((state) => state.viewport);
  const updatePaletteDrag = useWorkspaceStore((state) => state.updatePaletteDrag);
  const cancelPaletteDrag = useWorkspaceStore((state) => state.cancelPaletteDrag);
  const updateCableDragPreview = useWorkspaceStore((state) => state.updateCableDragPreview);
  const cancelCableDragPreview = useWorkspaceStore((state) => state.cancelCableDragPreview);
  const cancelConnectionOperations = useWorkspaceStore(
    (state) => state.cancelConnectionOperations,
  );
  const setConnectionBanner = useWorkspaceStore((state) => state.setConnectionBanner);
  const setPreviewModelId = useWorkspaceStore((state) => state.setPreviewModelId);

  const activeProject = useProjectsStore((state) => state.activeProject);
  const createProject = useProjectsStore((state) => state.createProject);
  const addDeviceToActiveProject = useProjectsStore(
    (state) => state.addDeviceToActiveProject,
  );
  const copyDevicesToClipboard = useProjectsStore((state) => state.copyDevicesToClipboard);
  const pasteClipboardDevices = useProjectsStore((state) => state.pasteClipboardDevices);
  const duplicateDevicesInActiveProject = useProjectsStore(
    (state) => state.duplicateDevicesInActiveProject,
  );
  const deleteDevicesFromActiveProject = useProjectsStore(
    (state) => state.deleteDevicesFromActiveProject,
  );
  const createConnection = useProjectsStore((state) => state.createConnection);
  const deleteConnections = useProjectsStore((state) => state.deleteConnections);
  const reconnectConnectionEndpoint = useProjectsStore(
    (state) => state.reconnectConnectionEndpoint,
  );
  const undoTopologyAction = useProjectsStore((state) => state.undoTopologyAction);
  const redoTopologyAction = useProjectsStore((state) => state.redoTopologyAction);
  const saveActiveProjectNow = useProjectsStore((state) => state.saveActiveProjectNow);
  const addAnnotationToActiveProject = useProjectsStore(
    (state) => state.addAnnotationToActiveProject,
  );

  const snapToGrid = usePreferencesStore((state) => state.preferences.snapToGrid);
  const gridSizePx = usePreferencesStore((state) => state.preferences.gridSizePx);

  const selectDevice = useSelectionStore((state) => state.selectDevice);
  const selectDevices = useSelectionStore((state) => state.selectDevices);
  const selectConnection = useSelectionStore((state) => state.selectConnection);
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const simMode = useSimulationStore((state) => state.mode);
  const simStatus = useSimulationStore((state) => state.status);
  const playbackSpeed = useSimulationStore((state) => state.playbackSpeed);
  const syncActiveProject = useSimulationStore((state) => state.syncActiveProject);

  useEffect(() => {
    syncActiveProject(activeProject?.metadata.id ?? null);
  }, [activeProject?.metadata.id, syncActiveProject]);

  useEffect(() => {
    if (simMode !== 'simulation' || simStatus !== 'running') return;
    const intervalMs = Math.max(120, Math.round(650 / playbackSpeed));
    const timer = window.setInterval(() => {
      useSimulationStore.getState().stepForward(true);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [simMode, simStatus, playbackSpeed]);

  const computeDropPreview = useCallback(
    (clientX: number, clientY: number): DropPreviewState => {
      const el = canvasElementRef.current;
      if (!el) {
        return { isOverCanvas: false, worldPoint: null, guides: [] };
      }

      const rect = el.getBoundingClientRect();
      const inside =
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom;

      if (!inside) {
        return { isOverCanvas: false, worldPoint: null, guides: [] };
      }

      const currentViewport = useWorkspaceStore.getState().viewport;
      const prefs = usePreferencesStore.getState().preferences;
      const rawWorld = screenToWorld(
        { x: clientX - rect.left, y: clientY - rect.top },
        { width: rect.width, height: rect.height },
        currentViewport,
      );

      const snapped = prefs.snapToGrid
        ? snapPointToGrid(rawWorld, prefs.gridSizePx)
        : rawWorld;
      const clamped = clampWorldPosition(snapped);

      const existingDevices = useProjectsStore.getState().activeProject?.devices ?? [];
      const { guides, snapOffset } = computeAlignmentGuides(
        [{ id: '__ghost__', position: clamped }],
        existingDevices,
        prefs.snapToGrid ? 2 : 6,
      );

      const finalWorld = prefs.snapToGrid
        ? clamped
        : clampWorldPosition({
            x: clamped.x + snapOffset.x,
            y: clamped.y + snapOffset.y,
          });

      return {
        isOverCanvas: true,
        worldPoint: finalWorld,
        guides,
      };
    },
    [],
  );

  const dropPreview: DropPreviewState = useMemo(() => {
    if (!paletteDrag) {
      return { isOverCanvas: false, worldPoint: null, guides: [] };
    }
    return computeDropPreview(paletteDrag.clientX, paletteDrag.clientY);
    // viewport, snapToGrid, gridSizePx, activeProject ensure live recalculation
  }, [paletteDrag, viewport, snapToGrid, gridSizePx, activeProject, computeDropPreview]);

  // Global pointer & Escape tracking while dragging a device from palette
  useEffect(() => {
    if (!paletteDrag) return;

    document.body.classList.add('select-none');

    const handlePointerMove = (event: PointerEvent) => {
      updatePaletteDrag(event.clientX, event.clientY);
    };

    const handlePointerUp = (event: PointerEvent) => {
      const currentDrag = useWorkspaceStore.getState().paletteDrag;
      if (currentDrag) {
        const drop = computeDropPreview(event.clientX, event.clientY);
        if (drop.isOverCanvas && drop.worldPoint) {
          const model = getDeviceModelById(currentDrag.modelId);
          if (model) {
            const existingDevices =
              useProjectsStore.getState().activeProject?.devices ?? [];
            const created = instantiateDeviceFromModel(
              model,
              drop.worldPoint,
              existingDevices,
            );
            addDeviceToActiveProject(created);
            setPreviewModelId(null);
            selectDevice(created.id);
          }
        }
      }
      cancelPaletteDrag();
    };

    const handlePointerCancel = () => {
      cancelPaletteDrag();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelPaletteDrag();
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.classList.remove('select-none');
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    paletteDrag,
    updatePaletteDrag,
    cancelPaletteDrag,
    computeDropPreview,
    addDeviceToActiveProject,
    setPreviewModelId,
    selectDevice,
  ]);

  // Global pointer & Escape tracking while drag-connecting a cable between ports
  useEffect(() => {
    if (!cableDragPreview) return;

    document.body.classList.add('select-none');

    const handlePointerMove = (event: PointerEvent) => {
      updateCableDragPreview(event.clientX, event.clientY);
    };

    const handlePointerUp = (event: PointerEvent) => {
      const {
        cableDragPreview: dragState,
        activeCableType,
        reconnectingEndpoint,
      } = useWorkspaceStore.getState();

      if (dragState) {
        const hitEl = document
          .elementFromPoint(event.clientX, event.clientY)
          ?.closest<HTMLElement>('[data-port-interface-id]');

        const targetDeviceId = hitEl?.dataset.portDeviceId;
        const targetInterfaceId = hitEl?.dataset.portInterfaceId;

        if (targetDeviceId && targetInterfaceId) {
          if (reconnectingEndpoint) {
            const reconnected = reconnectConnectionEndpoint({
              connectionId: reconnectingEndpoint.connectionId,
              end: reconnectingEndpoint.end,
              newDeviceId: targetDeviceId,
              newInterfaceId: targetInterfaceId,
            });
            if (reconnected.ok) {
              cancelConnectionOperations();
              selectConnection(reconnected.connection.id);
              setConnectionBanner({
                kind: 'success',
                message: 'Reconnected cable endpoint.',
              });
            } else {
              setConnectionBanner({ kind: 'error', message: reconnected.reason });
            }
          } else if (
            targetDeviceId !== dragState.source.deviceId ||
            targetInterfaceId !== dragState.source.interfaceId
          ) {
            const created = createConnection({
              sourceDeviceId: dragState.source.deviceId,
              sourceInterfaceId: dragState.source.interfaceId,
              targetDeviceId,
              targetInterfaceId,
              cableType: activeCableType,
            });
            if (created.ok) {
              const allDevices =
                useProjectsStore.getState().activeProject?.devices ?? [];
              const srcDev = allDevices.find(
                (d) => d.id === dragState.source.deviceId,
              );
              const dstDev = allDevices.find((d) => d.id === targetDeviceId);
              const srcIf = srcDev?.interfaces.find(
                (i) => i.id === dragState.source.interfaceId,
              );
              const dstIf = dstDev?.interfaces.find((i) => i.id === targetInterfaceId);
              selectConnection(created.connection.id);
              setConnectionBanner({
                kind: 'success',
                message: `Connected ${srcDev?.name ?? 'source'} (${srcIf?.name ?? 'port'}) to ${dstDev?.name ?? 'target'} (${dstIf?.name ?? 'port'}) with ${getCableDescriptor(activeCableType).label}.`,
              });
            } else {
              setConnectionBanner({ kind: 'error', message: created.reason });
            }
          }
        }
      }

      cancelCableDragPreview();
    };

    const handlePointerCancel = () => {
      cancelCableDragPreview();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelCableDragPreview();
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.classList.remove('select-none');
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    cableDragPreview,
    updateCableDragPreview,
    cancelCableDragPreview,
    cancelConnectionOperations,
    createConnection,
    reconnectConnectionEndpoint,
    selectConnection,
    setConnectionBanner,
  ]);

  // Global keyboard shortcuts (strictly guarded against inputs/CLI)
  useEffect(() => {
    const reconcileSelectionAfterHistory = () => {
      const active = useProjectsStore.getState().activeProject;
      const remainingIds = new Set((active?.devices ?? []).map((d) => d.id));
      const currentSel = useSelectionStore.getState().selectedDeviceIds;
      const validSel = currentSel.filter((id) => remainingIds.has(id));
      if (validSel.length !== currentSel.length) {
        selectDevices(validSel);
      }

      const selectedConn = useSelectionStore.getState().selectedConnectionId;
      if (
        selectedConn &&
        !(active?.connections ?? []).some((conn) => conn.id === selectedConn)
      ) {
        selectConnection(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (showNewProjectModal || showImportModal || showHistoryModal || showNoteModal) return;

      const modKey = event.ctrlKey || event.metaKey;
      if (modKey && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (useProjectsStore.getState().activeProject) {
          void saveActiveProjectNow('manual');
        }
        return;
      }

      const modalDeviceId = useWorkspaceStore.getState().deviceConfigModalId;
      if (event.key === 'Escape' && modalDeviceId) {
        event.preventDefault();
        useWorkspaceStore.getState().closeDeviceConfigModal();
        return;
      }
      if (modalDeviceId) return;

      if (isTypingTarget(event.target)) return;

      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (event.key === 'Escape') {
        const ws = useWorkspaceStore.getState();
        if (ws.paletteDrag) {
          cancelPaletteDrag();
          return;
        }
        if (
          ws.cableDragPreview ||
          ws.pendingConnectionSource ||
          ws.reconnectingEndpoint
        ) {
          cancelConnectionOperations();
          setConnectionBanner(null);
          return;
        }
        if (ws.connectionBanner) {
          setConnectionBanner(null);
          return;
        }
        clearSelection();
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        const { selectedConnectionId, selectedDeviceIds: selected } =
          useSelectionStore.getState();

        if (selectedConnectionId) {
          event.preventDefault();
          const removed = deleteConnections([selectedConnectionId]);
          if (removed.length > 0) {
            clearSelection();
          }
          return;
        }

        if (selected.length === 0) return;
        event.preventDefault();
        const removed = deleteDevicesFromActiveProject(selected);
        if (removed.length > 0) {
          const removedSet = new Set(removed);
          selectDevices(selected.filter((id) => !removedSet.has(id)));
        }
        return;
      }

      if (mod && key === 'c') {
        const selected = useSelectionStore.getState().selectedDeviceIds;
        if (selected.length === 0) return;
        event.preventDefault();
        copyDevicesToClipboard(selected);
        return;
      }

      if (mod && key === 'v') {
        if (useProjectsStore.getState().clipboardDevices.length === 0) return;
        event.preventDefault();
        const pasted = pasteClipboardDevices();
        if (pasted.length > 0) {
          selectDevices(pasted.map((d) => d.id));
        }
        return;
      }

      if (mod && key === 'd') {
        const selected = useSelectionStore.getState().selectedDeviceIds;
        if (selected.length === 0) return;
        event.preventDefault();
        const duplicated = duplicateDevicesInActiveProject(selected);
        if (duplicated.length > 0) {
          selectDevices(duplicated.map((d) => d.id));
        }
        return;
      }

      if (mod && key === 'z' && !event.shiftKey) {
        if (useProjectsStore.getState().undoStack.length === 0) return;
        event.preventDefault();
        if (undoTopologyAction()) {
          reconcileSelectionAfterHistory();
        }
        return;
      }

      if ((mod && key === 'y') || (mod && key === 'z' && event.shiftKey)) {
        if (useProjectsStore.getState().redoStack.length === 0) return;
        event.preventDefault();
        if (redoTopologyAction()) {
          reconcileSelectionAfterHistory();
        }
        return;
      }

      if (mod && key === 'a') {
        const devices = useProjectsStore.getState().activeProject?.devices ?? [];
        if (devices.length === 0) return;
        event.preventDefault();
        selectDevices(devices.map((d) => d.id));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    showNewProjectModal,
    showImportModal,
    showHistoryModal,
    showNoteModal,
    saveActiveProjectNow,
    cancelPaletteDrag,
    cancelConnectionOperations,
    setConnectionBanner,
    clearSelection,
    deleteConnections,
    deleteDevicesFromActiveProject,
    copyDevicesToClipboard,
    pasteClipboardDevices,
    duplicateDevicesInActiveProject,
    undoTopologyAction,
    redoTopologyAction,
    selectDevices,
    selectConnection,
  ]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      if (rootRef.current && typeof rootRef.current.requestFullscreen === 'function') {
        await rootRef.current.requestFullscreen();
        return;
      }
    } catch {
      // Fallback to CSS fixed fullscreen if native Fullscreen API is restricted in embedded viewports.
    }
    setIsFullscreen((prev) => !prev);
  };

  const handleCreateAnnotation = (event: FormEvent) => {
    event.preventDefault();
    if (!noteText.trim()) return;
    const ws = useWorkspaceStore.getState();
    const worldCenter = screenToWorld(
      { x: ws.canvasSize.width / 2, y: ws.canvasSize.height / 2 },
      ws.canvasSize,
      ws.viewport,
    );
    addAnnotationToActiveProject({
      text: noteText.trim(),
      x: worldCenter.x - 80,
      y: worldCenter.y - 40,
      tone: noteTone,
    });
    setNoteText('');
    setShowNoteModal(false);
  };

  return (
    <div
      ref={rootRef}
      className={cn(
        'flex flex-1 flex-col min-h-0 overflow-hidden overscroll-none bg-slate-50 dark:bg-[#0B1120]',
        isFullscreen &&
          !document.fullscreenElement &&
          'fixed inset-0 z-50 h-screen h-dvh w-screen overflow-hidden',
      )}
    >
      <WorkspaceToolbar
        onNewProject={() => setShowNewProjectModal(true)}
        onImportProject={() => setShowImportModal(true)}
        onOpenHistory={() => setShowHistoryModal(true)}
        onAddAnnotation={() => setShowNoteModal(true)}
      />

      <div className="flex flex-1 flex-col lg:flex-row min-h-0 overflow-hidden">
        {openPanels.palette && <WorkspaceDevicePalette />}

        <div className="flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden">
          <WorkspaceCanvas
            canvasElementRef={canvasElementRef}
            dropPreview={dropPreview}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
            onNewProject={() => setShowNewProjectModal(true)}
          />

          {openPanels.bottom && <WorkspaceBottomPanel />}
        </div>

        {openPanels.inspector && <WorkspaceInspector />}
      </div>

      <PaletteDragGhost
        isOverCanvas={dropPreview.isOverCanvas}
        dropWorldPoint={dropPreview.worldPoint}
      />

      <DeviceConfigModal />

      {showNewProjectModal && (
        <ProjectEditorModal
          mode="create"
          onClose={() => setShowNewProjectModal(false)}
          onSubmit={(values) => {
            createProject(values);
            clearSelection();
            setShowNewProjectModal(false);
          }}
        />
      )}

      {showImportModal && (
        <ImportProjectModal
          onClose={() => setShowImportModal(false)}
          onImported={() => {
            clearSelection();
            setShowImportModal(false);
          }}
        />
      )}

      {showHistoryModal && activeProject && (
        <ProjectHistoryModal
          project={activeProject}
          onClose={() => setShowHistoryModal(false)}
          onRestored={() => {
            clearSelection();
          }}
        />
      )}

      {showNoteModal && activeProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-annotation-title"
        >
          <form
            onSubmit={handleCreateAnnotation}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#111827] space-y-4"
          >
            <div>
              <h2
                id="add-annotation-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Add Topology Note
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Annotations are persisted with your topology in IndexedDB and JSON exports.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="canvas-note-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Annotation Text
              </label>
              <textarea
                id="canvas-note-input"
                autoFocus
                required
                rows={3}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="e.g. VLAN 10 Engineering · 10.10.0.0/24"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Tone
              </span>
              <div className="grid grid-cols-4 gap-2">
                {(['slate', 'sky', 'emerald', 'amber'] as const).map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => setNoteTone(tone)}
                    className={cn(
                      'rounded-lg border px-2.5 py-1.5 text-xs font-medium capitalize transition-colors',
                      noteTone === tone
                        ? 'border-sky-500 bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800',
                    )}
                  >
                    {tone}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowNoteModal(false)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                Place Note
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
