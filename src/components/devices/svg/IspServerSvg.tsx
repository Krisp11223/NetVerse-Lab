import type { DeviceIllustrationId } from '../../../types';

interface SvgArtProps {
  illustrationId: DeviceIllustrationId;
  modelName: string;
  ledFill: string;
}

function getServerProtocolTag(modelName: string): string {
  const parts = modelName.split('-');
  return parts[parts.length - 1] ?? 'SRV';
}

export function IspServerSvg({ illustrationId, modelName, ledFill }: SvgArtProps) {
  switch (illustrationId) {
    case 'gpon-olt':
      return (
        <g>
          <rect x="12" y="20" width="8" height="56" rx="1.5" className="fill-slate-400 dark:fill-slate-600" />
          <rect x="140" y="20" width="8" height="56" rx="1.5" className="fill-slate-400 dark:fill-slate-600" />
          <rect x="20" y="18" width="120" height="60" rx="4" className="fill-slate-800 stroke-cyan-500/70 dark:fill-slate-900" strokeWidth="1.6" />
          {/* Line card bay */}
          <rect x="27" y="25" width="76" height="22" rx="2" className="fill-slate-950 stroke-slate-700" strokeWidth="1" />
          {[32, 41, 50, 59, 68, 77, 86, 95].map((x) => (
            <rect key={x} x={x} y="30" width="6" height="12" rx="1" className="fill-emerald-950 stroke-emerald-400" strokeWidth="0.9" />
          ))}
          {/* Uplink SFP+ */}
          <rect x="109" y="25" width="24" height="22" rx="2" className="fill-slate-950 stroke-cyan-400/70" strokeWidth="1" />
          <rect x="113" y="30" width="7" height="12" rx="1" className="fill-cyan-950 stroke-cyan-400" strokeWidth="0.9" />
          <rect x="123" y="30" width="7" height="12" rx="1" className="fill-cyan-950 stroke-cyan-400" strokeWidth="0.9" />
          {/* Control card */}
          <rect x="27" y="52" width="106" height="18" rx="2" className="fill-slate-950 stroke-slate-700" strokeWidth="1" />
          <text x="34" y="64" className="font-mono text-[8px] fill-cyan-300">OLT GPON</text>
          <circle cx="125" cy="61" r="2.7" fill={ledFill} />
        </g>
      );

    case 'gpon-onu':
    case 'gpon-ont': {
      const isOnt = illustrationId === 'gpon-ont';
      return (
        <g>
          <rect x="28" y="30" width="104" height="36" rx="5" className="fill-slate-800 stroke-cyan-500/70 dark:fill-slate-900" strokeWidth="1.5" />
          {/* SC/APC green fiber port */}
          <rect x="36" y="42" width="12" height="12" rx="1.5" className="fill-emerald-950 stroke-emerald-400" strokeWidth="1.2" />
          {/* UNI RJ45 ports */}
          {[56, 69, 82, 95].map((x) => (
            <rect key={x} x={x} y="43" width="10" height="10" rx="1" className="fill-slate-950 stroke-sky-500/70" strokeWidth="1" />
          ))}
          {isOnt && (
            <path d="M114 40C119 44 119 52 114 56" stroke="#38BDF8" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          )}
          <circle cx="122" cy="39" r="2.5" fill={ledFill} />
        </g>
      );
    }

    case 'gpon-splitter': {
      return (
        <g>
          {/* Input fiber */}
          <line x1="22" y1="48" x2="54" y2="48" stroke="#06B6D4" strokeWidth="2.2" />
          {/* Distribution lines */}
          {[24, 36, 48, 60, 72].map((y) => (
            <line key={y} x1="104" y1="48" x2="138" y2={y} stroke="#22D3EE" strokeWidth="1.4" />
          ))}
          {/* Passive PLC triangle/trapezoid */}
          <polygon
            points="54,28 106,18 106,78 54,68"
            className="fill-slate-800 stroke-cyan-400 dark:fill-slate-900"
            strokeWidth="1.6"
          />
          <text x="80" y="51" textAnchor="middle" className="font-mono text-[9px] font-semibold fill-cyan-300">
            {modelName.replace('NV-PLC-', '')}
          </text>
          <circle cx="98" cy="27" r="2.2" fill={ledFill} />
        </g>
      );
    }

    case 'gpon-odf':
      return (
        <g>
          <rect x="20" y="28" width="120" height="40" rx="4" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          {[28, 37, 46, 55, 64, 73, 82, 91, 100, 109, 118].map((x) => (
            <rect key={x} x={x} y="38" width="6" height="18" rx="1" className="fill-emerald-950 stroke-emerald-400" strokeWidth="0.9" />
          ))}
          <circle cx="131" cy="36" r="2.4" fill={ledFill} />
        </g>
      );

    case 'gpon-fdb':
    case 'gpon-termination':
      return (
        <g>
          <rect x="44" y="20" width="72" height="56" rx="6" className="fill-slate-800 stroke-cyan-500/70 dark:fill-slate-900" strokeWidth="1.5" />
          <line x1="80" y1="76" x2="80" y2="86" stroke="#06B6D4" strokeWidth="2" />
          <line x1="66" y1="76" x2="66" y2="86" stroke="#22D3EE" strokeWidth="1.4" />
          <line x1="94" y1="76" x2="94" y2="86" stroke="#22D3EE" strokeWidth="1.4" />
          <rect x="54" y="30" width="52" height="32" rx="3" className="fill-slate-950 stroke-slate-700" strokeWidth="1" />
          <circle cx="80" cy="46" r="7" className="fill-emerald-500/20 stroke-emerald-400" strokeWidth="1.3" />
          <circle cx="105" cy="27" r="2.3" fill={ledFill} />
        </g>
      );

    case 'isp-media-converter':
      return (
        <g>
          <rect x="34" y="32" width="92" height="32" rx="4" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="44" y="41" width="16" height="14" rx="1.5" className="fill-slate-950 stroke-sky-400" strokeWidth="1.1" />
          <path d="M68 48H92M87 43L92 48L87 53" stroke="#38BDF8" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="100" y="41" width="16" height="14" rx="1.5" className="fill-emerald-950 stroke-emerald-400" strokeWidth="1.1" />
          <circle cx="118" cy="38" r="2.2" fill={ledFill} />
        </g>
      );

    case 'isp-vdsl':
    case 'isp-docsis':
      return (
        <g>
          <rect x="30" y="30" width="100" height="36" rx="5" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <circle cx="46" cy="48" r="6" className="fill-slate-950 stroke-amber-400" strokeWidth="1.4" />
          <rect x="64" y="43" width="10" height="10" rx="1" className="fill-slate-950 stroke-sky-400" strokeWidth="1" />
          <rect x="78" y="43" width="10" height="10" rx="1" className="fill-slate-950 stroke-sky-400" strokeWidth="1" />
          <text x="96" y="51" className="font-mono text-[8px] fill-slate-300">
            {illustrationId === 'isp-vdsl' ? 'DSL' : 'COAX'}
          </text>
          <circle cx="121" cy="39" r="2.4" fill={ledFill} />
        </g>
      );

    case 'server-rack': {
      const protocolTag = getServerProtocolTag(modelName);
      return (
        <g>
          <rect x="14" y="24" width="7" height="48" rx="1.5" className="fill-slate-400 dark:fill-slate-600" />
          <rect x="139" y="24" width="7" height="48" rx="1.5" className="fill-slate-400 dark:fill-slate-600" />
          <rect x="21" y="22" width="118" height="52" rx="4" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900 dark:stroke-slate-700" strokeWidth="1.5" />
          {/* Drive bays */}
          {[28, 43, 58, 73].map((x) => (
            <rect key={x} x={x} y="30" width="12" height="22" rx="1.5" className="fill-slate-950 stroke-slate-700" strokeWidth="1" />
          ))}
          {/* Protocol module badge */}
          <rect x="92" y="30" width="40" height="16" rx="2" className="fill-sky-950/80 stroke-sky-500/70" strokeWidth="1" />
          <text x="112" y="41" textAnchor="middle" className="font-mono text-[8px] font-semibold fill-sky-300">
            {protocolTag}
          </text>
          {/* NICs & LED */}
          <rect x="28" y="57" width="12" height="9" rx="1" className="fill-slate-950 stroke-sky-500/80" strokeWidth="1" />
          <rect x="43" y="57" width="12" height="9" rx="1" className="fill-slate-950 stroke-sky-500/80" strokeWidth="1" />
          <circle cx="126" cy="60" r="2.8" fill={ledFill} />
        </g>
      );
    }

    default:
      return null;
  }
}
