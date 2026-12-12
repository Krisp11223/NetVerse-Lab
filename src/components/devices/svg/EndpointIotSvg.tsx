import type { DeviceIllustrationId } from '../../../types';

interface SvgArtProps {
  illustrationId: DeviceIllustrationId;
  ledFill: string;
}

export function EndpointIotSvg({ illustrationId, ledFill }: SvgArtProps) {
  switch (illustrationId) {
    case 'endpoint-pc':
    case 'endpoint-workstation': {
      const isWorkstation = illustrationId === 'endpoint-workstation';
      return (
        <g>
          {/* Monitor */}
          <rect x="26" y="18" width="66" height="44" rx="3" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="31" y="23" width="56" height="32" rx="1.5" className="fill-sky-950/70 stroke-sky-500/40" strokeWidth="1" />
          <path d="M52 62H66L69 72H49L52 62Z" className="fill-slate-600" />
          <rect x="44" y="72" width="30" height="3.5" rx="1.5" className="fill-slate-500" />
          {/* System Tower */}
          <rect x="102" y="20" width="32" height="56" rx="3" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="108" y="27" width="20" height="4" rx="1" className="fill-slate-700" />
          <rect x="108" y="34" width="20" height="4" rx="1" className="fill-slate-700" />
          {isWorkstation && <rect x="108" y="41" width="20" height="4" rx="1" className="fill-sky-500/40" />}
          <circle cx="118" cy="65" r="2.8" fill={ledFill} />
        </g>
      );
    }

    case 'endpoint-laptop':
      return (
        <g>
          <rect x="34" y="20" width="92" height="48" rx="3" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="40" y="25" width="80" height="38" rx="1.5" className="fill-sky-950/70 stroke-sky-500/40" strokeWidth="1" />
          <path d="M24 68H136L142 76H18L24 68Z" className="fill-slate-700 stroke-slate-500" strokeWidth="1.2" />
          <rect x="68" y="70" width="24" height="3" rx="1" className="fill-slate-500" />
          <circle cx="128" cy="72" r="2.2" fill={ledFill} />
        </g>
      );

    case 'endpoint-server':
      return (
        <g>
          <rect x="20" y="28" width="120" height="40" rx="4" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900 dark:stroke-slate-700" strokeWidth="1.5" />
          {[28, 46, 64, 82].map((x) => (
            <rect key={x} x={x} y="37" width="14" height="22" rx="1.5" className="fill-slate-950 stroke-slate-700" strokeWidth="1" />
          ))}
          <rect x="104" y="38" width="20" height="8" rx="1" className="fill-slate-950 stroke-sky-500/70" strokeWidth="1" />
          <circle cx="130" cy="42" r="2.5" fill={ledFill} />
        </g>
      );

    case 'endpoint-printer':
      return (
        <g>
          <rect x="48" y="16" width="64" height="20" rx="2" className="fill-white stroke-slate-400 dark:fill-slate-200" strokeWidth="1.3" />
          <rect x="28" y="34" width="104" height="32" rx="4" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="44" y="54" width="72" height="22" rx="2" className="fill-slate-100 stroke-slate-400 dark:fill-slate-300" strokeWidth="1.2" />
          <line x1="54" y1="62" x2="106" y2="62" stroke="#64748B" strokeWidth="1.2" />
          <line x1="54" y1="68" x2="94" y2="68" stroke="#64748B" strokeWidth="1.2" />
          <circle cx="118" cy="44" r="2.6" fill={ledFill} />
        </g>
      );

    case 'endpoint-voip':
      return (
        <g>
          <rect x="34" y="22" width="92" height="54" rx="5" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          {/* Handset */}
          <rect x="40" y="27" width="18" height="44" rx="4" className="fill-slate-700 stroke-slate-500" strokeWidth="1.2" />
          {/* LCD Display */}
          <rect x="64" y="28" width="54" height="20" rx="2" className="fill-sky-950/80 stroke-sky-400/60" strokeWidth="1" />
          {/* Keypad */}
          <g className="fill-slate-600">
            <rect x="66" y="53" width="10" height="5" rx="1" />
            <rect x="80" y="53" width="10" height="5" rx="1" />
            <rect x="94" y="53" width="10" height="5" rx="1" />
            <rect x="66" y="61" width="10" height="5" rx="1" />
            <rect x="80" y="61" width="10" height="5" rx="1" />
            <rect x="94" y="61" width="10" height="5" rx="1" />
          </g>
          <circle cx="114" cy="64" r="2.4" fill={ledFill} />
        </g>
      );

    case 'endpoint-smartphone':
      return (
        <g>
          <rect x="58" y="14" width="44" height="68" rx="6" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="63" y="21" width="34" height="52" rx="2.5" className="fill-sky-950/75 stroke-sky-500/40" strokeWidth="1" />
          <line x1="74" y1="17.5" x2="86" y2="17.5" stroke="#64748B" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="80" cy="77" r="2.2" fill={ledFill} />
        </g>
      );

    case 'endpoint-tablet':
      return (
        <g>
          <rect x="38" y="18" width="84" height="60" rx="6" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="44" y="24" width="72" height="48" rx="2.5" className="fill-sky-950/75 stroke-sky-500/40" strokeWidth="1" />
          <circle cx="119" cy="48" r="2.2" fill={ledFill} />
        </g>
      );

    case 'endpoint-camera':
    case 'iot-camera':
      return (
        <g>
          <rect x="26" y="52" width="10" height="22" rx="2" className="fill-slate-600" />
          <path d="M36 60H52L58 48" stroke="#64748B" strokeWidth="3" fill="none" />
          <rect x="48" y="26" width="66" height="32" rx="6" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <circle cx="102" cy="42" r="10" className="fill-slate-950 stroke-sky-400" strokeWidth="1.5" />
          <circle cx="102" cy="42" r="4" className="fill-sky-500/40" />
          <circle cx="62" cy="34" r="2.4" fill={ledFill} />
        </g>
      );

    case 'endpoint-thinclient':
      return (
        <g>
          <rect x="52" y="20" width="56" height="54" rx="4" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <line x1="62" y1="30" x2="98" y2="30" stroke="#38BDF8" strokeWidth="1.4" />
          <rect x="64" y="42" width="12" height="8" rx="1" className="fill-slate-950 stroke-sky-500/70" strokeWidth="1" />
          <rect x="82" y="42" width="12" height="8" rx="1" className="fill-slate-950 stroke-slate-600" strokeWidth="1" />
          <circle cx="80" cy="64" r="2.6" fill={ledFill} />
        </g>
      );

    case 'iot-light':
      return (
        <g>
          <circle cx="80" cy="38" r="18" className="fill-amber-400/20 stroke-amber-400" strokeWidth="1.6" />
          <path d="M72 54H88L85 68H75L72 54Z" className="fill-slate-700 stroke-slate-500" strokeWidth="1.3" />
          <circle cx="80" cy="38" r="5" fill={ledFill} />
        </g>
      );

    case 'iot-door':
      return (
        <g>
          <rect x="54" y="16" width="52" height="64" rx="4" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="61" y="23" width="38" height="50" rx="2" className="fill-slate-700/60 stroke-slate-500" strokeWidth="1" />
          <circle cx="91" cy="48" r="3" fill={ledFill} />
          <rect x="88" y="34" width="6" height="9" rx="1.5" className="fill-sky-500/30 stroke-sky-400" strokeWidth="1" />
        </g>
      );

    case 'iot-sensor-temp':
      return (
        <g>
          <rect x="56" y="18" width="48" height="58" rx="8" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <rect x="76" y="28" width="8" height="24" rx="4" className="fill-slate-950 stroke-sky-400" strokeWidth="1.2" />
          <circle cx="80" cy="57" r="7" className="fill-sky-500/25 stroke-sky-400" strokeWidth="1.2" />
          <circle cx="95" cy="27" r="2.3" fill={ledFill} />
        </g>
      );

    case 'iot-sensor-motion':
      return (
        <g>
          <rect x="52" y="20" width="56" height="56" rx="10" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <circle cx="80" cy="48" r="14" className="fill-cyan-500/15 stroke-cyan-400" strokeWidth="1.4" />
          <path d="M68 48H92M80 36V60" stroke="#06B6D4" strokeWidth="1" strokeDasharray="2 2" />
          <circle cx="97" cy="29" r="2.3" fill={ledFill} />
        </g>
      );

    case 'iot-fan':
      return (
        <g>
          <circle cx="80" cy="48" r="26" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.5" />
          <path d="M80 48C74 36 86 28 88 38C90 44 84 48 80 48Z" className="fill-sky-400/70" />
          <path d="M80 48C92 42 100 54 90 56C84 58 80 52 80 48Z" className="fill-sky-400/70" />
          <path d="M80 48C86 60 74 68 72 58C70 52 76 48 80 48Z" className="fill-sky-400/70" />
          <path d="M80 48C68 54 60 42 70 40C76 38 80 44 80 48Z" className="fill-sky-400/70" />
          <circle cx="80" cy="48" r="4" fill={ledFill} />
        </g>
      );

    case 'iot-thermostat':
      return (
        <g>
          <circle cx="80" cy="48" r="27" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900" strokeWidth="1.6" />
          <circle cx="80" cy="48" r="19" className="fill-sky-950/80 stroke-sky-400" strokeWidth="1.3" />
          <text x="80" y="52" textAnchor="middle" className="font-mono text-[11px] font-semibold fill-sky-300">22°C</text>
          <circle cx="80" cy="25" r="2.2" fill={ledFill} />
        </g>
      );

    case 'iot-gateway':
    case 'iot-controller':
      return (
        <g>
          <rect x="34" y="28" width="92" height="42" rx="6" className="fill-slate-800 stroke-cyan-500/70 dark:fill-slate-900" strokeWidth="1.5" />
          <circle cx="56" cy="49" r="8" className="fill-cyan-500/15 stroke-cyan-400" strokeWidth="1.2" />
          <line x1="64" y1="49" x2="84" y2="41" stroke="#38BDF8" strokeWidth="1.3" />
          <line x1="64" y1="49" x2="84" y2="57" stroke="#38BDF8" strokeWidth="1.3" />
          <circle cx="88" cy="41" r="4" className="fill-sky-400/70" />
          <circle cx="88" cy="57" r="4" className="fill-cyan-400/70" />
          <circle cx="114" cy="38" r="2.6" fill={ledFill} />
        </g>
      );

    default:
      return null;
  }
}
