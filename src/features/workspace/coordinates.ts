import type { WorkspaceViewport } from '../../types';

export interface CanvasPoint {
  x: number;
  y: number;
}

export const WORKSPACE_WORLD_BOUNDS = {
  minX: -1200,
  maxX: 1200,
  minY: -800,
  maxY: 800,
  width: 2400,
  height: 1600,
} as const;

export function screenToWorld(
  screenPoint: CanvasPoint,
  viewportSize: { width: number; height: number },
  viewport: WorkspaceViewport,
): CanvasPoint {
  const centerX = viewportSize.width / 2;
  const centerY = viewportSize.height / 2;
  return {
    x: (screenPoint.x - centerX - viewport.panX) / viewport.zoom,
    y: (screenPoint.y - centerY - viewport.panY) / viewport.zoom,
  };
}

export function worldToScreen(
  worldPoint: CanvasPoint,
  viewportSize: { width: number; height: number },
  viewport: WorkspaceViewport,
): CanvasPoint {
  const centerX = viewportSize.width / 2;
  const centerY = viewportSize.height / 2;
  return {
    x: worldPoint.x * viewport.zoom + centerX + viewport.panX,
    y: worldPoint.y * viewport.zoom + centerY + viewport.panY,
  };
}
