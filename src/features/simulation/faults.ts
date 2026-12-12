import type {
  Device,
  FaultType,
  InjectedFaultRecord,
} from '../../types';
import { getDeviceModelById } from '../devices';
import { useProjectsStore } from '../../store/projectsStore';
import { createId } from '../../utilities';

export interface FaultCatalogDescriptor {
  type: FaultType;
  label: string;
  summary: string;
  category: 'physical' | 'addressing' | 'switching' | 'routing' | 'security';
}

export const FAULT_CATALOG: FaultCatalogDescriptor[] = [
  {
    type: 'cable-disconnect',
    label: 'Cable Disconnect',
    summary: 'Severs an active cable link so physical carrier drops on both attached interfaces.',
    category: 'physical',
  },
  {
    type: 'interface-shutdown',
    label: 'Interface Shutdown',
    summary: 'Administratively shuts down an active Layer 3/Layer 2 interface (`shutdown`).',
    category: 'physical',
  },
  {
    type: 'incorrect-ip',
    label: 'Incorrect IP Address',
    summary: 'Assigns an out-of-subnet IPv4 address (198.51.100.77) causing ARP/gateway isolation.',
    category: 'addressing',
  },
  {
    type: 'incorrect-subnet-mask',
    label: 'Incorrect Subnet Mask',
    summary: 'Changes a host subnet mask to /30 (255.255.255.252) so peers appear off-subnet.',
    category: 'addressing',
  },
  {
    type: 'missing-route',
    label: 'Missing Route / Gateway',
    summary: 'Removes a static route on a transit router (or default gateway on an isolated host).',
    category: 'routing',
  },
  {
    type: 'acl-blocking',
    label: 'ACL Traffic Block',
    summary: 'Inserts a deny-any inbound ACL rule on a router or firewall to block traffic.',
    category: 'security',
  },
  {
    type: 'vlan-mismatch',
    label: 'VLAN Mismatch',
    summary: 'Moves an active access port onto isolated VLAN 99 so broadcast/ARP fails across peers.',
    category: 'switching',
  },
  {
    type: 'duplicate-ip',
    label: 'Duplicate IP Conflict',
    summary: 'Assigns an already in-use IPv4 address to a second interface triggering ARP collision.',
    category: 'addressing',
  },
];

export type InjectFaultOutcome =
  | { ok: true; fault: InjectedFaultRecord }
  | { ok: false; reason: string };

function isEndHostCategory(device: Device): boolean {
  const cat = getDeviceModelById(device.modelId)?.category ?? device.category;
  return cat === 'endpoint' || cat === 'iot' || cat === 'wireless' || cat === 'server';
}

function isRouterOrFirewall(device: Device): boolean {
  const cat = getDeviceModelById(device.modelId)?.category ?? device.category;
  return cat === 'router' || cat === 'security' || Boolean(device.ipRouting);
}

function isSwitchCategory(device: Device): boolean {
  const cat = getDeviceModelById(device.modelId)?.category ?? device.category;
  return cat === 'switch';
}

export function injectFaultOnActiveProject(
  faultType: FaultType,
  options?: {
    targetDeviceId?: string;
    targetConnectionId?: string;
  },
): InjectFaultOutcome {
  const store = useProjectsStore.getState();
  const project = store.activeProject;
  if (!project) {
    return { ok: false, reason: 'Open a network project before injecting faults.' };
  }

  const projectId = project.metadata.id;
  const nowIso = new Date().toISOString();
  const targetDevice = options?.targetDeviceId
    ? project.devices.find((d) => d.id === options.targetDeviceId)
    : undefined;

  if (faultType === 'cable-disconnect') {
    const conn =
      (options?.targetConnectionId
        ? project.connections.find((c) => c.id === options.targetConnectionId)
        : undefined) ??
      (targetDevice
        ? project.connections.find(
            (c) =>
              c.status === 'active' &&
              (c.source.deviceId === targetDevice.id || c.target.deviceId === targetDevice.id),
          )
        : undefined) ??
      project.connections.find((c) => c.status === 'active');

    if (!conn) {
      return { ok: false, reason: 'No active cable connection available to disconnect.' };
    }

    const srcDev = project.devices.find((d) => d.id === conn.source.deviceId);
    const dstDev = project.devices.find((d) => d.id === conn.target.deviceId);
    const label = `${srcDev?.hostname ?? 'Device'} <-> ${dstDev?.hostname ?? 'Device'}`;

    store.setConnectionStatus(conn.id, 'disconnected');
    if (srcDev) {
      store.appendDeviceLog(
        srcDev.id,
        'interface',
        'error',
        `Fault injected: Cable disconnected on link ${label}.`,
      );
    }
    if (dstDev) {
      store.appendDeviceLog(
        dstDev.id,
        'interface',
        'error',
        `Fault injected: Carrier lost on link ${label}.`,
      );
    }

    return {
      ok: true,
      fault: {
        id: createId('fault'),
        projectId,
        faultType,
        title: `Cable Disconnect (${label})`,
        description: `Physical connection ${label} was placed into disconnected state.`,
        injectedAt: nowIso,
        affectedDeviceIds: [conn.source.deviceId, conn.target.deviceId],
        affectedConnectionIds: [conn.id],
        restorePayload: {
          connectionRestore: {
            connectionId: conn.id,
            originalStatus: conn.status,
            originalManualStatus: conn.manualStatus,
          },
        },
      },
    };
  }

  if (faultType === 'interface-shutdown') {
    const device =
      targetDevice ??
      project.devices.find(
        (d) =>
          isRouterOrFirewall(d) &&
          d.interfaces.some((i) => i.adminState === 'up' && i.medium !== 'virtual' && i.ipAddress),
      ) ??
      project.devices.find((d) =>
        d.interfaces.some((i) => i.adminState === 'up' && i.medium !== 'virtual' && i.connectionState === 'connected'),
      ) ??
      project.devices.find((d) =>
        d.interfaces.some((i) => i.adminState === 'up' && i.medium !== 'virtual'),
      );

    const iface =
      device?.interfaces.find(
        (i) => i.adminState === 'up' && i.medium !== 'virtual' && i.connectionState === 'connected' && i.ipAddress,
      ) ??
      device?.interfaces.find(
        (i) => i.adminState === 'up' && i.medium !== 'virtual' && i.connectionState === 'connected',
      ) ??
      device?.interfaces.find((i) => i.adminState === 'up' && i.medium !== 'virtual');

    if (!device || !iface) {
      return { ok: false, reason: 'No active interface found to shut down.' };
    }

    const originalAdmin = iface.adminState;
    store.updateDeviceInterfaceConfig(device.id, iface.id, { adminState: 'down' }, 'interface');
    store.appendDeviceLog(
      device.id,
      'interface',
      'error',
      `Fault injected: ${iface.name} administratively shut down.`,
    );

    return {
      ok: true,
      fault: {
        id: createId('fault'),
        projectId,
        faultType,
        title: `Interface Shutdown (${device.hostname} ${iface.name})`,
        description: `${device.hostname} interface ${iface.name} was shut down.`,
        injectedAt: nowIso,
        affectedDeviceIds: [device.id],
        affectedConnectionIds: iface.connectedConnectionId ? [iface.connectedConnectionId] : [],
        restorePayload: {
          interfaceRestore: {
            deviceId: device.id,
            interfaceId: iface.id,
            adminState: originalAdmin,
          },
        },
      },
    };
  }

  if (faultType === 'incorrect-ip') {
    const device =
      targetDevice ??
      project.devices.find(
        (d) => isEndHostCategory(d) && d.interfaces.some((i) => Boolean(i.ipAddress)),
      ) ??
      project.devices.find((d) => d.interfaces.some((i) => Boolean(i.ipAddress)));
    const iface = device?.interfaces.find((i) => Boolean(i.ipAddress));

    if (!device || !iface || !iface.ipAddress) {
      return { ok: false, reason: 'No device with a configured IPv4 interface was found.' };
    }

    const origIp = iface.ipAddress;
    const origMask = iface.subnetMask;
    const wrongIp = origIp.startsWith('198.51.100.') ? '192.0.2.99' : '198.51.100.77';

    store.updateDeviceInterfaceConfig(
      device.id,
      iface.id,
      { ipAddress: wrongIp },
      'config',
    );
    store.appendDeviceLog(
      device.id,
      'config',
      'error',
      `Fault injected: ${iface.name} IPv4 changed from ${origIp} to misconfigured ${wrongIp}.`,
    );

    return {
      ok: true,
      fault: {
        id: createId('fault'),
        projectId,
        faultType,
        title: `Incorrect IP (${device.hostname} ${iface.name})`,
        description: `${device.hostname} (${iface.name}) changed from ${origIp} to ${wrongIp}, breaking subnet reachability.`,
        injectedAt: nowIso,
        affectedDeviceIds: [device.id],
        affectedConnectionIds: [],
        restorePayload: {
          interfaceRestore: {
            deviceId: device.id,
            interfaceId: iface.id,
            adminState: iface.adminState,
            ipAddress: origIp,
            subnetMask: origMask,
          },
        },
      },
    };
  }

  if (faultType === 'incorrect-subnet-mask') {
    const device =
      targetDevice ??
      project.devices.find(
        (d) => isEndHostCategory(d) && d.interfaces.some((i) => Boolean(i.ipAddress)),
      ) ??
      project.devices.find((d) => d.interfaces.some((i) => Boolean(i.ipAddress)));
    const iface = device?.interfaces.find((i) => Boolean(i.ipAddress));

    if (!device || !iface || !iface.ipAddress) {
      return { ok: false, reason: 'No device with an IPv4 interface was found for subnet mask fault.' };
    }

    const origMask = iface.subnetMask ?? '255.255.255.0';
    const wrongMask = origMask === '255.255.255.252' ? '255.255.0.0' : '255.255.255.252';

    store.updateDeviceInterfaceConfig(
      device.id,
      iface.id,
      { subnetMask: wrongMask },
      'config',
    );
    store.appendDeviceLog(
      device.id,
      'config',
      'warning',
      `Fault injected: ${iface.name} subnet mask changed from ${origMask} to ${wrongMask}.`,
    );

    return {
      ok: true,
      fault: {
        id: createId('fault'),
        projectId,
        faultType,
        title: `Incorrect Subnet Mask (${device.hostname})`,
        description: `${device.hostname} (${iface.name}) subnet mask changed from ${origMask} to ${wrongMask}.`,
        injectedAt: nowIso,
        affectedDeviceIds: [device.id],
        affectedConnectionIds: [],
        restorePayload: {
          interfaceRestore: {
            deviceId: device.id,
            interfaceId: iface.id,
            adminState: iface.adminState,
            ipAddress: iface.ipAddress,
            subnetMask: origMask,
          },
        },
      },
    };
  }

  if (faultType === 'missing-route') {
    const routerWithStatic =
      (targetDevice && (targetDevice.staticRoutes?.length ?? 0) > 0 ? targetDevice : undefined) ??
      project.devices.find((d) => (d.staticRoutes?.length ?? 0) > 0);

    if (routerWithStatic && routerWithStatic.staticRoutes && routerWithStatic.staticRoutes.length > 0) {
      const removedRoute = routerWithStatic.staticRoutes[0];
      store.deleteDeviceStaticRoute(routerWithStatic.id, removedRoute.id, 'routing');
      store.appendDeviceLog(
        routerWithStatic.id,
        'routing',
        'error',
        `Fault injected: Static route ${removedRoute.destination}/${removedRoute.subnetMask} via ${removedRoute.nextHop} removed.`,
      );

      return {
        ok: true,
        fault: {
          id: createId('fault'),
          projectId,
          faultType,
          title: `Missing Static Route (${routerWithStatic.hostname})`,
          description: `Removed route to ${removedRoute.destination} via ${removedRoute.nextHop} from ${routerWithStatic.hostname}.`,
          injectedAt: nowIso,
          affectedDeviceIds: [routerWithStatic.id],
          affectedConnectionIds: [],
          restorePayload: {
            removedRoute: {
              deviceId: routerWithStatic.id,
              route: { ...removedRoute },
            },
          },
        },
      };
    }

    // Fallback: remove default gateway on an end host if no static routes exist
    const hostWithGw =
      (targetDevice && targetDevice.defaultGateway ? targetDevice : undefined) ??
      project.devices.find((d) => Boolean(d.defaultGateway));

    if (!hostWithGw || !hostWithGw.defaultGateway) {
      return {
        ok: false,
        reason: 'No static route or default gateway configured in this topology to remove.',
      };
    }

    const origGw = hostWithGw.defaultGateway;
    store.updateDeviceGeneralConfig(hostWithGw.id, { defaultGateway: '' }, 'routing');
    store.appendDeviceLog(
      hostWithGw.id,
      'routing',
      'error',
      `Fault injected: Default gateway (${origGw}) removed from ${hostWithGw.hostname}.`,
    );

    return {
      ok: true,
      fault: {
        id: createId('fault'),
        projectId,
        faultType,
        title: `Missing Default Gateway (${hostWithGw.hostname})`,
        description: `Removed default gateway ${origGw} from ${hostWithGw.hostname}.`,
        injectedAt: nowIso,
        affectedDeviceIds: [hostWithGw.id],
        affectedConnectionIds: [],
        restorePayload: {
          removedDefaultGateway: {
            deviceId: hostWithGw.id,
            defaultGateway: origGw,
          },
        },
      },
    };
  }

  if (faultType === 'acl-blocking') {
    const gatewayDev =
      targetDevice ??
      project.devices.find((d) => isRouterOrFirewall(d) && d.interfaces.some((i) => i.connectionState === 'connected')) ??
      project.devices.find((d) => d.interfaces.some((i) => i.connectionState === 'connected'));

    if (!gatewayDev) {
      return { ok: false, reason: 'No router or firewall device available for ACL fault injection.' };
    }

    const ruleId = createId('acl-fault');
    store.upsertDeviceAclRule(gatewayDev.id, {
      id: ruleId,
      action: 'deny',
      protocol: 'any',
      sourceNetwork: 'any',
      destinationNetwork: 'any',
      direction: 'in',
    });
    store.appendDeviceLog(
      gatewayDev.id,
      'config',
      'warning',
      `Fault injected: Inbound "deny any" ACL rule (${ruleId}) applied on ${gatewayDev.hostname}.`,
    );

    return {
      ok: true,
      fault: {
        id: createId('fault'),
        projectId,
        faultType,
        title: `ACL Blocking (${gatewayDev.hostname})`,
        description: `Inbound deny-any ACL rule inserted on ${gatewayDev.hostname}, dropping transit packets.`,
        injectedAt: nowIso,
        affectedDeviceIds: [gatewayDev.id],
        affectedConnectionIds: [],
        restorePayload: {
          addedAclRule: {
            deviceId: gatewayDev.id,
            ruleId,
          },
        },
      },
    };
  }

  if (faultType === 'vlan-mismatch') {
    const sw =
      (targetDevice && isSwitchCategory(targetDevice) ? targetDevice : undefined) ??
      project.devices.find(
        (d) =>
          isSwitchCategory(d) &&
          d.interfaces.some((i) => i.connectionState === 'connected' && i.adminState === 'up'),
      );
    const port =
      sw?.interfaces.find(
        (i) => i.connectionState === 'connected' && i.adminState === 'up' && i.switchportMode !== 'trunk',
      ) ??
      sw?.interfaces.find((i) => i.connectionState === 'connected' && i.adminState === 'up');

    if (!sw || !port) {
      return { ok: false, reason: 'No connected Layer 2 switchport found to inject a VLAN mismatch.' };
    }

    const origVlan = port.vlanId ?? 1;
    const origMode = port.switchportMode ?? 'access';
    const mismatchVlan = origVlan === 99 ? 98 : 99;

    store.upsertDeviceVlan(
      sw.id,
      { id: mismatchVlan, name: `ISOLATED_${mismatchVlan}`, status: 'active' },
      'config',
    );
    store.updateDeviceInterfaceConfig(
      sw.id,
      port.id,
      { switchportMode: 'access', vlanId: mismatchVlan },
      'config',
    );
    store.appendDeviceLog(
      sw.id,
      'config',
      'warning',
      `Fault injected: ${port.name} switched from VLAN ${origVlan} (${origMode}) to isolated VLAN ${mismatchVlan}.`,
    );

    return {
      ok: true,
      fault: {
        id: createId('fault'),
        projectId,
        faultType,
        title: `VLAN Mismatch (${sw.hostname} ${port.name})`,
        description: `Moved ${sw.hostname} port ${port.name} from VLAN ${origVlan} to VLAN ${mismatchVlan}.`,
        injectedAt: nowIso,
        affectedDeviceIds: [sw.id],
        affectedConnectionIds: port.connectedConnectionId ? [port.connectedConnectionId] : [],
        restorePayload: {
          interfaceRestore: {
            deviceId: sw.id,
            interfaceId: port.id,
            adminState: port.adminState,
            vlanId: origVlan,
            switchportMode: origMode,
          },
        },
      },
    };
  }

  if (faultType === 'duplicate-ip') {
    const allIpInterfaces = project.devices.flatMap((d) =>
      d.interfaces
        .filter((i) => Boolean(i.ipAddress) && i.adminState === 'up')
        .map((i) => ({ device: d, iface: i })),
    );
    const connectedIpInterfaces = allIpInterfaces.filter(
      ({ iface }) => iface.connectionState === 'connected' && iface.operationalState === 'up',
    );
    const ipInterfaces = connectedIpInterfaces.length >= 2 ? connectedIpInterfaces : allIpInterfaces;

    if (ipInterfaces.length < 2) {
      return {
        ok: false,
        reason: 'At least two devices with IPv4 addresses are required to create a duplicate IP conflict.',
      };
    }

    const samePrefix = (a?: string, b?: string) => {
      if (!a || !b) return false;
      const pa = a.split('.');
      const pb = b.split('.');
      return pa.length === 4 && pb.length === 4 && pa[0] === pb[0] && pa[1] === pb[1] && pa[2] === pb[2];
    };

    let primary: { device: Device; iface: Device['interfaces'][number] } | undefined;
    let victim: { device: Device; iface: Device['interfaces'][number] } | undefined;

    if (targetDevice) {
      victim =
        ipInterfaces.find((entry) => entry.device.id === targetDevice.id) ??
        allIpInterfaces.find((entry) => entry.device.id === targetDevice.id);
      if (victim) {
        primary =
          ipInterfaces.find(
            (entry) =>
              entry.device.id !== victim!.device.id &&
              entry.iface.ipAddress !== victim!.iface.ipAddress &&
              isRouterOrFirewall(entry.device) &&
              samePrefix(entry.iface.ipAddress, victim!.iface.ipAddress),
          ) ??
          ipInterfaces.find(
            (entry) =>
              entry.device.id !== victim!.device.id &&
              entry.iface.ipAddress !== victim!.iface.ipAddress &&
              samePrefix(entry.iface.ipAddress, victim!.iface.ipAddress),
          ) ??
          ipInterfaces.find(
            (entry) =>
              entry.device.id !== victim!.device.id &&
              entry.iface.ipAddress !== victim!.iface.ipAddress,
          );
      }
    } else {
      // Prefer duplicating a router/gateway IP onto a connected end-host on the same subnet
      for (const candidatePrimary of ipInterfaces.filter((entry) => isRouterOrFirewall(entry.device))) {
        const matchVictim =
          ipInterfaces.find(
            (entry) =>
              entry.device.id !== candidatePrimary.device.id &&
              isEndHostCategory(entry.device) &&
              entry.iface.ipAddress !== candidatePrimary.iface.ipAddress &&
              samePrefix(entry.iface.ipAddress, candidatePrimary.iface.ipAddress),
          ) ??
          ipInterfaces.find(
            (entry) =>
              entry.device.id !== candidatePrimary.device.id &&
              entry.iface.ipAddress !== candidatePrimary.iface.ipAddress &&
              samePrefix(entry.iface.ipAddress, candidatePrimary.iface.ipAddress),
          );
        if (matchVictim) {
          primary = candidatePrimary;
          victim = matchVictim;
          break;
        }
      }

      if (!primary || !victim) {
        primary = ipInterfaces.find((entry) => isRouterOrFirewall(entry.device)) ?? ipInterfaces[0];
        victim =
          ipInterfaces.find(
            (entry) =>
              entry.device.id !== primary!.device.id &&
              isEndHostCategory(entry.device) &&
              entry.iface.ipAddress !== primary!.iface.ipAddress,
          ) ??
          ipInterfaces.find(
            (entry) =>
              entry.device.id !== primary!.device.id &&
              entry.iface.ipAddress !== primary!.iface.ipAddress,
          );
      }
    }

    if (!primary || !victim || !primary.iface.ipAddress || !victim.iface.ipAddress) {
      return {
        ok: false,
        reason: 'Could not find two distinct IPv4 hosts in this topology to collide.',
      };
    }

    const origIp = victim.iface.ipAddress;
    const origMask = victim.iface.subnetMask;
    const dupIp = primary.iface.ipAddress;

    store.updateDeviceInterfaceConfig(
      victim.device.id,
      victim.iface.id,
      { ipAddress: dupIp },
      'config',
    );
    store.appendDeviceLog(
      victim.device.id,
      'config',
      'error',
      `Fault injected: Duplicate IP ${dupIp} configured on ${victim.iface.name} (conflicts with ${primary.device.hostname}).`,
    );
    store.appendDeviceLog(
      primary.device.id,
      'config',
      'warning',
      `Duplicate IP conflict warning: ${victim.device.hostname} is also using ${dupIp}.`,
    );

    return {
      ok: true,
      fault: {
        id: createId('fault'),
        projectId,
        faultType,
        title: `Duplicate IP (${dupIp})`,
        description: `${victim.device.hostname} (${victim.iface.name}) was assigned ${dupIp}, colliding with ${primary.device.hostname}.`,
        injectedAt: nowIso,
        affectedDeviceIds: [victim.device.id, primary.device.id],
        affectedConnectionIds: [],
        restorePayload: {
          interfaceRestore: {
            deviceId: victim.device.id,
            interfaceId: victim.iface.id,
            adminState: victim.iface.adminState,
            ipAddress: origIp,
            subnetMask: origMask,
          },
        },
      },
    };
  }

  return { ok: false, reason: `Unknown fault type "${faultType}".` };
}

export function restoreFaultOnActiveProject(fault: InjectedFaultRecord): boolean {
  const store = useProjectsStore.getState();
  const project = store.activeProject;
  if (!project || project.metadata.id !== fault.projectId) {
    return false;
  }

  const {
    connectionRestore,
    interfaceRestore,
    removedRoute,
    removedDefaultGateway,
    addedAclRule,
  } = fault.restorePayload;

  if (connectionRestore) {
    const targetStatus =
      connectionRestore.originalManualStatus ?? connectionRestore.originalStatus ?? 'active';
    store.setConnectionStatus(connectionRestore.connectionId, targetStatus);
  }

  if (interfaceRestore) {
    store.updateDeviceInterfaceConfig(
      interfaceRestore.deviceId,
      interfaceRestore.interfaceId,
      {
        adminState: interfaceRestore.adminState,
        ...(interfaceRestore.ipAddress !== undefined
          ? { ipAddress: interfaceRestore.ipAddress }
          : {}),
        ...(interfaceRestore.subnetMask !== undefined
          ? { subnetMask: interfaceRestore.subnetMask }
          : {}),
        ...(interfaceRestore.vlanId !== undefined
          ? { vlanId: interfaceRestore.vlanId }
          : {}),
        ...(interfaceRestore.switchportMode !== undefined
          ? { switchportMode: interfaceRestore.switchportMode }
          : {}),
      },
      'config',
    );
  }

  if (removedRoute) {
    store.upsertDeviceStaticRoute(removedRoute.deviceId, removedRoute.route, 'routing');
  }

  if (removedDefaultGateway) {
    store.updateDeviceGeneralConfig(
      removedDefaultGateway.deviceId,
      { defaultGateway: removedDefaultGateway.defaultGateway },
      'routing',
    );
  }

  if (addedAclRule) {
    store.deleteDeviceAclRule(addedAclRule.deviceId, addedAclRule.ruleId);
  }

  for (const devId of fault.affectedDeviceIds) {
    if (project.devices.some((d) => d.id === devId)) {
      store.appendDeviceLog(
        devId,
        'config',
        'info',
        `Fault cleared: Restored normal configuration for "${fault.title}".`,
      );
    }
  }

  return true;
}
