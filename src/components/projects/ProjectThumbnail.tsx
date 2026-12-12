import type { NetworkProject } from '../../types';

export interface ProjectThumbnailProps {
  project: NetworkProject;
}

export function ProjectThumbnail({ project }: ProjectThumbnailProps) {
  const deviceCount = project.devices.length;
  const connectionCount = project.connections.length;

  const width = 320;
  const height = 128;
  const padX = 36;
  const padY = 24;

  let projectedDevices: Array<{ id: string; x: number; y: number; label: string }> = [];
  let projectedLinks: Array<{ id: string; x1: number; y1: number; x2: number; y2: number }> = [];

  if (deviceCount > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const dev of project.devices) {
      minX = Math.min(minX, dev.position.x);
      maxX = Math.max(maxX, dev.position.x);
      minY = Math.min(minY, dev.position.y);
      maxY = Math.max(maxY, dev.position.y);
    }
    const spanX = Math.max(120, maxX - minX);
    const spanY = Math.max(80, maxY - minY);
    const scale = Math.min((width - padX * 2) / spanX, (height - padY * 2) / spanY);
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const coordsById = new Map<string, { x: number; y: number }>();
    projectedDevices = project.devices.map((dev) => {
      const px = Math.round(width / 2 + (dev.position.x - midX) * scale);
      const py = Math.round(height / 2 + (dev.position.y - midY) * scale);
      coordsById.set(dev.id, { x: px, y: py });
      return {
        id: dev.id,
        x: px,
        y: py,
        label: dev.hostname.slice(0, 9),
      };
    });

    projectedLinks = project.connections
      .map((conn) => {
        const src = coordsById.get(conn.source.deviceId);
        const dst = coordsById.get(conn.target.deviceId);
        if (!src || !dst) return null;
        return {
          id: conn.id,
          x1: src.x,
          y1: src.y,
          x2: dst.x,
          y2: dst.y,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }

  return (
    <div className="relative h-32 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-[#0B1120]">
      <svg
        viewBox="0 0 320 128"
        className="h-full w-full"
        role="img"
        aria-label={`Topology preview for ${project.metadata.name}`}
      >
        <defs>
          <pattern
            id={`grid-${project.metadata.id}`}
            width="16"
            height="16"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r="0.9" className="fill-slate-300/70 dark:fill-slate-800" />
          </pattern>
        </defs>
        <rect width="320" height="128" fill={`url(#grid-${project.metadata.id})`} />

        {deviceCount === 0 ? (
          <g>
            <rect
              x="92"
              y="40"
              width="136"
              height="48"
              rx="6"
              strokeDasharray="4 3"
              className="fill-white/70 stroke-slate-300 dark:fill-slate-900/60 dark:stroke-slate-700"
              strokeWidth="1.2"
            />
            <text
              x="160"
              y="61"
              textAnchor="middle"
              className="text-[10px] font-medium fill-slate-500 dark:fill-slate-400"
            >
              Empty Topology Canvas
            </text>
            <text
              x="160"
              y="76"
              textAnchor="middle"
              className="font-mono text-[9px] fill-slate-400 dark:fill-slate-500"
            >
              0 devices · 0 links
            </text>
          </g>
        ) : (
          <g>
            {projectedLinks.map((link) => (
              <line
                key={link.id}
                x1={link.x1}
                y1={link.y1}
                x2={link.x2}
                y2={link.y2}
                stroke="#0EA5E9"
                strokeOpacity="0.65"
                strokeWidth="1.5"
              />
            ))}
            {projectedDevices.map((node) => (
              <g key={node.id} transform={`translate(${node.x - 21}, ${node.y - 10})`}>
                <rect
                  width="42"
                  height="20"
                  rx="4"
                  className="fill-white stroke-sky-500/80 dark:fill-slate-900 dark:stroke-sky-500/70"
                  strokeWidth="1.1"
                />
                <text
                  x="21"
                  y="13"
                  textAnchor="middle"
                  className="font-mono text-[7px] fill-slate-700 dark:fill-slate-200"
                >
                  {node.label}
                </text>
              </g>
            ))}
          </g>
        )}
      </svg>

      <div className="pointer-events-none absolute bottom-2 right-2 rounded bg-white/90 px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-600 border border-slate-200 dark:bg-slate-900/90 dark:text-slate-300 dark:border-slate-700">
        {deviceCount} {deviceCount === 1 ? 'device' : 'devices'} · {connectionCount}{' '}
        {connectionCount === 1 ? 'link' : 'links'}
      </div>
    </div>
  );
}
