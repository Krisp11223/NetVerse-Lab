import { Plus, Server, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  getDeviceModelById,
  isValidIpv4,
  maskToCidr,
  normalizeDeviceServices,
} from '../../../features/devices';
import { useProjectsStore, useSimulationStore } from '../../../store';
import type { Device, DnsRecordEntry } from '../../../types';
import { createId } from '../../../utilities';

interface DeviceServicesPanelProps {
  device: Device;
  compact?: boolean;
}

export function DeviceServicesPanel({
  device,
  compact = false,
}: DeviceServicesPanelProps) {
  const updateDeviceServices = useProjectsStore(
    (state) => state.updateDeviceServices,
  );
  const activeLeases = useSimulationStore(
    (state) => state.networkState.dhcpLeasesByServerId[device.id] ?? [],
  );
  const model = getDeviceModelById(device.modelId);
  const services = normalizeDeviceServices(device, model);

  // DHCP form state
  const [poolName, setPoolName] = useState('LAN_POOL');
  const [poolNet, setPoolNet] = useState('192.168.1.0');
  const [poolMask, setPoolMask] = useState('255.255.255.0');
  const [poolRouter, setPoolRouter] = useState('192.168.1.1');
  const [poolDns, setPoolDns] = useState('8.8.8.8');
  const [dhcpError, setDhcpError] = useState<string | null>(null);

  // DNS form state
  const [dnsHost, setDnsHost] = useState('');
  const [dnsType, setDnsType] = useState<DnsRecordEntry['type']>('A');
  const [dnsValue, setDnsValue] = useState('');
  const [dnsError, setDnsError] = useState<string | null>(null);

  const handleAddPool = (event: FormEvent) => {
    event.preventDefault();
    if (!poolName.trim()) {
      setDhcpError('Pool name is required.');
      return;
    }
    if (!isValidIpv4(poolNet.trim()) || maskToCidr(poolMask.trim()) === null) {
      setDhcpError('Enter a valid network IPv4 address and subnet mask.');
      return;
    }
    if (poolRouter.trim() && !isValidIpv4(poolRouter.trim())) {
      setDhcpError('Default router must be a valid IPv4 address.');
      return;
    }
    setDhcpError(null);
    updateDeviceServices(
      device.id,
      (curr) => ({
        ...curr,
        dhcp: {
          ...curr.dhcp,
          enabled: true,
          pools: [
            ...curr.dhcp.pools,
            {
              id: createId('pool'),
              name: poolName.trim(),
              network: poolNet.trim(),
              subnetMask: poolMask.trim(),
              defaultRouter: poolRouter.trim(),
              dnsServer: poolDns.trim() || undefined,
            },
          ],
        },
      }),
      `Added DHCP pool ${poolName.trim()} (${poolNet.trim()}).`,
    );
  };

  const handleAddDnsRecord = (event: FormEvent) => {
    event.preventDefault();
    if (!dnsHost.trim() || !dnsValue.trim()) {
      setDnsError('Hostname and target value are required.');
      return;
    }
    if (dnsType === 'A' && !isValidIpv4(dnsValue.trim())) {
      setDnsError('Type A record value must be a valid IPv4 address.');
      return;
    }
    setDnsError(null);
    updateDeviceServices(
      device.id,
      (curr) => ({
        ...curr,
        dns: {
          ...curr.dns,
          enabled: true,
          records: [
            ...curr.dns.records,
            {
              id: createId('dns'),
              hostname: dnsHost.trim(),
              type: dnsType,
              value: dnsValue.trim(),
            },
          ],
        },
      }),
      `Added DNS ${dnsType} record ${dnsHost.trim()} -> ${dnsValue.trim()}.`,
    );
    setDnsHost('');
    setDnsValue('');
  };

  return (
    <div className="space-y-3 text-xs">
      {/* DHCP Service */}
      <section className="space-y-2.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server className="h-3.5 w-3.5 text-sky-500" />
            <h4 className="font-semibold text-slate-900 dark:text-white">
              DHCP Server
            </h4>
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={services.dhcp.enabled}
              onChange={(e) =>
                updateDeviceServices(
                  device.id,
                  (curr) => ({
                    ...curr,
                    dhcp: { ...curr.dhcp, enabled: e.target.checked },
                  }),
                  `DHCP service ${e.target.checked ? 'enabled' : 'disabled'}.`,
                )
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
            />
            <span>{services.dhcp.enabled ? 'Enabled' : 'Disabled'}</span>
          </label>
        </div>

        {services.dhcp.pools.length > 0 && (
          <div className="divide-y divide-slate-200 rounded border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {services.dhcp.pools.map((pool) => (
              <div
                key={pool.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 font-mono text-[11px]"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900 dark:text-white">
                    {pool.name}
                  </p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {pool.network} / {pool.subnetMask} · GW {pool.defaultRouter || '-'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateDeviceServices(
                      device.id,
                      (curr) => ({
                        ...curr,
                        dhcp: {
                          ...curr.dhcp,
                          pools: curr.dhcp.pools.filter((p) => p.id !== pool.id),
                        },
                      }),
                      `Removed DHCP pool ${pool.name}.`,
                    )
                  }
                  className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                  aria-label={`Remove DHCP pool ${pool.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddPool} className="space-y-2">
          <div
            className={
              compact
                ? 'grid grid-cols-1 gap-1.5'
                : 'grid grid-cols-1 gap-1.5 sm:grid-cols-2'
            }
          >
            <input
              type="text"
              value={poolName}
              onChange={(e) => setPoolName(e.target.value)}
              placeholder="Pool name"
              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
            <input
              type="text"
              value={poolNet}
              onChange={(e) => setPoolNet(e.target.value)}
              placeholder="Network (192.168.1.0)"
              className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
            <input
              type="text"
              value={poolMask}
              onChange={(e) => setPoolMask(e.target.value)}
              placeholder="Mask (255.255.255.0)"
              className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
            <input
              type="text"
              value={poolRouter}
              onChange={(e) => setPoolRouter(e.target.value)}
              placeholder="Default gateway"
              className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
            <input
              type="text"
              value={poolDns}
              onChange={(e) => setPoolDns(e.target.value)}
              placeholder="DNS Server (optional)"
              className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-slate-950"
            >
              <Plus className="h-3 w-3" />
              <span>Add DHCP Pool</span>
            </button>
          </div>
          {dhcpError && (
            <p className="text-[11px] text-red-600 dark:text-red-400">{dhcpError}</p>
          )}
        </form>

        {activeLeases.length > 0 && (
          <div className="space-y-1 pt-1">
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Active DHCP Bindings ({activeLeases.length})
            </p>
            <div className="divide-y divide-slate-200 rounded border border-slate-200 font-mono text-[10px] dark:divide-slate-800 dark:border-slate-800">
              {activeLeases.map((lease) => (
                <div
                  key={`${lease.clientMac}-${lease.assignedIp}`}
                  className="flex items-center justify-between gap-2 px-2 py-1"
                >
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {lease.assignedIp}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {lease.clientMac} · {lease.poolName}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* DNS Service */}
      <section className="space-y-2.5 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-slate-900 dark:text-white">DNS Service</h4>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={services.dns.enabled}
              onChange={(e) =>
                updateDeviceServices(
                  device.id,
                  (curr) => ({
                    ...curr,
                    dns: { ...curr.dns, enabled: e.target.checked },
                  }),
                  `DNS service ${e.target.checked ? 'enabled' : 'disabled'}.`,
                )
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
            />
            <span>{services.dns.enabled ? 'Enabled' : 'Disabled'}</span>
          </label>
        </div>

        {services.dns.records.length > 0 && (
          <div className="divide-y divide-slate-200 rounded border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {services.dns.records.map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 font-mono text-[11px]"
              >
                <span className="truncate text-slate-900 dark:text-white">
                  {rec.hostname} <span className="text-sky-500">{rec.type}</span>{' '}
                  {rec.value}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateDeviceServices(
                      device.id,
                      (curr) => ({
                        ...curr,
                        dns: {
                          ...curr.dns,
                          records: curr.dns.records.filter((r) => r.id !== rec.id),
                        },
                      }),
                      `Removed DNS record ${rec.hostname}.`,
                    )
                  }
                  className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                  aria-label={`Remove DNS record ${rec.hostname}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleAddDnsRecord} className="space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            <input
              type="text"
              value={dnsHost}
              onChange={(e) => setDnsHost(e.target.value)}
              placeholder="web.netverse.local"
              className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
            <select
              value={dnsType}
              onChange={(e) => setDnsType(e.target.value as DnsRecordEntry['type'])}
              className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            >
              <option value="A">A</option>
              <option value="CNAME">CNAME</option>
              <option value="PTR">PTR</option>
            </select>
            <input
              type="text"
              value={dnsValue}
              onChange={(e) => setDnsValue(e.target.value)}
              placeholder="192.168.1.50"
              className="w-28 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3 w-3" />
              <span>Add</span>
            </button>
          </div>
          {dnsError && (
            <p className="text-[11px] text-red-600 dark:text-red-400">{dnsError}</p>
          )}
        </form>
      </section>

      {/* HTTP & FTP Services */}
      <div
        className={
          compact
            ? 'grid grid-cols-1 gap-3'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
        }
      >
        <section className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-slate-900 dark:text-white">
              HTTP / HTTPS
            </h4>
            <input
              type="checkbox"
              checked={services.http.enabled}
              onChange={(e) =>
                updateDeviceServices(
                  device.id,
                  (curr) => ({
                    ...curr,
                    http: { ...curr.http, enabled: e.target.checked },
                  }),
                  `HTTP service ${e.target.checked ? 'enabled' : 'disabled'}.`,
                )
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
              <span>Port</span>
              <input
                type="number"
                value={services.http.port}
                onChange={(e) => {
                  const port = Number(e.target.value) || 80;
                  updateDeviceServices(device.id, (curr) => ({
                    ...curr,
                    http: { ...curr.http, port },
                  }));
                }}
                className="w-16 rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
            </label>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={services.http.httpsEnabled}
                onChange={(e) =>
                  updateDeviceServices(device.id, (curr) => ({
                    ...curr,
                    http: { ...curr.http, httpsEnabled: e.target.checked },
                  }))
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
              />
              <span>HTTPS</span>
            </label>
          </div>
        </section>

        <section className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h4 className="font-semibold text-slate-900 dark:text-white">
              FTP Server
            </h4>
            <input
              type="checkbox"
              checked={services.ftp.enabled}
              onChange={(e) =>
                updateDeviceServices(
                  device.id,
                  (curr) => ({
                    ...curr,
                    ftp: { ...curr.ftp, enabled: e.target.checked },
                  }),
                  `FTP service ${e.target.checked ? 'enabled' : 'disabled'}.`,
                )
              }
              className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
              <span>Port</span>
              <input
                type="number"
                value={services.ftp.port}
                onChange={(e) => {
                  const port = Number(e.target.value) || 21;
                  updateDeviceServices(device.id, (curr) => ({
                    ...curr,
                    ftp: { ...curr.ftp, port },
                  }));
                }}
                className="w-16 rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-slate-900 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
            </label>

            <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={services.ftp.anonymousRead}
                onChange={(e) =>
                  updateDeviceServices(device.id, (curr) => ({
                    ...curr,
                    ftp: { ...curr.ftp, anonymousRead: e.target.checked },
                  }))
                }
                className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
              />
              <span>Anon Read</span>
            </label>
          </div>
        </section>
      </div>
    </div>
  );
}
