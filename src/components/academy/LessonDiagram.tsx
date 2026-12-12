import type { LessonDiagramType } from '../../types';

interface LessonDiagramProps {
  type: LessonDiagramType;
  title?: string;
  caption?: string;
}

export function LessonDiagram({ type, title, caption }: LessonDiagramProps) {
  return (
    <figure className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#0B1120]">
      {title && (
        <figcaption className="mb-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </figcaption>
      )}
      <div className="overflow-x-auto">{renderDiagramSvg(type)}</div>
      {caption && (
        <p className="mt-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
          {caption}
        </p>
      )}
    </figure>
  );
}

function renderDiagramSvg(type: LessonDiagramType) {
  switch (type) {
    case 'osi-stack':
      return (
        <svg viewBox="0 0 680 210" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="OSI 7-Layer and TCP/IP Encapsulation Stack">
          {[
            { l: 'L7 Application', desc: 'HTTP, DNS, DHCP, FTP', pdu: 'Data', fill: '#0284C7' },
            { l: 'L6 Presentation', desc: 'TLS, Encoding, Compression', pdu: 'Data', fill: '#0369A1' },
            { l: 'L5 Session', desc: 'Session Dialog & State', pdu: 'Data', fill: '#075985' },
            { l: 'L4 Transport', desc: 'TCP / UDP Ports & Reliability', pdu: 'Segment / Datagram', fill: '#0F766E' },
            { l: 'L3 Network', desc: 'IPv4 / IPv6 Routing & TTL', pdu: 'Packet', fill: '#047857' },
            { l: 'L2 Data Link', desc: 'Ethernet MAC, 802.1Q, FCS', pdu: 'Frame', fill: '#B45309' },
            { l: 'L1 Physical', desc: 'Copper UTP / Optical Light Pulses', pdu: 'Bits / Symbols', fill: '#6D28D9' },
          ].map((row, idx) => {
            const y = 8 + idx * 28;
            return (
              <g key={row.l}>
                <rect x={10} y={y} width={175} height={24} rx={4} fill={row.fill} fillOpacity={0.9} />
                <text x={20} y={y + 16} fontSize={10.5} fontWeight={600} fill="#FFFFFF">{row.l}</text>
                <rect x={192} y={y} width={295} height={24} rx={4} fill="currentColor" className="text-white dark:text-slate-900" stroke="#334155" strokeOpacity={0.3} />
                <text x={202} y={y + 16} fontSize={10} fill="currentColor" className="text-slate-700 dark:text-slate-200">{row.desc}</text>
                <rect x={495} y={y} width={175} height={24} rx={4} fill="currentColor" className="text-slate-200 dark:text-slate-800" />
                <text x={505} y={y + 16} fontSize={10} fontWeight={600} fill="currentColor" className="text-slate-700 dark:text-slate-200">PDU: {row.pdu}</text>
              </g>
            );
          })}
        </svg>
      );

    case 'ethernet-frame':
      return (
        <svg viewBox="0 0 680 120" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="IEEE 802.3 Ethernet Frame Structure">
          {[
            { x: 8, w: 72, label: 'Preamble', sub: '7B + 1B SFD', c: '#475569' },
            { x: 84, w: 105, label: 'Dst MAC', sub: '6 Bytes', c: '#0284C7' },
            { x: 193, w: 105, label: 'Src MAC', sub: '6 Bytes', c: '#0369A1' },
            { x: 302, w: 75, label: '802.1Q', sub: '4B (Opt)', c: '#D97706' },
            { x: 381, w: 74, label: 'Type', sub: '2B 0x0800', c: '#0D9488' },
            { x: 459, w: 145, label: 'L3/L4 Payload', sub: '46 - 1500 Bytes', c: '#059669' },
            { x: 608, w: 64, label: 'FCS', sub: '4B CRC32', c: '#DC2626' },
          ].map((b) => (
            <g key={b.label}>
              <rect x={b.x} y={24} width={b.w} height={54} rx={5} fill={b.c} fillOpacity={0.9} />
              <text x={b.x + b.w / 2} y={48} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#FFFFFF">{b.label}</text>
              <text x={b.x + b.w / 2} y={64} textAnchor="middle" fontSize={9} fill="#E2E8F0">{b.sub}</text>
            </g>
          ))}
          <text x={340} y={102} textAnchor="middle" fontSize={10} fill="currentColor" className="text-slate-500 dark:text-slate-400">
            Standard Ethernet MTU = 1500B payload · Switches learn Src MAC on ingress port and forward by Dst MAC
          </text>
        </svg>
      );

    case 'vlan-tagging':
      return (
        <svg viewBox="0 0 680 155" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="802.1Q VLAN Access vs Trunk Forwarding">
          <rect x={14} y={20} width={110} height={42} rx={6} fill="#0284C7" />
          <text x={69} y={39} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">PC-1 (VLAN 10)</text>
          <text x={69} y={53} textAnchor="middle" fontSize={9} fill="#E0F2FE">Untagged</text>

          <rect x={14} y={88} width={110} height={42} rx={6} fill="#0D9488" />
          <text x={69} y={107} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">PC-2 (VLAN 20)</text>
          <text x={69} y={121} textAnchor="middle" fontSize={9} fill="#CCFBF1">Untagged</text>

          <line x1={124} y1={41} x2={198} y2={62} stroke="#0284C7" strokeWidth={2} />
          <line x1={124} y1={109} x2={198} y2={84} stroke="#0D9488" strokeWidth={2} />

          <rect x={198} y={42} width={115} height={64} rx={6} fill="#1E293B" stroke="#38BDF8" strokeWidth={1.5} />
          <text x={255} y={66} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#FFFFFF">Switch-1</text>
          <text x={255} y={82} textAnchor="middle" fontSize={9} fill="#94A3B8">Access + Trunk</text>
          <text x={255} y={96} textAnchor="middle" fontSize={9} fill="#38BDF8">Insert 802.1Q Tag</text>

          <line x1={313} y1={74} x2={445} y2={74} stroke="#F59E0B" strokeWidth={3} />
          <rect x={335} y={50} width={88} height={20} rx={4} fill="#D97706" />
          <text x={379} y={63} textAnchor="middle" fontSize={9} fontWeight={700} fill="#FFFFFF">802.1Q Trunk</text>
          <text x={379} y={90} textAnchor="middle" fontSize={8.5} fill="currentColor" className="text-slate-500">Allowed: 10, 20</text>

          <rect x={445} y={42} width={115} height={64} rx={6} fill="#1E293B" stroke="#38BDF8" strokeWidth={1.5} />
          <text x={502} y={66} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#FFFFFF">Switch-2</text>
          <text x={502} y={82} textAnchor="middle" fontSize={9} fill="#94A3B8">Strip Tag on Egress</text>

          <line x1={560} y1={62} x2={600} y2={42} stroke="#0284C7" strokeWidth={2} />
          <line x1={560} y1={84} x2={600} y2={108} stroke="#0D9488" strokeWidth={2} />
          <rect x={600} y={24} width={68} height={34} rx={5} fill="#0284C7" />
          <text x={634} y={45} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#FFFFFF">VLAN 10</text>
          <rect x={600} y={92} width={68} height={34} rx={5} fill="#0D9488" />
          <text x={634} y={113} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#FFFFFF">VLAN 20</text>
        </svg>
      );

    case 'routing-lpm':
      return (
        <svg viewBox="0 0 680 150" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="Longest Prefix Match IPv4 Forwarding">
          <rect x={14} y={46} width={140} height={54} rx={6} fill="#0F172A" stroke="#0EA5E9" strokeWidth={1.5} />
          <text x={84} y={68} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">Incoming Packet</text>
          <text x={84} y={84} textAnchor="middle" fontSize={9.5} fill="#38BDF8">Dst: 10.20.4.55</text>

          <line x1={154} y1={73} x2={208} y2={73} stroke="#0EA5E9" strokeWidth={2} />

          <rect x={208} y={18} width={250} height={114} rx={6} fill="currentColor" className="text-white dark:text-slate-900" stroke="#0EA5E9" strokeWidth={1.5} />
          <text x={220} y={37} fontSize={10} fontWeight={700} fill="currentColor" className="text-slate-900 dark:text-white">Routing Table (LPM Evaluation)</text>
          <text x={220} y={56} fontSize={9.5} fill="currentColor" className="text-slate-500">S* 0.0.0.0/0       via 203.0.113.1 (0 bits)</text>
          <text x={220} y={76} fontSize={9.5} fill="currentColor" className="text-slate-500">S  10.20.0.0/16    via 172.16.0.2  (16 bits)</text>
          <rect x={216} y={84} width={234} height={22} rx={3} fill="#059669" fillOpacity={0.18} />
          <text x={220} y={99} fontSize={9.5} fontWeight={700} fill="#059669">S  10.20.4.0/24    via 172.16.1.2  (24 bits BEST)</text>
          <text x={220} y={120} fontSize={9} fill="currentColor" className="text-slate-500">TTL decremented -1 · L2 Dst MAC rewritten</text>

          <line x1={458} y1={95} x2={520} y2={95} stroke="#059669" strokeWidth={2.5} />
          <rect x={520} y={68} width={145} height={54} rx={6} fill="#059669" />
          <text x={592} y={91} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">Egress Gi0/1</text>
          <text x={592} y={107} textAnchor="middle" fontSize={9} fill="#D1FAE5">Next Hop 172.16.1.2</text>
        </svg>
      );

    case 'nat-pat':
      return (
        <svg viewBox="0 0 680 140" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="NAT/PAT Inside Private to Outside Public Translation">
          <rect x={14} y={36} width={165} height={68} rx={6} fill="#0284C7" />
          <text x={96} y={58} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">Inside Private LAN</text>
          <text x={96} y={75} textAnchor="middle" fontSize={9} fill="#E0F2FE">192.168.10.25:51420</text>
          <text x={96} y={90} textAnchor="middle" fontSize={9} fill="#BAE6FD">-&gt; 198.51.100.10:80</text>

          <line x1={179} y1={70} x2={235} y2={70} stroke="#0284C7" strokeWidth={2} />

          <rect x={235} y={24} width={210} height={92} rx={6} fill="#1E293B" stroke="#F59E0B" strokeWidth={1.5} />
          <text x={340} y={46} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#FFFFFF">Edge Router (NAT Overload)</text>
          <text x={340} y={65} textAnchor="middle" fontSize={9} fill="#FCD34D">Inside Local: 192.168.10.25:51420</text>
          <text x={340} y={82} textAnchor="middle" fontSize={9} fill="#34D399">Inside Global: 203.0.113.2:40001</text>
          <text x={340} y={100} textAnchor="middle" fontSize={8.5} fill="#94A3B8">NAT Table tracks reverse return flow</text>

          <line x1={445} y1={70} x2={500} y2={70} stroke="#10B981" strokeWidth={2} />

          <rect x={500} y={36} width={165} height={68} rx={6} fill="#059669" />
          <text x={582} y={58} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">Public / Internet</text>
          <text x={582} y={75} textAnchor="middle" fontSize={9} fill="#D1FAE5">Src: 203.0.113.2:40001</text>
          <text x={582} y={90} textAnchor="middle" fontSize={9} fill="#A7F3D0">Dst: 198.51.100.10:80</text>
        </svg>
      );

    case 'dhcp-dora':
      return (
        <svg viewBox="0 0 680 165" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="DHCP 4-Step DORA Handshake">
          <rect x={30} y={12} width={130} height={28} rx={5} fill="#0284C7" />
          <text x={95} y={30} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">DHCP Client (0.0.0.0)</text>
          <rect x={515} y={12} width={135} height={28} rx={5} fill="#059669" />
          <text x={582} y={30} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">DHCP Server</text>
          <line x1={95} y1={40} x2={95} y2={156} stroke="#64748B" strokeDasharray="3 3" />
          <line x1={582} y1={40} x2={582} y2={156} stroke="#64748B" strokeDasharray="3 3" />

          {[
            { y: 60, dir: 'right', label: '1. DHCP DISCOVER (Broadcast UDP 68 -> 67)', color: '#0EA5E9' },
            { y: 88, dir: 'left', label: '2. DHCP OFFER (Pool IP + Mask + Gateway + DNS)', color: '#10B981' },
            { y: 116, dir: 'right', label: '3. DHCP REQUEST (Accept offered lease)', color: '#0EA5E9' },
            { y: 144, dir: 'left', label: '4. DHCP ACK (Commit lease + bind IP on interface)', color: '#10B981' },
          ].map((step) => (
            <g key={step.label}>
              <line x1={105} y1={step.y} x2={572} y2={step.y} stroke={step.color} strokeWidth={2} />
              <text x={340} y={step.y - 5} textAnchor="middle" fontSize={9.5} fontWeight={600} fill="currentColor" className="text-slate-700 dark:text-slate-200">
                {step.dir === 'right' ? `${step.label}  -->` : `<--  ${step.label}`}
              </text>
            </g>
          ))}
        </svg>
      );

    case 'gpon-odn':
      return (
        <svg viewBox="0 0 680 150" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="GPON Optical Distribution Network Architecture">
          {[
            { x: 10, w: 96, title: 'CO OLT', sub: '1490nm Tx\n+3.5 dBm', fill: '#0284C7' },
            { x: 146, w: 96, title: 'Splitter 1:8', sub: 'Passive PLC\n~10.5 dB loss', fill: '#D97706' },
            { x: 282, w: 90, title: 'FAT / FDB', sub: 'Distribution\nSplices', fill: '#7C3AED' },
            { x: 412, w: 104, title: 'ONU / ONT', sub: '1310nm TDMA\nRx -19 dBm', fill: '#059669' },
            { x: 556, w: 114, title: 'Home Router', sub: 'PPPoE / DHCP\nCustomer LAN', fill: '#0F172A' },
          ].map((n, idx, arr) => (
            <g key={n.title}>
              <rect x={n.x} y={32} width={n.w} height={66} rx={6} fill={n.fill} />
              <text x={n.x + n.w / 2} y={54} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">{n.title}</text>
              <text x={n.x + n.w / 2} y={71} textAnchor="middle" fontSize={8.5} fill="#E2E8F0">{n.sub.split('\n')[0]}</text>
              <text x={n.x + n.w / 2} y={84} textAnchor="middle" fontSize={8.5} fill="#CBD5E1">{n.sub.split('\n')[1]}</text>
              {idx < arr.length - 1 && (
                <line x1={n.x + n.w} y1={65} x2={arr[idx + 1].x} y2={65} stroke={idx < 3 ? '#F59E0B' : '#38BDF8'} strokeWidth={2.5} />
              )}
            </g>
          ))}
          <text x={126} y={56} textAnchor="middle" fontSize={8.5} fill="currentColor" className="text-slate-500">Feeder</text>
          <text x={262} y={56} textAnchor="middle" fontSize={8.5} fill="currentColor" className="text-slate-500">Dist</text>
          <text x={392} y={56} textAnchor="middle" fontSize={8.5} fill="currentColor" className="text-slate-500">Drop</text>
          <text x={536} y={56} textAnchor="middle" fontSize={8.5} fill="currentColor" className="text-slate-500">Cat6</text>
          <text x={340} y={125} textAnchor="middle" fontSize={9.5} fill="currentColor" className="text-slate-500 dark:text-slate-400">
            Total Optical Loss = Fiber(km * dB/km) + Splitter Loss + Connectors + Splices + Margin
          </text>
        </svg>
      );

    case 'isp-hierarchy':
      return (
        <svg viewBox="0 0 680 140" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="ISP Core, Edge, Aggregation, and Access Hierarchy">
          {[
            { x: 14, w: 112, t: 'Transit / Peering', s: 'Upstream AS', f: '#475569' },
            { x: 150, w: 112, t: 'ISP Core (P)', s: 'High-speed L3', f: '#0284C7' },
            { x: 286, w: 112, t: 'BNG / Edge', s: 'NAT + Subscriber IP', f: '#0D9488' },
            { x: 422, w: 112, t: 'Aggregation', s: '10G VLAN Ring', f: '#D97706' },
            { x: 558, w: 108, t: 'Access / OLT', s: 'Subscriber Last-Mile', f: '#059669' },
          ].map((b, i, a) => (
            <g key={b.t}>
              <rect x={b.x} y={34} width={b.w} height={60} rx={6} fill={b.f} />
              <text x={b.x + b.w / 2} y={58} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#FFFFFF">{b.t}</text>
              <text x={b.x + b.w / 2} y={76} textAnchor="middle" fontSize={8.5} fill="#E2E8F0">{b.s}</text>
              {i < a.length - 1 && (
                <line x1={b.x + b.w} y1={64} x2={a[i + 1].x} y2={64} stroke="#38BDF8" strokeWidth={2.5} />
              )}
            </g>
          ))}
          <text x={340} y={120} textAnchor="middle" fontSize={9.5} fill="currentColor" className="text-slate-500">
            Carrier topologies separate redundant Core/Peering transport from subscriber Aggregation and Access termination.
          </text>
        </svg>
      );

    case 'wireless-rf':
      return (
        <svg viewBox="0 0 680 135" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="2.4 GHz Non-Overlapping Channels 1, 6, 11 vs 5 GHz">
          <rect x={24} y={24} width={175} height={64} rx={32} fill="#0284C7" fillOpacity={0.2} stroke="#0284C7" strokeWidth={2} />
          <text x={111} y={54} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#0284C7">Channel 1 (2412 MHz)</text>
          <text x={111} y={70} textAnchor="middle" fontSize={8.5} fill="currentColor" className="text-slate-600 dark:text-slate-300">20 MHz non-overlapping</text>

          <rect x={248} y={24} width={175} height={64} rx={32} fill="#059669" fillOpacity={0.2} stroke="#059669" strokeWidth={2} />
          <text x={335} y={54} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#059669">Channel 6 (2437 MHz)</text>
          <text x={335} y={70} textAnchor="middle" fontSize={8.5} fill="currentColor" className="text-slate-600 dark:text-slate-300">Zero adjacent overlap</text>

          <rect x={472} y={24} width={175} height={64} rx={32} fill="#D97706" fillOpacity={0.2} stroke="#D97706" strokeWidth={2} />
          <text x={559} y={54} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#D97706">Channel 11 (2462 MHz)</text>
          <text x={559} y={70} textAnchor="middle" fontSize={8.5} fill="currentColor" className="text-slate-600 dark:text-slate-300">Clean 3-cell reuse</text>

          <text x={340} y={114} textAnchor="middle" fontSize={9.5} fill="currentColor" className="text-slate-500">
            802.11 Bridging: Wireless AP connects Wi-Fi SSID stations onto wired Switch VLANs via WPA2/WPA3-AES security.
          </text>
        </svg>
      );

    case 'firewall-zones':
      return (
        <svg viewBox="0 0 680 140" className="w-full max-w-[680px] h-auto font-mono" role="img" aria-label="Zone-Based Firewall Inside, DMZ, and Untrusted Zones">
          <rect x={16} y={30} width={160} height={74} rx={6} fill="#059669" />
          <text x={96} y={58} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#FFFFFF">Inside (Trusted)</text>
          <text x={96} y={76} textAnchor="middle" fontSize={9} fill="#D1FAE5">10.10.0.0/24 LAN</text>

          <rect x={245} y={20} width={190} height={94} rx={6} fill="#DC2626" fillOpacity={0.92} />
          <text x={340} y={48} textAnchor="middle" fontSize={10.5} fontWeight={700} fill="#FFFFFF">NGFW / Security Policy</text>
          <text x={340} y={66} textAnchor="middle" fontSize={9} fill="#FEE2E2">1. Permit LAN -&gt; Web:80/443</text>
          <text x={340} y={82} textAnchor="middle" fontSize={9} fill="#FEE2E2">2. Permit Outside -&gt; DMZ:443</text>
          <text x={340} y={98} textAnchor="middle" fontSize={9} fill="#FECACA">3. Deny Outside -&gt; Inside</text>

          <rect x={504} y={14} width={160} height={46} rx={6} fill="#D97706" />
          <text x={584} y={35} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">DMZ (172.16.50.0/24)</text>
          <text x={584} y={50} textAnchor="middle" fontSize={8.5} fill="#FEF3C7">Public HTTP / DNS</text>

          <rect x={504} y={76} width={160} height={46} rx={6} fill="#475569" />
          <text x={584} y={97} textAnchor="middle" fontSize={10} fontWeight={700} fill="#FFFFFF">Outside (Untrusted)</text>
          <text x={584} y={112} textAnchor="middle" fontSize={8.5} fill="#E2E8F0">ISP / Internet</text>

          <line x1={176} y1={67} x2={245} y2={67} stroke="#10B981" strokeWidth={2.5} />
          <line x1={435} y1={42} x2={504} y2={37} stroke="#F59E0B" strokeWidth={2.5} />
          <line x1={435} y1={88} x2={504} y2={99} stroke="#94A3B8" strokeWidth={2.5} />
        </svg>
      );
  }
}
