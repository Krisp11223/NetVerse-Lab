import type { DeviceIllustrationId } from '../../../types';

interface SvgArtProps {
  illustrationId: DeviceIllustrationId;
  ledFill: string;
  accentStroke: string;
}

export function NetworkHardwareSvg({ illustrationId, ledFill, accentStroke }: SvgArtProps) {
  switch (illustrationId) {
    case 'router-standard':
    case 'router-enterprise':
    case 'router-core': {
      const isCore = illustrationId === 'router-core';
      const isEnterprise = illustrationId === 'router-enterprise';
      return (
        <g>
          {/* Rack ears */}
          <rect x="14" y={isCore ? 22 : 30} width="8" height={isCore ? 52 : 36} rx="1.5" className="fill-slate-400 dark:fill-slate-600" />
          <rect x="138" y={isCore ? 22 : 30} width="8" height={isCore ? 52 : 36} rx="1.5" className="fill-slate-400 dark:fill-slate-600" />
          {/* Main chassis */}
          <rect
            x="22"
            y={isCore ? 20 : 28}
            width="116"
            height={isCore ? 56 : 40}
            rx="4"
            className="fill-slate-800 stroke-slate-600 dark:fill-slate-900 dark:stroke-slate-700"
            strokeWidth="1.5"
          />
          {/* Top accent line */}
          <line x1="28" y1={isCore ? 26 : 34} x2="132" y2={isCore ? 26 : 34} stroke={accentStroke} strokeWidth="1.5" />
          {/* Ventilation slots */}
          <g className="fill-slate-600 dark:fill-slate-700">
            <rect x="28" y="39" width="22" height="3" rx="1" />
            <rect x="28" y="45" width="22" height="3" rx="1" />
            <rect x="28" y="51" width="22" height="3" rx="1" />
          </g>
          {/* SFP+ / QSFP cages */}
          <g className="fill-slate-950 stroke-cyan-500/70" strokeWidth="1">
            <rect x="58" y="38" width="12" height="9" rx="1.5" />
            <rect x="73" y="38" width="12" height="9" rx="1.5" />
            {(isEnterprise || isCore) && <rect x="88" y="38" width="12" height="9" rx="1.5" />}
            {isCore && <rect x="103" y="38" width="12" height="9" rx="1.5" />}
          </g>
          {/* Copper RJ45 ports */}
          <g className="fill-slate-950 stroke-sky-500/70" strokeWidth="1">
            <rect x="58" y="51" width="10" height="8" rx="1" />
            <rect x="71" y="51" width="10" height="8" rx="1" />
            <rect x="84" y="51" width="10" height="8" rx="1" />
            <rect x="97" y="51" width="10" height="8" rx="1" />
          </g>
          {/* Console port */}
          <rect x="118" y="51" width="10" height="8" rx="1" className="fill-sky-900/80 stroke-sky-400" strokeWidth="1" />
          {/* Status LED */}
          <circle cx="126" cy="39" r="2.8" fill={ledFill} />
          {isCore && (
            <g className="fill-slate-700 dark:fill-slate-800">
              <rect x="28" y="63" width="44" height="7" rx="1.5" />
              <rect x="78" y="63" width="52" height="7" rx="1.5" />
            </g>
          )}
        </g>
      );
    }

    case 'router-wireless':
    case 'router-residential': {
      return (
        <g>
          {/* Antennas */}
          <rect x="34" y="16" width="5" height="34" rx="2.5" className="fill-slate-600 dark:fill-slate-500" />
          <rect x="77" y="12" width="5" height="38" rx="2.5" className="fill-slate-600 dark:fill-slate-500" />
          <rect x="121" y="16" width="5" height="34" rx="2.5" className="fill-slate-600 dark:fill-slate-500" />
          {/* Radio waves */}
          <path d="M68 20C73 15 86 15 91 20" stroke="#38BDF8" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          {/* Router body */}
          <rect
            x="24"
            y="48"
            width="112"
            height="28"
            rx="5"
            className="fill-slate-800 stroke-slate-600 dark:fill-slate-900 dark:stroke-slate-700"
            strokeWidth="1.5"
          />
          {/* WAN + 4 LAN ports */}
          <rect x="34" y="59" width="10" height="8" rx="1" className="fill-amber-900/80 stroke-amber-400" strokeWidth="1" />
          {[52, 65, 78, 91].map((x) => (
            <rect key={x} x={x} y="59" width="10" height="8" rx="1" className="fill-slate-950 stroke-sky-500/70" strokeWidth="1" />
          ))}
          <circle cx="122" cy="62" r="2.8" fill={ledFill} />
        </g>
      );
    }

    case 'router-virtual': {
      return (
        <g>
          <rect
            x="26"
            y="24"
            width="108"
            height="48"
            rx="6"
            strokeDasharray="5 3"
            className="fill-slate-800/85 stroke-sky-400 dark:fill-slate-900/90"
            strokeWidth="1.5"
          />
          <circle cx="80" cy="48" r="14" className="fill-sky-500/15 stroke-sky-400" strokeWidth="1.4" />
          <path d="M70 48H90M80 38V58M73 41L87 55M87 41L73 55" stroke="#38BDF8" strokeWidth="1.3" strokeLinecap="round" />
          <text x="34" y="37" className="font-mono text-[8px] fill-sky-300">vNFV</text>
          <circle cx="122" cy="35" r="2.6" fill={ledFill} />
        </g>
      );
    }

    case 'switch-l2':
    case 'switch-l3':
    case 'switch-poe':
    case 'switch-datacenter':
    case 'switch-unmanaged': {
      const isCompact = illustrationId === 'switch-unmanaged';
      const isPoe = illustrationId === 'switch-poe';
      const isDc = illustrationId === 'switch-datacenter';
      const isL3 = illustrationId === 'switch-l3';
      const portCount = isCompact ? 8 : 12;

      return (
        <g>
          {!isCompact && (
            <>
              <rect x="12" y="32" width="8" height="32" rx="1.5" className="fill-slate-400 dark:fill-slate-600" />
              <rect x="140" y="32" width="8" height="32" rx="1.5" className="fill-slate-400 dark:fill-slate-600" />
            </>
          )}
          <rect
            x={isCompact ? 28 : 20}
            y="30"
            width={isCompact ? 104 : 120}
            height="36"
            rx="4"
            className="fill-slate-800 stroke-slate-600 dark:fill-slate-900 dark:stroke-slate-700"
            strokeWidth="1.5"
          />
          <line
            x1={isCompact ? 34 : 26}
            y1="35"
            x2={isCompact ? 126 : 134}
            y2="35"
            stroke={isDc ? '#06B6D4' : isL3 ? '#38BDF8' : accentStroke}
            strokeWidth="1.5"
          />
          {/* Port rows */}
          {Array.from({ length: portCount }).map((_, idx) => {
            const col = idx % (isCompact ? 8 : 6);
            const row = isCompact ? 0 : Math.floor(idx / 6);
            const x = (isCompact ? 36 : 28) + col * 11;
            const y = isCompact ? 45 : 41 + row * 10;
            return (
              <rect
                key={idx}
                x={x}
                y={y}
                width="8"
                height="7"
                rx="1"
                className={
                  isDc
                    ? 'fill-slate-950 stroke-cyan-400/80'
                    : isPoe
                      ? 'fill-slate-950 stroke-amber-400/80'
                      : 'fill-slate-950 stroke-sky-500/80'
                }
                strokeWidth="0.9"
              />
            );
          })}
          {/* SFP+ uplink cages on managed/L3/PoE/DC switches */}
          {!isCompact && (
            <g className="fill-slate-950 stroke-cyan-400" strokeWidth="1">
              <rect x="102" y="41" width="11" height="8" rx="1.2" />
              <rect x="116" y="41" width="11" height="8" rx="1.2" />
              <rect x="102" y="51" width="11" height="8" rx="1.2" />
              <rect x="116" y="51" width="11" height="8" rx="1.2" />
            </g>
          )}
          <circle cx={isCompact ? 124 : 133} cy="40" r="2.5" fill={ledFill} />
          {isPoe && <text x="96" y="34" className="font-mono text-[7px] fill-amber-300">PoE+</text>}
          {isL3 && <text x="98" y="34" className="font-mono text-[7px] fill-sky-300">L3</text>}
          {isDc && <text x="96" y="34" className="font-mono text-[7px] fill-cyan-300">EVPN</text>}
        </g>
      );
    }

    case 'wireless-ap':
      return (
        <g>
          <circle cx="80" cy="48" r="28" className="fill-white stroke-slate-300 dark:fill-slate-800 dark:stroke-slate-600" strokeWidth="1.6" />
          <circle cx="80" cy="48" r="19" className="fill-none stroke-sky-400/40" strokeWidth="1.2" strokeDasharray="3 2" />
          <circle cx="80" cy="48" r="10" className="fill-sky-500/15 stroke-sky-500" strokeWidth="1.3" />
          <circle cx="80" cy="48" r="3" fill={ledFill} />
        </g>
      );

    case 'wireless-controller':
      return (
        <g>
          <rect x="20" y="28" width="120" height="40" rx="4" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900 dark:stroke-slate-700" strokeWidth="1.5" />
          <path d="M36 52C42 44 54 44 60 52" stroke="#38BDF8" strokeWidth="1.5" fill="none" />
          <path d="M41 55C45 50 51 50 55 55" stroke="#38BDF8" strokeWidth="1.5" fill="none" />
          <rect x="74" y="42" width="14" height="12" rx="1.5" className="fill-slate-950 stroke-cyan-400" strokeWidth="1" />
          <rect x="92" y="42" width="14" height="12" rx="1.5" className="fill-slate-950 stroke-cyan-400" strokeWidth="1" />
          <rect x="110" y="42" width="12" height="12" rx="1.5" className="fill-slate-950 stroke-sky-400" strokeWidth="1" />
          <circle cx="131" cy="37" r="2.6" fill={ledFill} />
        </g>
      );

    case 'wireless-bridge':
      return (
        <g>
          <rect x="77" y="54" width="6" height="28" rx="1.5" className="fill-slate-500" />
          <ellipse cx="70" cy="42" rx="22" ry="26" className="fill-slate-700 stroke-slate-500 dark:fill-slate-800" strokeWidth="1.5" />
          <ellipse cx="72" cy="42" rx="13" ry="17" className="fill-sky-500/10 stroke-sky-400" strokeWidth="1.2" />
          <path d="M98 30C106 36 106 48 98 54" stroke="#38BDF8" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M106 24C116 34 116 50 106 60" stroke="#0EA5E9" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <circle cx="72" cy="42" r="2.8" fill={ledFill} />
        </g>
      );

    case 'wireless-mesh':
    case 'wireless-repeater':
      return (
        <g>
          <rect x="54" y="22" width="52" height="54" rx="12" className="fill-slate-800 stroke-slate-600 dark:fill-slate-900 dark:stroke-slate-700" strokeWidth="1.5" />
          <ellipse cx="80" cy="27" rx="18" ry="4" className="fill-sky-500/20 stroke-sky-400" strokeWidth="1.2" />
          <path d="M68 46C74 40 86 40 92 46" stroke="#38BDF8" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M73 53C77 49 83 49 87 53" stroke="#38BDF8" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <circle cx="80" cy="64" r="2.8" fill={ledFill} />
        </g>
      );

    case 'security-firewall':
    case 'security-ngfw':
    case 'security-ids':
    case 'security-vpn': {
      const isNgfw = illustrationId === 'security-ngfw';
      const isIds = illustrationId === 'security-ids';
      const isVpn = illustrationId === 'security-vpn';
      return (
        <g>
          <rect x="20" y="26" width="120" height="44" rx="4" className="fill-slate-800 stroke-amber-500/70 dark:fill-slate-900" strokeWidth="1.6" />
          {/* Shield / Guard emblem */}
          <path
            d="M42 36L52 40V48C52 54.5 47.5 59 42 61C36.5 59 32 54.5 32 48V40L42 36Z"
            className={isIds ? 'fill-cyan-500/15 stroke-cyan-400' : 'fill-amber-500/15 stroke-amber-400'}
            strokeWidth="1.4"
          />
          {isVpn && <text x="36" y="51" className="font-mono text-[7px] fill-amber-300">VPN</text>}
          {isNgfw && <text x="33" y="51" className="font-mono text-[6px] fill-amber-300">NGFW</text>}
          {isIds && <text x="36" y="51" className="font-mono text-[7px] fill-cyan-300">IDS</text>}
          {/* Network Ports */}
          {[66, 79, 92, 105].map((x) => (
            <rect key={x} x={x} y="43" width="10" height="10" rx="1.2" className="fill-slate-950 stroke-sky-500/80" strokeWidth="1" />
          ))}
          <rect x="119" y="43" width="11" height="10" rx="1.2" className="fill-slate-950 stroke-amber-400" strokeWidth="1" />
          <circle cx="130" cy="34" r="2.7" fill={ledFill} />
        </g>
      );
    }

    default:
      return null;
  }
}
