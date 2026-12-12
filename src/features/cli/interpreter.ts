import type { CliMode } from '../../store/cliStore';
import type { AclRuleEntry, Device, DeviceInterface, DeviceNatConfig } from '../../types';
import {
  appendLogEntry,
  buildDeviceStartupSnapshot,
  isValidIpv4,
  maskToCidr,
  normalizeDeviceRoutes,
  normalizeDeviceServices,
  normalizeDeviceVlans,
} from '../devices/deviceConfig';
import {
  runDhcpDiscoverySimulation,
  runDnsLookupSimulation,
  runPingSimulation,
  runTracerouteSimulation,
} from '../simulation';
import { getSpecsForMode } from './commandSpecs';
import {
  formatHelpForMode,
  formatRunningConfig,
  formatShowArp,
  formatShowInterfaces,
  formatShowIpDhcpBinding,
  formatShowIpInterfaceBrief,
  formatShowIpNatTranslations,
  formatShowIpRoute,
  formatShowMacAddressTable,
  formatShowVlanBrief,
  formatStartupConfig,
} from './formatters';
import type {
  CliCompletionResult,
  CliExecutionContext,
  CliExecutionResult,
} from './types';

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}

export function resolveDeviceInterface(
  device: Device,
  rawTokens: string[],
): DeviceInterface | null {
  const joined = rawTokens.join('').replace(/\s+/g, '').toLowerCase();
  if (!joined) return null;

  // Exact normalized match
  const exact = device.interfaces.find(
    (iface) => iface.name.replace(/\s+/g, '').toLowerCase() === joined,
  );
  if (exact) return exact;

  // Shorthand prefix match + trailing index matching (e.g. gi0/0 -> GigabitEthernet0/0, fa0/1 -> FastEthernet0/1)
  const shorthandMatch = /^([a-z]+)(\d[\d/]*)$/.exec(joined);
  if (shorthandMatch) {
    const [, prefix, suffix] = shorthandMatch;
    const prefixAliases: Record<string, string[]> = {
      g: ['gigabitethernet', 'gpon'],
      gi: ['gigabitethernet'],
      gig: ['gigabitethernet'],
      f: ['fastethernet'],
      fa: ['fastethernet'],
      fast: ['fastethernet'],
      te: ['tengigabitethernet'],
      ten: ['tengigabitethernet'],
      s: ['serial'],
      se: ['serial'],
      ser: ['serial'],
      eth: ['eth', 'ethernet'],
      e: ['eth', 'ethernet'],
      pon: ['pon'],
      gpon: ['gpon'],
      wl: ['wlan'],
      wlan: ['wlan'],
      con: ['console'],
    };

    const expanded = prefixAliases[prefix] ?? [prefix];
    const candidate = device.interfaces.find((iface) => {
      const compact = iface.name.replace(/\s+/g, '').toLowerCase();
      return (
        compact.endsWith(suffix) &&
        expanded.some((exp) => compact.startsWith(exp))
      );
    });
    if (candidate) return candidate;
  }

  // Unique prefix match
  const partialMatches = device.interfaces.filter((iface) =>
    iface.name.replace(/\s+/g, '').toLowerCase().startsWith(joined),
  );
  if (partialMatches.length === 1) return partialMatches[0];

  return null;
}

function executeShowCommand(
  args: string[],
  ctx: CliExecutionContext,
): { ok: boolean; lines: string[] } {
  if (args.length === 0 || args[0] === '?') {
    return {
      ok: true,
      lines: [
        'Show options:',
        '  show running-config       Display current running configuration',
        '  show startup-config       Display saved NVRAM startup configuration',
        '  show interfaces [name]    Display detailed interface state & counters',
        '  show ip interface brief   Display compact interface IP summary',
        '  show ip route             Display active and static routes',
        '  show ip nat translations  Display active NAT/PAT translations',
        '  show ip dhcp binding      Display active DHCP server leases',
        '  show vlan brief           Display VLAN table and port membership',
        '  show mac address-table    Display learned Layer 2 MAC entries',
        '  show arp                  Display ARP neighbor cache',
      ],
    };
  }

  const first = normalizeToken(args[0]);
  const second = args[1] ? normalizeToken(args[1]) : '';
  const third = args[2] ? normalizeToken(args[2]) : '';

  if ('running-config'.startsWith(first) && args.length === 1) {
    if (ctx.mode === 'user-exec') {
      return {
        ok: false,
        lines: ['% Command requires privileged EXEC mode. Run "enable" first.'],
      };
    }
    return { ok: true, lines: formatRunningConfig(ctx.device, ctx.model) };
  }

  if ('startup-config'.startsWith(first) && args.length === 1) {
    if (ctx.mode === 'user-exec') {
      return {
        ok: false,
        lines: ['% Command requires privileged EXEC mode. Run "enable" first.'],
      };
    }
    return { ok: true, lines: formatStartupConfig(ctx.device) };
  }

  if ('interfaces'.startsWith(first)) {
    if (args.length === 1) {
      return {
        ok: true,
        lines: formatShowInterfaces(
          ctx.device,
          undefined,
          ctx.allDevices,
          ctx.simulationNetworkState,
        ),
      };
    }
    const targetIface = resolveDeviceInterface(ctx.device, args.slice(1));
    if (!targetIface) {
      return {
        ok: false,
        lines: [`% Invalid interface "${args.slice(1).join(' ')}" on ${ctx.device.hostname}.`],
      };
    }
    return {
      ok: true,
      lines: formatShowInterfaces(
        ctx.device,
        targetIface,
        ctx.allDevices,
        ctx.simulationNetworkState,
      ),
    };
  }

  if (first === 'ip') {
    if (
      'interface'.startsWith(second) &&
      (third === '' || 'brief'.startsWith(third))
    ) {
      if (!second || !third) {
        return {
          ok: false,
          lines: ['% Incomplete command. Try "show ip interface brief".'],
        };
      }
      return { ok: true, lines: formatShowIpInterfaceBrief(ctx.device) };
    }
    if ('route'.startsWith(second) && args.length === 2) {
      return { ok: true, lines: formatShowIpRoute(ctx.device) };
    }
    if (
      second === 'nat' &&
      ('translations'.startsWith(third) || third === 'trans')
    ) {
      return {
        ok: true,
        lines: formatShowIpNatTranslations(ctx.device, ctx.simulationNetworkState),
      };
    }
    if (
      second === 'dhcp' &&
      ('binding'.startsWith(third) || 'bindings'.startsWith(third))
    ) {
      return {
        ok: true,
        lines: formatShowIpDhcpBinding(
          ctx.device,
          ctx.allDevices,
          ctx.simulationNetworkState,
        ),
      };
    }
    return {
      ok: false,
      lines: [
        '% Unrecognized "show ip" option. Supported: "show ip interface brief", "show ip route", "show ip nat translations", "show ip dhcp binding".',
      ],
    };
  }

  if ('vlan'.startsWith(first)) {
    if (args.length === 1 || 'brief'.startsWith(second)) {
      return { ok: true, lines: formatShowVlanBrief(ctx.device) };
    }
    return {
      ok: false,
      lines: ['% Unrecognized "show vlan" option. Supported: "show vlan brief".'],
    };
  }

  if (
    'mac'.startsWith(first) &&
    ('address-table'.startsWith(second) || second === 'addr')
  ) {
    return {
      ok: true,
      lines: formatShowMacAddressTable(
        ctx.device,
        ctx.allDevices,
        ctx.simulationNetworkState,
      ),
    };
  }

  if ('arp'.startsWith(first) && args.length === 1) {
    return {
      ok: true,
      lines: formatShowArp(ctx.device, ctx.allDevices, ctx.simulationNetworkState),
    };
  }

  return {
    ok: false,
    lines: [`% Invalid input detected at "${args.join(' ')}". Type "show ?" for supported options.`],
  };
}

export function executeCliCommand(
  rawCommand: string,
  ctx: CliExecutionContext,
): CliExecutionResult {
  const trimmed = rawCommand.trim();

  if (!trimmed) {
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: [],
    };
  }

  if (ctx.device.powerState !== 'on') {
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: [
        {
          kind: 'error',
          text: `% Device "${ctx.device.hostname}" is powered off. Power on the device in Physical or Config settings first.`,
        },
      ],
    };
  }

  if (trimmed === '?' || normalizeToken(trimmed) === 'help') {
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: formatHelpForMode(ctx.mode).map((text) => ({
        kind: 'output',
        text,
      })),
    };
  }

  const tokens = trimmed.split(/\s+/);
  const cmd = normalizeToken(tokens[0]);
  const args = tokens.slice(1);

  if (trimmed.endsWith('?')) {
    const queryPrefix = trimmed.slice(0, -1).trim();
    if (normalizeToken(queryPrefix).startsWith('show')) {
      const showRes = executeShowCommand(['?'], ctx);
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: showRes.lines.map((text) => ({ kind: 'output', text })),
      };
    }
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: formatHelpForMode(ctx.mode, queryPrefix).map((text) => ({
        kind: 'output',
        text,
      })),
    };
  }

  if (cmd === 'clear' && args.length === 0) {
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: [],
      clearTerminal: true,
    };
  }

  if (cmd === 'exit') {
    if (ctx.mode === 'interface-config') {
      return {
        nextMode: 'global-config',
        nextInterfaceId: null,
        outputLines: [],
      };
    }
    if (ctx.mode === 'global-config') {
      return {
        nextMode: 'priv-exec',
        nextInterfaceId: null,
        outputLines: [],
      };
    }
    if (ctx.mode === 'priv-exec') {
      return {
        nextMode: 'user-exec',
        nextInterfaceId: null,
        outputLines: [],
      };
    }
    return {
      nextMode: 'user-exec',
      nextInterfaceId: null,
      outputLines: [{ kind: 'info', text: 'Already at user EXEC top level.' }],
    };
  }

  if (cmd === 'end') {
    if (ctx.mode === 'global-config' || ctx.mode === 'interface-config') {
      return {
        nextMode: 'priv-exec',
        nextInterfaceId: null,
        outputLines: [],
      };
    }
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: [{ kind: 'error', text: '% "end" is only valid inside configuration mode.' }],
    };
  }

  if ('enable'.startsWith(cmd) && cmd.length >= 2 && args.length === 0) {
    if (ctx.mode !== 'user-exec') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [{ kind: 'info', text: 'Already in privileged or configuration mode.' }],
      };
    }
    return {
      nextMode: 'priv-exec',
      nextInterfaceId: null,
      outputLines: [],
    };
  }

  if ('disable'.startsWith(cmd) && cmd.length >= 3 && args.length === 0) {
    if (ctx.mode !== 'priv-exec') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [{ kind: 'error', text: '% "disable" is only valid in privileged EXEC mode.' }],
      };
    }
    return {
      nextMode: 'user-exec',
      nextInterfaceId: null,
      outputLines: [],
    };
  }

  if (
    'configure'.startsWith(cmd) &&
    cmd.length >= 4 &&
    (args.length === 0 || 'terminal'.startsWith(normalizeToken(args[0])))
  ) {
    if (ctx.mode !== 'priv-exec') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Command requires privileged EXEC mode. Run "enable" first.',
          },
        ],
      };
    }
    if (args.length === 0) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Incomplete command. Use "configure terminal".',
          },
        ],
      };
    }
    return {
      nextMode: 'global-config',
      nextInterfaceId: null,
      outputLines: [
        {
          kind: 'info',
          text: 'Enter configuration commands, one per line. End with "end" or "exit".',
        },
      ],
    };
  }

  // "do <exec-cmd>" in config modes
  if (cmd === 'do') {
    if (ctx.mode !== 'global-config' && ctx.mode !== 'interface-config') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [{ kind: 'error', text: '% "do" is only used inside configuration modes.' }],
      };
    }
    if (args.length === 0) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [{ kind: 'error', text: '% Incomplete command. Specify a command after "do".' }],
      };
    }
    const subResult = executeCliCommand(args.join(' '), {
      ...ctx,
      mode: 'priv-exec',
      activeInterfaceId: null,
    });
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: subResult.outputLines,
      updatedDevice: subResult.updatedDevice,
      simulationResult: subResult.simulationResult,
      clearTerminal: subResult.clearTerminal,
    };
  }

  // EXEC live network probes: ping, nslookup, renew dhcp
  if (cmd === 'ping') {
    if (ctx.mode !== 'user-exec' && ctx.mode !== 'priv-exec') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Cannot run "ping" directly in config mode. Use "do ping ..." or "end".',
          },
        ],
      };
    }
    const target = args[0];
    if (!target) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [{ kind: 'error', text: '% Usage: ping <ip|hostname> [repeat <count>]' }],
      };
    }
    let repeatCount = 4;
    const repeatIdx = args.findIndex((a) => normalizeToken(a) === 'repeat');
    if (repeatIdx >= 0 && args[repeatIdx + 1]) {
      const parsed = Number(args[repeatIdx + 1]);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 10) {
        repeatCount = parsed;
      }
    }

    const simResult = runPingSimulation(
      { devices: ctx.allDevices, connections: ctx.connections ?? [] },
      { sourceDeviceId: ctx.device.id, target, count: repeatCount },
      ctx.simulationNetworkState,
    );

    const targetIp = (simResult.details?.targetIp as string | undefined) ?? target;
    const rtts = (simResult.details?.rtts as number[] | undefined) ?? [];
    const symbols = Array.from({ length: simResult.packetsTransmitted }, (_, i) =>
      i < simResult.packetsDelivered ? '!' : '.',
    ).join('');

    const lines: Array<{ kind: 'output' | 'info' | 'error'; text: string }> = [
      { kind: 'output', text: 'Type escape sequence to abort.' },
      {
        kind: 'output',
        text: `Sending ${simResult.packetsTransmitted}, 64-byte ICMP Echos to ${targetIp}, timeout is 2 seconds:`,
      },
      { kind: simResult.packetsDelivered > 0 ? 'info' : 'error', text: symbols || '.' },
    ];

    const rate =
      simResult.packetsTransmitted > 0
        ? Math.round((simResult.packetsDelivered / simResult.packetsTransmitted) * 100)
        : 0;
    if (simResult.packetsDelivered > 0 && rtts.length > 0) {
      lines.push({
        kind: 'info',
        text: `Success rate is ${rate} percent (${simResult.packetsDelivered}/${simResult.packetsTransmitted}), round-trip min/avg/max = ${simResult.minLatencyMs}/${simResult.averageLatencyMs}/${simResult.maxLatencyMs} ms`,
      });
    } else {
      lines.push({
        kind: 'error',
        text: `Success rate is ${rate} percent (0/${simResult.packetsTransmitted}) [${simResult.failureReason ?? 'NO_ROUTE'}]`,
      });
      const lastDrop = [...simResult.hops].reverse().find((h) => h.action === 'dropped');
      if (lastDrop) {
        lines.push({ kind: 'error', text: `% ${lastDrop.summary}` });
      } else {
        lines.push({ kind: 'error', text: `% ${simResult.summary}` });
      }
    }

    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: lines,
      simulationResult: simResult,
    };
  }

  if (cmd === 'traceroute' || cmd === 'tracert') {
    if (ctx.mode !== 'user-exec' && ctx.mode !== 'priv-exec') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Cannot run "traceroute" directly in config mode. Use "do traceroute ..." or "end".',
          },
        ],
      };
    }
    const target = args[0];
    if (!target) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          { kind: 'error', text: '% Usage: traceroute <ip|hostname> [max-hops <n>]' },
        ],
      };
    }
    let maxHops = 16;
    const maxIdx = args.findIndex((a) => normalizeToken(a) === 'max-hops');
    if (maxIdx >= 0 && args[maxIdx + 1]) {
      const parsed = Number(args[maxIdx + 1]);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 30) {
        maxHops = parsed;
      }
    }

    const simResult = runTracerouteSimulation(
      { devices: ctx.allDevices, connections: ctx.connections ?? [] },
      { sourceDeviceId: ctx.device.id, target, maxHops },
      ctx.simulationNetworkState,
    );

    const targetIp = (simResult.details?.targetIp as string | undefined) ?? target;
    const traceRows =
      (simResult.details?.hops as
        | Array<{
            hopNumber: number;
            deviceHostname: string;
            ipAddress: string;
            rttMs?: number;
            status: 'ttl-exceeded' | 'reached' | 'dropped' | 'timeout';
            summary: string;
          }>
        | undefined) ?? [];

    const lines: Array<{ kind: 'output' | 'info' | 'error'; text: string }> = [
      { kind: 'output', text: 'Type escape sequence to abort.' },
      {
        kind: 'output',
        text: `Tracing the route to ${target} (${targetIp}), ${maxHops} hops max:`,
      },
    ];

    if (traceRows.length === 0) {
      lines.push({
        kind: 'error',
        text: `% Traceroute failed [${simResult.failureReason ?? 'NO_ROUTE'}]: ${simResult.summary}`,
      });
    } else {
      for (const row of traceRows) {
        const isReached = row.status === 'reached';
        if (row.ipAddress && row.ipAddress !== '*') {
          lines.push({
            kind: isReached ? 'info' : 'output',
            text: `  ${String(row.hopNumber).padStart(2, ' ')}  ${row.deviceHostname} (${row.ipAddress})  ${row.rttMs ?? 1} ms  ${isReached ? '[target reached]' : ''}`.trimEnd(),
          });
        } else {
          lines.push({
            kind: 'error',
            text: `  ${String(row.hopNumber).padStart(2, ' ')}  * * *  (${row.summary})`,
          });
        }
      }
    }

    if (simResult.status === 'failed') {
      lines.push({
        kind: 'error',
        text: `% ${simResult.summary}`,
      });
    }

    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: lines,
      simulationResult: simResult,
    };
  }

  if (cmd === 'nslookup' || cmd === 'dig') {
    if (ctx.mode !== 'user-exec' && ctx.mode !== 'priv-exec') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Cannot run "nslookup" in config mode. Use "do nslookup <host>" or "end".',
          },
        ],
      };
    }
    const hostname = args[0];
    if (!hostname) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [{ kind: 'error', text: '% Usage: nslookup <hostname>' }],
      };
    }

    const simResult = runDnsLookupSimulation(
      { devices: ctx.allDevices, connections: ctx.connections ?? [] },
      { clientDeviceId: ctx.device.id, hostname, recordType: 'A' },
      ctx.simulationNetworkState,
    );

    const serverIp = (simResult.details?.serverIp as string | undefined) ?? ctx.device.dnsServer ?? 'unconfigured';
    const serverHost = (simResult.details?.serverHostname as string | undefined) ?? 'DNS Server';
    const answers = (simResult.details?.answers as string[] | undefined) ?? [];

    const lines: Array<{ kind: 'output' | 'info' | 'error'; text: string }> = [
      { kind: 'output', text: `Server:  ${serverHost} (${serverIp})` },
    ];
    if (simResult.status === 'completed') {
      lines.push({ kind: 'info', text: `Name:    ${hostname}` });
      for (const ans of answers) {
        lines.push({ kind: 'info', text: `Answer:  ${ans}` });
      }
    } else {
      lines.push({
        kind: 'error',
        text: `** Lookup failed [${simResult.failureReason ?? 'DNS_RESOLUTION_FAILED'}]: ${simResult.summary}`,
      });
    }

    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: lines,
      simulationResult: simResult,
    };
  }

  if ((cmd === 'renew' && normalizeToken(args[0] ?? '') === 'dhcp') || cmd === 'dhclient') {
    if (ctx.mode !== 'user-exec' && ctx.mode !== 'priv-exec') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          { kind: 'error', text: '% Run "renew dhcp" from EXEC mode (or "do renew dhcp").' },
        ],
      };
    }

    const simResult = runDhcpDiscoverySimulation(
      { devices: ctx.allDevices, connections: ctx.connections ?? [] },
      { clientDeviceId: ctx.device.id },
      ctx.simulationNetworkState,
    );

    let updatedDevice: Device | undefined;
    const ownPatch = simResult.devicePatches?.find((p) => p.deviceId === ctx.device.id);
    if (ownPatch) {
      updatedDevice = {
        ...ctx.device,
        ...ownPatch.patch,
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          simResult.summary ?? 'DHCP discovery completed.',
        ),
      };
    }

    const lines: Array<{ kind: 'output' | 'info' | 'error'; text: string }> =
      simResult.status === 'completed'
        ? [
            { kind: 'output', text: 'Sending DHCP DISCOVER -> OFFER -> REQUEST -> ACK...' },
            { kind: 'info', text: `% ${simResult.summary}` },
          ]
        : [
            {
              kind: 'error',
              text: `% DHCP discovery failed [${simResult.failureReason ?? 'DHCP_FAILED'}]: ${simResult.summary}`,
            },
          ];

    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      updatedDevice,
      outputLines: lines,
      simulationResult: simResult,
    };
  }

  // EXEC show commands
  if ('show'.startsWith(cmd) && cmd.length >= 2) {
    if (ctx.mode !== 'user-exec' && ctx.mode !== 'priv-exec') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Cannot run "show" directly in config mode. Use "do show ..." or "end".',
          },
        ],
      };
    }
    const result = executeShowCommand(args, ctx);
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: result.lines.map((text) => ({
        kind: result.ok ? 'output' : 'error',
        text,
      })),
    };
  }

  // Save config: write memory | copy running-config startup-config
  const isWriteMemory =
    ('write'.startsWith(cmd) &&
      cmd.length >= 2 &&
      (args.length === 0 || 'memory'.startsWith(normalizeToken(args[0])))) ||
    ('copy'.startsWith(cmd) &&
      args.length === 2 &&
      'running-config'.startsWith(normalizeToken(args[0])) &&
      'startup-config'.startsWith(normalizeToken(args[1])));

  if (isWriteMemory) {
    if (ctx.mode !== 'priv-exec') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Command requires privileged EXEC mode (or "do write memory").',
          },
        ],
      };
    }
    const snapshot = buildDeviceStartupSnapshot(ctx.device, ctx.model);
    const updatedDevice: Device = {
      ...ctx.device,
      startupConfig: snapshot,
      logs: appendLogEntry(
        ctx.device.logs,
        'cli',
        'info',
        'CLI: Saved running configuration to startup-config.',
      ),
    };
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      updatedDevice,
      outputLines: [
        { kind: 'output', text: 'Building configuration...' },
        { kind: 'info', text: '[OK] Startup configuration saved to NVRAM.' },
      ],
    };
  }

  // Global & Interface Config commands
  if (cmd === 'hostname') {
    if (ctx.mode !== 'global-config') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% "hostname" must be executed in global configuration mode ("configure terminal").',
          },
        ],
      };
    }
    const nextHost = args[0]?.trim();
    if (!nextHost || args.length > 1) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Invalid syntax. Usage: hostname <single-word-name>',
          },
        ],
      };
    }
    if (!/^[A-Za-z0-9._-]+$/.test(nextHost)) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Hostname may only contain letters, digits, ".", "-", and "_".',
          },
        ],
      };
    }
    const nextDisplayName =
      ctx.device.name === ctx.device.hostname ? nextHost : ctx.device.name;
    const updatedDevice: Device = {
      ...ctx.device,
      hostname: nextHost,
      name: nextDisplayName,
      config: { ...(ctx.device.config ?? {}), hostname: nextHost },
      logs: appendLogEntry(
        ctx.device.logs,
        'cli',
        'info',
        `CLI: Hostname changed from ${ctx.device.hostname} to ${nextHost}.`,
      ),
    };
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      updatedDevice,
      outputLines: [],
    };
  }

  if ('interface'.startsWith(cmd) && cmd.length >= 3) {
    if (ctx.mode !== 'global-config' && ctx.mode !== 'interface-config') {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% "interface" must be executed in global configuration mode.',
          },
        ],
      };
    }
    if (args.length === 0) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: `% Incomplete command. Available interfaces: ${ctx.device.interfaces
              .map((i) => i.name)
              .join(', ')}`,
          },
        ],
      };
    }
    if (args.length >= 2 && normalizeToken(args[0]) === 'vlan') {
      const vlanId = Number(args[1]);
      if (!Number.isInteger(vlanId) || vlanId < 1 || vlanId > 4094) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [{ kind: 'error', text: '% Invalid SVI VLAN ID (1-4094).' }],
        };
      }
      const existingSvi = ctx.device.interfaces.find(
        (i) => i.medium === 'virtual' && i.vlanId === vlanId,
      );
      if (existingSvi) {
        return {
          nextMode: 'interface-config',
          nextInterfaceId: existingSvi.id,
          outputLines: [],
        };
      }
      const sviId = `svi-vlan-${vlanId}`;
      const suffix = String(vlanId).padStart(4, '0');
      const sviIface: DeviceInterface = {
        id: sviId,
        name: `Vlan${vlanId}`,
        label: `Vlan${vlanId}`,
        interfaceType: 'Virtual',
        medium: 'virtual',
        mode: 'routed',
        speedMbps: 1000,
        adminState: 'up',
        operationalState: 'up',
        connectionState: 'connected',
        status: 'up',
        supportedMedia: ['virtual'],
        supportedCableTypes: [],
        vlanId,
        macAddress: `02:56:4C:${suffix.slice(0, 2)}:${suffix.slice(2, 4)}:01`,
      };
      const vlans = normalizeDeviceVlans(ctx.device);
      const nextVlans = vlans.some((v) => v.id === vlanId)
        ? vlans
        : [...vlans, { id: vlanId, name: `VLAN${suffix}`, status: 'active' as const }].sort(
            (a, b) => a.id - b.id,
          );
      const updatedDevice: Device = {
        ...ctx.device,
        vlans: nextVlans,
        interfaces: [...ctx.device.interfaces, sviIface],
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: Created SVI interface Vlan${vlanId}.`,
        ),
      };
      return {
        nextMode: 'interface-config',
        nextInterfaceId: sviIface.id,
        updatedDevice,
        outputLines: [
          { kind: 'info', text: `%LINK-3-UPDOWN: Interface Vlan${vlanId}, changed state to up` },
        ],
      };
    }

    const targetIface = resolveDeviceInterface(ctx.device, args);
    if (!targetIface) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: `% Interface "${args.join(' ')}" not found. Available: ${ctx.device.interfaces
              .map((i) => i.name)
              .join(', ')}`,
          },
        ],
      };
    }
    return {
      nextMode: 'interface-config',
      nextInterfaceId: targetIface.id,
      outputLines: [],
    };
  }

  // Global IP & Service commands
  if (cmd === 'service' && ctx.mode === 'global-config') {
    if (normalizeToken(args[0] ?? '') === 'dhcp') {
      const services = normalizeDeviceServices(ctx.device, ctx.model);
      const updatedDevice: Device = {
        ...ctx.device,
        services: { ...services, dhcp: { ...services.dhcp, enabled: true } },
        logs: appendLogEntry(ctx.device.logs, 'cli', 'info', 'CLI: Enabled DHCP server service.'),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }
  }

  if (cmd === 'access-list' && ctx.mode === 'global-config') {
    const actionTok = normalizeToken(args[0] ?? '');
    const protoTok = normalizeToken(args[1] ?? '');
    const srcIp = args[2] ?? 'any';
    const dstIp = args[3] ?? 'any';
    if (
      (actionTok !== 'permit' && actionTok !== 'deny') ||
      (protoTok !== 'any' && protoTok !== 'icmp' && protoTok !== 'tcp' && protoTok !== 'udp')
    ) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Usage: access-list <permit|deny> <any|icmp|tcp|udp> <src|any> <dst|any> [port <n>] [in|out]',
          },
        ],
      };
    }
    let destinationPort: number | undefined;
    let direction: 'in' | 'out' = 'out';
    for (let i = 4; i < args.length; i += 1) {
      const tok = normalizeToken(args[i]);
      if (tok === 'port' && args[i + 1]) {
        const p = Number(args[i + 1]);
        if (Number.isInteger(p) && p >= 1 && p <= 65535) destinationPort = p;
        i += 1;
      } else if (tok === 'in' || tok === 'out') {
        direction = tok;
      }
    }
    const newRule: AclRuleEntry = {
      id: `acl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      action: actionTok,
      protocol: protoTok,
      sourceNetwork: srcIp === 'any' ? undefined : srcIp,
      sourceMask: srcIp === 'any' ? undefined : '255.255.255.255',
      destinationNetwork: dstIp === 'any' ? undefined : dstIp,
      destinationMask: dstIp === 'any' ? undefined : '255.255.255.255',
      destinationPort,
      direction,
    };
    const updatedDevice: Device = {
      ...ctx.device,
      aclRules: [...(ctx.device.aclRules ?? []), newRule],
      logs: appendLogEntry(
        ctx.device.logs,
        'cli',
        'info',
        `CLI: Added ACL rule ${actionTok} ${protoTok} ${srcIp} -> ${dstIp} (${direction}).`,
      ),
    };
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      updatedDevice,
      outputLines: [],
    };
  }

  if (cmd === 'ip' && ctx.mode === 'global-config') {
    const sub = args[0] ? normalizeToken(args[0]) : '';
    if (sub === 'route') {
      if (args.length < 4) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [
            {
              kind: 'error',
              text: '% Incomplete command. Usage: ip route <network> <mask> <next-hop>',
            },
          ],
        };
      }
      const [, dest, mask, nextHop] = args;
      if (!isValidIpv4(dest) || maskToCidr(mask) === null || !isValidIpv4(nextHop)) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [
            {
              kind: 'error',
              text: '% Invalid IPv4 address or subnet mask. Example: ip route 0.0.0.0 0.0.0.0 192.168.1.1',
            },
          ],
        };
      }
      const existing = normalizeDeviceRoutes(ctx.device);
      const duplicate = existing.some(
        (r) => r.destination === dest && r.subnetMask === mask && r.nextHop === nextHop,
      );
      const nextRoutes = duplicate
        ? existing
        : [
            ...existing,
            {
              id: `route-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              destination: dest,
              subnetMask: mask,
              nextHop,
              metric: 1,
            },
          ];
      const updatedDevice: Device = {
        ...ctx.device,
        staticRoutes: nextRoutes,
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: Added static route ${dest} ${mask} via ${nextHop}.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'default-gateway') {
      const gw = args[1];
      if (!gw || !isValidIpv4(gw)) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [
            { kind: 'error', text: '% Invalid IPv4 address. Usage: ip default-gateway <ip>' },
          ],
        };
      }
      const updatedDevice: Device = {
        ...ctx.device,
        defaultGateway: gw,
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: Set default-gateway to ${gw}.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'name-server') {
      const dnsIp = args[1];
      if (!dnsIp || !isValidIpv4(dnsIp)) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [
            { kind: 'error', text: '% Usage: ip name-server <ipv4-address>' },
          ],
        };
      }
      const updatedDevice: Device = {
        ...ctx.device,
        dnsServer: dnsIp,
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: Configured DNS name-server ${dnsIp}.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'domain-name') {
      const domain = args[1]?.trim();
      if (!domain) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [{ kind: 'error', text: '% Usage: ip domain-name <domain>' }],
        };
      }
      const updatedDevice: Device = {
        ...ctx.device,
        domainName: domain,
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: Set domain-name to ${domain}.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'dns' && normalizeToken(args[1] ?? '') === 'server') {
      const services = normalizeDeviceServices(ctx.device, ctx.model);
      const updatedDevice: Device = {
        ...ctx.device,
        services: { ...services, dns: { ...services.dns, enabled: true } },
        logs: appendLogEntry(ctx.device.logs, 'cli', 'info', 'CLI: Enabled local DNS server.'),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'host') {
      const host = args[1]?.trim();
      const hostIp = args[2]?.trim();
      if (!host || !hostIp || !isValidIpv4(hostIp)) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [{ kind: 'error', text: '% Usage: ip host <hostname> <ipv4>' }],
        };
      }
      const services = normalizeDeviceServices(ctx.device, ctx.model);
      const filtered = services.dns.records.filter(
        (r) => !(r.hostname.toLowerCase() === host.toLowerCase() && r.type === 'A'),
      );
      const nextRecords = [
        ...filtered,
        {
          id: `dns-${Date.now().toString(36)}`,
          hostname: host,
          type: 'A' as const,
          value: hostIp,
        },
      ];
      const updatedDevice: Device = {
        ...ctx.device,
        services: {
          ...services,
          dns: { ...services.dns, enabled: true, records: nextRecords },
        },
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: Added DNS A record ${host} -> ${hostIp}.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'dhcp' && normalizeToken(args[1] ?? '') === 'pool') {
      const poolName = args[2];
      const network = args[3];
      const mask = args[4];
      if (!poolName || !network || !mask || !isValidIpv4(network) || maskToCidr(mask) === null) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [
            {
              kind: 'error',
              text: '% Usage: ip dhcp pool <name> <network> <mask> [router <gw>] [dns <dns>]',
            },
          ],
        };
      }
      let defaultRouter = '';
      let dnsServer: string | undefined;
      for (let i = 5; i < args.length; i += 1) {
        const tok = normalizeToken(args[i]);
        if ((tok === 'router' || tok === 'default-router') && args[i + 1] && isValidIpv4(args[i + 1])) {
          defaultRouter = args[i + 1];
          i += 1;
        } else if ((tok === 'dns' || tok === 'dns-server') && args[i + 1] && isValidIpv4(args[i + 1])) {
          dnsServer = args[i + 1];
          i += 1;
        }
      }
      const services = normalizeDeviceServices(ctx.device, ctx.model);
      const nextPools = [
        ...services.dhcp.pools.filter((p) => p.name !== poolName),
        {
          id: `pool-${Date.now().toString(36)}`,
          name: poolName,
          network,
          subnetMask: mask,
          defaultRouter,
          dnsServer,
        },
      ];
      const updatedDevice: Device = {
        ...ctx.device,
        services: {
          ...services,
          dhcp: { enabled: true, pools: nextPools },
        },
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: Configured DHCP pool ${poolName} (${network}/${mask}).`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'nat') {
      const outsideArgIdx = args.findIndex((a) => normalizeToken(a) === 'overload');
      const outsideTokens =
        outsideArgIdx >= 0 ? args.slice(outsideArgIdx + 1) : args.slice(1);
      const outIface =
        outsideTokens.length > 0 ? resolveDeviceInterface(ctx.device, outsideTokens) : null;
      if (!outIface) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [
            {
              kind: 'error',
              text: '% Usage: ip nat inside source overload <outside-interface-name>',
            },
          ],
        };
      }
      const prevNat: DeviceNatConfig = ctx.device.natConfig ?? {
        enabled: true,
        insideInterfaceIds: [],
        outsideInterfaceId: outIface.id,
        overloadPat: true,
      };
      const nextNat: DeviceNatConfig = {
        ...prevNat,
        enabled: true,
        overloadPat: true,
        outsideInterfaceId: outIface.id,
      };
      const updatedDevice: Device = {
        ...ctx.device,
        natConfig: nextNat,
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: Enabled NAT/PAT overload on ${outIface.name}.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'routing' && args.length === 1) {
      const updatedDevice: Device = {
        ...ctx.device,
        ipRouting: true,
        logs: appendLogEntry(ctx.device.logs, 'cli', 'info', 'CLI: Enabled IP routing.'),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: [
        {
          kind: 'error',
          text: '% Invalid global "ip" command. Type "?" for supported ip subcommands.',
        },
      ],
    };
  }

  // Global VLAN creation
  if (cmd === 'vlan' && ctx.mode === 'global-config') {
    const id = Number(args[0]);
    if (!Number.isInteger(id) || id < 1 || id > 4094) {
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          { kind: 'error', text: '% Invalid VLAN ID. Must be an integer between 1 and 4094.' },
        ],
      };
    }
    const nameIdx = args.findIndex((a) => normalizeToken(a) === 'name');
    const customName =
      nameIdx >= 0 && args[nameIdx + 1] ? args.slice(nameIdx + 1).join(' ') : undefined;
    const vlans = normalizeDeviceVlans(ctx.device);
    const exists = vlans.find((v) => v.id === id);
    const nextVlans = exists
      ? vlans.map((v) =>
          v.id === id ? { ...v, name: customName ?? v.name } : v,
        )
      : [...vlans, { id, name: customName ?? `VLAN${String(id).padStart(4, '0')}`, status: 'active' as const }].sort(
          (a, b) => a.id - b.id,
        );
    const updatedDevice: Device = {
      ...ctx.device,
      vlans: nextVlans,
      logs: appendLogEntry(
        ctx.device.logs,
        'cli',
        'info',
        `CLI: Configured VLAN ${id}${customName ? ` (${customName})` : ''}.`,
      ),
    };
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      updatedDevice,
      outputLines: [],
    };
  }

  // Global "no ..."
  if (cmd === 'no' && ctx.mode === 'global-config') {
    const sub = args[0] ? normalizeToken(args[0]) : '';
    if (sub === 'ip' && args[1] && normalizeToken(args[1]) === 'route') {
      const dest = args[2];
      const mask = args[3];
      const nextHop = args[4];
      if (!dest || !mask) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [
            { kind: 'error', text: '% Usage: no ip route <network> <mask> [next-hop]' },
          ],
        };
      }
      const routes = normalizeDeviceRoutes(ctx.device);
      const nextRoutes = routes.filter(
        (r) =>
          !(
            r.destination === dest &&
            r.subnetMask === mask &&
            (!nextHop || r.nextHop === nextHop)
          ),
      );
      if (nextRoutes.length === routes.length) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [{ kind: 'error', text: '% Matching static route not found.' }],
        };
      }
      const updatedDevice: Device = {
        ...ctx.device,
        staticRoutes: nextRoutes,
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'warning',
          `CLI: Removed static route ${dest} ${mask}.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'ip' && args[1] && normalizeToken(args[1]) === 'default-gateway') {
      const updatedDevice: Device = {
        ...ctx.device,
        defaultGateway: undefined,
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'warning',
          'CLI: Cleared default-gateway.',
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'ip' && args[1] && normalizeToken(args[1]) === 'routing') {
      const updatedDevice: Device = {
        ...ctx.device,
        ipRouting: false,
        logs: appendLogEntry(ctx.device.logs, 'cli', 'warning', 'CLI: Disabled IP routing.'),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'service' && normalizeToken(args[1] ?? '') === 'dhcp') {
      const services = normalizeDeviceServices(ctx.device, ctx.model);
      const updatedDevice: Device = {
        ...ctx.device,
        services: { ...services, dhcp: { ...services.dhcp, enabled: false } },
        logs: appendLogEntry(ctx.device.logs, 'cli', 'warning', 'CLI: Disabled DHCP server.'),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'access-list') {
      const updatedDevice: Device = {
        ...ctx.device,
        aclRules: [],
        logs: appendLogEntry(ctx.device.logs, 'cli', 'warning', 'CLI: Cleared all ACL rules.'),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'ip' && args[1] && normalizeToken(args[1]) === 'nat') {
      const updatedDevice: Device = {
        ...ctx.device,
        natConfig: ctx.device.natConfig
          ? { ...ctx.device.natConfig, enabled: false }
          : undefined,
        logs: appendLogEntry(ctx.device.logs, 'cli', 'warning', 'CLI: Disabled NAT/PAT.'),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (sub === 'vlan' && args[1]) {
      const id = Number(args[1]);
      if (id === 1) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [{ kind: 'error', text: '% Default VLAN 1 cannot be removed.' }],
        };
      }
      const vlans = normalizeDeviceVlans(ctx.device);
      if (!vlans.some((v) => v.id === id)) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [{ kind: 'error', text: `% VLAN ${id} does not exist.` }],
        };
      }
      const updatedDevice: Device = {
        ...ctx.device,
        vlans: vlans.filter((v) => v.id !== id),
        interfaces: ctx.device.interfaces.map((iface) =>
          iface.vlanId === id ? { ...iface, vlanId: 1 } : iface,
        ),
        logs: appendLogEntry(ctx.device.logs, 'cli', 'warning', `CLI: Removed VLAN ${id}.`),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }
  }

  // Interface configuration commands
  if (ctx.mode === 'interface-config') {
    const activeIface = ctx.device.interfaces.find(
      (iface) => iface.id === ctx.activeInterfaceId,
    );
    if (!activeIface) {
      return {
        nextMode: 'global-config',
        nextInterfaceId: null,
        outputLines: [
          {
            kind: 'error',
            text: '% Active interface no longer exists; returned to global configuration.',
          },
        ],
      };
    }

    if (cmd === 'ip' && args[0] && 'address'.startsWith(normalizeToken(args[0]))) {
      if (args.length === 2 && normalizeToken(args[1]) === 'dhcp') {
        const updatedDevice: Device = {
          ...ctx.device,
          interfaces: ctx.device.interfaces.map((iface) =>
            iface.id === activeIface.id
              ? { ...iface, dhcpEnabled: true, ipAddress: undefined, subnetMask: undefined }
              : iface,
          ),
          logs: appendLogEntry(
            ctx.device.logs,
            'cli',
            'info',
            `CLI: ${activeIface.name} set to DHCP addressing.`,
          ),
        };
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          updatedDevice,
          outputLines: [],
        };
      }

      if (args.length < 3) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [
            {
              kind: 'error',
              text: '% Incomplete command. Usage: ip address <ipv4> <subnet-mask> (or "ip address dhcp")',
            },
          ],
        };
      }

      const ip = args[1];
      const mask = args[2];
      if (!isValidIpv4(ip)) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [{ kind: 'error', text: `% Invalid IPv4 address "${ip}".` }],
        };
      }
      if (maskToCidr(mask) === null) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [{ kind: 'error', text: `% Bad mask "${mask}" for address ${ip}.` }],
        };
      }

      const updatedDevice: Device = {
        ...ctx.device,
        interfaces: ctx.device.interfaces.map((iface) =>
          iface.id === activeIface.id
            ? { ...iface, ipAddress: ip, subnetMask: mask, dhcpEnabled: false }
            : iface,
        ),
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: ${activeIface.name} assigned IP ${ip} ${mask}.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if ('shutdown'.startsWith(cmd) && cmd.length >= 2 && args.length === 0) {
      const updatedDevice: Device = {
        ...ctx.device,
        interfaces: ctx.device.interfaces.map((iface) =>
          iface.id === activeIface.id ? { ...iface, adminState: 'down' } : iface,
        ),
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'warning',
          `CLI: ${activeIface.name} administratively shut down.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [
          {
            kind: 'info',
            text: `%LINK-5-CHANGED: Interface ${activeIface.name}, changed state to administratively down`,
          },
        ],
      };
    }

    if (cmd === 'no') {
      const sub = args[0] ? normalizeToken(args[0]) : '';
      if ('shutdown'.startsWith(sub) && sub.length >= 2) {
        const updatedDevice: Device = {
          ...ctx.device,
          interfaces: ctx.device.interfaces.map((iface) =>
            iface.id === activeIface.id ? { ...iface, adminState: 'up' } : iface,
          ),
          logs: appendLogEntry(
            ctx.device.logs,
            'cli',
            'info',
            `CLI: ${activeIface.name} enabled (no shutdown).`,
          ),
        };
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          updatedDevice,
          outputLines: [
            {
              kind: 'info',
              text: `%LINK-3-UPDOWN: Interface ${activeIface.name}, administratively up`,
            },
          ],
        };
      }

      if (sub === 'ip' && args[1] && 'address'.startsWith(normalizeToken(args[1]))) {
        const updatedDevice: Device = {
          ...ctx.device,
          interfaces: ctx.device.interfaces.map((iface) =>
            iface.id === activeIface.id
              ? { ...iface, ipAddress: undefined, subnetMask: undefined, dhcpEnabled: false }
              : iface,
          ),
          logs: appendLogEntry(
            ctx.device.logs,
            'cli',
            'warning',
            `CLI: Cleared IP configuration on ${activeIface.name}.`,
          ),
        };
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          updatedDevice,
          outputLines: [],
        };
      }

      if ('description'.startsWith(sub) && sub.length >= 4) {
        const updatedDevice: Device = {
          ...ctx.device,
          interfaces: ctx.device.interfaces.map((iface) =>
            iface.id === activeIface.id ? { ...iface, description: undefined } : iface,
          ),
          logs: appendLogEntry(
            ctx.device.logs,
            'cli',
            'info',
            `CLI: Cleared description on ${activeIface.name}.`,
          ),
        };
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          updatedDevice,
          outputLines: [],
        };
      }
    }

    if ('description'.startsWith(cmd) && cmd.length >= 4) {
      const desc = rawCommand.trim().slice(tokens[0].length).trim();
      if (!desc) {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [
            { kind: 'error', text: '% Incomplete command. Usage: description <text>' },
          ],
        };
      }
      const updatedDevice: Device = {
        ...ctx.device,
        interfaces: ctx.device.interfaces.map((iface) =>
          iface.id === activeIface.id ? { ...iface, description: desc } : iface,
        ),
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: ${activeIface.name} description set to "${desc}".`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if (cmd === 'ip' && normalizeToken(args[0] ?? '') === 'nat') {
      const zone = normalizeToken(args[1] ?? '');
      if (zone !== 'inside' && zone !== 'outside') {
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          outputLines: [{ kind: 'error', text: '% Usage: ip nat <inside|outside>' }],
        };
      }
      const prevNat: DeviceNatConfig = ctx.device.natConfig ?? {
        enabled: true,
        insideInterfaceIds: [],
        overloadPat: true,
      };
      const nextNat: DeviceNatConfig =
        zone === 'inside'
          ? {
              ...prevNat,
              enabled: true,
              insideInterfaceIds: Array.from(
                new Set([...prevNat.insideInterfaceIds, activeIface.id]),
              ),
              outsideInterfaceId:
                prevNat.outsideInterfaceId === activeIface.id
                  ? undefined
                  : prevNat.outsideInterfaceId,
            }
          : {
              ...prevNat,
              enabled: true,
              outsideInterfaceId: activeIface.id,
              insideInterfaceIds: prevNat.insideInterfaceIds.filter(
                (id) => id !== activeIface.id,
              ),
            };
      const updatedDevice: Device = {
        ...ctx.device,
        natConfig: nextNat,
        logs: appendLogEntry(
          ctx.device.logs,
          'cli',
          'info',
          `CLI: ${activeIface.name} set to ip nat ${zone}.`,
        ),
      };
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        updatedDevice,
        outputLines: [],
      };
    }

    if ('switchport'.startsWith(cmd) && cmd.length >= 4) {
      const sub = args[0] ? normalizeToken(args[0]) : '';
      if (sub === 'mode' && (args[1] === 'access' || args[1] === 'trunk')) {
        const modeVal = args[1] as 'access' | 'trunk';
        const updatedDevice: Device = {
          ...ctx.device,
          interfaces: ctx.device.interfaces.map((iface) =>
            iface.id === activeIface.id ? { ...iface, switchportMode: modeVal } : iface,
          ),
          logs: appendLogEntry(
            ctx.device.logs,
            'cli',
            'info',
            `CLI: ${activeIface.name} switchport mode ${modeVal}.`,
          ),
        };
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          updatedDevice,
          outputLines: [],
        };
      }
      if (sub === 'access' && normalizeToken(args[1] ?? '') === 'vlan') {
        const vlanId = Number(args[2]);
        if (!Number.isInteger(vlanId) || vlanId < 1 || vlanId > 4094) {
          return {
            nextMode: ctx.mode,
            nextInterfaceId: ctx.activeInterfaceId,
            outputLines: [
              { kind: 'error', text: '% Invalid VLAN ID. Range is 1 to 4094.' },
            ],
          };
        }
        const vlans = normalizeDeviceVlans(ctx.device);
        const nextVlans = vlans.some((v) => v.id === vlanId)
          ? vlans
          : [
              ...vlans,
              {
                id: vlanId,
                name: `VLAN${String(vlanId).padStart(4, '0')}`,
                status: 'active' as const,
              },
            ].sort((a, b) => a.id - b.id);
        const updatedDevice: Device = {
          ...ctx.device,
          vlans: nextVlans,
          interfaces: ctx.device.interfaces.map((iface) =>
            iface.id === activeIface.id
              ? { ...iface, switchportMode: 'access', vlanId }
              : iface,
          ),
          logs: appendLogEntry(
            ctx.device.logs,
            'cli',
            'info',
            `CLI: ${activeIface.name} assigned to access VLAN ${vlanId}.`,
          ),
        };
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          updatedDevice,
          outputLines: [],
        };
      }
      if (
        sub === 'trunk' &&
        normalizeToken(args[1] ?? '') === 'allowed' &&
        normalizeToken(args[2] ?? '') === 'vlan'
      ) {
        const rawList = args.slice(3).join('').toLowerCase();
        if (!rawList) {
          return {
            nextMode: ctx.mode,
            nextInterfaceId: ctx.activeInterfaceId,
            outputLines: [
              {
                kind: 'error',
                text: '% Usage: switchport trunk allowed vlan <10,20 | all>',
              },
            ],
          };
        }
        const nextAllowed: number[] | undefined =
          rawList === 'all'
            ? undefined
            : rawList
                .split(',')
                .map((s) => Number(s.trim()))
                .filter((n) => Number.isInteger(n) && n >= 1 && n <= 4094);
        if (nextAllowed && nextAllowed.length === 0) {
          return {
            nextMode: ctx.mode,
            nextInterfaceId: ctx.activeInterfaceId,
            outputLines: [
              { kind: 'error', text: '% Specify valid VLAN IDs (1-4094) or "all".' },
            ],
          };
        }
        const updatedDevice: Device = {
          ...ctx.device,
          interfaces: ctx.device.interfaces.map((iface) =>
            iface.id === activeIface.id
              ? {
                  ...iface,
                  switchportMode: 'trunk',
                  allowedVlans: nextAllowed,
                }
              : iface,
          ),
          logs: appendLogEntry(
            ctx.device.logs,
            'cli',
            'info',
            `CLI: ${activeIface.name} trunk allowed VLANs set to ${nextAllowed ? nextAllowed.join(',') : 'all'}.`,
          ),
        };
        return {
          nextMode: ctx.mode,
          nextInterfaceId: ctx.activeInterfaceId,
          updatedDevice,
          outputLines: [],
        };
      }
      return {
        nextMode: ctx.mode,
        nextInterfaceId: ctx.activeInterfaceId,
        outputLines: [
          {
            kind: 'error',
            text: '% Invalid switchport command. Use "switchport mode <access|trunk>", "switchport access vlan <id>", or "switchport trunk allowed vlan <list>".',
          },
        ],
      };
    }
  }

  if (cmd === 'router') {
    const proto = args[0] ? args[0].toUpperCase() : 'dynamic routing';
    return {
      nextMode: ctx.mode,
      nextInterfaceId: ctx.activeInterfaceId,
      outputLines: [
        {
          kind: 'error',
          text: `% Dynamic routing protocols (${proto}: OSPF, RIP, EIGRP, BGP) are not implemented in this version. Use "ip route <network> <mask> <next-hop>" for deterministic Layer 3 routing.`,
        },
      ],
    };
  }

  return {
    nextMode: ctx.mode,
    nextInterfaceId: ctx.activeInterfaceId,
    outputLines: [
      {
        kind: 'error',
        text: `% Invalid or unsupported command "${trimmed}" for current mode. Type "?" for available commands.`,
      },
    ],
  };
}

export function completeCliInput(
  rawInput: string,
  mode: CliMode,
  device: Device,
): CliCompletionResult {
  const trimmedLeft = rawInput.trimStart();
  if (!trimmedLeft) {
    const firstWords = Array.from(
      new Set(getSpecsForMode(mode).map((s) => s.keywords[0]).filter((w) => w !== '?')),
    );
    return { completed: rawInput, suggestions: firstWords };
  }

  const parts = trimmedLeft.split(/\s+/);
  const trailingSpace = /\s$/.test(rawInput);

  // Interface name completion after "interface " or "show interfaces "
  if (
    (parts[0].toLowerCase().startsWith('int') && parts.length >= 2) ||
    (parts[0].toLowerCase() === 'show' &&
      parts[1]?.toLowerCase().startsWith('int') &&
      parts.length >= 3)
  ) {
    const partial = trailingSpace ? '' : parts[parts.length - 1].toLowerCase();
    const matches = device.interfaces
      .map((i) => i.name)
      .filter((name) => name.toLowerCase().startsWith(partial));
    if (matches.length === 1) {
      const prefix = parts.slice(0, trailingSpace ? parts.length : -1).join(' ');
      return { completed: `${prefix} ${matches[0]} `, suggestions: [] };
    }
    return { completed: rawInput, suggestions: matches };
  }

  // First keyword completion
  if (parts.length === 1 && !trailingSpace) {
    const prefix = parts[0].toLowerCase();
    const candidates = Array.from(
      new Set(
        getSpecsForMode(mode)
          .map((s) => s.keywords[0])
          .filter((kw) => kw !== '?' && kw.startsWith(prefix)),
      ),
    );
    if (candidates.length === 1) {
      return { completed: `${candidates[0]} `, suggestions: [] };
    }
    return { completed: rawInput, suggestions: candidates };
  }

  // Second keyword completion for show / configure / copy / write
  if (parts.length === 2 && !trailingSpace) {
    const first = parts[0].toLowerCase();
    const secondPrefix = parts[1].toLowerCase();
    const candidates = Array.from(
      new Set(
        getSpecsForMode(mode)
          .filter((s) => s.keywords[0].startsWith(first) && s.keywords[1])
          .map((s) => s.keywords[1])
          .filter((kw) => kw.startsWith(secondPrefix)),
      ),
    );
    if (candidates.length === 1) {
      return { completed: `${parts[0]} ${candidates[0]} `, suggestions: [] };
    }
    return { completed: rawInput, suggestions: candidates };
  }

  return { completed: rawInput, suggestions: [] };
}
