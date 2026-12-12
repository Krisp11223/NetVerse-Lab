import { useState } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  computeCablePathGeometry,
  getCableDescriptor,
  getPortEdgeOffsetPoint,
  WORKSPACE_WORLD_BOUNDS,
  type CanvasPoint,
} from '../../features/workspace';
import {
  usePreferencesStore,
  useProjectsStore,
  useSelectionStore,
  useSimulationStore,
  useWorkspaceStore,
} from '../../store';
import type { CableType, Connection, ConnectionStatus, Device } from '../../types';

export interface WorkspaceCableLayerProps {
  devices: Device[];
  connections: Connection[];
  previewEndWorld: CanvasPoint | null;
  onCableContextMenu: (event: ReactMouseEvent<SVGElement>, connection: Connection) => void;
}

const STATUS_COLORS: Record<ConnectionStatus, string> = {
  active: '#16A34A',
  disconnected: '#64748B',
  negotiating: '#D97706',
  fault: '#DC2626',
};

const STATUS_LABELS: Record<ConnectionStatus, string> = {
  active: 'Active',
  disconnected: 'Disconnected',
  negotiating: 'Negotiating',
  fault: 'Fault',
};

function getCableStrokeProps(cableType: CableType): {
  strokeWidth: number;
  dashArray?: string;
  hasOpticalCore?: boolean;
  isCrossover?: boolean;
} {
  switch (cableType) {
    case 'ethernet-straight':
      return { strokeWidth: 2.5 };
    case 'ethernet-crossover':
      return { strokeWidth: 2.5, isCrossover: true };
    case 'fiber-single-mode':
      return { strokeWidth: 4, hasOpticalCore: true };
    case 'fiber-multi-mode':
      return { strokeWidth: 3.5, dashArray: '10 2', hasOpticalCore: true };
    case 'serial-dce':
    case 'serial-dte':
      return { strokeWidth: 2.5, dashArray: '10 4 2 4' };
    case 'console':
      return { strokeWidth: 2.2, dashArray: '2 4' };
    case 'coaxial':
      return { strokeWidth: 3.5, dashArray: '8 3' };
    case 'dsl':
      return { strokeWidth: 2.2, dashArray: '5 3' };
    case 'wireless':
      return { strokeWidth: 2.2, dashArray: '3 5' };
    case 'pon-feeder':
      return { strokeWidth: 4.5, hasOpticalCore: true };
    case 'pon-distribution':
      return { strokeWidth: 3.5, dashArray: '12 3', hasOpticalCore: true };
    case 'pon-drop':
      return { strokeWidth: 2.6, dashArray: '6 2', hasOpticalCore: true };
    default:
      return { strokeWidth: 2.5 };
  }
}

export function WorkspaceCableLayer({
  devices,
  connections,
  previewEndWorld,
  onCableContextMenu,
}: WorkspaceCableLayerProps) {
  const [hoveredConnectionId, setHoveredConnectionId] = useState<string | null>(null);

  const selectedConnectionId = useSelectionStore((state) => state.selectedConnectionId);
  const selectConnection = useSelectionStore((state) => state.selectConnection);

  const activeCableType = useWorkspaceStore((state) => state.activeCableType);
  const pendingConnectionSource = useWorkspaceStore(
    (state) => state.pendingConnectionSource,
  );
  const cableDragPreview = useWorkspaceStore((state) => state.cableDragPreview);
  const reconnectingEndpoint = useWorkspaceStore((state) => state.reconnectingEndpoint);
  const setPreviewModelId = useWorkspaceStore((state) => state.setPreviewModelId);

  const showInterfaceLabels = usePreferencesStore(
    (state) => state.preferences.showInterfaceLabels,
  );
  const showLinkMetrics = usePreferencesStore((state) => state.preferences.showLinkMetrics);
  const snapToGrid = usePreferencesStore((state) => state.preferences.snapToGrid);
  const gridSizePx = usePreferencesStore((state) => state.preferences.gridSizePx);

  const setConnectionBendPointsLive = useProjectsStore(
    (state) => state.setConnectionBendPointsLive,
  );
  const commitTopologySnapshot = useProjectsStore(
    (state) => state.commitTopologySnapshot,
  );
  const resetConnectionRouting = useProjectsStore(
    (state) => state.resetConnectionRouting,
  );

  const simHops = useSimulationStore((state) => state.hops);
  const currentHopIndex = useSimulationStore((state) => state.currentHopIndex);
  const selectedHopIndex = useSimulationStore((state) => state.selectedHopIndex);

  const deviceMap = new Map(devices.map((d) => [d.id, d]));

  const effectiveHopIdx =
    selectedHopIndex !== null ? selectedHopIndex : currentHopIndex;
  const activeHop =
    effectiveHopIdx >= 0 && effectiveHopIdx < simHops.length
      ? simHops[effectiveHopIdx]
      : undefined;

  const hopAccentColor =
    activeHop?.action === 'dropped'
      ? '#EF4444'
      : activeHop?.action === 'delivered'
        ? '#10B981'
        : '#0EA5E9';

  const startBendPointDrag = (
    event: ReactPointerEvent<SVGCircleElement>,
    connection: Connection,
    bendIndex: number,
    isNewMidpoint: boolean,
    initialWorldPoint: CanvasPoint,
  ) => {
    if (event.button !== 0) return;
    event.stopPropagation();

    const activeProject = useProjectsStore.getState().activeProject;
    if (!activeProject) return;

    const beforeSnapshot = {
      devices: activeProject.devices,
      connections: activeProject.connections,
    };

    const existingPoints = connection.bendPoints ? [...connection.bendPoints] : [];
    const targetPoints = isNewMidpoint
      ? [initialWorldPoint]
      : existingPoints.length > 0
        ? existingPoints
        : [initialWorldPoint];
    const activeIndex = isNewMidpoint ? 0 : bendIndex;

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startPoint = targetPoints[activeIndex];
    let hasMoved = false;

    const handleMove = (moveEvent: PointerEvent) => {
      const dist = Math.hypot(
        moveEvent.clientX - startClientX,
        moveEvent.clientY - startClientY,
      );
      if (!hasMoved && dist < 2) return;
      hasMoved = true;

      const zoom = useWorkspaceStore.getState().viewport.zoom;
      let nextX = startPoint.x + (moveEvent.clientX - startClientX) / zoom;
      let nextY = startPoint.y + (moveEvent.clientY - startClientY) / zoom;

      if (snapToGrid) {
        const step = Math.max(4, gridSizePx);
        nextX = Math.round(nextX / step) * step;
        nextY = Math.round(nextY / step) * step;
      }

      const updated = [...targetPoints];
      updated[activeIndex] = { x: Math.round(nextX), y: Math.round(nextY) };
      setConnectionBendPointsLive(connection.id, updated);
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      if (hasMoved) {
        commitTopologySnapshot(beforeSnapshot);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  // Preview cable during click-to-connect, drag-to-connect, or reconnect endpoint
  const previewSourceEndpoint =
    cableDragPreview?.source ??
    reconnectingEndpoint?.anchor ??
    pendingConnectionSource;
  const previewSourceDevice = previewSourceEndpoint
    ? deviceMap.get(previewSourceEndpoint.deviceId)
    : undefined;

  const previewCableType = reconnectingEndpoint
    ? connections.find((c) => c.id === reconnectingEndpoint.connectionId)?.cableType ??
      activeCableType
    : activeCableType;
  const previewStroke = getCableStrokeProps(previewCableType);

  const previewStart =
    previewSourceDevice && previewEndWorld
      ? getPortEdgeOffsetPoint(previewSourceDevice, previewEndWorld)
      : null;

  return (
    <svg
      aria-label="Topology connections"
      viewBox={`${WORKSPACE_WORLD_BOUNDS.minX} ${WORKSPACE_WORLD_BOUNDS.minY} ${WORKSPACE_WORLD_BOUNDS.width} ${WORKSPACE_WORLD_BOUNDS.height}`}
      style={{
        left: `${WORKSPACE_WORLD_BOUNDS.minX}px`,
        top: `${WORKSPACE_WORLD_BOUNDS.minY}px`,
        width: `${WORKSPACE_WORLD_BOUNDS.width}px`,
        height: `${WORKSPACE_WORLD_BOUNDS.height}px`,
      }}
      className="pointer-events-none absolute overflow-visible"
    >
      {connections.map((conn) => {
        const srcDevice = deviceMap.get(conn.source.deviceId);
        const dstDevice = deviceMap.get(conn.target.deviceId);
        if (!srcDevice || !dstDevice) return null;

        const srcIface = srcDevice.interfaces.find((i) => i.id === conn.source.interfaceId);
        const dstIface = dstDevice.interfaces.find((i) => i.id === conn.target.interfaceId);
        if (!srcIface || !dstIface) return null;

        const geom = computeCablePathGeometry(srcDevice, dstDevice, conn);
        const strokeColor = STATUS_COLORS[conn.status];
        const strokeProps = getCableStrokeProps(conn.cableType);
        const cableMeta = getCableDescriptor(conn.cableType);
        const isSelected = selectedConnectionId === conn.id;
        const isHovered = hoveredConnectionId === conn.id;
        const showLabel =
          isSelected || isHovered || showLinkMetrics || showInterfaceLabels;

        const displayLabel = conn.label
          ? `${conn.label} · ${STATUS_LABELS[conn.status]}`
          : `${srcIface.name} ↔ ${dstIface.name} · ${cableMeta.shortLabel}`;

        return (
          <g
            key={conn.id}
            data-connection-id={conn.id}
            data-connection-status={conn.status}
            className="pointer-events-auto"
          >
            {/* Active Simulation Hop Link Highlight (only when physical/wireless link is active) */}
            {activeHop?.connectionId === conn.id && conn.status === 'active' && (
              <path
                d={geom.path}
                fill="none"
                stroke={hopAccentColor}
                strokeOpacity={0.45}
                strokeWidth={strokeProps.strokeWidth + 6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Selection / Hover Halo */}
            {(isSelected || isHovered) && (
              <path
                d={geom.path}
                fill="none"
                stroke="#0EA5E9"
                strokeOpacity={isSelected ? 0.32 : 0.18}
                strokeWidth={strokeProps.strokeWidth + 8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Primary Cable Path */}
            <path
              d={geom.path}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokeProps.strokeWidth}
              strokeDasharray={strokeProps.dashArray}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Optical Inner Core Highlight for Fiber & GPON */}
            {strokeProps.hasOpticalCore && (
              <path
                d={geom.path}
                fill="none"
                stroke="#E0F2FE"
                strokeOpacity={0.85}
                strokeWidth={1.1}
                strokeDasharray={strokeProps.dashArray}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Crossover Secondary Pattern */}
            {strokeProps.isCrossover && (
              <path
                d={geom.path}
                fill="none"
                stroke="#F8FAFC"
                strokeOpacity={0.75}
                strokeWidth={1.2}
                strokeDasharray="4 6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Endpoint Port Termination Dots */}
            <circle
              cx={geom.start.x}
              cy={geom.start.y}
              r={4}
              fill={strokeColor}
              stroke="#0F172A"
              strokeWidth={1.2}
            />
            <circle
              cx={geom.end.x}
              cy={geom.end.y}
              r={4}
              fill={strokeColor}
              stroke="#0F172A"
              strokeWidth={1.2}
            />

            {/* Wide Hit Area */}
            <path
              d={geom.path}
              fill="none"
              stroke="transparent"
              strokeWidth={18}
              className="cursor-pointer"
              onPointerEnter={() => setHoveredConnectionId(conn.id)}
              onPointerLeave={() =>
                setHoveredConnectionId((prev) => (prev === conn.id ? null : prev))
              }
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                setPreviewModelId(null);
                selectConnection(conn.id);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                selectConnection(conn.id);
                onCableContextMenu(e, conn);
              }}
            >
              <title>
                {`${srcDevice.name} (${srcIface.name}) ↔ ${dstDevice.name} (${dstIface.name}) · ${cableMeta.label} · ${STATUS_LABELS[conn.status]}`}
              </title>
            </path>

            {/* Cable Label */}
            {showLabel && (
              <g
                transform={`translate(${geom.labelPoint.x}, ${geom.labelPoint.y - 12})`}
                className="pointer-events-none"
              >
                <rect
                  x={-Math.min(130, displayLabel.length * 3.3 + 12)}
                  y={-10}
                  width={Math.min(260, displayLabel.length * 6.6 + 24)}
                  height={20}
                  rx={5}
                  fill="#0F172A"
                  fillOpacity={0.9}
                  stroke={isSelected ? '#38BDF8' : strokeColor}
                  strokeWidth={1}
                />
                <text
                  x={0}
                  y={3.5}
                  textAnchor="middle"
                  fill="#F8FAFC"
                  fontSize={10}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {displayLabel}
                </text>
              </g>
            )}

            {/* Bend Point Handles when Cable is Selected */}
            {isSelected &&
              (geom.effectiveBendPoints.length > 0 ? (
                geom.effectiveBendPoints.map((pt, idx) => (
                  <circle
                    key={`bp-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={6}
                    fill="#38BDF8"
                    stroke="#0F172A"
                    strokeWidth={1.5}
                    className="cursor-move"
                    onPointerDown={(e) => startBendPointDrag(e, conn, idx, false, pt)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      resetConnectionRouting(conn.id);
                    }}
                  >
                    <title>Drag bend point · Double-click to reset auto-route</title>
                  </circle>
                ))
              ) : (
                <circle
                  cx={geom.labelPoint.x}
                  cy={geom.labelPoint.y}
                  r={5.5}
                  fill="#FFFFFF"
                  stroke="#0284C7"
                  strokeWidth={1.6}
                  className="cursor-move"
                  onPointerDown={(e) =>
                    startBendPointDrag(e, conn, 0, true, geom.labelPoint)
                  }
                >
                  <title>Drag to add cable bend point</title>
                </circle>
              ))}
          </g>
        );
      })}

      {/* Live Connection Drag / Click Preview Line */}
      {previewStart && previewEndWorld && (
        <g className="pointer-events-none" data-testid="cable-drag-preview">
          <line
            x1={previewStart.x}
            y1={previewStart.y}
            x2={previewEndWorld.x}
            y2={previewEndWorld.y}
            stroke="#0EA5E9"
            strokeWidth={Math.max(2.5, previewStroke.strokeWidth)}
            strokeDasharray="6 4"
            strokeLinecap="round"
          />
          <circle
            cx={previewStart.x}
            cy={previewStart.y}
            r={4.5}
            fill="#0EA5E9"
          />
          <circle
            cx={previewEndWorld.x}
            cy={previewEndWorld.y}
            r={4.5}
            fill="#38BDF8"
            fillOpacity={0.75}
          />
        </g>
      )}
      {/* Active Simulation Packet / Hop Indicator */}
      {activeHop && (() => {
        const candidateConn = activeHop.connectionId
          ? connections.find((c) => c.id === activeHop.connectionId)
          : undefined;
        // Never animate a packet along a disconnected or faulted connection
        const hopConn = candidateConn && candidateConn.status === 'active' ? candidateConn : undefined;
        const hopSrc = hopConn ? deviceMap.get(hopConn.source.deviceId) : undefined;
        const hopDst = hopConn ? deviceMap.get(hopConn.target.deviceId) : undefined;
        const hopDevice = deviceMap.get(activeHop.deviceId);
        const nextDevice = activeHop.nextDeviceId
          ? deviceMap.get(activeHop.nextDeviceId)
          : undefined;

        const connGeom =
          hopConn && hopSrc && hopDst
            ? computeCablePathGeometry(hopSrc, hopDst, hopConn)
            : null;

        const markerPoint = connGeom
          ? connGeom.labelPoint
          : hopDevice
            ? { x: hopDevice.position.x, y: hopDevice.position.y - 48 }
            : null;

        if (!markerPoint) return null;

        // Compute directional angle from transmitting device to receiving device along active cable
        let arrowAngleDeg: number | null = null;
        if (connGeom && hopConn) {
          const isForwardDir = activeHop.deviceId === hopConn.source.deviceId;
          const pFrom = isForwardDir ? connGeom.start : connGeom.end;
          const pTo = isForwardDir ? connGeom.end : connGeom.start;
          arrowAngleDeg = (Math.atan2(pTo.y - pFrom.y, pTo.x - pFrom.x) * 180) / Math.PI;
        }

        const pkt = activeHop.packetSnapshot;
        const dstDev = pkt.targetDeviceId ? deviceMap.get(pkt.targetDeviceId) : undefined;
        const dstLabel =
          dstDev?.hostname ??
          pkt.ipv4?.destinationIp ??
          pkt.arp?.targetIp ??
          pkt.ethernet?.destinationMac ??
          'local';
        const pktStatus = pkt.status ?? (activeHop.action === 'dropped' ? 'dropped' : activeHop.action === 'delivered' ? 'delivered' : 'in-transit');
        const pathDesc = nextDevice
          ? `${activeHop.deviceHostname}→${nextDevice.hostname}`
          : activeHop.deviceHostname;
        const labelText = `${activeHop.protocol} · ${pktStatus} · ${pathDesc} (Dst ${dstLabel})`;
        const boxWidth = Math.min(340, Math.max(170, labelText.length * 6.2 + 22));

        return (
          <g className="pointer-events-none" data-testid="simulation-hop-marker">
            {hopDevice && (
              <circle
                cx={hopDevice.position.x}
                cy={hopDevice.position.y}
                r={40}
                fill="none"
                stroke={hopAccentColor}
                strokeWidth={2}
                strokeDasharray="5 4"
                strokeOpacity={0.85}
              />
            )}
            {arrowAngleDeg !== null ? (
              <g transform={`translate(${markerPoint.x}, ${markerPoint.y}) rotate(${arrowAngleDeg})`}>
                <polygon
                  points="-8,-6 10,0 -8,6 -4,0"
                  fill={hopAccentColor}
                  stroke="#0F172A"
                  strokeWidth={1.5}
                />
              </g>
            ) : (
              <circle
                cx={markerPoint.x}
                cy={markerPoint.y}
                r={6}
                fill={hopAccentColor}
                stroke="#0F172A"
                strokeWidth={1.6}
              />
            )}
            <g transform={`translate(${markerPoint.x}, ${markerPoint.y - 22})`}>
              <rect
                x={-boxWidth / 2}
                y={-10}
                width={boxWidth}
                height={20}
                rx={4}
                fill="#0F172A"
                fillOpacity={0.94}
                stroke={hopAccentColor}
                strokeWidth={1.2}
              />
              <text
                x={0}
                y={3.5}
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize={10}
                fontWeight={600}
                fontFamily="JetBrains Mono, monospace"
              >
                {labelText}
              </text>
            </g>
          </g>
        );
      })()}
    </svg>
  );
}
