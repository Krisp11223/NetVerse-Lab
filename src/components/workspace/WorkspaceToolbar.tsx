import {
  AlertCircle,
  Cable,
  CheckCircle2,
  Download,
  FilePlus2,
  FolderOpen,
  History,
  LayoutTemplate,
  Loader2,
  Maximize2,
  MousePointer2,
  Move,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Save,
  SkipForward,
  Square,
  StickyNote,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CABLE_TYPE_CATALOG } from '../../features/workspace';
import {
  useProjectsStore,
  useSelectionStore,
  useSimulationStore,
  useWorkspaceStore,
} from '../../store';
import type { CableType, SimulationMode, SimulationPlaybackSpeed } from '../../types';
import { cn } from '../../utilities';
import { downloadProjectJson } from '../projects';

export interface WorkspaceToolbarProps {
  onNewProject: () => void;
  onImportProject: () => void;
  onOpenHistory: () => void;
  onAddAnnotation: () => void;
}

export function WorkspaceToolbar({
  onNewProject,
  onImportProject,
  onOpenHistory,
  onAddAnnotation,
}: WorkspaceToolbarProps) {
  const activeProject = useProjectsStore((state) => state.activeProject);
  const saveStatus = useProjectsStore((state) => state.saveStatus);
  const lastSavedAt = useProjectsStore((state) => state.lastSavedAt);
  const persistenceError = useProjectsStore((state) => state.persistenceError);
  const saveActiveProjectNow = useProjectsStore((state) => state.saveActiveProjectNow);
  const clearPersistenceError = useProjectsStore((state) => state.clearPersistenceError);
  const undoStack = useProjectsStore((state) => state.undoStack);
  const redoStack = useProjectsStore((state) => state.redoStack);
  const undoTopologyAction = useProjectsStore((state) => state.undoTopologyAction);
  const redoTopologyAction = useProjectsStore((state) => state.redoTopologyAction);
  const deleteDevicesFromActiveProject = useProjectsStore(
    (state) => state.deleteDevicesFromActiveProject,
  );
  const deleteConnections = useProjectsStore((state) => state.deleteConnections);
  const autoConnectDevices = useProjectsStore((state) => state.autoConnectDevices);

  const selectedDeviceIds = useSelectionStore((state) => state.selectedDeviceIds);
  const selectedConnectionId = useSelectionStore((state) => state.selectedConnectionId);
  const selectDevices = useSelectionStore((state) => state.selectDevices);
  const selectConnection = useSelectionStore((state) => state.selectConnection);
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const activeTool = useWorkspaceStore((state) => state.activeTool);
  const setActiveTool = useWorkspaceStore((state) => state.setActiveTool);
  const activeCableType = useWorkspaceStore((state) => state.activeCableType);
  const setActiveCableType = useWorkspaceStore((state) => state.setActiveCableType);
  const setConnectionBanner = useWorkspaceStore((state) => state.setConnectionBanner);
  const viewport = useWorkspaceStore((state) => state.viewport);
  const zoomBy = useWorkspaceStore((state) => state.zoomBy);
  const fitViewport = useWorkspaceStore((state) => state.fitViewport);
  const openPanels = useWorkspaceStore((state) => state.openPanels);
  const togglePanel = useWorkspaceStore((state) => state.togglePanel);
  const setActiveBottomTab = useWorkspaceStore((state) => state.setActiveBottomTab);

  const simMode = useSimulationStore((state) => state.mode);
  const simStatus = useSimulationStore((state) => state.status);
  const playbackSpeed = useSimulationStore((state) => state.playbackSpeed);
  const simHops = useSimulationStore((state) => state.hops);
  const currentHopIndex = useSimulationStore((state) => state.currentHopIndex);
  const setSimMode = useSimulationStore((state) => state.setMode);
  const setPlaybackSpeed = useSimulationStore((state) => state.setPlaybackSpeed);
  const runTrafficDraft = useSimulationStore((state) => state.runTrafficDraft);
  const pauseSimulation = useSimulationStore((state) => state.pauseSimulation);
  const resumeSimulation = useSimulationStore((state) => state.resumeSimulation);
  const stepForward = useSimulationStore((state) => state.stepForward);
  const stopSimulation = useSimulationStore((state) => state.stopSimulation);
  const resetSimulationState = useSimulationStore((state) => state.resetSimulationState);

  const handleSave = () => {
    if (!activeProject) return;
    void saveActiveProjectNow('manual');
  };

  const handleExport = () => {
    if (!activeProject) return;
    downloadProjectJson({
      ...activeProject,
      viewport: { ...viewport },
    });
  };

  const removableSelectedCount = activeProject
    ? activeProject.devices.filter(
        (d) => selectedDeviceIds.includes(d.id) && !d.locked,
      ).length
    : 0;

  const canDeleteSelected = removableSelectedCount > 0 || Boolean(selectedConnectionId);

  const handleDeleteSelected = () => {
    if (selectedConnectionId) {
      const removed = deleteConnections([selectedConnectionId]);
      if (removed.length > 0) {
        clearSelection();
      }
      return;
    }

    if (removableSelectedCount === 0) return;
    const removed = deleteDevicesFromActiveProject(selectedDeviceIds);
    if (removed.length > 0) {
      const removedSet = new Set(removed);
      selectDevices(selectedDeviceIds.filter((id) => !removedSet.has(id)));
    }
  };

  const canAutoConnect = selectedDeviceIds.length === 2;

  const handleAutoConnect = () => {
    if (selectedDeviceIds.length !== 2) return;
    const outcome = autoConnectDevices(
      selectedDeviceIds[0],
      selectedDeviceIds[1],
      activeCableType,
    );
    if (outcome.ok) {
      selectConnection(outcome.connection.id);
      setConnectionBanner({
        kind: 'success',
        message: `Connected ${outcome.sourceDeviceName} (${outcome.sourceInterfaceName}) ↔ ${outcome.targetDeviceName} (${outcome.targetInterfaceName}) via ${outcome.cableLabel}.`,
      });
    } else {
      setConnectionBanner({
        kind: 'error',
        message: outcome.reason,
      });
    }
  };

  const canUndo = undoStack.length > 0;
  const canRedo = redoStack.length > 0;
  const hasDevices = Boolean(activeProject && activeProject.devices.length > 0);
  const canStep = simHops.length > 0 && currentHopIndex < simHops.length - 1;
  const canResetSim = simHops.length > 0 || simStatus !== 'idle';

  const handleRunOrResume = () => {
    if (!hasDevices) return;
    if (simStatus === 'paused') {
      resumeSimulation();
      return;
    }
    const result = runTrafficDraft();
    if (!openPanels.bottom) {
      togglePanel('bottom');
    }
    if (result) {
      setActiveBottomTab('packet-simulation');
    } else {
      setActiveBottomTab('traffic-generator');
    }
  };

  const formattedSavedTime = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="shrink-0 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]">
      <div
        role="toolbar"
        aria-label="Workspace toolbar"
        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
      >
        {/* File, Persistence, History & Editing Controls */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onNewProject}
            title="Create a new project"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span>New</span>
          </button>

          <Link
            to="/projects"
            title="Open a project from My Projects"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>Open</span>
          </Link>

          <Link
            to="/templates"
            title="Browse starter network templates"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <LayoutTemplate className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span className="hidden xl:inline">Templates</span>
          </Link>

          <button
            type="button"
            onClick={handleSave}
            disabled={!activeProject || saveStatus === 'saving'}
            title={
              activeProject
                ? 'Save topology and record snapshot (Ctrl+S)'
                : 'Create or open a project first to enable Save'
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={onImportProject}
            title="Import validated JSON topology"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span className="hidden lg:inline">Import</span>
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={!activeProject}
            title={activeProject ? 'Export topology as JSON' : 'Open a project to export JSON'}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span className="hidden lg:inline">Export</span>
          </button>

          <button
            type="button"
            onClick={onOpenHistory}
            disabled={!activeProject}
            title={
              activeProject
                ? 'Version history & recovery snapshots'
                : 'Open a project to view version history'
            }
            aria-label="Version history and recovery"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <History className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span className="hidden xl:inline">History</span>
          </button>

          <button
            type="button"
            onClick={onAddAnnotation}
            disabled={!activeProject}
            title={
              activeProject
                ? 'Add topology canvas annotation'
                : 'Open a project to add canvas notes'
            }
            aria-label="Add canvas annotation"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <StickyNote className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span className="hidden xl:inline">Note</span>
          </button>

          {/* Save Status Indicator */}
          {activeProject && (
            <span
              role="status"
              aria-live="polite"
              className={cn(
                'ml-1 inline-flex items-center gap-1 font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0',
                saveStatus === 'error'
                  ? 'text-red-600 dark:text-red-400'
                  : saveStatus === 'unsaved'
                    ? 'text-amber-600 dark:text-amber-400'
                    : saveStatus === 'saving'
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-emerald-600 dark:text-emerald-400',
              )}
            >
              {saveStatus === 'saving' && (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Saving...</span>
                </>
              )}
              {saveStatus === 'unsaved' && <span>Unsaved</span>}
              {saveStatus === 'saved' && (
                <>
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{formattedSavedTime ? `Saved ${formattedSavedTime}` : 'Saved'}</span>
                </>
              )}
              {saveStatus === 'error' && (
                <>
                  <AlertCircle className="h-3 w-3" />
                  <span>Save Error</span>
                </>
              )}
            </span>
          )}

          <span aria-hidden="true" className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-800" />

          <button
            type="button"
            disabled={!canUndo}
            onClick={() => undoTopologyAction()}
            title={canUndo ? 'Undo (Ctrl+Z)' : 'Nothing to undo'}
            aria-label="Undo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={() => redoTopologyAction()}
            title={canRedo ? 'Redo (Ctrl+Y)' : 'Nothing to redo'}
            aria-label="Redo"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          <span aria-hidden="true" className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-800" />

          {/* Editing & Connection Tools */}
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            aria-pressed={activeTool === 'select'}
            title="Select & marquee tool"
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
              activeTool === 'select'
                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Select</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool('move')}
            aria-pressed={activeTool === 'move'}
            title="Move devices tool"
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
              activeTool === 'move'
                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            <Move className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Move</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool(activeTool === 'connect' ? 'select' : 'connect')}
            aria-pressed={activeTool === 'connect'}
            title="Connect cables between device ports"
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors',
              activeTool === 'connect'
                ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            <Cable className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Connect</span>
          </button>

          <div className="flex items-center">
            <label htmlFor="workspace-cable-type" className="sr-only">
              Cable type
            </label>
            <select
              id="workspace-cable-type"
              aria-label="Cable type"
              value={activeCableType}
              onChange={(e) => setActiveCableType(e.target.value as CableType)}
              title="Select physical or logical cable medium"
              className="h-8 max-w-[165px] rounded-md border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200"
            >
              {CABLE_TYPE_CATALOG.map((cable) => (
                <option key={cable.id} value={cable.id} className="dark:bg-slate-900">
                  {cable.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={!canAutoConnect}
            onClick={handleAutoConnect}
            title={
              canAutoConnect
                ? 'Automatically connect the 2 selected devices using compatible free ports'
                : 'Select 2 devices (Shift+Click or marquee) to auto-connect'
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Wand2 className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
            <span className="hidden md:inline">Auto-Connect</span>
          </button>

          <button
            type="button"
            disabled={!canDeleteSelected}
            onClick={handleDeleteSelected}
            title={
              canDeleteSelected
                ? 'Delete selected element (Delete)'
                : selectedDeviceIds.length > 0
                  ? 'Selected devices are locked'
                  : 'Select a device or cable to delete'
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-slate-500 disabled:opacity-40 dark:text-red-400 dark:hover:bg-red-950/30 dark:disabled:text-slate-400 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>

          <span aria-hidden="true" className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-800" />

          {/* Zoom & Fit */}
          <button
            type="button"
            onClick={() => zoomBy(-0.15)}
            title="Zoom out"
            aria-label="Zoom out"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-12 text-center font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
            {Math.round(viewport.zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomBy(0.15)}
            title="Zoom in"
            aria-label="Zoom in"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fitViewport(activeProject?.devices)}
            title="Fit topology to screen"
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Fit</span>
          </button>
        </div>

        {/* Simulation Controls & Pane Toggles */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-[#0B1120]">
            <label htmlFor="workspace-sim-mode" className="sr-only">
              Simulation mode
            </label>
            <select
              id="workspace-sim-mode"
              value={simMode}
              onChange={(e) => setSimMode(e.target.value as SimulationMode)}
              title="Select simulation mode"
              className="h-7 rounded bg-transparent px-2 text-xs font-medium text-slate-700 focus:outline-none dark:text-slate-200"
            >
              <option value="realtime" className="dark:bg-slate-900">
                Realtime Mode
              </option>
              <option value="simulation" className="dark:bg-slate-900">
                Simulation Mode
              </option>
            </select>

            <span aria-hidden="true" className="h-4 w-px bg-slate-200 dark:bg-slate-800" />

            <button
              type="button"
              disabled={!hasDevices}
              onClick={handleRunOrResume}
              title={
                !hasDevices
                  ? 'Place devices on the canvas to run simulations'
                  : simStatus === 'paused'
                    ? 'Resume step-by-step simulation'
                    : 'Run configured traffic simulation'
              }
              aria-label={simStatus === 'paused' ? 'Resume simulation' : 'Run simulation'}
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-medium text-sky-700 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-sky-300 dark:hover:bg-sky-950/60"
            >
              <Play className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {simStatus === 'paused' ? 'Resume' : 'Run'}
              </span>
            </button>
            <button
              type="button"
              disabled={simStatus !== 'running'}
              onClick={pauseSimulation}
              title="Pause simulation playback"
              aria-label="Pause simulation"
              className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canStep}
              onClick={() => stepForward(false)}
              title="Step forward one hop"
              aria-label="Step forward simulation"
              className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={simStatus !== 'running' && simStatus !== 'paused'}
              onClick={stopSimulation}
              title="Stop playback and jump to final hop"
              aria-label="Stop simulation"
              className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!canResetSim}
              onClick={resetSimulationState}
              title="Clear simulation traces, MAC/ARP/NAT tables, and counters"
              aria-label="Reset simulation"
              className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <label htmlFor="workspace-sim-speed" className="sr-only">
              Simulation speed
            </label>
            <select
              id="workspace-sim-speed"
              aria-label="Simulation speed"
              value={playbackSpeed}
              onChange={(e) =>
                setPlaybackSpeed(Number(e.target.value) as SimulationPlaybackSpeed)
              }
              title="Simulation playback speed"
              className="h-7 rounded bg-transparent px-1.5 font-mono text-[11px] font-medium tabular-nums text-slate-700 focus:outline-none dark:text-slate-200"
            >
              <option value={0.5} className="dark:bg-slate-900">
                0.5x
              </option>
              <option value={1} className="dark:bg-slate-900">
                1x
              </option>
              <option value={2} className="dark:bg-slate-900">
                2x
              </option>
              <option value={4} className="dark:bg-slate-900">
                4x
              </option>
            </select>

            <span
              className={cn(
                'hidden sm:inline px-1.5 font-mono text-[10px] tabular-nums whitespace-nowrap',
                simStatus === 'failed'
                  ? 'text-red-600 dark:text-red-400'
                  : simStatus === 'completed'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : simStatus === 'running'
                      ? 'text-sky-600 dark:text-sky-400'
                      : simStatus === 'paused'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400',
              )}
            >
              {simHops.length > 0
                ? `${Math.max(1, currentHopIndex + 1)}/${simHops.length} · ${simStatus}`
                : simStatus}
            </span>
          </div>

          {/* Pane Visibility Toggles */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => togglePanel('palette')}
              aria-pressed={openPanels.palette}
              title="Toggle left device palette"
              aria-label="Toggle left device palette"
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors',
                openPanels.palette
                  ? 'border-sky-500/50 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800',
              )}
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => togglePanel('bottom')}
              aria-pressed={openPanels.bottom}
              title="Toggle bottom console panel"
              aria-label="Toggle bottom console panel"
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors',
                openPanels.bottom
                  ? 'border-sky-500/50 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800',
              )}
            >
              <PanelBottom className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => togglePanel('inspector')}
              aria-pressed={openPanels.inspector}
              title="Toggle right inspector panel"
              aria-label="Toggle right inspector panel"
              className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors',
                openPanels.inspector
                  ? 'border-sky-500/50 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800',
              )}
            >
              <PanelRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {persistenceError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 border-t border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
            <span>{persistenceError}</span>
          </span>
          <button
            type="button"
            onClick={clearPersistenceError}
            className="text-[11px] font-semibold hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
