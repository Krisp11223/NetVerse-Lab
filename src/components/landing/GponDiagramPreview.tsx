const OPTICAL_STAGES = [
  {
    stage: 'OLT PON Port',
    spec: 'Class B+ SFP · +3.5 dBm TX',
    delta: '0.0 dB',
    tone: 'text-sky-600 dark:text-sky-400',
  },
  {
    stage: 'Feeder Fiber (8.4 km)',
    spec: 'G.652D Single-Mode · 0.35 dB/km',
    delta: '-2.94 dB',
    tone: 'text-slate-600 dark:text-slate-300',
  },
  {
    stage: '1:16 PLC Splitter',
    spec: 'Passive Optical Split + Splices',
    delta: '-14.20 dB',
    tone: 'text-amber-600 dark:text-amber-400',
  },
  {
    stage: 'Drop Fiber & ONT RX',
    spec: '1.2 km Drop · Sensitivity -28.0 dBm',
    delta: '-14.84 dBm',
    tone: 'text-emerald-600 dark:text-emerald-400',
  },
] as const;

export function GponDiagramPreview() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Optical Distribution Network (ODN) Power Budget
        </span>
        <span className="font-mono text-xs tabular-nums text-cyan-600 dark:text-cyan-400">
          1490 nm Downstream · 1310 nm Upstream
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {OPTICAL_STAGES.map((item, idx) => (
          <div
            key={item.stage}
            className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#0B1120]"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Stage 0{idx + 1}</span>
              <span className={`font-mono font-semibold tabular-nums ${item.tone}`}>
                {item.delta}
              </span>
            </div>
            <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {item.stage}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {item.spec}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
