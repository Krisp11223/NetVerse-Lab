import {
  Cable,
  Calculator,
  Cpu,
  Layers,
  Network,
  Plus,
  Radio,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { LessonDiagram } from '../components/academy/LessonDiagram';
import { computeEffectiveRoutingTable } from '../features/devices';
import {
  DEFAULT_OPTICAL_BUDGET_INPUT,
  GPON_OPTICAL_CLASS_PRESETS,
  OSI_MODEL_LAYERS,
  STANDARD_SPLITTER_LOSS_DB,
  TCPIP_MODEL_LAYERS,
  WELL_KNOWN_PORTS,
  calculateCascadedSplitterLoss,
  calculateCidrFromIpRange,
  calculateDhcpScope,
  calculateFiberAttenuation,
  calculateIpv4Subnet,
  calculateIpv6Prefix,
  calculateOpticalBudget,
  calculateVlsmAllocations,
  calculateWildcardMask,
  convertDbmToMw,
  convertMwToDbm,
  convertNumberBase,
  formatAndAnalyzeMac,
  splitSubnetByPrefix,
  validateVlanAndIpPlan,
  type EngineeringToolSuite,
  type VlanPlanInput,
  type VlsmRequest,
} from '../features/engineering-tools';
import { CABLE_TYPE_CATALOG } from '../features/workspace';
import { lookupIpv4Route } from '../features/simulation';
import { useProjectsStore } from '../store';
import type { OpticalBudgetInput, OpticalSplitterRatio } from '../types';
import { cn } from '../utilities';

export function ToolkitPage() {
  const activeProject = useProjectsStore((state) => state.activeProject);
  const [suite, setSuite] = useState<EngineeringToolSuite>('ip-addressing');

  // IP Suite state
  const [ipv4Input, setIpv4Input] = useState('192.168.10.45/26');
  const [ipv4MaskOpt, setIpv4MaskOpt] = useState('');
  const [ipv6Input, setIpv6Input] = useState('2001:db8:acad:10::1/64');
  const [splitBaseCidr, setSplitBaseCidr] = useState('10.20.0.0/22');
  const [splitTargetPrefix, setSplitTargetPrefix] = useState(24);
  const [vlsmBaseCidr, setVlsmBaseCidr] = useState('192.168.100.0/24');
  const [vlsmReqs, setVlsmReqs] = useState<VlsmRequest[]>([
    { name: 'Staff-LAN', hostsNeeded: 60 },
    { name: 'Engineering', hostsNeeded: 28 },
    { name: 'IoT-Sensors', hostsNeeded: 12 },
    { name: 'WAN-Transit', hostsNeeded: 2 },
  ]);
  const [rangeStartIp, setRangeStartIp] = useState('172.16.4.0');
  const [rangeEndIp, setRangeEndIp] = useState('172.16.7.255');
  const [wildcardInput, setWildcardInput] = useState('255.255.255.224');

  // Planning Suite state
  const [vlanPlans, setVlanPlans] = useState<VlanPlanInput[]>([
    { vlanId: 10, name: 'Corporate-Staff', subnetCidr: '10.10.10.0/24', purpose: 'Workstations' },
    { vlanId: 20, name: 'Voice-VoIP', subnetCidr: '10.10.20.0/25', purpose: 'IP Phones' },
    { vlanId: 99, name: 'Mgmt-OOB', subnetCidr: '10.10.99.0/28', purpose: 'Switches & OLT' },
  ]);
  const [dhcpCidr, setDhcpCidr] = useState('192.168.30.0/24');
  const [dhcpGw, setDhcpGw] = useState('192.168.30.1');
  const [dhcpDns, setDhcpDns] = useState('192.168.30.53');
  const [dhcpHeadRes, setDhcpHeadRes] = useState(19);
  const [dhcpTailRes, setDhcpTailRes] = useState(10);
  const [portQuery, setPortQuery] = useState('');
  const [routeExplorerDeviceId, setRouteExplorerDeviceId] = useState('');
  const [routeProbeIp, setRouteProbeIp] = useState('10.20.0.10');

  // Learning Utilities state
  const [macInput, setMacInput] = useState('00:1A:2B:3C:4D:5E');
  const [numInput, setNumInput] = useState('192');
  const [numBase, setNumBase] = useState<'dec' | 'bin' | 'hex'>('dec');
  const [ethSrcMac, setEthSrcMac] = useState('00:1A:2B:10:00:01');
  const [ethDstMac, setEthDstMac] = useState('FF:FF:FF:FF:FF:FF');
  const [ethVlanTag, setEthVlanTag] = useState('100');
  const [ethEtherType, setEthEtherType] = useState('0x0800 (IPv4)');

  // Fiber Engineering state
  const [budgetSplitterRatio, setBudgetSplitterRatio] = useState<OpticalSplitterRatio>('1:8');
  const [budgetInput, setBudgetInput] = useState<OpticalBudgetInput>({
    ...DEFAULT_OPTICAL_BUDGET_INPUT,
  });
  const [attenLen, setAttenLen] = useState(8);
  const [attenRate, setAttenRate] = useState(0.25);
  const [attenSplices, setAttenSplices] = useState(4);
  const [attenSpliceDb, setAttenSpliceDb] = useState(0.1);
  const [attenConns, setAttenConns] = useState(4);
  const [attenConnDb, setAttenConnDb] = useState(0.5);
  const [attenMargin, setAttenMargin] = useState(2.0);
  const [split1, setSplit1] = useState<OpticalSplitterRatio>('1:8');
  const [split2, setSplit2] = useState<OpticalSplitterRatio | 'none'>('1:4');
  const [dbmVal, setDbmVal] = useState('-18.5');
  const [mwVal, setMwVal] = useState('2.5');

  // Computed results
  const ipv4Res = useMemo(() => calculateIpv4Subnet(ipv4Input, ipv4MaskOpt), [ipv4Input, ipv4MaskOpt]);
  const ipv6Res = useMemo(() => calculateIpv6Prefix(ipv6Input), [ipv6Input]);
  const splitRes = useMemo(
    () => splitSubnetByPrefix(splitBaseCidr, splitTargetPrefix),
    [splitBaseCidr, splitTargetPrefix],
  );
  const vlsmRes = useMemo(
    () => calculateVlsmAllocations(vlsmBaseCidr, vlsmReqs),
    [vlsmBaseCidr, vlsmReqs],
  );
  const rangeRes = useMemo(
    () => calculateCidrFromIpRange(rangeStartIp, rangeEndIp),
    [rangeStartIp, rangeEndIp],
  );
  const wildcardRes = useMemo(() => calculateWildcardMask(wildcardInput), [wildcardInput]);

  const vlanReport = useMemo(() => validateVlanAndIpPlan(vlanPlans), [vlanPlans]);
  const dhcpReport = useMemo(
    () =>
      calculateDhcpScope({
        subnetCidr: dhcpCidr,
        gatewayIp: dhcpGw,
        dnsServerIp: dhcpDns,
        reservedStartCount: dhcpHeadRes,
        reservedEndCount: dhcpTailRes,
      }),
    [dhcpCidr, dhcpGw, dhcpDns, dhcpHeadRes, dhcpTailRes],
  );

  const filteredPorts = useMemo(() => {
    const q = portQuery.trim().toLowerCase();
    if (!q) return WELL_KNOWN_PORTS;
    return WELL_KNOWN_PORTS.filter(
      (p) =>
        p.port.toLowerCase().includes(q) ||
        p.service.toLowerCase().includes(q) ||
        p.protocol.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q),
    );
  }, [portQuery]);

  const l3Devices = useMemo(
    () =>
      (activeProject?.devices ?? []).filter(
        (d) =>
          d.ipRouting ||
          d.category === 'router' ||
          d.category === 'security' ||
          d.interfaces.some((i) => i.ipAddress),
      ),
    [activeProject],
  );

  const selectedRouteDevice =
    l3Devices.find((d) => d.id === routeExplorerDeviceId) ?? l3Devices[0];
  const routingTableRows = useMemo(
    () => (selectedRouteDevice ? computeEffectiveRoutingTable(selectedRouteDevice) : []),
    [selectedRouteDevice],
  );
  const routeLookupTrace = useMemo(
    () =>
      selectedRouteDevice && routeProbeIp.trim()
        ? lookupIpv4Route(selectedRouteDevice, routeProbeIp.trim(), { allowHostGateway: true })
        : null,
    [selectedRouteDevice, routeProbeIp],
  );

  const macRes = useMemo(() => formatAndAnalyzeMac(macInput), [macInput]);
  const numRes = useMemo(() => convertNumberBase(numInput, numBase), [numInput, numBase]);

  const budgetRes = useMemo(() => calculateOpticalBudget(budgetInput), [budgetInput]);
  const attenRes = useMemo(
    () =>
      calculateFiberAttenuation({
        lengthKm: attenLen,
        attenuationDbPerKm: attenRate,
        spliceCount: attenSplices,
        spliceLossDb: attenSpliceDb,
        connectorCount: attenConns,
        connectorLossDb: attenConnDb,
        extraMarginDb: attenMargin,
      }),
    [attenLen, attenRate, attenSplices, attenSpliceDb, attenConns, attenConnDb, attenMargin],
  );
  const splitLossRes = useMemo(() => calculateCascadedSplitterLoss(split1, split2), [split1, split2]);
  const dbmToMwRes = useMemo(() => convertDbmToMw(Number(dbmVal)), [dbmVal]);
  const mwToDbmRes = useMemo(() => convertMwToDbm(Number(mwVal)), [mwVal]);

  return (
    <section className="space-y-6">
      {/* Header & Suite Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-sky-400">
              <Wrench className="h-4 w-4" />
              <span>Calculators, Planners &amp; Protocol References</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Engineering Toolkit
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Validated calculators for IPv4/IPv6 CIDR, VLSM, VLAN/DHCP planning, LPM routing exploration, frame/MAC analysis, and optical fiber link budgets.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          {(
            [
              { id: 'ip-addressing', label: 'IP Addressing Tools (9)', icon: Calculator },
              { id: 'network-planning', label: 'Network Planning Tools (5)', icon: Network },
              { id: 'learning-utilities', label: 'Learning Utilities (6)', icon: Layers },
              { id: 'fiber-engineering', label: 'Fiber Engineering Tools (6)', icon: Radio },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSuite(tab.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors',
                  suite === tab.id
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUITE 1: IP ADDRESSING TOOLS (9) */}
      {suite === 'ip-addressing' && (
        <div className="space-y-6">
          {/* IPv4 + CIDR + Network + Broadcast Calculator */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                IPv4, CIDR, Network &amp; Broadcast Address Calculator
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enter CIDR notation (e.g. 192.168.10.45/26) or dotted IP + optional mask below
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">IPv4 Address or CIDR</span>
                <input
                  type="text"
                  value={ipv4Input}
                  onChange={(e) => setIpv4Input(e.target.value)}
                  placeholder="192.168.10.45/26"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Optional Subnet Mask (if no /CIDR)</span>
                <input
                  type="text"
                  value={ipv4MaskOpt}
                  onChange={(e) => setIpv4MaskOpt(e.target.value)}
                  placeholder="255.255.255.192"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                />
              </label>
            </div>

            {!ipv4Res.ok ? (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                {ipv4Res.error}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-xs">
                <ResultStat label="Network Address" value={`${ipv4Res.networkAddress}/${ipv4Res.cidr}`} />
                <ResultStat label="Broadcast Address" value={ipv4Res.broadcastAddress} />
                <ResultStat label="Subnet Mask" value={ipv4Res.subnetMask} />
                <ResultStat label="Wildcard Mask" value={ipv4Res.wildcardMask} />
                <ResultStat label="First Usable Host" value={ipv4Res.firstUsableHost} />
                <ResultStat label="Last Usable Host" value={ipv4Res.lastUsableHost} />
                <ResultStat label="Usable Hosts" value={ipv4Res.usableHosts.toLocaleString()} />
                <ResultStat label="Address Scope" value={ipv4Res.scopeLabel} />
                <div className="col-span-2 sm:col-span-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-300 space-y-1">
                  <p>Binary IP:   {ipv4Res.binaryIp}</p>
                  <p>Binary Mask: {ipv4Res.binaryMask}</p>
                  <p>Binary Net:  {ipv4Res.binaryNetwork}</p>
                </div>
              </div>
            )}
          </div>

          {/* IPv6 + Wildcard Mask + IP Range -> CIDR */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                IPv6 Prefix Calculator
              </h2>
              <input
                type="text"
                value={ipv6Input}
                onChange={(e) => setIpv6Input(e.target.value)}
                placeholder="2001:db8:acad:10::1/64"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
              {!ipv6Res.ok ? (
                <p className="text-xs text-red-600 dark:text-red-400">{ipv6Res.error}</p>
              ) : (
                <div className="grid grid-cols-1 gap-2 font-mono text-xs">
                  <ResultStat label="Expanded 128-bit" value={ipv6Res.expanded} />
                  <ResultStat label="Network Prefix" value={ipv6Res.networkPrefix} />
                  <ResultStat label="Range Start..End" value={`${ipv6Res.firstAddress} .. ${ipv6Res.lastAddress}`} />
                  <ResultStat label="Addresses / Scope" value={`${ipv6Res.addressCountLabel} · ${ipv6Res.scopeLabel}`} />
                </div>
              )}
            </div>

            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Wildcard Mask Calculator (ACL / OSPF)
                </h2>
                <input
                  type="text"
                  value={wildcardInput}
                  onChange={(e) => setWildcardInput(e.target.value)}
                  placeholder="255.255.255.224 or /27"
                  className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                />
                {!wildcardRes.ok ? (
                  <p className="text-xs text-red-600 dark:text-red-400">{wildcardRes.error}</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                    <ResultStat label={`Mask (/${wildcardRes.cidr})`} value={wildcardRes.subnetMask!} />
                    <ResultStat label="Wildcard Mask" value={wildcardRes.wildcardMask!} />
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  IP Range to CIDR Decomposer
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={rangeStartIp}
                    onChange={(e) => setRangeStartIp(e.target.value)}
                    placeholder="Start IP"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                  <input
                    type="text"
                    value={rangeEndIp}
                    onChange={(e) => setRangeEndIp(e.target.value)}
                    placeholder="End IP"
                    className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                  />
                </div>
                {!rangeRes.ok ? (
                  <p className="text-xs text-red-600 dark:text-red-400">{rangeRes.error}</p>
                ) : (
                  <div className="space-y-1 font-mono text-xs text-slate-700 dark:text-slate-300">
                    <p>
                      Exact CIDRs ({rangeRes.totalIps} IPs): <span className="font-semibold text-sky-600 dark:text-sky-400">{rangeRes.cidrs!.join(', ')}</span>
                    </p>
                    <p className="text-[11px] text-slate-500">Enclosing Supernet: {rangeRes.supernetSummary}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Subnet Splitter + VLSM Calculator */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Fixed-Length Subnet Splitter
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={splitBaseCidr}
                  onChange={(e) => setSplitBaseCidr(e.target.value)}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={splitTargetPrefix}
                  onChange={(e) => setSplitTargetPrefix(Number(e.target.value))}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
                />
              </div>
              {!splitRes.ok ? (
                <p className="text-xs text-red-600 dark:text-red-400">{splitRes.error}</p>
              ) : (
                <div className="max-h-60 overflow-y-auto font-mono text-xs">
                  <table className="w-full text-left">
                    <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 pr-2">#</th>
                        <th className="py-1.5 pr-2">Subnet</th>
                        <th className="py-1.5 pr-2">Usable Range</th>
                        <th className="py-1.5 text-right">Hosts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {splitRes.blocks!.map((blk) => (
                        <tr key={blk.index}>
                          <td className="py-1.5 pr-2 text-slate-400">{blk.index}</td>
                          <td className="py-1.5 pr-2 font-semibold">{blk.network}/{blk.cidr}</td>
                          <td className="py-1.5 pr-2 text-slate-600 dark:text-slate-300">
                            {blk.firstHost} – {blk.lastHost}
                          </td>
                          <td className="py-1.5 text-right">{blk.usableHosts}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  VLSM Subnet Allocator
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setVlsmReqs((prev) => [
                      ...prev,
                      { name: `Segment-${prev.length + 1}`, hostsNeeded: 14 },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Segment
                </button>
              </div>
              <input
                type="text"
                value={vlsmBaseCidr}
                onChange={(e) => setVlsmBaseCidr(e.target.value)}
                placeholder="Base Supernet CIDR"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
              <div className="space-y-1.5">
                {vlsmReqs.map((r, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={r.name}
                      onChange={(e) =>
                        setVlsmReqs((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)),
                        )
                      }
                      className="h-8 flex-1 rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                    />
                    <input
                      type="number"
                      min={1}
                      value={r.hostsNeeded}
                      onChange={(e) =>
                        setVlsmReqs((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, hostsNeeded: Number(e.target.value) } : row,
                          ),
                        )
                      }
                      className="h-8 w-24 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                    />
                    <button
                      type="button"
                      aria-label="Remove VLSM segment"
                      onClick={() => setVlsmReqs((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              {!vlsmRes.ok ? (
                <p className="text-xs text-red-600 dark:text-red-400">{vlsmRes.error}</p>
              ) : (
                <div className="space-y-2 font-mono text-xs">
                  <p className="text-[11px] text-slate-500">
                    Space Used: {vlsmRes.allocatedAddresses}/{vlsmRes.baseCapacity} ({vlsmRes.utilizationPercent}%)
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                        <tr>
                          <th className="py-1 pr-2">Segment</th>
                          <th className="py-1 pr-2">CIDR</th>
                          <th className="py-1 pr-2">Hosts</th>
                          <th className="py-1">Range</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {vlsmRes.allocations!.map((a) => (
                          <tr key={`${a.name}-${a.network}`}>
                            <td className="py-1 pr-2 font-sans font-semibold">{a.name}</td>
                            <td className="py-1 pr-2 text-sky-600 dark:text-sky-400">{a.network}/{a.cidr}</td>
                            <td className="py-1 pr-2">{a.hostsNeeded}/{a.usableCapacity}</td>
                            <td className="py-1 text-slate-600 dark:text-slate-300">{a.firstHost}–{a.lastHost}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUITE 2: NETWORK PLANNING TOOLS (5) */}
      {suite === 'network-planning' && (
        <div className="space-y-6">
          {/* VLAN & IP Address Planner */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  VLAN &amp; IP Address Planner
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Validates unique VLAN IDs and checks for overlapping IPv4 subnet assignments
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setVlanPlans((prev) => [
                    ...prev,
                    { vlanId: 30 + prev.length * 10, name: `Dept-${prev.length + 1}`, subnetCidr: `10.10.${30 + prev.length * 10}.0/24`, purpose: 'New Segment' },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add VLAN Row
              </button>
            </div>

            <div className="space-y-2">
              {vlanPlans.map((vp, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center">
                  <input
                    type="number"
                    value={vp.vlanId}
                    onChange={(e) =>
                      setVlanPlans((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, vlanId: Number(e.target.value) } : row)),
                      )
                    }
                    className="sm:col-span-2 h-8 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                  />
                  <input
                    type="text"
                    value={vp.name}
                    onChange={(e) =>
                      setVlanPlans((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)),
                      )
                    }
                    className="sm:col-span-3 h-8 rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                  />
                  <input
                    type="text"
                    value={vp.subnetCidr}
                    onChange={(e) =>
                      setVlanPlans((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, subnetCidr: e.target.value } : row)),
                      )
                    }
                    className="sm:col-span-4 h-8 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                  />
                  <input
                    type="text"
                    value={vp.purpose}
                    onChange={(e) =>
                      setVlanPlans((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, purpose: e.target.value } : row)),
                      )
                    }
                    className="sm:col-span-2 h-8 rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                  />
                  <button
                    type="button"
                    aria-label="Remove VLAN row"
                    onClick={() => setVlanPlans((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 text-slate-400 hover:text-red-500 justify-self-end"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {vlanReport.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                {vlanReport.warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            )}

            <div className="overflow-x-auto font-mono text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-1.5 pr-3">VLAN</th>
                    <th className="py-1.5 pr-3">Name</th>
                    <th className="py-1.5 pr-3">Network</th>
                    <th className="py-1.5 pr-3">Gateway Hint</th>
                    <th className="py-1.5 text-right">Usable Hosts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {vlanReport.rows.map((r, i) => (
                    <tr key={i}>
                      <td className="py-1.5 pr-3 font-semibold">{r.vlanId}</td>
                      <td className="py-1.5 pr-3 font-sans">{r.name}</td>
                      <td className="py-1.5 pr-3 text-sky-600 dark:text-sky-400">{r.valid ? r.network : r.error}</td>
                      <td className="py-1.5 pr-3">{r.gatewayHint}</td>
                      <td className="py-1.5 text-right">{r.usableHosts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* DHCP Scope Calculator */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                DHCP Scope Calculator
              </h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span>Subnet CIDR</span>
                  <input value={dhcpCidr} onChange={(e) => setDhcpCidr(e.target.value)} className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono dark:border-slate-700 dark:bg-[#0B1120]" />
                </label>
                <label className="space-y-1">
                  <span>Gateway IP</span>
                  <input value={dhcpGw} onChange={(e) => setDhcpGw(e.target.value)} className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono dark:border-slate-700 dark:bg-[#0B1120]" />
                </label>
                <label className="space-y-1">
                  <span>Reserved Head IPs</span>
                  <input type="number" min={0} value={dhcpHeadRes} onChange={(e) => setDhcpHeadRes(Number(e.target.value))} className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono dark:border-slate-700 dark:bg-[#0B1120]" />
                </label>
                <label className="space-y-1">
                  <span>Reserved Tail IPs</span>
                  <input type="number" min={0} value={dhcpTailRes} onChange={(e) => setDhcpTailRes(Number(e.target.value))} className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono dark:border-slate-700 dark:bg-[#0B1120]" />
                </label>
                <label className="col-span-2 space-y-1">
                  <span>DNS Server Option 6</span>
                  <input value={dhcpDns} onChange={(e) => setDhcpDns(e.target.value)} className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono dark:border-slate-700 dark:bg-[#0B1120]" />
                </label>
              </div>
              {!dhcpReport.ok ? (
                <p className="text-xs text-red-600 dark:text-red-400">{dhcpReport.error}</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  <ResultStat label="Lease Range" value={`${dhcpReport.poolStartIp} – ${dhcpReport.poolEndIp}`} />
                  <ResultStat label="Available Leases" value={String(dhcpReport.leaseCapacity)} />
                </div>
              )}
            </div>

            {/* Routing Table Explorer */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Routing Table LPM Explorer
              </h2>
              {l3Devices.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Open a project with routers/L3 devices to inspect real RIB tables and test Longest Prefix Match lookup.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={selectedRouteDevice?.id ?? ''}
                      onChange={(e) => setRouteExplorerDeviceId(e.target.value)}
                      className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                    >
                      {l3Devices.map((d) => (
                        <option key={d.id} value={d.id}>{d.hostname}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={routeProbeIp}
                      onChange={(e) => setRouteProbeIp(e.target.value)}
                      placeholder="Probe Dst IPv4..."
                      className="h-8 rounded-md border border-slate-300 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                    />
                  </div>
                  {routeLookupTrace && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-slate-800 dark:bg-[#0B1120]">
                      <p className="font-semibold text-sky-600 dark:text-sky-400">
                        {routeLookupTrace.decisionTrace.reason}
                      </p>
                    </div>
                  )}
                  <div className="max-h-44 overflow-y-auto font-mono text-[11px]">
                    <table className="w-full text-left">
                      <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                        <tr>
                          <th className="py-1 pr-2">Code</th>
                          <th className="py-1 pr-2">Prefix</th>
                          <th className="py-1 pr-2">Next Hop</th>
                          <th className="py-1">Egress</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {routingTableRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="py-1 pr-2 font-semibold">{row.code}</td>
                            <td className="py-1 pr-2">{row.prefix}</td>
                            <td className="py-1 pr-2">{row.nextHop}</td>
                            <td className="py-1">{row.interfaceName ?? '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Port & Protocol Reference */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Port &amp; Protocol Reference
              </h2>
              <input
                type="search"
                value={portQuery}
                onChange={(e) => setPortQuery(e.target.value)}
                placeholder="Search port or service (e.g. 53, BGP, SSH)..."
                className="h-8 w-64 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1120]"
              />
            </div>
            <div className="overflow-x-auto font-mono text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-1.5 pr-3">Port / Proto</th>
                    <th className="py-1.5 pr-3">Protocol</th>
                    <th className="py-1.5 pr-3">Service</th>
                    <th className="py-1.5 pr-3">Layer</th>
                    <th className="py-1.5">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredPorts.map((p) => (
                    <tr key={`${p.port}-${p.service}`}>
                      <td className="py-1.5 pr-3 font-semibold text-sky-600 dark:text-sky-400">{p.port}</td>
                      <td className="py-1.5 pr-3">{p.protocol}</td>
                      <td className="py-1.5 pr-3 font-sans font-semibold">{p.service}</td>
                      <td className="py-1.5 pr-3 font-sans text-slate-500">{p.layer}</td>
                      <td className="py-1.5 font-sans text-slate-600 dark:text-slate-300">{p.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUITE 3: LEARNING UTILITIES (6) */}
      {suite === 'learning-utilities' && (
        <div className="space-y-6">
          {/* MAC Formatter + Binary/Dec/Hex Converter */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  MAC Address Format &amp; EUI-64 Tool
                </h2>
              </div>
              <input
                type="text"
                value={macInput}
                onChange={(e) => setMacInput(e.target.value)}
                placeholder="00:1A:2B:3C:4D:5E"
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1120]"
              />
              {!macRes.ok ? (
                <p className="text-xs text-red-600 dark:text-red-400">{macRes.error}</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  <ResultStat label="IEEE Colon" value={macRes.colon} />
                  <ResultStat label="Hyphenated" value={macRes.dash} />
                  <ResultStat label="Cisco Dot" value={macRes.ciscoDot} />
                  <ResultStat label="OUI Prefix" value={macRes.oui} />
                  <ResultStat label="Scope & Type" value={`${macRes.transmissionType} · ${macRes.administration}`} />
                  <ResultStat label="IPv6 EUI-64" value={macRes.eui64InterfaceId} />
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Binary / Decimal / Hexadecimal Converter
              </h2>
              <div className="flex gap-2">
                <select
                  value={numBase}
                  onChange={(e) => setNumBase(e.target.value as 'dec' | 'bin' | 'hex')}
                  className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                >
                  <option value="dec">Decimal</option>
                  <option value="bin">Binary</option>
                  <option value="hex">Hexadecimal</option>
                </select>
                <input
                  type="text"
                  value={numInput}
                  onChange={(e) => setNumInput(e.target.value)}
                  className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                />
              </div>
              {!numRes.ok ? (
                <p className="text-xs text-red-600 dark:text-red-400">{numRes.error}</p>
              ) : (
                <div className="space-y-2 font-mono text-xs">
                  <ResultStat label="Decimal" value={numRes.decimal} />
                  <ResultStat label="Hexadecimal (32-bit)" value={numRes.hexadecimal} />
                  <ResultStat label="32-Bit Binary" value={numRes.binary} />
                  <ResultStat label="Dotted Quad Equivalent" value={numRes.ipv4Dotted ?? '-'} />
                </div>
              )}
            </div>
          </div>

          {/* Ethernet Frame Explorer */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Ethernet Frame Explorer
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 font-mono text-xs">
              <input value={ethDstMac} onChange={(e) => setEthDstMac(e.target.value)} placeholder="Dst MAC" className="h-8 rounded-md border border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-[#0B1120]" />
              <input value={ethSrcMac} onChange={(e) => setEthSrcMac(e.target.value)} placeholder="Src MAC" className="h-8 rounded-md border border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-[#0B1120]" />
              <input value={ethVlanTag} onChange={(e) => setEthVlanTag(e.target.value)} placeholder="802.1Q VID (blank if untagged)" className="h-8 rounded-md border border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-[#0B1120]" />
              <input value={ethEtherType} onChange={(e) => setEthEtherType(e.target.value)} placeholder="EtherType" className="h-8 rounded-md border border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-[#0B1120]" />
            </div>
            <LessonDiagram
              type="ethernet-frame"
              title={`Interactive Frame Preview: ${ethSrcMac} -> ${ethDstMac}${ethVlanTag.trim() ? ` · 802.1Q VID ${ethVlanTag}` : ''} · ${ethEtherType}`}
            />
          </div>

          {/* OSI & TCP/IP Model Explorers */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                OSI 7-Layer Model Explorer
              </h2>
              <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
                {OSI_MODEL_LAYERS.map((l) => (
                  <div key={l.number} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between font-semibold">
                      <span>L{l.number} · {l.name}</span>
                      <span className="font-mono text-[11px] text-sky-600 dark:text-sky-400">PDU: {l.pdu}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {l.protocols} · Hardware: {l.hardware}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                TCP/IP Model Explorer &amp; Cable Reference
              </h2>
              <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
                {TCPIP_MODEL_LAYERS.map((layer) => (
                  <div key={layer.id} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between font-semibold">
                      <span>{layer.name}</span>
                      <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">{layer.osiEquivalent}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{layer.role}</p>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 pt-3 dark:border-slate-800 space-y-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Cable className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Supported Cable Media Reference</span>
                </h3>
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 font-mono text-[11px] dark:divide-slate-800/80">
                  {CABLE_TYPE_CATALOG.map((c) => (
                    <div key={c.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="font-sans font-semibold text-slate-800 dark:text-slate-200">{c.label}</span>
                      <span className="text-slate-500">{c.defaultBandwidthMbps} Mbps</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUITE 4: FIBER ENGINEERING TOOLS (6) */}
      {suite === 'fiber-engineering' && (
        <div className="space-y-6">
          {/* Optical Budget Calculator + Link Budget Planner */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Optical Budget &amp; Fiber Link Budget Planner
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  ITU-T G.984 Class B+ / C+ optical loss, Rx power, overload, and net safety margin validation
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {GPON_OPTICAL_CLASS_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setBudgetInput((prev) => ({
                        ...prev,
                        oltTransmitPowerDbm: p.txPowerDbm,
                        onuReceiverSensitivityDbm: p.onuSensitivityDbm,
                        overloadMaxDbm: p.overloadMaxDbm,
                      }))
                    }
                    className="rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <NumberInput label="OLT Tx (dBm)" value={budgetInput.oltTransmitPowerDbm} step={0.1} onChange={(v) => setBudgetInput((p) => ({ ...p, oltTransmitPowerDbm: v }))} />
              <NumberInput label="Fiber Length (km)" value={budgetInput.fiberLengthKm} step={0.5} onChange={(v) => setBudgetInput((p) => ({ ...p, fiberLengthKm: v }))} />
              <NumberInput label="Atten (dB/km)" value={budgetInput.fiberAttenuationDbPerKm} step={0.01} onChange={(v) => setBudgetInput((p) => ({ ...p, fiberAttenuationDbPerKm: v }))} />
              <label className="space-y-1">
                <span className="font-medium">Splitter Ratio</span>
                <select
                  value={budgetSplitterRatio}
                  onChange={(e) => {
                    const ratio = e.target.value as OpticalSplitterRatio;
                    setBudgetSplitterRatio(ratio);
                    setBudgetInput((p) => ({
                      ...p,
                      splitterInsertionLossDb: STANDARD_SPLITTER_LOSS_DB[ratio] ?? 10.5,
                    }));
                  }}
                  className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-[#0B1120]"
                >
                  <option value="1:2">1:2 (3.7 dB)</option>
                  <option value="1:4">1:4 (7.3 dB)</option>
                  <option value="1:8">1:8 (10.5 dB)</option>
                  <option value="1:16">1:16 (13.8 dB)</option>
                  <option value="1:32">1:32 (17.2 dB)</option>
                </select>
              </label>
              <NumberInput label="Connector Count" value={budgetInput.connectorCount} step={1} onChange={(v) => setBudgetInput((p) => ({ ...p, connectorCount: v }))} />
              <NumberInput label="Splice Count" value={budgetInput.spliceCount} step={1} onChange={(v) => setBudgetInput((p) => ({ ...p, spliceCount: v }))} />
              <NumberInput label="Extra Margin (dB)" value={budgetInput.additionalOpticalLossesDb} step={0.5} onChange={(v) => setBudgetInput((p) => ({ ...p, additionalOpticalLossesDb: v }))} />
              <NumberInput label="ONU Sensitivity (dBm)" value={budgetInput.onuReceiverSensitivityDbm} step={0.5} onChange={(v) => setBudgetInput((p) => ({ ...p, onuReceiverSensitivityDbm: v }))} />
            </div>

            {!budgetRes.valid ? (
              <p className="text-xs text-red-600 dark:text-red-400">{budgetRes.error}</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono text-xs">
                <ResultStat label="Total Optical Loss" value={`${budgetRes.totalOpticalLossDb.toFixed(2)} dB`} />
                <ResultStat label="Estimated ONU Rx" value={`${budgetRes.estimatedReceivedPowerDbm.toFixed(2)} dBm`} />
                <ResultStat label="Net Optical Margin" value={`${budgetRes.opticalMarginDb.toFixed(2)} dB`} />
                <ResultStat
                  label="Link Verdict"
                  value={budgetRes.status.toUpperCase()}
                  tone={budgetRes.status === 'pass' ? 'emerald' : budgetRes.status === 'warning' ? 'amber' : 'red'}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Fiber Attenuation Calculator */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Fiber Attenuation Calculator
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <NumberInput label="Length (km)" value={attenLen} step={0.5} onChange={setAttenLen} />
                <NumberInput label="Loss (dB/km)" value={attenRate} step={0.01} onChange={setAttenRate} />
                <NumberInput label="Splices" value={attenSplices} step={1} onChange={setAttenSplices} />
                <NumberInput label="dB/Splice" value={attenSpliceDb} step={0.05} onChange={setAttenSpliceDb} />
                <NumberInput label="Connectors" value={attenConns} step={1} onChange={setAttenConns} />
                <NumberInput label="dB/Conn" value={attenConnDb} step={0.05} onChange={setAttenConnDb} />
                <NumberInput label="Extra Margin" value={attenMargin} step={0.5} onChange={setAttenMargin} />
              </div>
              {!attenRes.ok ? (
                <p className="text-xs text-red-600">{attenRes.error}</p>
              ) : (
                <div className="font-mono text-xs space-y-1">
                  <ResultStat label="Span Attenuation (excl. split)" value={`${attenRes.totalAttenuationDb} dB`} />
                  <p className="text-[11px] text-slate-500">
                    Fiber {attenRes.fiberLossDb} + Splices {attenRes.spliceLossTotalDb} + Conn {attenRes.connectorLossTotalDb}
                  </p>
                </div>
              )}
            </div>

            {/* Splitter Loss Calculator */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Cascaded Splitter Loss
              </h2>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span>Primary Splitter</span>
                  <select value={split1} onChange={(e) => setSplit1(e.target.value as OpticalSplitterRatio)} className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono dark:border-slate-700 dark:bg-[#0B1120]">
                    <option value="1:2">1:2</option>
                    <option value="1:4">1:4</option>
                    <option value="1:8">1:8</option>
                    <option value="1:16">1:16</option>
                    <option value="1:32">1:32</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span>Secondary FDB</span>
                  <select value={split2} onChange={(e) => setSplit2(e.target.value as OpticalSplitterRatio | 'none')} className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono dark:border-slate-700 dark:bg-[#0B1120]">
                    <option value="none">None</option>
                    <option value="1:2">1:2</option>
                    <option value="1:4">1:4</option>
                    <option value="1:8">1:8</option>
                    <option value="1:16">1:16</option>
                  </select>
                </label>
              </div>
              <div className="font-mono text-xs space-y-2">
                <ResultStat label="Effective Split Ratio" value={`1:${splitLossRes.totalSplitFactor}`} />
                <ResultStat label="Practical Insertion Loss" value={`${splitLossRes.practicalLossDb} dB`} />
                <p className="text-[11px] text-slate-500">
                  Ideal 10·log10({splitLossRes.totalSplitFactor}) = {splitLossRes.theoreticalIdealDb} dB · {splitLossRes.perStageSummary}
                </p>
              </div>
            </div>

            {/* dBm <-> mW Converters */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827] space-y-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                dBm &lt;-&gt; mW Optical Power
              </h2>
              <div className="space-y-1.5 text-xs">
                <label className="font-medium">Convert dBm -&gt; mW</label>
                <input
                  type="number"
                  step={0.5}
                  value={dbmVal}
                  onChange={(e) => setDbmVal(e.target.value)}
                  className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono dark:border-slate-700 dark:bg-[#0B1120]"
                />
                {!dbmToMwRes.ok ? (
                  <p className="text-red-600">{dbmToMwRes.error}</p>
                ) : (
                  <p className="font-mono font-semibold text-sky-600 dark:text-sky-400">
                    = {dbmToMwRes.mw!.toFixed(5)} mW
                  </p>
                )}
              </div>

              <div className="border-t border-slate-200 pt-3 dark:border-slate-800 space-y-1.5 text-xs">
                <label className="font-medium">Convert mW -&gt; dBm</label>
                <input
                  type="number"
                  step={0.1}
                  value={mwVal}
                  onChange={(e) => setMwVal(e.target.value)}
                  className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono dark:border-slate-700 dark:bg-[#0B1120]"
                />
                {!mwToDbmRes.ok ? (
                  <p className="text-red-600">{mwToDbmRes.error}</p>
                ) : (
                  <p className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    = {mwToDbmRes.dbm! >= 0 ? `+${mwToDbmRes.dbm}` : mwToDbmRes.dbm} dBm
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function ResultStat({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'emerald' | 'amber' | 'red';
}) {
  const color =
    tone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : tone === 'amber'
        ? 'text-amber-600 dark:text-amber-400'
        : tone === 'red'
          ? 'text-red-600 dark:text-red-400'
          : 'text-slate-900 dark:text-white';
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-[#0B1120]">
      <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">{label}</p>
      <p className={cn('mt-0.5 font-semibold truncate', color)}>{value}</p>
    </div>
  );
}

function NumberInput({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="space-y-1">
      <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-8 w-full rounded-md border border-slate-300 bg-white px-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
      />
    </label>
  );
}
