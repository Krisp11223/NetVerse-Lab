export function TopologyIllustration() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs dark:border-slate-800 dark:bg-[#111827]">
      <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          <span>Enterprise &amp; GPON Reference Topology</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span className="font-mono text-slate-500 dark:text-slate-400">10.24.0.0/16</span>
        </div>
        <div className="hidden sm:flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 bg-sky-500" aria-hidden="true" />
            <span>10GbE Copper / Trunk</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 bg-cyan-500" aria-hidden="true" />
            <span>Single-Mode PON Fiber</span>
          </span>
        </div>
      </div>

      <svg
        viewBox="0 0 680 390"
        className="w-full h-auto select-none"
        role="img"
        aria-label="Network topology schematic showing edge firewall, core router, distribution switch, GPON OLT, optical splitter, ONT, and workstation endpoints"
      >
        <defs>
          <pattern id="nv-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" className="fill-slate-200 dark:fill-slate-800" />
          </pattern>
        </defs>

        <rect width="680" height="390" rx="8" className="fill-slate-50 dark:fill-[#0B1120]" />
        <rect width="680" height="390" rx="8" fill="url(#nv-grid)" />

        {/* Links */}
        <g strokeWidth="2" fill="none">
          {/* ISP Cloud to Edge Firewall */}
          <line x1="120" y1="68" x2="265" y2="68" stroke="#3B82F6" />
          {/* Edge Firewall to Core Router */}
          <line x1="340" y1="96" x2="340" y2="148" stroke="#3B82F6" />
          {/* Core Router to Distribution Switch */}
          <line x1="290" y1="184" x2="170" y2="236" stroke="#0EA5E9" />
          {/* Core Router to GPON OLT */}
          <line x1="390" y1="184" x2="510" y2="236" stroke="#06B6D4" />
          {/* Distribution Switch to Endpoints */}
          <line x1="130" y1="286" x2="88" y2="330" stroke="#64748B" />
          <line x1="190" y1="286" x2="232" y2="330" stroke="#64748B" />
          {/* GPON OLT to Splitter */}
          <line x1="510" y1="284" x2="510" y2="316" stroke="#06B6D4" strokeDasharray="5 3" />
          {/* Splitter to ONTs */}
          <line x1="488" y1="336" x2="412" y2="346" stroke="#06B6D4" />
          <line x1="532" y1="336" x2="600" y2="346" stroke="#06B6D4" />
        </g>

        {/* Link interface labels */}
        <g className="font-mono text-[10px] fill-slate-500 dark:fill-slate-400">
          <text x="172" y="59">ge-0/0/0</text>
          <text x="350" y="126">10G SFP+</text>
          <text x="195" y="206">trunk 10,20</text>
          <text x="456" y="206">uplink-10g</text>
          <text x="520" y="304">pon-0/1</text>
        </g>

        {/* Node: ISP Cloud */}
        <g transform="translate(36, 40)">
          <rect
            width="104"
            height="54"
            rx="8"
            className="fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-700"
            strokeWidth="1.5"
          />
          <text x="52" y="25" textAnchor="middle" className="text-[11px] font-semibold fill-slate-900 dark:fill-slate-100">
            WAN / ISP
          </text>
          <text x="52" y="40" textAnchor="middle" className="font-mono text-[10px] fill-slate-500 dark:fill-slate-400">
            AS 64512
          </text>
        </g>

        {/* Node: Edge Firewall */}
        <g transform="translate(265, 40)">
          <rect
            width="150"
            height="56"
            rx="8"
            className="fill-white stroke-amber-500/70 dark:fill-slate-900 dark:stroke-amber-500/60"
            strokeWidth="1.5"
          />
          <rect x="10" y="14" width="28" height="28" rx="5" className="fill-amber-500/15" />
          <path d="M24 19L31 22V28C31 32.5 28 35.5 24 37C20 35.5 17 32.5 17 28V22L24 19Z" stroke="#D97706" strokeWidth="1.5" fill="none" />
          <text x="48" y="26" className="text-[11px] font-semibold fill-slate-900 dark:fill-slate-100">
            FW-EDGE-01
          </text>
          <text x="48" y="41" className="font-mono text-[10px] fill-slate-500 dark:fill-slate-400">
            NAT · ACL · IPS
          </text>
        </g>

        {/* Node: Core Router */}
        <g transform="translate(265, 148)">
          <rect
            width="150"
            height="56"
            rx="8"
            className="fill-white stroke-sky-600 dark:fill-slate-900 dark:stroke-sky-500"
            strokeWidth="1.5"
          />
          <circle cx="24" cy="28" r="13" className="fill-sky-500/15 stroke-sky-500" strokeWidth="1.5" />
          <path d="M18 28H30M24 22V34" stroke="#0EA5E9" strokeWidth="1.5" strokeLinecap="round" />
          <text x="48" y="26" className="text-[11px] font-semibold fill-slate-900 dark:fill-slate-100">
            CR-CORE-01
          </text>
          <text x="48" y="41" className="font-mono text-[10px] fill-slate-500 dark:fill-slate-400">
            OSPF Area 0
          </text>
        </g>

        {/* Node: Distribution Switch */}
        <g transform="translate(86, 234)">
          <rect
            width="154"
            height="52"
            rx="8"
            className="fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-700"
            strokeWidth="1.5"
          />
          <rect x="10" y="15" width="26" height="22" rx="4" className="fill-sky-500/15 stroke-sky-500" strokeWidth="1.3" />
          <path d="M16 23H30M16 29H30" stroke="#0EA5E9" strokeWidth="1.4" strokeLinecap="round" />
          <text x="46" y="24" className="text-[11px] font-semibold fill-slate-900 dark:fill-slate-100">
            SW-DIST-01
          </text>
          <text x="46" y="38" className="font-mono text-[10px] fill-slate-500 dark:fill-slate-400">
            VLAN 10 · 20 · 99
          </text>
        </g>

        {/* Node: GPON OLT */}
        <g transform="translate(435, 234)">
          <rect
            width="150"
            height="52"
            rx="8"
            className="fill-white stroke-cyan-600/80 dark:fill-slate-900 dark:stroke-cyan-500/70"
            strokeWidth="1.5"
          />
          <rect x="10" y="15" width="26" height="22" rx="4" className="fill-cyan-500/15 stroke-cyan-500" strokeWidth="1.3" />
          <circle cx="19" cy="26" r="2.2" fill="#06B6D4" />
          <circle cx="27" cy="26" r="2.2" fill="#06B6D4" />
          <text x="46" y="24" className="text-[11px] font-semibold fill-slate-900 dark:fill-slate-100">
            OLT-GPON-01
          </text>
          <text x="46" y="38" className="font-mono text-[10px] fill-slate-500 dark:fill-slate-400">
            1490nm / 1310nm
          </text>
        </g>

        {/* Node: Endpoints */}
        <g transform="translate(36, 326)">
          <rect
            width="104"
            height="42"
            rx="6"
            className="fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-700"
            strokeWidth="1.3"
          />
          <text x="52" y="19" textAnchor="middle" className="text-[10px] font-semibold fill-slate-900 dark:fill-slate-100">
            WS-ENG-01
          </text>
          <text x="52" y="32" textAnchor="middle" className="font-mono text-[9px] fill-slate-500 dark:fill-slate-400">
            10.24.10.12
          </text>
        </g>

        <g transform="translate(180, 326)">
          <rect
            width="104"
            height="42"
            rx="6"
            className="fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-700"
            strokeWidth="1.3"
          />
          <text x="52" y="19" textAnchor="middle" className="text-[10px] font-semibold fill-slate-900 dark:fill-slate-100">
            SRV-AUTH-01
          </text>
          <text x="52" y="32" textAnchor="middle" className="font-mono text-[9px] fill-slate-500 dark:fill-slate-400">
            10.24.20.10
          </text>
        </g>

        {/* Node: Splitter */}
        <g transform="translate(474, 314)">
          <polygon
            points="36,2 70,22 36,42 2,22"
            className="fill-white stroke-cyan-500 dark:fill-slate-900 dark:stroke-cyan-400"
            strokeWidth="1.4"
          />
          <text x="36" y="25" textAnchor="middle" className="font-mono text-[10px] font-semibold fill-slate-900 dark:fill-slate-100">
            1:16
          </text>
        </g>

        {/* Node: ONTs */}
        <g transform="translate(332, 330)">
          <rect
            width="84"
            height="40"
            rx="6"
            className="fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-700"
            strokeWidth="1.3"
          />
          <text x="42" y="18" textAnchor="middle" className="text-[10px] font-semibold fill-slate-900 dark:fill-slate-100">
            ONT-01
          </text>
          <text x="42" y="31" textAnchor="middle" className="font-mono text-[9px] fill-emerald-600 dark:fill-emerald-400">
            -18.2 dBm
          </text>
        </g>

        <g transform="translate(560, 330)">
          <rect
            width="84"
            height="40"
            rx="6"
            className="fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-700"
            strokeWidth="1.3"
          />
          <text x="42" y="18" textAnchor="middle" className="text-[10px] font-semibold fill-slate-900 dark:fill-slate-100">
            ONT-02
          </text>
          <text x="42" y="31" textAnchor="middle" className="font-mono text-[9px] fill-emerald-600 dark:fill-emerald-400">
            -19.1 dBm
          </text>
        </g>
      </svg>
    </div>
  );
}
