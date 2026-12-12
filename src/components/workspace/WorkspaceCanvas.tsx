import {
  AlertCircle,
  Cable,
  CheckCircle2,
  Crosshair,
  Grid3X3,
  Hand,
  Magnet,
  Map as MapIcon,
  Maximize,
  Minimize,
  Minimize2,
  MousePointer2,
  Plus,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from 'react';
import { Link } from 'react-router-dom';
import {
  DEVICE_NODE_HEIGHT,
  DEVICE_NODE_WIDTH,
  clampWorldPosition,
  cloneDevicesSnapshot,
  computeAlignmentGuides,
  getCableDescriptor,
  isInterfaceOccupied,
  screenToWorld,
  snapPointToGrid,
  type AlignmentGuide,
  type CanvasPoint,
} from '../../features/workspace';
import {
  usePreferencesStore,
  useProjectsStore,
  useSelectionStore,
  useWorkspaceStore,
} from '../../store';
import type { Connection, Device, DeviceInterface, DevicePosition } from '../../types';
import { cn } from '../../utilities';
import { WorkspaceCableLayer } from './WorkspaceCableLayer';
import {
  WorkspaceContextMenu,
  type ContextMenuState,
} from './WorkspaceContextMenu';
import { WorkspaceDeviceNode } from './WorkspaceDeviceNode';
import { WorkspaceMinimap } from './WorkspaceMinimap';

export interface DropPreviewState {
  isOverCanvas: boolean;
  worldPoint: CanvasPoint | null;
  guides: AlignmentGuide[];
}

export interface WorkspaceCanvasProps {
  canvasElementRef: RefObject<HTMLDivElement | null>;
  dropPreview: DropPreviewState;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onNewProject: () => void;
}

interface MarqueeState {
  startScreen: CanvasPoint;
  currentScreen: CanvasPoint;
  additive: boolean;
  initialSelectedIds: string[];
  active: boolean;
}

function isEditableElement(target: EventTarget | null): boolean {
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

export function WorkspaceCanvas({
  canvasElementRef,
  dropPreview,
  isFullscreen,
  onToggleFullscreen,
  onNewProject,
}: WorkspaceCanvasProps) {
  const localCanvasRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 900, height: 560 });
  const [cursorWorld, setCursorWorld] = useState<CanvasPoint>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [draggingIds, setDraggingIds] = useState<string[]>([]);
  const [alignmentGuides, setAlignmentGuides] = useState<AlignmentGuide[]>([]);
  const [marquee, setMarquee] = useState<MarqueeState | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [hoveredDeviceId, setHoveredDeviceId] = useState<string | null>(null);
  const [activeConnectDeviceId, setActiveConnectDeviceId] = useState<string | null>(null);

  const panOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const activeProject = useProjectsStore((state) => state.activeProject);
  const clipboardDevices = useProjectsStore((state) => state.clipboardDevices);
  const setDevicesPositionsLive = useProjectsStore((state) => state.setDevicesPositionsLive);
  const commitDeviceSnapshot = useProjectsStore((state) => state.commitDeviceSnapshot);
  const toggleDevicesLock = useProjectsStore((state) => state.toggleDevicesLock);
  const deleteDevicesFromActiveProject = useProjectsStore(
    (state) => state.deleteDevicesFromActiveProject,
  );
  const duplicateDevicesInActiveProject = useProjectsStore(
    (state) => state.duplicateDevicesInActiveProject,
  );
  const copyDevicesToClipboard = useProjectsStore((state) => state.copyDevicesToClipboard);
  const pasteClipboardDevices = useProjectsStore((state) => state.pasteClipboardDevices);
  const createConnection = useProjectsStore((state) => state.createConnection);
  const deleteConnections = useProjectsStore((state) => state.deleteConnections);
  const reconnectConnectionEndpoint = useProjectsStore(
    (state) => state.reconnectConnectionEndpoint,
  );
  const setConnectionStatus = useProjectsStore((state) => state.setConnectionStatus);
  const resetConnectionRouting = useProjectsStore((state) => state.resetConnectionRouting);
  const deleteAnnotationFromActiveProject = useProjectsStore(
    (state) => state.deleteAnnotationFromActiveProject,
  );

  const showGrid = usePreferencesStore((state) => state.preferences.showGrid);
  const snapToGrid = usePreferencesStore((state) => state.preferences.snapToGrid);
  const gridSizePx = usePreferencesStore((state) => state.preferences.gridSizePx);
  const updatePreferences = usePreferencesStore((state) => state.updatePreferences);

  const activeTool = useWorkspaceStore((state) => state.activeTool);
  const setActiveTool = useWorkspaceStore((state) => state.setActiveTool);
  const activeCableType = useWorkspaceStore((state) => state.activeCableType);
  const viewport = useWorkspaceStore((state) => state.viewport);
  const setViewport = useWorkspaceStore((state) => state.setViewport);
  const setCanvasSize = useWorkspaceStore((state) => state.setCanvasSize);
  const zoomBy = useWorkspaceStore((state) => state.zoomBy);
  const zoomAtScreenPoint = useWorkspaceStore((state) => state.zoomAtScreenPoint);
  const centerViewport = useWorkspaceStore((state) => state.centerViewport);
  const fitViewport = useWorkspaceStore((state) => state.fitViewport);
  const showMinimap = useWorkspaceStore((state) => state.showMinimap);
  const toggleMinimap = useWorkspaceStore((state) => state.toggleMinimap);
  const paletteDrag = useWorkspaceStore((state) => state.paletteDrag);
  const setPreviewModelId = useWorkspaceStore((state) => state.setPreviewModelId);
  const openDeviceConfigModal = useWorkspaceStore(
    (state) => state.openDeviceConfigModal,
  );
  const setPanelOpen = useWorkspaceStore((state) => state.setPanelOpen);
  const setActiveInspectorTab = useWorkspaceStore((state) => state.setActiveInspectorTab);
  const pendingConnectionSource = useWorkspaceStore(
    (state) => state.pendingConnectionSource,
  );
  const setPendingConnectionSource = useWorkspaceStore(
    (state) => state.setPendingConnectionSource,
  );
  const cableDragPreview = useWorkspaceStore((state) => state.cableDragPreview);
  const startCableDragPreview = useWorkspaceStore((state) => state.startCableDragPreview);
  const reconnectingEndpoint = useWorkspaceStore((state) => state.reconnectingEndpoint);
  const setReconnectingEndpoint = useWorkspaceStore(
    (state) => state.setReconnectingEndpoint,
  );
  const connectionBanner = useWorkspaceStore((state) => state.connectionBanner);
  const setConnectionBanner = useWorkspaceStore((state) => state.setConnectionBanner);
  const cancelConnectionOperations = useWorkspaceStore(
    (state) => state.cancelConnectionOperations,
  );

  const selectedDeviceIds = useSelectionStore((state) => state.selectedDeviceIds);
  const selectedConnectionId = useSelectionStore((state) => state.selectedConnectionId);
  const selectDevice = useSelectionStore((state) => state.selectDevice);
  const selectDevices = useSelectionStore((state) => state.selectDevices);
  const toggleDeviceSelection = useSelectionStore((state) => state.toggleDeviceSelection);
  const selectConnection = useSelectionStore((state) => state.selectConnection);
  const clearSelection = useSelectionStore((state) => state.clearSelection);

  const devices = activeProject?.devices ?? [];
  const connections = activeProject?.connections ?? [];
  const selectedSet = new Set(selectedDeviceIds);
  const draggingSet = new Set(draggingIds);

  const isConnectionMode =
    activeTool === 'connect' ||
    pendingConnectionSource !== null ||
    cableDragPreview !== null ||
    reconnectingEndpoint !== null;

  const assignCanvasRefs = useCallback(
    (node: HTMLDivElement | null) => {
      localCanvasRef.current = node;
      canvasElementRef.current = node;
    },
    [canvasElementRef],
  );

  // Observe canvas resize for accurate world coordinate mapping & Fit bounds
  useEffect(() => {
    const el = localCanvasRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const width = rect.width > 0 ? rect.width : el.clientWidth;
      const height = rect.height > 0 ? rect.height : el.clientHeight;
      if (width <= 0 || height <= 0) return;

      setViewportSize((prev) =>
        Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5
          ? prev
          : { width, height },
      );
      const current = useWorkspaceStore.getState().canvasSize;
      if (Math.abs(current.width - width) >= 0.5 || Math.abs(current.height - height) >= 0.5) {
        setCanvasSize({ width, height });
      }
    };
    updateSize();

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    observer?.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [setCanvasSize]);

  // Non-passive mouse-wheel zoom centered on cursor
  useEffect(() => {
    const el = localCanvasRef.current;
    if (!el) return;

    const handleNativeWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.deltaY === 0) return;

      const rect = el.getBoundingClientRect();
      const screenPoint = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      const delta = event.deltaY < 0 ? 0.12 : -0.12;
      zoomAtScreenPoint(delta, screenPoint);
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleNativeWheel);
  }, [zoomAtScreenPoint]);

  // Track Space key for temporary canvas pan mode
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' && !isEditableElement(event.target)) {
        setSpacePressed(true);
      }
      if (event.key === 'Escape') {
        setContextMenu(null);
      }
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Auto-dismiss success banners after 4 seconds
  useEffect(() => {
    if (!connectionBanner || connectionBanner.kind !== 'success') return;
    const timer = window.setTimeout(() => {
      setConnectionBanner(null);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [connectionBanner, setConnectionBanner]);

  // Clear pinned connect tray when leaving connection mode
  useEffect(() => {
    if (!isConnectionMode) {
      setActiveConnectDeviceId(null);
    }
  }, [isConnectionMode]);

  const handleDeviceHoverChange = useCallback((deviceId: string, hovered: boolean) => {
    setHoveredDeviceId((prev) => {
      if (hovered) return deviceId;
      return prev === deviceId ? null : prev;
    });
  }, []);

  const handlePortClick = useCallback(
    (device: Device, iface: DeviceInterface) => {
      setContextMenu(null);

      // Reconnecting an existing cable endpoint
      if (reconnectingEndpoint) {
        const result = reconnectConnectionEndpoint({
          connectionId: reconnectingEndpoint.connectionId,
          end: reconnectingEndpoint.end,
          newDeviceId: device.id,
          newInterfaceId: iface.id,
        });

        if (result.ok) {
          setReconnectingEndpoint(null);
          setActiveConnectDeviceId(null);
          selectConnection(result.connection.id);
          setConnectionBanner({
            kind: 'success',
            message: `Reconnected cable to ${device.name} (${iface.name}).`,
          });
        } else {
          setConnectionBanner({ kind: 'error', message: result.reason });
        }
        return;
      }

      const ignoreId = null;

      // Selecting source port
      if (!pendingConnectionSource) {
        if (isInterfaceOccupied(iface, ignoreId)) {
          setConnectionBanner({
            kind: 'error',
            message: `Port ${iface.name} on ${device.name} is already occupied.`,
          });
          return;
        }
        const cableDesc = getCableDescriptor(activeCableType);
        if (!iface.supportedCableTypes.includes(activeCableType)) {
          setConnectionBanner({
            kind: 'error',
            message: `${device.name} (${iface.name}, ${iface.medium}) does not support ${cableDesc.label}.`,
          });
          return;
        }

        setPendingConnectionSource({ deviceId: device.id, interfaceId: iface.id });
        setActiveConnectDeviceId(device.id);
        setConnectionBanner({
          kind: 'info',
          message: `Source ${device.name} (${iface.name}) selected for ${cableDesc.label}. Click a highlighted compatible port on another device.`,
        });
        return;
      }

      // Clicking the same port cancels selection
      if (
        pendingConnectionSource.deviceId === device.id &&
        pendingConnectionSource.interfaceId === iface.id
      ) {
        setPendingConnectionSource(null);
        setConnectionBanner(null);
        return;
      }

      // Clicking a different port on the same device switches the source port if valid
      if (pendingConnectionSource.deviceId === device.id) {
        if (isInterfaceOccupied(iface, ignoreId)) {
          setConnectionBanner({
            kind: 'error',
            message: `Port ${iface.name} on ${device.name} is already occupied.`,
          });
          return;
        }
        const cableDesc = getCableDescriptor(activeCableType);
        if (!iface.supportedCableTypes.includes(activeCableType)) {
          setConnectionBanner({
            kind: 'error',
            message: `${device.name} (${iface.name}, ${iface.medium}) does not support ${cableDesc.label}.`,
          });
          return;
        }
        setPendingConnectionSource({ deviceId: device.id, interfaceId: iface.id });
        setConnectionBanner({
          kind: 'info',
          message: `Switched source to ${device.name} (${iface.name}) for ${cableDesc.label}.`,
        });
        return;
      }

      // Selecting destination port
      const outcome = createConnection({
        sourceDeviceId: pendingConnectionSource.deviceId,
        sourceInterfaceId: pendingConnectionSource.interfaceId,
        targetDeviceId: device.id,
        targetInterfaceId: iface.id,
        cableType: activeCableType,
      });

      if (outcome.ok) {
        const srcDev = devices.find((d) => d.id === pendingConnectionSource.deviceId);
        const srcIf = srcDev?.interfaces.find(
          (i) => i.id === pendingConnectionSource.interfaceId,
        );
        setPendingConnectionSource(null);
        setActiveConnectDeviceId(null);
        selectConnection(outcome.connection.id);
        setConnectionBanner({
          kind: 'success',
          message: `Connected ${srcDev?.name ?? 'source'} (${srcIf?.name ?? 'port'}) to ${device.name} (${iface.name}) with ${getCableDescriptor(activeCableType).label}.`,
        });
      } else {
        setConnectionBanner({ kind: 'error', message: outcome.reason });
      }
    },
    [
      reconnectingEndpoint,
      reconnectConnectionEndpoint,
      setReconnectingEndpoint,
      selectConnection,
      setConnectionBanner,
      pendingConnectionSource,
      activeCableType,
      setPendingConnectionSource,
      createConnection,
      devices,
    ],
  );

  const handleStartDragConnect = useCallback(
    (
      event: ReactPointerEvent<HTMLButtonElement>,
      device: Device,
      iface: DeviceInterface,
    ) => {
      if (event.button !== 0 || reconnectingEndpoint) return;
      event.stopPropagation();

      const startX = event.clientX;
      const startY = event.clientY;
      let started = false;

      const handleMove = (moveEvent: PointerEvent) => {
        if (started) return;
        const dist = Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY);
        if (dist < 5) return;

        if (isInterfaceOccupied(iface)) {
          cleanup();
          setConnectionBanner({
            kind: 'error',
            message: `Port ${iface.name} on ${device.name} is already occupied.`,
          });
          return;
        }

        const cableDesc = getCableDescriptor(activeCableType);
        if (!iface.supportedCableTypes.includes(activeCableType)) {
          cleanup();
          setConnectionBanner({
            kind: 'error',
            message: `${device.name} (${iface.name}, ${iface.medium}) does not support ${cableDesc.label}.`,
          });
          return;
        }

        started = true;
        cleanup();
        setPendingConnectionSource(null);
        setConnectionBanner(null);
        startCableDragPreview({
          source: { deviceId: device.id, interfaceId: iface.id },
          clientX: moveEvent.clientX,
          clientY: moveEvent.clientY,
        });
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', cleanup);
        window.removeEventListener('pointercancel', cleanup);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', cleanup);
      window.addEventListener('pointercancel', cleanup);
    },
    [
      reconnectingEndpoint,
      activeCableType,
      setConnectionBanner,
      setPendingConnectionSource,
      startCableDragPreview,
    ],
  );

  const handleDevicePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
    device: Device,
  ) => {
    if (event.button === 2) return;
    if (event.button === 1 || activeTool === 'pan' || spacePressed) {
      return;
    }

    event.stopPropagation();
    setContextMenu(null);
    setPreviewModelId(null);

    if (activeTool === 'delete') {
      if (!device.locked) {
        const removed = deleteDevicesFromActiveProject([device.id]);
        if (removed.length > 0) {
          selectDevices(selectedDeviceIds.filter((id) => id !== device.id));
        }
      }
      return;
    }

    // In connect or reconnect mode, clicking a device opens/pins its port tray instead of dragging
    if (activeTool === 'connect' || reconnectingEndpoint !== null) {
      setActiveConnectDeviceId((prev) => (prev === device.id ? null : device.id));
      return;
    }

    if (event.shiftKey || event.ctrlKey || event.metaKey) {
      toggleDeviceSelection(device.id);
      return;
    }

    const activeIds = selectedDeviceIds.includes(device.id)
      ? selectedDeviceIds
      : [device.id];

    if (!selectedDeviceIds.includes(device.id)) {
      selectDevice(device.id);
    }

    const currentDevices = useProjectsStore.getState().activeProject?.devices ?? [];
    const movableDevices = currentDevices.filter(
      (d) => activeIds.includes(d.id) && !d.locked,
    );

    if (movableDevices.length === 0) {
      return;
    }

    const beforeSnapshot = cloneDevicesSnapshot(currentDevices);
    const initialPositions = new Map<string, DevicePosition>(
      movableDevices.map((d) => [d.id, { ...d.position }]),
    );
    const anchorId = initialPositions.has(device.id)
      ? device.id
      : movableDevices[0].id;
    const anchorStart = initialPositions.get(anchorId)!;

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    let hasMoved = false;
    let cancelled = false;

    const handleMove = (moveEvent: PointerEvent) => {
      if (cancelled) return;
      const moveDist = Math.hypot(
        moveEvent.clientX - startClientX,
        moveEvent.clientY - startClientY,
      );
      if (!hasMoved && moveDist < 3) return;

      if (!hasMoved) {
        hasMoved = true;
        setDraggingIds(Array.from(initialPositions.keys()));
      }

      const currentViewport = useWorkspaceStore.getState().viewport;
      const prefs = usePreferencesStore.getState().preferences;

      const worldDx = (moveEvent.clientX - startClientX) / currentViewport.zoom;
      const worldDy = (moveEvent.clientY - startClientY) / currentViewport.zoom;

      const rawAnchor = {
        x: anchorStart.x + worldDx,
        y: anchorStart.y + worldDy,
      };

      const targetAnchor = prefs.snapToGrid
        ? snapPointToGrid(rawAnchor, prefs.gridSizePx)
        : rawAnchor;

      const appliedDx = targetAnchor.x - anchorStart.x;
      const appliedDy = targetAnchor.y - anchorStart.y;

      const tentativeMoves = Array.from(initialPositions.entries()).map(([id, startPos]) => ({
        id,
        position: clampWorldPosition({
          x: startPos.x + appliedDx,
          y: startPos.y + appliedDy,
        }),
      }));

      const staticDevices = (
        useProjectsStore.getState().activeProject?.devices ?? []
      ).filter((d) => !initialPositions.has(d.id));

      const { guides, snapOffset } = computeAlignmentGuides(
        tentativeMoves,
        staticDevices,
        prefs.snapToGrid ? 2 : 6,
      );

      const finalUpdates = tentativeMoves.map((m) => ({
        id: m.id,
        position: prefs.snapToGrid
          ? m.position
          : clampWorldPosition({
              x: m.position.x + snapOffset.x,
              y: m.position.y + snapOffset.y,
            }),
      }));

      setDevicesPositionsLive(finalUpdates);
      setAlignmentGuides(guides);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      window.removeEventListener('keydown', handleEscape);
    };

    const handleEscape = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Escape') return;
      cancelled = true;
      setDevicesPositionsLive(
        beforeSnapshot.map((d) => ({ id: d.id, position: d.position })),
      );
      setDraggingIds([]);
      setAlignmentGuides([]);
      cleanup();
    };

    const handleUp = () => {
      cleanup();
      setDraggingIds([]);
      setAlignmentGuides([]);

      if (cancelled || !hasMoved) return;

      const afterDevices = useProjectsStore.getState().activeProject?.devices ?? [];
      const changed = afterDevices.some((after) => {
        const before = beforeSnapshot.find((b) => b.id === after.id);
        return (
          before &&
          (before.position.x !== after.position.x || before.position.y !== after.position.y)
        );
      });

      if (changed) {
        commitDeviceSnapshot(beforeSnapshot);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    window.addEventListener('keydown', handleEscape);
  };

  const handleCanvasPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (
      (event.target as HTMLElement).closest(
        '[data-canvas-overlay="true"], [data-port-tray-device-id], button, a, input, select',
      )
    ) {
      return;
    }

    setContextMenu(null);

    if (event.button === 1 || activeTool === 'pan' || spacePressed) {
      setIsPanning(true);
      panOriginRef.current = {
        x: event.clientX,
        y: event.clientY,
        panX: viewport.panX,
        panY: viewport.panY,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }

    if (event.button === 0) {
      if (activeTool === 'connect') {
        setActiveConnectDeviceId(null);
        return;
      }

      const rect = event.currentTarget.getBoundingClientRect();
      const startScreen = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      setMarquee({
        startScreen,
        currentScreen: startScreen,
        additive: event.shiftKey || event.ctrlKey || event.metaKey,
        initialSelectedIds: selectedDeviceIds,
        active: false,
      });
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handleCanvasPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const screenPoint = {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
    const worldPoint = screenToWorld(
      screenPoint,
      { width: rect.width, height: rect.height },
      viewport,
    );
    setCursorWorld({
      x: Math.round(worldPoint.x),
      y: Math.round(worldPoint.y),
    });

    if (isPanning && panOriginRef.current) {
      const dx = event.clientX - panOriginRef.current.x;
      const dy = event.clientY - panOriginRef.current.y;
      setViewport({
        panX: Math.round(panOriginRef.current.panX + dx),
        panY: Math.round(panOriginRef.current.panY + dy),
      });
      return;
    }

    if (marquee) {
      const movedDist = Math.hypot(
        screenPoint.x - marquee.startScreen.x,
        screenPoint.y - marquee.startScreen.y,
      );
      const isNowActive = marquee.active || movedDist >= 5;
      const nextMarquee: MarqueeState = {
        ...marquee,
        currentScreen: screenPoint,
        active: isNowActive,
      };
      setMarquee(nextMarquee);

      if (isNowActive) {
        const w1 = screenToWorld(
          nextMarquee.startScreen,
          { width: rect.width, height: rect.height },
          viewport,
        );
        const w2 = worldPoint;
        const minX = Math.min(w1.x, w2.x);
        const maxX = Math.max(w1.x, w2.x);
        const minY = Math.min(w1.y, w2.y);
        const maxY = Math.max(w1.y, w2.y);

        const halfW = DEVICE_NODE_WIDTH / 2;
        const halfH = DEVICE_NODE_HEIGHT / 2;
        const hitIds = devices
          .filter(
            (d) =>
              d.position.x + halfW >= minX &&
              d.position.x - halfW <= maxX &&
              d.position.y + halfH >= minY &&
              d.position.y - halfH <= maxY,
          )
          .map((d) => d.id);

        if (nextMarquee.additive) {
          const merged = Array.from(new Set([...nextMarquee.initialSelectedIds, ...hitIds]));
          selectDevices(merged);
        } else {
          selectDevices(hitIds);
        }
      }
    }
  };

  const handleCanvasPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (isPanning) {
      setIsPanning(false);
      panOriginRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }

    if (marquee) {
      if (!marquee.active && !marquee.additive) {
        clearSelection();
      }
      setMarquee(null);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  };

  const handleDeviceContextMenu = (
    event: ReactMouseEvent<HTMLDivElement>,
    device: Device,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    const targetIds = selectedDeviceIds.includes(device.id)
      ? selectedDeviceIds
      : [device.id];

    if (!selectedDeviceIds.includes(device.id)) {
      selectDevice(device.id);
    }

    const targetDevices = devices.filter((d) => targetIds.includes(d.id));
    const allLocked =
      targetDevices.length > 0 && targetDevices.every((d) => Boolean(d.locked));

    setContextMenu({
      kind: 'device',
      clientX: event.clientX,
      clientY: event.clientY,
      deviceIds: targetIds,
      primaryDeviceName: device.name,
      allLocked,
    });
  };

  const handleCableContextMenu = useCallback(
    (event: ReactMouseEvent<SVGElement>, connection: Connection) => {
      const srcDev = devices.find((d) => d.id === connection.source.deviceId);
      const dstDev = devices.find((d) => d.id === connection.target.deviceId);
      const srcIf = srcDev?.interfaces.find((i) => i.id === connection.source.interfaceId);
      const dstIf = dstDev?.interfaces.find((i) => i.id === connection.target.interfaceId);
      const cableMeta = getCableDescriptor(connection.cableType);

      setContextMenu({
        kind: 'cable',
        clientX: event.clientX,
        clientY: event.clientY,
        connectionId: connection.id,
        summary: `${srcDev?.name ?? 'Source'} ↔ ${dstDev?.name ?? 'Target'}`,
        cableLabel: `${cableMeta.label} (${srcIf?.name ?? '?'} ↔ ${dstIf?.name ?? '?'})`,
        status: connection.status,
        hasBendPoints: Boolean(connection.bendPoints?.length),
        sourceName: srcDev?.name ?? 'Source',
        targetName: dstDev?.name ?? 'Target',
      });
    },
    [devices],
  );

  const handleCanvasContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const el = localCanvasRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const rawWorld = screenToWorld(
      { x: event.clientX - rect.left, y: event.clientY - rect.top },
      { width: rect.width, height: rect.height },
      viewport,
    );
    const snapped = snapToGrid ? snapPointToGrid(rawWorld, gridSizePx) : rawWorld;
    const worldPoint = clampWorldPosition(snapped);

    setContextMenu({
      kind: 'canvas',
      clientX: event.clientX,
      clientY: event.clientY,
      worldPoint,
    });
  };

  // Compute live preview end coordinate in world space
  let previewEndWorld: CanvasPoint | null = null;
  if (cableDragPreview && localCanvasRef.current) {
    const rect = localCanvasRef.current.getBoundingClientRect();
    previewEndWorld = screenToWorld(
      {
        x: cableDragPreview.clientX - rect.left,
        y: cableDragPreview.clientY - rect.top,
      },
      { width: rect.width, height: rect.height },
      viewport,
    );
  } else if (pendingConnectionSource || reconnectingEndpoint) {
    previewEndWorld = cursorWorld;
  }

  // Reveal port tray when dragging a cable close to a candidate destination device
  const dragHoverDeviceId =
    cableDragPreview && previewEndWorld
      ? devices.find(
          (d) =>
            d.id !== cableDragPreview.source.deviceId &&
            Math.abs(previewEndWorld!.x - d.position.x) <= DEVICE_NODE_WIDTH / 2 + 28 &&
            Math.abs(previewEndWorld!.y - d.position.y) <= DEVICE_NODE_HEIGHT / 2 + 48,
        )?.id ?? null
      : null;

  const scaledGrid = Math.max(8, gridSizePx * viewport.zoom);
  const gridOffsetX = viewportSize.width / 2 + viewport.panX;
  const gridOffsetY = viewportSize.height / 2 + viewport.panY;

  const activeGuides =
    alignmentGuides.length > 0 ? alignmentGuides : dropPreview.guides;

  const marqueeRect =
    marquee && marquee.active
      ? {
          left: Math.min(marquee.startScreen.x, marquee.currentScreen.x),
          top: Math.min(marquee.startScreen.y, marquee.currentScreen.y),
          width: Math.abs(marquee.currentScreen.x - marquee.startScreen.x),
          height: Math.abs(marquee.currentScreen.y - marquee.startScreen.y),
        }
      : null;

  const activeCableDesc = getCableDescriptor(activeCableType);

  return (
    <div
      ref={assignCanvasRefs}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerUp}
      onPointerCancel={handleCanvasPointerUp}
      onContextMenu={handleCanvasContextMenu}
      role="region"
      aria-label="Network topology canvas"
      data-testid="workspace-canvas"
      className={cn(
        'relative flex-1 min-h-[160px] overflow-hidden touch-none overscroll-contain bg-slate-50 dark:bg-[#0B1120] select-none transition-shadow',
        isPanning || activeTool === 'pan' || spacePressed
          ? 'cursor-grab active:cursor-grabbing'
          : activeTool === 'connect' || reconnectingEndpoint
            ? 'cursor-crosshair'
            : 'cursor-default',
        paletteDrag &&
          dropPreview.isOverCanvas &&
          'ring-2 ring-inset ring-sky-500/45 dark:ring-sky-400/45',
      )}
    >
      {/* Engineering Grid Layer */}
      {showGrid && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle, rgba(100, 116, 139, 0.28) 1px, transparent 1px)',
            backgroundSize: `${scaledGrid}px ${scaledGrid}px`,
            backgroundPosition: `${gridOffsetX}px ${gridOffsetY}px`,
          }}
        />
      )}

      {/* World Origin Crosshair */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute"
        style={{
          left: `${gridOffsetX}px`,
          top: `${gridOffsetY}px`,
          transform: 'translate(-50%, -50%)',
        }}
      >
        <div className="h-5 w-px bg-sky-500/40 mx-auto" />
        <div className="h-px w-5 bg-sky-500/40 -mt-[10px]" />
      </div>

      {/* World-Space Topology Layer (Cables, Devices, Alignment Guides, Drop Target) */}
      <div
        className="pointer-events-none absolute top-0 left-0 origin-top-left"
        style={{
          transform: `translate3d(${gridOffsetX}px, ${gridOffsetY}px, 0) scale(${viewport.zoom})`,
        }}
      >
        {/* Physical & Logical Cables */}
        <WorkspaceCableLayer
          devices={devices}
          connections={connections}
          previewEndWorld={previewEndWorld}
          onCableContextMenu={handleCableContextMenu}
        />

        {/* Persisted Canvas Annotations */}
        {(activeProject?.annotations ?? []).map((annotation) => (
          <div
            key={annotation.id}
            style={{
              left: `${annotation.x}px`,
              top: `${annotation.y}px`,
              maxWidth: `${annotation.width ?? 240}px`,
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className={cn(
              'pointer-events-auto group absolute flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium shadow-xs backdrop-blur-xs',
              annotation.tone === 'sky'
                ? 'border-sky-300/80 bg-sky-50/90 text-sky-900 dark:border-sky-800/80 dark:bg-sky-950/80 dark:text-sky-100'
                : annotation.tone === 'amber'
                  ? 'border-amber-300/80 bg-amber-50/90 text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/80 dark:text-amber-100'
                  : annotation.tone === 'emerald'
                    ? 'border-emerald-300/80 bg-emerald-50/90 text-emerald-900 dark:border-emerald-800/80 dark:bg-emerald-950/80 dark:text-emerald-100'
                    : 'border-slate-300/80 bg-white/90 text-slate-800 dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-slate-100',
            )}
          >
            <span className="leading-snug">{annotation.text}</span>
            <button
              type="button"
              onClick={() => deleteAnnotationFromActiveProject(annotation.id)}
              aria-label="Remove annotation"
              title="Remove annotation"
              className="mt-0.5 hidden rounded p-0.5 text-current/60 hover:bg-black/5 hover:text-current group-hover:inline-flex dark:hover:bg-white/10"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}

        {/* Alignment Guide Lines */}
        {activeGuides.map((guide, index) =>
          guide.orientation === 'vertical' ? (
            <div
              key={`v-${guide.coordinate}-${index}`}
              aria-hidden="true"
              style={{
                left: `${guide.coordinate}px`,
                top: `${guide.start}px`,
                height: `${Math.max(40, guide.end - guide.start)}px`,
              }}
              className="pointer-events-none absolute w-px border-l border-dashed border-sky-500/80 dark:border-sky-400/80"
            />
          ) : (
            <div
              key={`h-${guide.coordinate}-${index}`}
              aria-hidden="true"
              style={{
                top: `${guide.coordinate}px`,
                left: `${guide.start}px`,
                width: `${Math.max(40, guide.end - guide.start)}px`,
              }}
              className="pointer-events-none absolute h-px border-t border-dashed border-sky-500/80 dark:border-sky-400/80"
            />
          ),
        )}

        {/* Canvas Snap Target Reticle while dragging from Palette */}
        {paletteDrag && dropPreview.isOverCanvas && dropPreview.worldPoint && (
          <div
            aria-hidden="true"
            style={{
              left: `${dropPreview.worldPoint.x}px`,
              top: `${dropPreview.worldPoint.y}px`,
              width: `${DEVICE_NODE_WIDTH}px`,
              height: `${DEVICE_NODE_HEIGHT}px`,
              transform: 'translate(-50%, -50%)',
            }}
            className="pointer-events-none absolute rounded-xl border-2 border-dashed border-sky-500/70 bg-sky-500/10 dark:border-sky-400/70 dark:bg-sky-400/10"
          />
        )}

        {/* Placed Device Nodes */}
        <div className="pointer-events-auto">
          {devices.map((device) => {
            const showPortTray =
              (selectedSet.has(device.id) && selectedDeviceIds.length === 1) ||
              (isConnectionMode &&
                (hoveredDeviceId === device.id ||
                  activeConnectDeviceId === device.id ||
                  dragHoverDeviceId === device.id)) ||
              pendingConnectionSource?.deviceId === device.id ||
              cableDragPreview?.source.deviceId === device.id ||
              reconnectingEndpoint?.anchor.deviceId === device.id;

            return (
              <WorkspaceDeviceNode
                key={device.id}
                device={device}
                allDevices={devices}
                isSelected={selectedSet.has(device.id)}
                isDragging={draggingSet.has(device.id)}
                isDeleteTool={activeTool === 'delete'}
                isConnectionMode={isConnectionMode}
                showPortTray={showPortTray}
                onPointerDown={handleDevicePointerDown}
                onDoubleClick={(clickedDevice) => {
                  selectDevice(clickedDevice.id);
                  openDeviceConfigModal(clickedDevice.id, 'physical');
                }}
                onContextMenu={handleDeviceContextMenu}
                onHoverChange={handleDeviceHoverChange}
                onStartDragConnect={handleStartDragConnect}
                onPortClick={handlePortClick}
              />
            );
          })}
        </div>
      </div>

      {/* Screen-Space Marquee Multi-Selection Rectangle */}
      {marqueeRect && (
        <div
          aria-hidden="true"
          style={{
            left: `${marqueeRect.left}px`,
            top: `${marqueeRect.top}px`,
            width: `${marqueeRect.width}px`,
            height: `${marqueeRect.height}px`,
          }}
          className="pointer-events-none absolute z-30 rounded border border-sky-500 bg-sky-500/10 dark:border-sky-400 dark:bg-sky-400/10"
        />
      )}

      {/* Top-Left Project Context Indicator */}
      <div
        data-canvas-overlay="true"
        className="pointer-events-none absolute top-3 left-3 z-10 flex items-center gap-2 rounded-lg border border-slate-200 bg-white/90 px-3 py-1.5 text-xs backdrop-blur-xs dark:border-slate-800 dark:bg-[#0F172A]/90"
      >
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {activeProject ? activeProject.metadata.name : 'Untitled Canvas'}
        </span>
        <span aria-hidden="true" className="text-slate-400">·</span>
        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          {devices.length} {devices.length === 1 ? 'device' : 'devices'}
        </span>
        <span aria-hidden="true" className="text-slate-400">·</span>
        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          {connections.length} {connections.length === 1 ? 'link' : 'links'}
        </span>
      </div>

      {/* Top-Center Connection Feedback / Mode Banner */}
      {(connectionBanner ||
        activeTool === 'connect' ||
        pendingConnectionSource ||
        reconnectingEndpoint) && (
        <div
          data-canvas-overlay="true"
          role={connectionBanner?.kind === 'error' ? 'alert' : 'status'}
          className={cn(
            'absolute top-13 sm:top-3 left-1/2 -translate-x-1/2 z-20 flex max-w-md items-center gap-2 rounded-lg border px-3 py-1.5 text-xs shadow-sm backdrop-blur-xs',
            connectionBanner?.kind === 'error'
              ? 'border-red-300 bg-red-50/95 text-red-800 dark:border-red-800/80 dark:bg-red-950/95 dark:text-red-200'
              : connectionBanner?.kind === 'success'
                ? 'border-emerald-300 bg-emerald-50/95 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/95 dark:text-emerald-200'
                : 'border-sky-300 bg-white/95 text-slate-800 dark:border-sky-800 dark:bg-[#0F172A]/95 dark:text-slate-200',
          )}
        >
          {connectionBanner?.kind === 'error' ? (
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600 dark:text-red-400" />
          ) : connectionBanner?.kind === 'success' ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Cable className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
          )}

          <span className="truncate font-medium">
            {connectionBanner
              ? connectionBanner.message
              : reconnectingEndpoint
                ? 'Select a new port to reconnect the cable.'
                : `Connect mode (${activeCableDesc.label}): hover or click a device, then click or drag between ports.`}
          </span>

          {(pendingConnectionSource || reconnectingEndpoint) && (
            <button
              type="button"
              onClick={() => {
                cancelConnectionOperations();
                setConnectionBanner(null);
              }}
              className="shrink-0 rounded border border-current/25 px-1.5 py-0.5 text-[10px] font-semibold hover:bg-black/5 dark:hover:bg-white/10"
            >
              Cancel
            </button>
          )}

          {connectionBanner && (
            <button
              type="button"
              onClick={() => setConnectionBanner(null)}
              aria-label="Dismiss notification"
              className="shrink-0 rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      {/* Top-Right Canvas Controls */}
      <div
        data-canvas-overlay="true"
        className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 p-1 shadow-xs backdrop-blur-xs dark:border-slate-800 dark:bg-[#0F172A]/95"
      >
        <button
          type="button"
          onClick={() => setActiveTool('select')}
          aria-pressed={activeTool === 'select'}
          title="Select & marquee tool"
          className={cn(
            'inline-flex h-7 w-7 items-center justify-center rounded text-xs transition-colors',
            activeTool === 'select'
              ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
          )}
        >
          <MousePointer2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setActiveTool('pan')}
          aria-pressed={activeTool === 'pan'}
          title="Pan canvas (or hold Space)"
          className={cn(
            'inline-flex h-7 w-7 items-center justify-center rounded text-xs transition-colors',
            activeTool === 'pan'
              ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
          )}
        >
          <Hand className="h-3.5 w-3.5" />
        </button>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-800" />

        <button
          type="button"
          onClick={() => zoomBy(-0.15)}
          title="Zoom out"
          aria-label="Zoom out"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => fitViewport(devices)}
          title="Fit to screen"
          className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          <span>Fit</span>
        </button>
        <button
          type="button"
          onClick={() => zoomBy(0.15)}
          title="Zoom in"
          aria-label="Zoom in"
          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => centerViewport(devices)}
          title="Center topology"
          className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Center</span>
        </button>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-slate-200 dark:bg-slate-800" />

        <button
          type="button"
          onClick={() => updatePreferences({ showGrid: !showGrid })}
          aria-pressed={showGrid}
          title={showGrid ? 'Hide engineering grid' : 'Show engineering grid'}
          aria-label="Toggle engineering grid"
          className={cn(
            'inline-flex h-7 w-7 items-center justify-center rounded transition-colors',
            showGrid
              ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
          )}
        >
          <Grid3X3 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => updatePreferences({ snapToGrid: !snapToGrid })}
          aria-pressed={snapToGrid}
          title={snapToGrid ? 'Snap-to-grid enabled' : 'Snap-to-grid disabled'}
          aria-label="Toggle snap to grid"
          className={cn(
            'inline-flex h-7 w-7 items-center justify-center rounded transition-colors',
            snapToGrid
              ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
          )}
        >
          <Magnet className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={toggleMinimap}
          aria-pressed={showMinimap}
          title={showMinimap ? 'Hide minimap' : 'Show minimap'}
          aria-label="Toggle minimap"
          className={cn(
            'inline-flex h-7 w-7 items-center justify-center rounded transition-colors',
            showMinimap
              ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800',
          )}
        >
          <MapIcon className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-pressed={isFullscreen}
          title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          {isFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Empty State Instructions (shown only when canvas has zero devices) */}
      {devices.length === 0 && (
        <div
          className={cn(
            'pointer-events-none absolute inset-0 flex items-center justify-center p-6 transition-opacity',
            paletteDrag && 'opacity-35',
          )}
        >
          <div
            data-canvas-overlay="true"
            className={cn(
              'max-w-md rounded-xl border border-slate-200 bg-white/95 p-6 text-center shadow-xs backdrop-blur-xs dark:border-slate-800 dark:bg-[#111827]/95',
              paletteDrag ? 'pointer-events-none' : 'pointer-events-auto',
            )}
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Topology Canvas Ready
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Drag any hardware model from the left palette onto the grid to place it. Select devices to inspect ports, click or drag between ports to cable them, or select two devices to Auto-Connect.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {!activeProject && (
                <button
                  type="button"
                  onClick={onNewProject}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Project</span>
                </button>
              )}
              <Link
                to="/devices"
                className="inline-flex items-center rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Open Device Library
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Left Coordinate Readout */}
      <div
        data-canvas-overlay="true"
        className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white/90 px-3 py-1.5 font-mono text-[11px] tabular-nums text-slate-600 backdrop-blur-xs dark:border-slate-800 dark:bg-[#0F172A]/90 dark:text-slate-300"
      >
        <span>
          X: {cursorWorld.x} · Y: {cursorWorld.y}
        </span>
        <span aria-hidden="true" className="text-slate-400">|</span>
        <span>
          Pan ({viewport.panX}, {viewport.panY})
        </span>
        <span aria-hidden="true" className="text-slate-400">|</span>
        <span>{Math.round(viewport.zoom * 100)}%</span>
        {selectedDeviceIds.length > 0 && (
          <>
            <span aria-hidden="true" className="text-slate-400">|</span>
            <span className="text-sky-600 dark:text-sky-400">
              {selectedDeviceIds.length} selected
            </span>
          </>
        )}
        {selectedConnectionId && (
          <>
            <span aria-hidden="true" className="text-slate-400">|</span>
            <span className="text-sky-600 dark:text-sky-400">1 cable selected</span>
          </>
        )}
      </div>

      {/* Bottom-Right Minimap */}
      {showMinimap && (
        <div data-canvas-overlay="true" className="absolute bottom-3 right-3 z-10 hidden sm:block">
          <WorkspaceMinimap viewportSize={viewportSize} />
        </div>
      )}

      {/* Context Menu */}
      <WorkspaceContextMenu
        menu={contextMenu}
        clipboardCount={clipboardDevices.length}
        deviceCount={devices.length}
        showGrid={showGrid}
        snapToGrid={snapToGrid}
        onClose={() => setContextMenu(null)}
        onDuplicate={(ids) => {
          const created = duplicateDevicesInActiveProject(ids);
          if (created.length > 0) {
            selectDevices(created.map((d) => d.id));
          }
        }}
        onCopy={(ids) => copyDevicesToClipboard(ids)}
        onToggleLock={(ids, locked) => toggleDevicesLock(ids, locked)}
        onInspect={(id) => {
          selectDevice(id);
          setPanelOpen('inspector', true);
          setActiveInspectorTab('overview');
        }}
        onConfigureDevice={(id) => {
          selectDevice(id);
          openDeviceConfigModal(id, 'physical');
        }}
        onDelete={(ids) => {
          const removed = deleteDevicesFromActiveProject(ids);
          if (removed.length > 0) {
            const removedSet = new Set(removed);
            selectDevices(selectedDeviceIds.filter((id) => !removedSet.has(id)));
          }
        }}
        onPasteAt={(worldPoint) => {
          const pasted = pasteClipboardDevices(worldPoint);
          if (pasted.length > 0) {
            selectDevices(pasted.map((d) => d.id));
          }
        }}
        onSelectAll={() => selectDevices(devices.map((d) => d.id))}
        onCenter={() => centerViewport(devices)}
        onFit={() => fitViewport(devices)}
        onToggleGrid={() => updatePreferences({ showGrid: !showGrid })}
        onToggleSnap={() => updatePreferences({ snapToGrid: !snapToGrid })}
        onInspectCable={(connectionId) => {
          selectConnection(connectionId);
          setPanelOpen('inspector', true);
        }}
        onReconnectCableEnd={(connectionId, end) => {
          const conn = connections.find((c) => c.id === connectionId);
          if (!conn) return;
          const anchor = end === 'source' ? conn.target : conn.source;
          setReconnectingEndpoint({ connectionId, end, anchor });
          setConnectionBanner({
            kind: 'info',
            message: `Select a new ${end} port to reconnect this ${getCableDescriptor(conn.cableType).label} cable.`,
          });
        }}
        onSetCableStatus={(connectionId, status) => {
          setConnectionStatus(connectionId, status);
        }}
        onResetCableRouting={(connectionId) => {
          resetConnectionRouting(connectionId);
        }}
        onDeleteCable={(connectionId) => {
          const removed = deleteConnections([connectionId]);
          if (removed.length > 0 && selectedConnectionId === connectionId) {
            clearSelection();
          }
        }}
      />
    </div>
  );
}
