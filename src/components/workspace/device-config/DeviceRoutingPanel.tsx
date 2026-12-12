import { Network, Plus, Route, Shield, Table2, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  computeEffectiveRoutingTable,
  isValidIpv4,
  maskToCidr,
  normalizeDeviceRoutes,
} from '../../../features/devices';
import { useProjectsStore, useSimulationStore } from '../../../store';
import type { AclRuleEntry, Device } from '../../../types';
import { cn } from '../../../utilities';

interface DeviceRoutingPanelProps {
  device: Device;
  compact?: boolean;
}

export function DeviceRoutingPanel({
  device,
  compact = false,
}: DeviceRoutingPanelProps) {
  const updateDeviceGeneralConfig = useProjectsStore(
    (state) => state.updateDeviceGeneralConfig,
  );
  const upsertDeviceStaticRoute = useProjectsStore(
    (state) => state.upsertDeviceStaticRoute,
  );
  const deleteDeviceStaticRoute = useProjectsStore(
    (state) => state.deleteDeviceStaticRoute,
  );
  const updateDeviceNatConfig = useProjectsStore(
    (state) => state.updateDeviceNatConfig,
  );
  const upsertDeviceAclRule = useProjectsStore(
    (state) => state.upsertDeviceAclRule,
  );
  const deleteDeviceAclRule = useProjectsStore(
    (state) => state.deleteDeviceAclRule,
  );

  const arpEntries = useSimulationStore(
    (state) => state.networkState.arpCachesByDeviceId[device.id] ?? [],
  );
  const macEntries = useSimulationStore(
    (state) => state.networkState.macTablesByDeviceId[device.id] ?? [],
  );
  const natTranslations = useSimulationStore(
    (state) => state.networkState.natTablesByDeviceId[device.id] ?? [],
  );

  const routingRows = computeEffectiveRoutingTable(device);
  const staticRoutes = normalizeDeviceRoutes(device);
  const isL3Router =
    device.category === 'router' ||
    device.category === 'security' ||
    Boolean(device.ipRouting);

  const [gatewayInput, setGatewayInput] = useState(device.defaultGateway ?? '');
  const [gatewayError, setGatewayError] = useState<string | null>(null);

  const [dest, setDest] = useState('');
  const [mask, setMask] = useState('255.255.255.0');
  const [nextHop, setNextHop] = useState('');
  const [exitInterface, setExitInterface] = useState('');
  const [routeError, setRouteError] = useState<string | null>(null);

  // ACL rule form state
  const [aclAction, setAclAction] = useState<'permit' | 'deny'>('deny');
  const [aclProtocol, setAclProtocol] = useState<AclRuleEntry['protocol']>('icmp');
  const [aclSrcNet, setAclSrcNet] = useState('');
  const [aclSrcMask, setAclSrcMask] = useState('255.255.255.0');
  const [aclDstNet, setAclDstNet] = useState('');
  const [aclDstMask, setAclDstMask] = useState('255.255.255.0');
  const [aclDirection, setAclDirection] = useState<'in' | 'out'>('in');
  const [aclInterfaceId, setAclInterfaceId] = useState('');
  const [aclError, setAclError] = useState<string | null>(null);

  useEffect(() => {
    setGatewayInput(device.defaultGateway ?? '');
    setGatewayError(null);
    setRouteError(null);
    setAclError(null);
  }, [device.id, device.defaultGateway]);

  const handleSaveGateway = (event: FormEvent) => {
    event.preventDefault();
    const clean = gatewayInput.trim();
    if (clean && !isValidIpv4(clean)) {
      setGatewayError('Enter a valid IPv4 default route gateway.');
      return;
    }
    setGatewayError(null);
    updateDeviceGeneralConfig(device.id, { defaultGateway: clean }, 'routing');
  };

  const handleAddStaticRoute = (event: FormEvent) => {
    event.preventDefault();
    if (!isValidIpv4(dest.trim())) {
      setRouteError('Destination network must be a valid IPv4 address.');
      return;
    }
    if (maskToCidr(mask.trim()) === null) {
      setRouteError('Subnet mask must be valid (e.g. 255.255.255.0 or 0.0.0.0).');
      return;
    }
    if (!isValidIpv4(nextHop.trim())) {
      setRouteError('Next-hop IP must be a valid IPv4 address.');
      return;
    }

    setRouteError(null);
    upsertDeviceStaticRoute(device.id, {
      destination: dest.trim(),
      subnetMask: mask.trim(),
      nextHop: nextHop.trim(),
      exitInterface: exitInterface || undefined,
      metric: 1,
    });
    setDest('');
    setNextHop('');
  };

  const handleAddAclRule = (event: FormEvent) => {
    event.preventDefault();
    if (aclSrcNet.trim() && (!isValidIpv4(aclSrcNet.trim()) || maskToCidr(aclSrcMask.trim()) === null)) {
      setAclError('Enter a valid source IPv4 network and mask (or leave blank for any).');
      return;
    }
    if (aclDstNet.trim() && (!isValidIpv4(aclDstNet.trim()) || maskToCidr(aclDstMask.trim()) === null)) {
      setAclError('Enter a valid destination IPv4 network and mask (or leave blank for any).');
      return;
    }

    setAclError(null);
    upsertDeviceAclRule(device.id, {
      action: aclAction,
      protocol: aclProtocol,
      sourceNetwork: aclSrcNet.trim() || undefined,
      sourceMask: aclSrcNet.trim() ? aclSrcMask.trim() : undefined,
      destinationNetwork: aclDstNet.trim() || undefined,
      destinationMask: aclDstNet.trim() ? aclDstMask.trim() : undefined,
      direction: aclDirection,
      interfaceId: aclInterfaceId || undefined,
    });
    setAclSrcNet('');
    setAclDstNet('');
  };

  const natConfig = device.natConfig ?? {
    enabled: false,
    overloadPat: true,
    insideInterfaceIds: [],
    outsideInterfaceId: undefined,
  };
  const aclRules = device.aclRules ?? [];
  const dataInterfaces = device.interfaces.filter((i) => i.medium !== 'console');

  return (
    <div className="space-y-4 text-xs">
      {/* Default Route / Gateway */}
      <form
        onSubmit={handleSaveGateway}
        className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#0B1120]"
      >
        <label className="block text-[11px] font-semibold text-slate-800 dark:text-slate-200">
          Default Route / Gateway of Last Resort
        </label>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={gatewayInput}
            onChange={(e) => setGatewayInput(e.target.value)}
            placeholder="e.g. 192.168.1.1"
            className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
          />
          <button
            type="submit"
            className="rounded bg-sky-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
          >
            Set
          </button>
        </div>
        {gatewayError && (
          <p className="text-[11px] text-red-600 dark:text-red-400">{gatewayError}</p>
        )}
      </form>

      {/* Active Routing Table */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <Route className="h-3.5 w-3.5 text-sky-500" />
            <span>Computed Routing Table</span>
          </h4>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {routingRows.length} entr{routingRows.length === 1 ? 'y' : 'ies'}
          </span>
        </div>

        {routingRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No routes installed. Assign interface IP addresses or add a static route below.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left font-mono text-[11px]">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-400">
                <tr>
                  <th className="px-2 py-1.5">Code</th>
                  <th className="px-2 py-1.5">Prefix</th>
                  <th className="px-2 py-1.5">Next Hop / Via</th>
                  <th className="px-2 py-1.5">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {routingRows.map((row, idx) => (
                  <tr
                    key={`${row.code}-${row.prefix}-${row.interfaceName}-${idx}`}
                    className="text-slate-800 dark:text-slate-200"
                  >
                    <td className="px-2 py-1.5 font-semibold text-sky-600 dark:text-sky-400">
                      {row.code}
                    </td>
                    <td className="px-2 py-1.5 tabular-nums">
                      {row.prefix}/{row.cidr}
                    </td>
                    <td className="px-2 py-1.5 truncate max-w-[140px]">
                      {row.nextHop === 'directly connected'
                        ? row.interfaceName
                        : `${row.nextHop} (${row.interfaceName})`}
                    </td>
                    <td className="px-2 py-1.5">
                      <span
                        className={cn(
                          row.active
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400',
                        )}
                      >
                        {row.active ? 'active' : 'link down'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Static Route */}
      <form
        onSubmit={handleAddStaticRoute}
        className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800"
      >
        <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
          Static Routes
        </h4>

        <div
          className={cn(
            'grid gap-2',
            compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2',
          )}
        >
          <input
            type="text"
            value={dest}
            onChange={(e) => setDest(e.target.value)}
            placeholder="Network (e.g. 10.20.0.0)"
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
          />
          <input
            type="text"
            value={mask}
            onChange={(e) => setMask(e.target.value)}
            placeholder="Mask (e.g. 255.255.255.0)"
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
          />
          <input
            type="text"
            value={nextHop}
            onChange={(e) => setNextHop(e.target.value)}
            placeholder="Next-hop IP (e.g. 192.168.1.254)"
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
          />
          <select
            value={exitInterface}
            onChange={(e) => setExitInterface(e.target.value)}
            className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
          >
            <option value="">Auto exit interface</option>
            {dataInterfaces.map((iface) => (
              <option key={iface.id} value={iface.name}>
                {iface.name}
              </option>
            ))}
          </select>
        </div>

        {routeError && (
          <p className="text-[11px] text-red-600 dark:text-red-400">{routeError}</p>
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Static Route</span>
        </button>

        {staticRoutes.length > 0 && (
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {staticRoutes.map((route) => (
              <div
                key={route.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 font-mono text-[11px]"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900 dark:text-white">
                    {route.destination} / {route.subnetMask}
                  </p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    via {route.nextHop}
                    {route.exitInterface ? ` (${route.exitInterface})` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteDeviceStaticRoute(device.id, route.id)}
                  className="shrink-0 rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                  aria-label="Delete static route"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Live ARP Cache */}
      <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <Table2 className="h-3.5 w-3.5 text-sky-500" />
            <span>Runtime ARP Cache</span>
          </h4>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {arpEntries.length} dynamic
          </span>
        </div>
        {arpEntries.length === 0 ? (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            ARP cache is empty until IPv4 traffic resolves local neighbors.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left font-mono text-[10px]">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-400">
                <tr>
                  <th className="px-2 py-1">IP Address</th>
                  <th className="px-2 py-1">MAC Address</th>
                  <th className="px-2 py-1">Interface</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {arpEntries.map((entry) => (
                  <tr key={`${entry.ipAddress}-${entry.interfaceId}`}>
                    <td className="px-2 py-1 text-slate-900 dark:text-white">
                      {entry.ipAddress}
                    </td>
                    <td className="px-2 py-1 text-slate-600 dark:text-slate-300">
                      {entry.macAddress}
                    </td>
                    <td className="px-2 py-1 text-slate-500">{entry.interfaceName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Switch MAC Address Table */}
      {(device.category === 'switch' || macEntries.length > 0) && (
        <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Network className="h-3.5 w-3.5 text-sky-500" />
              <span>MAC Address Table</span>
            </h4>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {macEntries.length} learned
            </span>
          </div>
          {macEntries.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              No MAC addresses learned yet. Run traffic across switched ports to populate CAM entries.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left font-mono text-[10px]">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-400">
                  <tr>
                    <th className="px-2 py-1">VLAN</th>
                    <th className="px-2 py-1">MAC Address</th>
                    <th className="px-2 py-1">Port</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {macEntries.map((entry) => (
                    <tr key={`${entry.vlanId}-${entry.macAddress}`}>
                      <td className="px-2 py-1 text-sky-600 dark:text-sky-400">
                        {entry.vlanId}
                      </td>
                      <td className="px-2 py-1 text-slate-900 dark:text-white">
                        {entry.macAddress}
                      </td>
                      <td className="px-2 py-1 text-slate-500">{entry.interfaceName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* NAT / PAT Configuration & ACLs on L3 devices */}
      {isL3Router && (
        <>
          <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                NAT / PAT Overload
              </h4>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={natConfig.enabled}
                  onChange={(e) =>
                    updateDeviceNatConfig(device.id, {
                      ...natConfig,
                      enabled: e.target.checked,
                    })
                  }
                  className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
                />
                <span>{natConfig.enabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#0B1120]">
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  NAT Outside Interface
                </span>
                <select
                  value={natConfig.outsideInterfaceId ?? ''}
                  onChange={(e) =>
                    updateDeviceNatConfig(device.id, {
                      ...natConfig,
                      outsideInterfaceId: e.target.value || undefined,
                      insideInterfaceIds: natConfig.insideInterfaceIds.filter(
                        (id) => id !== e.target.value,
                      ),
                    })
                  }
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
                >
                  <option value="">None selected</option>
                  {dataInterfaces.map((iface) => (
                    <option key={iface.id} value={iface.id}>
                      {iface.name} ({iface.ipAddress || 'no IP'})
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1">
                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                  NAT Inside Interfaces
                </span>
                <div className="flex flex-wrap gap-2">
                  {dataInterfaces
                    .filter((iface) => iface.id !== natConfig.outsideInterfaceId)
                    .map((iface) => {
                      const isInside = natConfig.insideInterfaceIds.includes(iface.id);
                      return (
                        <label
                          key={iface.id}
                          className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-700 dark:text-slate-300"
                        >
                          <input
                            type="checkbox"
                            checked={isInside}
                            onChange={(e) => {
                              const nextInside = e.target.checked
                                ? [...natConfig.insideInterfaceIds, iface.id]
                                : natConfig.insideInterfaceIds.filter(
                                    (id) => id !== iface.id,
                                  );
                              updateDeviceNatConfig(device.id, {
                                ...natConfig,
                                enabled:
                                  e.target.checked && natConfig.outsideInterfaceId
                                    ? true
                                    : natConfig.enabled,
                                insideInterfaceIds: nextInside,
                              });
                            }}
                            className="h-3 w-3 rounded border-slate-300 text-sky-600"
                          />
                          <span>{iface.name}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            {natTranslations.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left font-mono text-[10px]">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-400">
                    <tr>
                      <th className="px-2 py-1">Proto</th>
                      <th className="px-2 py-1">Inside Local</th>
                      <th className="px-2 py-1">Inside Global</th>
                      <th className="px-2 py-1">Outside</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {natTranslations.map((entry) => (
                      <tr key={entry.id}>
                        <td className="px-2 py-1 text-sky-600 dark:text-sky-400">
                          {entry.protocol}
                        </td>
                        <td className="px-2 py-1">
                          {entry.insideLocalIp}:{entry.insideLocalPort}
                        </td>
                        <td className="px-2 py-1 text-emerald-600 dark:text-emerald-400">
                          {entry.insideGlobalIp}:{entry.insideGlobalPort}
                        </td>
                        <td className="px-2 py-1">
                          {entry.outsideIp}:{entry.outsidePort}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <form
            onSubmit={handleAddAclRule}
            className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800"
          >
            <div className="flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Shield className="h-3.5 w-3.5 text-sky-500" />
                <span>IPv4 Access Control List</span>
              </h4>
              <span className="font-mono text-[10px] text-slate-500">
                {aclRules.length} rule{aclRules.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className={cn('grid gap-1.5', compact ? 'grid-cols-2' : 'grid-cols-3')}>
              <select
                value={aclAction}
                onChange={(e) => setAclAction(e.target.value as 'permit' | 'deny')}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              >
                <option value="deny">deny</option>
                <option value="permit">permit</option>
              </select>
              <select
                value={aclProtocol}
                onChange={(e) =>
                  setAclProtocol(e.target.value as AclRuleEntry['protocol'])
                }
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              >
                <option value="any">any</option>
                <option value="icmp">icmp</option>
                <option value="tcp">tcp</option>
                <option value="udp">udp</option>
              </select>
              <select
                value={aclDirection}
                onChange={(e) => setAclDirection(e.target.value as 'in' | 'out')}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              >
                <option value="in">direction: in</option>
                <option value="out">direction: out</option>
              </select>
              <input
                type="text"
                value={aclSrcNet}
                onChange={(e) => setAclSrcNet(e.target.value)}
                placeholder="Src net (blank=any)"
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
              <input
                type="text"
                value={aclSrcMask}
                onChange={(e) => setAclSrcMask(e.target.value)}
                placeholder="Src mask"
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
              <select
                value={aclInterfaceId}
                onChange={(e) => setAclInterfaceId(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              >
                <option value="">All interfaces</option>
                {dataInterfaces.map((iface) => (
                  <option key={iface.id} value={iface.id}>
                    {iface.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={aclDstNet}
                onChange={(e) => setAclDstNet(e.target.value)}
                placeholder="Dst net (blank=any)"
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
              <input
                type="text"
                value={aclDstMask}
                onChange={(e) => setAclDstMask(e.target.value)}
                placeholder="Dst mask"
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded bg-sky-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
              >
                <Plus className="h-3 w-3" />
                <span>Add ACL</span>
              </button>
            </div>

            {aclError && (
              <p className="text-[11px] text-red-600 dark:text-red-400">{aclError}</p>
            )}

            {aclRules.length > 0 && (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {aclRules.map((rule) => {
                  const ifaceName = rule.interfaceId
                    ? device.interfaces.find((i) => i.id === rule.interfaceId)?.name
                    : undefined;
                  return (
                    <div
                      key={rule.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 font-mono text-[10px]"
                    >
                      <span className="truncate text-slate-900 dark:text-slate-100">
                        <span
                          className={
                            rule.action === 'deny'
                              ? 'font-semibold text-red-600 dark:text-red-400'
                              : 'font-semibold text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {rule.action.toUpperCase()}
                        </span>{' '}
                        {rule.protocol} {rule.sourceNetwork ?? 'any'} →{' '}
                        {rule.destinationNetwork ?? 'any'} ({rule.direction ?? 'in'}
                        {ifaceName ? ` · ${ifaceName}` : ''})
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteDeviceAclRule(device.id, rule.id)}
                        className="shrink-0 rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                        aria-label="Delete ACL rule"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </form>
        </>
      )}
    </div>
  );
}
