import { Check, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatRunningConfig } from '../../../features/cli';
import {
  getDeviceModelById,
  isValidIpv4,
  normalizeDeviceVlans,
} from '../../../features/devices';
import { useProjectsStore } from '../../../store';
import type { Device } from '../../../types';
import { cn } from '../../../utilities';

interface DeviceGeneralConfigPanelProps {
  device: Device;
  compact?: boolean;
}

export function DeviceGeneralConfigPanel({
  device,
  compact = false,
}: DeviceGeneralConfigPanelProps) {
  const updateDeviceGeneralConfig = useProjectsStore(
    (state) => state.updateDeviceGeneralConfig,
  );
  const saveDeviceStartupConfig = useProjectsStore(
    (state) => state.saveDeviceStartupConfig,
  );
  const upsertDeviceVlan = useProjectsStore((state) => state.upsertDeviceVlan);
  const deleteDeviceVlan = useProjectsStore((state) => state.deleteDeviceVlan);

  const model = getDeviceModelById(device.modelId);
  const vlans = normalizeDeviceVlans(device);
  const supportsVlans =
    device.category === 'switch' ||
    device.category === 'router' ||
    device.category === 'security' ||
    device.category === 'wireless' ||
    device.category === 'isp-gpon';
  const supportsRouting =
    device.category === 'router' ||
    device.category === 'security' ||
    model?.deviceType === 'layer3-switch' ||
    model?.deviceType === 'multilayer-switch';

  const [displayName, setDisplayName] = useState(device.name);
  const [hostname, setHostname] = useState(device.hostname);
  const [domainName, setDomainName] = useState(device.domainName ?? '');
  const [defaultGateway, setDefaultGateway] = useState(device.defaultGateway ?? '');
  const [dnsServer, setDnsServer] = useState(device.dnsServer ?? '');
  const [ipRouting, setIpRouting] = useState(
    device.ipRouting ?? (device.category === 'router' || device.category === 'security'),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const [newVlanId, setNewVlanId] = useState('');
  const [newVlanName, setNewVlanName] = useState('');
  const [vlanError, setVlanError] = useState<string | null>(null);
  const [showRawRunning, setShowRawRunning] = useState(false);

  useEffect(() => {
    setDisplayName(device.name);
    setHostname(device.hostname);
    setDomainName(device.domainName ?? '');
    setDefaultGateway(device.defaultGateway ?? '');
    setDnsServer(device.dnsServer ?? '');
    setIpRouting(
      device.ipRouting ?? (device.category === 'router' || device.category === 'security'),
    );
    setFormError(null);
  }, [
    device.id,
    device.name,
    device.hostname,
    device.domainName,
    device.defaultGateway,
    device.dnsServer,
    device.ipRouting,
    device.category,
  ]);

  const handleSaveGeneral = (event: FormEvent) => {
    event.preventDefault();
    const cleanHost = hostname.trim();
    if (!cleanHost || !/^[A-Za-z0-9._-]+$/.test(cleanHost)) {
      setFormError('Hostname must be non-empty and contain only letters, digits, ".", "-", or "_".');
      return;
    }
    if (defaultGateway.trim() && !isValidIpv4(defaultGateway.trim())) {
      setFormError('Default gateway must be a valid IPv4 address.');
      return;
    }
    if (dnsServer.trim() && !isValidIpv4(dnsServer.trim())) {
      setFormError('DNS server must be a valid IPv4 address.');
      return;
    }

    setFormError(null);
    updateDeviceGeneralConfig(device.id, {
      name: displayName.trim() || cleanHost,
      hostname: cleanHost,
      domainName: domainName.trim(),
      defaultGateway: defaultGateway.trim(),
      dnsServer: dnsServer.trim(),
      ipRouting: supportsRouting ? ipRouting : device.ipRouting,
    });
    setSavedNotice('Running settings updated');
    window.setTimeout(() => setSavedNotice(null), 2200);
  };

  const handleAddVlan = (event: FormEvent) => {
    event.preventDefault();
    const id = Number(newVlanId.trim());
    if (!Number.isInteger(id) || id < 2 || id > 4094) {
      setVlanError('Enter a VLAN ID between 2 and 4094.');
      return;
    }
    setVlanError(null);
    upsertDeviceVlan(device.id, {
      id,
      name: newVlanName.trim() || `VLAN${id}`,
      status: 'active',
    });
    setNewVlanId('');
    setNewVlanName('');
  };

  return (
    <div className="space-y-4 text-xs">
      <form onSubmit={handleSaveGeneral} className="space-y-3">
        <div
          className={cn(
            'grid gap-2.5',
            compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2',
          )}
        >
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Canvas Display Name
            </span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              System Hostname (CLI Prompt)
            </span>
            <input
              type="text"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Default Gateway (IPv4)
            </span>
            <input
              type="text"
              value={defaultGateway}
              onChange={(e) => setDefaultGateway(e.target.value)}
              placeholder="e.g. 192.168.1.1"
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              DNS Server (IPv4)
            </span>
            <input
              type="text"
              value={dnsServer}
              onChange={(e) => setDnsServer(e.target.value)}
              placeholder="e.g. 8.8.8.8"
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Domain Name
            </span>
            <input
              type="text"
              value={domainName}
              onChange={(e) => setDomainName(e.target.value)}
              placeholder="e.g. netverse.local"
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
          </label>

          <div className="flex items-end justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-800 dark:bg-[#0B1120]">
            <div>
              <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                Power State
              </p>
              <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {device.powerState === 'on' ? 'Online' : 'Powered off'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                updateDeviceGeneralConfig(
                  device.id,
                  { powerState: device.powerState === 'on' ? 'off' : 'on' },
                  'system',
                )
              }
              className={cn(
                'rounded px-2 py-1 text-[11px] font-semibold',
                device.powerState === 'on'
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-slate-600 text-white hover:bg-slate-500',
              )}
            >
              {device.powerState === 'on' ? 'On' : 'Off'}
            </button>
          </div>
        </div>

        {supportsRouting && (
          <label className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-[#0B1120]">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Enable IPv4 Routing (`ip routing`)
            </span>
            <input
              type="checkbox"
              checked={ipRouting}
              onChange={(e) => setIpRouting(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
          </label>
        )}

        {formError && (
          <p className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {formError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5" /> : null}
            <span>{savedNotice ?? 'Apply Settings'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              saveDeviceStartupConfig(device.id);
              setSavedNotice('Startup-config saved');
              window.setTimeout(() => setSavedNotice(null), 2200);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Write Memory</span>
          </button>
        </div>
      </form>

      {/* Startup Config Timestamp */}
      <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-400">
        {device.startupConfig ? (
          <span>
            NVRAM startup-config saved at{' '}
            <span className="font-mono text-slate-900 dark:text-slate-200">
              {new Date(device.startupConfig.savedAt).toLocaleTimeString()}
            </span>
          </span>
        ) : (
          <span>No startup-config saved to NVRAM yet (running configuration only).</span>
        )}
      </div>

      {/* VLAN Settings */}
      {supportsVlans && (
        <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
              VLAN Database
            </h4>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {vlans.length} VLAN{vlans.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {vlans.map((vlan) => (
              <div
                key={vlan.id}
                className="flex items-center justify-between px-2.5 py-1.5"
              >
                <div className="flex items-center gap-2 font-mono">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    VLAN {vlan.id}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {vlan.name}
                  </span>
                </div>
                {vlan.id !== 1 ? (
                  <button
                    type="button"
                    onClick={() => deleteDeviceVlan(device.id, vlan.id)}
                    className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                    aria-label={`Delete VLAN ${vlan.id}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <span className="font-mono text-[10px] text-slate-400">default</span>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleAddVlan} className="flex flex-wrap gap-1.5">
            <input
              type="number"
              min={2}
              max={4094}
              value={newVlanId}
              onChange={(e) => setNewVlanId(e.target.value)}
              placeholder="ID (10)"
              className="w-20 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
            <input
              type="text"
              value={newVlanName}
              onChange={(e) => setNewVlanName(e.target.value)}
              placeholder="VLAN name (e.g. DATA)"
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3 w-3" />
              <span>Add VLAN</span>
            </button>
          </form>
          {vlanError && (
            <p className="text-[11px] text-red-600 dark:text-red-400">{vlanError}</p>
          )}
        </div>
      )}

      {/* Running-Config Preview */}
      <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setShowRawRunning((prev) => !prev)}
          className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
        >
          {showRawRunning ? 'Hide Running-Config Output' : 'View Running-Config Output'}
        </button>

        {showRawRunning && (
          <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-[#0B1120] dark:text-slate-200">
            {formatRunningConfig(device, model).join('\n')}
          </pre>
        )}
      </div>
    </div>
  );
}
