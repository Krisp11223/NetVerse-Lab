import { create } from 'zustand';
import {
  computeTopologyBounds,
  screenToWorld,
  type CanvasPoint,
} from '../features/workspace';
import type {
  BottomPanelTabId,
  CableType,
  ConnectionEndpoint,
  Device,
  DeviceConfigTabId,
  InspectorTabId,
  WorkspacePanelId,
  WorkspaceTool,
  WorkspaceViewport,
} from '../types';

export interface PaletteDragState {
  modelId: string;
  clientX: number;
  clientY: number;
}

export interface CableDragPreviewState {
  source: ConnectionEndpoint;
  clientX: number;
  clientY: number;
}

export interface ReconnectingEndpointState {
  connectionId: string;
  end: 'source' | 'target';
  anchor: ConnectionEndpoint;
}

export interface ConnectionBannerState {
  kind: 'error' | 'info' | 'success';
  message: string;
}

export interface WorkspaceState {
  activeTool: WorkspaceTool;
  activeCableType: CableType;
  viewport: WorkspaceViewport;
  canvasSize: { width: number; height: number };
  openPanels: Record<WorkspacePanelId, boolean>;
  activeInspectorTab: InspectorTabId;
  activeBottomTab: BottomPanelTabId;
  bottomPanelHeight: number;
  showMinimap: boolean;
  previewModelId: string | null;
  deviceConfigModalId: string | null;
  deviceConfigModalTab: DeviceConfigTabId;
  sidebarCollapsed: boolean;
  paletteDrag: PaletteDragState | null;
  pendingConnectionSource: ConnectionEndpoint | null;
  cableDragPreview: CableDragPreviewState | null;
  reconnectingEndpoint: ReconnectingEndpointState | null;
  connectionBanner: ConnectionBannerState | null;
  setActiveTool: (tool: WorkspaceTool) => void;
  setActiveCableType: (cableType: CableType) => void;
  setViewport: (viewport: Partial<WorkspaceViewport>) => void;
  setCanvasSize: (size: { width: number; height: number }) => void;
  zoomBy: (delta: number) => void;
  zoomAtScreenPoint: (delta: number, screenPoint: CanvasPoint) => void;
  zoomTo: (zoom: number) => void;
  panBy: (dx: number, dy: number) => void;
  centerViewport: (devices?: Device[]) => void;
  fitViewport: (devices?: Device[]) => void;
  setPanelOpen: (panel: WorkspacePanelId, isOpen: boolean) => void;
  togglePanel: (panel: WorkspacePanelId) => void;
  setActiveInspectorTab: (tab: InspectorTabId) => void;
  setActiveBottomTab: (tab: BottomPanelTabId) => void;
  setBottomPanelHeight: (height: number) => void;
  toggleMinimap: () => void;
  setPreviewModelId: (modelId: string | null) => void;
  openDeviceConfigModal: (deviceId: string, tab?: DeviceConfigTabId) => void;
  setDeviceConfigModalTab: (tab: DeviceConfigTabId) => void;
  closeDeviceConfigModal: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  startPaletteDrag: (drag: PaletteDragState) => void;
  updatePaletteDrag: (clientX: number, clientY: number) => void;
  cancelPaletteDrag: () => void;
  setPendingConnectionSource: (endpoint: ConnectionEndpoint | null) => void;
  startCableDragPreview: (drag: CableDragPreviewState) => void;
  updateCableDragPreview: (clientX: number, clientY: number) => void;
  cancelCableDragPreview: () => void;
  setReconnectingEndpoint: (state: ReconnectingEndpointState | null) => void;
  setConnectionBanner: (banner: ConnectionBannerState | null) => void;
  cancelConnectionOperations: () => void;
  resetWorkspace: () => void;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 2.5;
export const MIN_BOTTOM_HEIGHT = 140;
export const MAX_BOTTOM_HEIGHT = 440;

export const DEFAULT_VIEWPORT: WorkspaceViewport = {
  zoom: 1,
  panX: 0,
  panY: 0,
};

export const DEFAULT_OPEN_PANELS: Record<WorkspacePanelId, boolean> = {
  palette: true,
  inspector: true,
  bottom: true,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const useWorkspaceStore = create<WorkspaceState>()((set) => ({
  activeTool: 'select',
  activeCableType: 'ethernet-straight',
  viewport: DEFAULT_VIEWPORT,
  canvasSize: { width: 900, height: 560 },
  openPanels: DEFAULT_OPEN_PANELS,
  activeInspectorTab: 'overview',
  activeBottomTab: 'cli-console',
  bottomPanelHeight: 200,
  showMinimap: true,
  previewModelId: null,
  deviceConfigModalId: null,
  deviceConfigModalTab: 'physical',
  sidebarCollapsed: false,
  paletteDrag: null,
  pendingConnectionSource: null,
  cableDragPreview: null,
  reconnectingEndpoint: null,
  connectionBanner: null,

  setActiveTool: (activeTool) =>
    set((state) => ({
      activeTool,
      pendingConnectionSource:
        activeTool === 'connect' ? state.pendingConnectionSource : null,
      cableDragPreview: null,
      reconnectingEndpoint:
        activeTool === 'connect' ? state.reconnectingEndpoint : null,
    })),
  setActiveCableType: (activeCableType) => set({ activeCableType }),
  setViewport: (viewportPatch) =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        ...viewportPatch,
        zoom:
          viewportPatch.zoom !== undefined
            ? clamp(viewportPatch.zoom, MIN_ZOOM, MAX_ZOOM)
            : state.viewport.zoom,
      },
    })),
  setCanvasSize: (canvasSize) => set({ canvasSize }),
  zoomBy: (delta) =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        zoom: clamp(Number((state.viewport.zoom + delta).toFixed(2)), MIN_ZOOM, MAX_ZOOM),
      },
    })),
  zoomAtScreenPoint: (delta, screenPoint) =>
    set((state) => {
      const nextZoom = clamp(
        Number((state.viewport.zoom + delta).toFixed(2)),
        MIN_ZOOM,
        MAX_ZOOM,
      );
      if (nextZoom === state.viewport.zoom) return state;

      const worldAtCursor = screenToWorld(screenPoint, state.canvasSize, state.viewport);
      const nextPanX = Math.round(
        screenPoint.x - state.canvasSize.width / 2 - worldAtCursor.x * nextZoom,
      );
      const nextPanY = Math.round(
        screenPoint.y - state.canvasSize.height / 2 - worldAtCursor.y * nextZoom,
      );

      return {
        viewport: {
          zoom: nextZoom,
          panX: nextPanX,
          panY: nextPanY,
        },
      };
    }),
  zoomTo: (zoom) =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        zoom: clamp(Number(zoom.toFixed(2)), MIN_ZOOM, MAX_ZOOM),
      },
    })),
  panBy: (dx, dy) =>
    set((state) => ({
      viewport: {
        ...state.viewport,
        panX: state.viewport.panX + dx,
        panY: state.viewport.panY + dy,
      },
    })),
  centerViewport: (devices) =>
    set((state) => {
      if (devices && devices.length > 0) {
        const bounds = computeTopologyBounds(devices);
        if (bounds) {
          return {
            viewport: {
              ...state.viewport,
              panX: Math.round(-bounds.centerX * state.viewport.zoom),
              panY: Math.round(-bounds.centerY * state.viewport.zoom),
            },
          };
        }
      }
      return {
        viewport: {
          ...state.viewport,
          panX: 0,
          panY: 0,
        },
      };
    }),
  fitViewport: (devices) =>
    set((state) => {
      if (devices && devices.length > 0) {
        const bounds = computeTopologyBounds(devices);
        if (bounds) {
          const padding = 96;
          const availW = Math.max(240, state.canvasSize.width - padding);
          const availH = Math.max(180, state.canvasSize.height - padding);
          const nextZoom = clamp(
            Number(Math.min(availW / bounds.width, availH / bounds.height, 1.25).toFixed(2)),
            MIN_ZOOM,
            MAX_ZOOM,
          );
          return {
            viewport: {
              zoom: nextZoom,
              panX: Math.round(-bounds.centerX * nextZoom),
              panY: Math.round(-bounds.centerY * nextZoom),
            },
          };
        }
      }
      return {
        viewport: {
          zoom: 1,
          panX: 0,
          panY: 0,
        },
      };
    }),
  setPanelOpen: (panel, isOpen) =>
    set((state) => ({
      openPanels: { ...state.openPanels, [panel]: isOpen },
    })),
  togglePanel: (panel) =>
    set((state) => ({
      openPanels: {
        ...state.openPanels,
        [panel]: !state.openPanels[panel],
      },
    })),
  setActiveInspectorTab: (activeInspectorTab) => set({ activeInspectorTab }),
  setActiveBottomTab: (activeBottomTab) => set({ activeBottomTab }),
  setBottomPanelHeight: (height) =>
    set({ bottomPanelHeight: clamp(height, MIN_BOTTOM_HEIGHT, MAX_BOTTOM_HEIGHT) }),
  toggleMinimap: () => set((state) => ({ showMinimap: !state.showMinimap })),
  setPreviewModelId: (previewModelId) => set({ previewModelId }),
  openDeviceConfigModal: (deviceId, tab = 'physical') =>
    set({
      deviceConfigModalId: deviceId,
      deviceConfigModalTab: tab,
    }),
  setDeviceConfigModalTab: (deviceConfigModalTab) => set({ deviceConfigModalTab }),
  closeDeviceConfigModal: () => set({ deviceConfigModalId: null }),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  toggleSidebar: () =>
    set((state) => ({
      sidebarCollapsed: !state.sidebarCollapsed,
    })),
  startPaletteDrag: (paletteDrag) => set({ paletteDrag }),
  updatePaletteDrag: (clientX, clientY) =>
    set((state) =>
      state.paletteDrag
        ? { paletteDrag: { ...state.paletteDrag, clientX, clientY } }
        : state,
    ),
  cancelPaletteDrag: () => set({ paletteDrag: null }),
  setPendingConnectionSource: (pendingConnectionSource) => set({ pendingConnectionSource }),
  startCableDragPreview: (cableDragPreview) => set({ cableDragPreview }),
  updateCableDragPreview: (clientX, clientY) =>
    set((state) =>
      state.cableDragPreview
        ? { cableDragPreview: { ...state.cableDragPreview, clientX, clientY } }
        : state,
    ),
  cancelCableDragPreview: () => set({ cableDragPreview: null }),
  setReconnectingEndpoint: (reconnectingEndpoint) => set({ reconnectingEndpoint }),
  setConnectionBanner: (connectionBanner) => set({ connectionBanner }),
  cancelConnectionOperations: () =>
    set({
      pendingConnectionSource: null,
      cableDragPreview: null,
      reconnectingEndpoint: null,
    }),
  resetWorkspace: () =>
    set({
      activeTool: 'select',
      activeCableType: 'ethernet-straight',
      viewport: DEFAULT_VIEWPORT,
      openPanels: DEFAULT_OPEN_PANELS,
      activeInspectorTab: 'overview',
      activeBottomTab: 'cli-console',
      bottomPanelHeight: 200,
      showMinimap: true,
      previewModelId: null,
      deviceConfigModalId: null,
      deviceConfigModalTab: 'physical',
      sidebarCollapsed: false,
      paletteDrag: null,
      pendingConnectionSource: null,
      cableDragPreview: null,
      reconnectingEndpoint: null,
      connectionBanner: null,
    }),
}));
