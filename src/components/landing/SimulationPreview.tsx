const SIMULATION_STEPS = [
  {
    hop: '01',
    node: 'WS-ENG-01',
    layer: 'L2 / L3 Origin',
    detail: 'ARP resolve gateway 10.24.10.1 · ICMP Echo Request',
    latency: '0.12 ms',
    state: 'Nominal',
  },
  {
    hop: '02',
    node: 'SW-DIST-01',
    layer: '802.1Q Trunk',
    detail: 'VLAN 10 ingress · MAC table forward to port gi-0/1',
    latency: '0.38 ms',
    state: 'Nominal',
  },
  {
    hop: '03',
    node: 'CR-CORE-01',
    layer: 'OSPF Routing',
    detail: 'Route lookup 10.24.20.0/24 via next-hop 10.24.0.2',
    latency: '0.74 ms',
    state: 'Nominal',
  },
  {
    hop: '04',
    node: 'FW-EDGE-01',
    layer: 'Policy Inspection',
    detail: 'Zone policy PERMIT_ENG_TO_DMZ matched · TTL 61',
    latency: '1.15 ms',
    state: 'Delivered',
  },
] as const;

export function SimulationPreview() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-900 dark:text-slate-100">
          <span>Packet Trace Blueprint</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span className="font-mono text-slate-500 dark:text-slate-400">ICMP 10.24.10.12 → 10.24.20.10</span>
        </div>
        <span className="font-mono text-xs tabular-nums text-emerald-600 dark:text-emerald-400">
          4 Hops · 0 Drops
        </span>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {SIMULATION_STEPS.map((step) => (
          <div
            key={step.hop}
            className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-12 sm:items-center sm:gap-4"
          >
            <div className="sm:col-span-3 flex items-center gap-2.5">
              <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                {step.hop}
              </span>
              <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {step.node}
              </span>
            </div>
            <div className="sm:col-span-2 text-xs text-slate-500 dark:text-slate-400">
              {step.layer}
            </div>
            <div className="sm:col-span-5 text-xs text-slate-700 dark:text-slate-300">
              {step.detail}
            </div>
            <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-3">
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {step.latency}
              </span>
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {step.state}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
