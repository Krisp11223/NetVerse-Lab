import { Cable, Check, ChevronDown, ChevronRight, Power, Unplug } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  isValidIpv4,
  maskToCidr,
  normalizeDeviceVlans,
} from '../../../features/devices';
import { isInterfaceOccupied } from '../../../features/workspace';
import {
  useProjectsStore,
  useSimulationStore,
  useWorkspaceStore,
} from '../../../store';
import type {
  Device,
  DeviceInterface,
  InterfaceTrafficStats,
} from '../../../types';
import { cn } from '../../../utilities';

interface DeviceInterfacesPanelProps {
  device: Device;
  compact?: boolean;
  initialExpandedInterfaceId?: string | null;
}

export function DeviceInterfacesPanel({
  device,
  compact = false,
  initialExpandedInterfaceId = null,
}: DeviceInterfacesPanelProps) {
  const activeProject = useProjectsStore((state) => state.activeProject);
  const toggleInterfaceAdminState = useProjectsStore(
    (state) => state.toggleInterfaceAdminState,
  );
  const updateDeviceInterfaceConfig = useProjectsStore(
    (state) => state.updateDeviceInterfaceConfig,
  );
  const deleteConnections = useProjectsStore((state) => state.deleteConnections);

  const setActiveTool = useWorkspaceStore((state) => state.setActiveTool);
  const setPendingConnectionSource = useWorkspaceStore(
    (state) => state.setPendingConnectionSource,
  );
  const setConnectionBanner = useWorkspaceStore((state) => state.setConnectionBanner);

  const allDevices = activeProject?.devices ?? [device];
  const deviceMap = new Map(allDevices.map((d) => [d.id, d]));
  const vlans = normalizeDeviceVlans(device);
  const interfaceStatsByKey = useSimulationStore(
    (state) => state.networkState.interfaceStatsByKey,
  );

  const [expandedId, setExpandedId] = useState<string | null>(
    initialExpandedInterfaceId ?? device.interfaces[0]?.id ?? null,
  );

  useEffect(() => {
    if (initialExpandedInterfaceId) {
      setExpandedId(initialExpandedInterfaceId);
    } else if (!device.interfaces.some((i) => i.id === expandedId)) {
      setExpandedId(device.interfaces[0]?.id ?? null);
    }
  }, [device.id, initialExpandedInterfaceId]);

  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>
          Interfaces on{' '}
          <span className="font-semibold text-slate-900 dark:text-white">
            {device.hostname}
          </span>
        </span>
        <span className="font-mono tabular-nums">
          {device.interfaces.filter((i) => i.operationalState === 'up').length}/
          {device.interfaces.length} up
        </span>
      </div>

      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {device.interfaces.map((iface) => {
          const occupied = isInterfaceOccupied(iface);
          const peerDevice = iface.connectedDeviceId
            ? deviceMap.get(iface.connectedDeviceId)
            : undefined;
          const peerIface = peerDevice?.interfaces.find(
            (p) => p.id === iface.connectedInterfaceId,
          );
          const isExpanded = expandedId === iface.id;

          return (
            <InterfaceRowEditor
              key={iface.id}
              device={device}
              iface={iface}
              vlans={vlans}
              occupied={occupied}
              peerLabel={
                occupied && peerDevice && peerIface
                  ? `${peerDevice.hostname}:${peerIface.name}`
                  : null
              }
              isExpanded={isExpanded}
              compact={compact}
              stats={interfaceStatsByKey[`${device.id}:${iface.id}`]}
              onToggleExpand={() =>
                setExpandedId((prev) => (prev === iface.id ? null : iface.id))
              }
              onToggleAdmin={() => toggleInterfaceAdminState(device.id, iface.id)}
              onDisconnect={() => {
                if (iface.connectedConnectionId) {
                  deleteConnections([iface.connectedConnectionId]);
                }
              }}
              onConnect={() => {
                setActiveTool('connect');
                setPendingConnectionSource({
                  deviceId: device.id,
                  interfaceId: iface.id,
                });
                setConnectionBanner({
                  kind: 'info',
                  message: `Select a compatible destination port for ${device.name} (${iface.name}).`,
                });
              }}
              onSaveConfig={(patch) =>
                updateDeviceInterfaceConfig(device.id, iface.id, patch)
              }
            />
          );
        })}
      </div>
    </div>
  );
}

interface InterfaceRowEditorProps {
  device: Device;
  iface: DeviceInterface;
  vlans: ReturnType<typeof normalizeDeviceVlans>;
  occupied: boolean;
  peerLabel: string | null;
  isExpanded: boolean;
  compact: boolean;
  stats?: InterfaceTrafficStats;
  onToggleExpand: () => void;
  onToggleAdmin: () => void;
  onDisconnect: () => void;
  onConnect: () => void;
  onSaveConfig: (
    patch: Partial<
      Pick<
        DeviceInterface,
        | 'ipAddress'
        | 'subnetMask'
        | 'dhcpEnabled'
        | 'description'
        | 'vlanId'
        | 'switchportMode'
        | 'duplex'
        | 'mtu'
      >
    >,
  ) => void;
}

function InterfaceRowEditor({
  device,
  iface,
  vlans,
  occupied,
  peerLabel,
  isExpanded,
  compact,
  stats,
  onToggleExpand,
  onToggleAdmin,
  onDisconnect,
  onConnect,
  onSaveConfig,
}: InterfaceRowEditorProps) {
  const [ipAddress, setIpAddress] = useState(iface.ipAddress ?? '');
  const [subnetMask, setSubnetMask] = useState(iface.subnetMask ?? '');
  const [dhcpEnabled, setDhcpEnabled] = useState(Boolean(iface.dhcpEnabled));
  const [description, setDescription] = useState(iface.description ?? '');
  const [vlanId, setVlanId] = useState<string>(iface.vlanId ? String(iface.vlanId) : '1');
  const [switchportMode, setSwitchportMode] = useState<'access' | 'trunk'>(
    iface.switchportMode ?? 'access',
  );
  const [duplex, setDuplex] = useState<'auto' | 'full' | 'half'>(iface.duplex ?? 'auto');
  const [mtu, setMtu] = useState(String(iface.mtu ?? 1500));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setIpAddress(iface.ipAddress ?? '');
    setSubnetMask(iface.subnetMask ?? '');
    setDhcpEnabled(Boolean(iface.dhcpEnabled));
    setDescription(iface.description ?? '');
    setVlanId(iface.vlanId ? String(iface.vlanId) : '1');
    setSwitchportMode(iface.switchportMode ?? 'access');
    setDuplex(iface.duplex ?? 'auto');
    setMtu(String(iface.mtu ?? 1500));
    setError(null);
  }, [
    iface.id,
    iface.ipAddress,
    iface.subnetMask,
    iface.dhcpEnabled,
    iface.description,
    iface.vlanId,
    iface.switchportMode,
    iface.duplex,
    iface.mtu,
  ]);

  const isConsoleOrPassive =
    iface.medium === 'console' || iface.mode === 'optical-passive';
  const isSwitchPort =
    device.category === 'switch' || iface.mode === 'access' || iface.mode === 'trunk';

  const handleSave = () => {
    if (!dhcpEnabled && (ipAddress.trim() || subnetMask.trim())) {
      if (!isValidIpv4(ipAddress.trim())) {
        setError('Enter a valid IPv4 address.');
        return;
      }
      if (maskToCidr(subnetMask.trim()) === null) {
        setError('Enter a valid subnet mask (e.g. 255.255.255.0).');
        return;
      }
    }

    const parsedMtu = Number(mtu);
    if (!Number.isInteger(parsedMtu) || parsedMtu < 576 || parsedMtu > 9216) {
      setError('MTU must be between 576 and 9216.');
      return;
    }

    setError(null);
    onSaveConfig({
      ipAddress: dhcpEnabled ? '' : ipAddress.trim(),
      subnetMask: dhcpEnabled ? '' : subnetMask.trim(),
      dhcpEnabled,
      description: description.trim(),
      vlanId: isSwitchPort ? Number(vlanId) || 1 : iface.vlanId,
      switchportMode: isSwitchPort ? switchportMode : iface.switchportMode,
      duplex,
      mtu: parsedMtu,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="p-2.5 space-y-2">
      {/* Header Summary */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex min-w-0 flex-1 items-start gap-1.5 text-left"
        >
          {isExpanded ? (
            <ChevronDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
          )}
          <div className="min-w-0">
            <p className="truncate font-mono font-semibold text-slate-900 dark:text-slate-100">
              {iface.name}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {iface.interfaceType} ·{' '}
              {peerLabel ? `→ ${peerLabel}` : `Media: ${iface.supportedMedia.join(', ')}`}
            </p>
          </div>
        </button>

        <div className="shrink-0 text-right font-mono tabular-nums text-[11px]">
          <p className="text-slate-700 dark:text-slate-300">
            {iface.speedMbps >= 1000
              ? `${iface.speedMbps / 1000} Gbps`
              : `${iface.speedMbps} Mbps`}
          </p>
          <p
            className={cn(
              'capitalize',
              iface.operationalState === 'up'
                ? 'text-emerald-600 dark:text-emerald-400'
                : iface.operationalState === 'negotiating'
                  ? 'text-amber-600 dark:text-amber-400'
                  : iface.operationalState === 'fault'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-400 dark:text-slate-500',
            )}
          >
            {iface.adminState}/{iface.operationalState}
          </p>
        </div>
      </div>

      {/* Compact IP & Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 pl-5">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-600 dark:text-slate-300">
          <span>
            {iface.dhcpEnabled
              ? iface.ipAddress
                ? `DHCP: ${iface.ipAddress}${iface.subnetMask ? ` / ${iface.subnetMask}` : ''}`
                : 'IP: DHCP'
              : iface.ipAddress
                ? `${iface.ipAddress}${iface.subnetMask ? ` / ${iface.subnetMask}` : ''}`
                : iface.vlanId
                  ? `VLAN ${iface.vlanId} (${iface.switchportMode ?? 'access'})`
                  : 'IP unassigned'}
          </span>
          {stats && (
            <span className="tabular-nums text-slate-500 dark:text-slate-400">
              · RX {stats.rxPackets} · TX {stats.txPackets}
              {stats.droppedPackets > 0 ? ` · Drop ${stats.droppedPackets}` : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleAdmin}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Power className="h-3 w-3" />
            <span>{iface.adminState === 'up' ? 'Admin Down' : 'Admin Up'}</span>
          </button>

          {occupied ? (
            <button
              type="button"
              onClick={onDisconnect}
              className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-0.5 text-[10px] font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
            >
              <Unplug className="h-3 w-3" />
              <span>Disconnect</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnect}
              className="inline-flex items-center gap-1 rounded border border-sky-300 px-2 py-0.5 text-[10px] font-medium text-sky-700 hover:bg-sky-50 dark:border-sky-700 dark:text-sky-300 dark:hover:bg-sky-950/40"
            >
              <Cable className="h-3 w-3" />
              <span>Connect</span>
            </button>
          )}
        </div>
      </div>

      {/* Expanded Editable Configuration Form */}
      {isExpanded && !isConsoleOrPassive && (
        <div className="mt-2 ml-5 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#0B1120]">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              MAC: {iface.macAddress ?? 'N/A'}
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={dhcpEnabled}
                onChange={(e) => setDhcpEnabled(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
              />
              <span>Use DHCP</span>
            </label>
          </div>

          <div
            className={cn(
              'grid gap-2',
              compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2',
            )}
          >
            <label className="block space-y-1">
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                IPv4 Address
              </span>
              <input
                type="text"
                disabled={dhcpEnabled}
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="e.g. 192.168.10.1"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 disabled:opacity-50 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                Subnet Mask
              </span>
              <input
                type="text"
                disabled={dhcpEnabled}
                value={subnetMask}
                onChange={(e) => setSubnetMask(e.target.value)}
                placeholder="e.g. 255.255.255.0"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 disabled:opacity-50 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                Description
              </span>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Uplink to Core"
                className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
              />
            </label>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Duplex
                </span>
                <select
                  value={duplex}
                  onChange={(e) =>
                    setDuplex(e.target.value as 'auto' | 'full' | 'half')
                  }
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
                >
                  <option value="auto">auto</option>
                  <option value="full">full</option>
                  <option value="half">half</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  MTU
                </span>
                <input
                  type="number"
                  min={576}
                  max={9216}
                  value={mtu}
                  onChange={(e) => setMtu(e.target.value)}
                  className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
                />
              </label>
            </div>

            {isSwitchPort && (
              <>
                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Switchport Mode
                  </span>
                  <select
                    value={switchportMode}
                    onChange={(e) =>
                      setSwitchportMode(e.target.value as 'access' | 'trunk')
                    }
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
                  >
                    <option value="access">access</option>
                    <option value="trunk">trunk</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    Access VLAN
                  </span>
                  <select
                    value={vlanId}
                    disabled={switchportMode === 'trunk'}
                    onChange={(e) => setVlanId(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 disabled:opacity-50 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0F172A] dark:text-white"
                  >
                    {vlans.map((v) => (
                      <option key={v.id} value={String(v.id)}>
                        {v.id} ({v.name})
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>

          {error && (
            <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>
          )}

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1 rounded bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
            >
              {saved ? <Check className="h-3 w-3" /> : null}
              <span>{saved ? 'Saved' : 'Save Interface'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
