import { getDeviceModelById } from '../devices';
import {
  CABLE_TYPE_CATALOG,
  computeConnectionStatus,
  getSupportedCableTypesForInterface,
  getSupportedMediaForInterface,
  validateConnectionAttempt,
} from '../workspace';
import type {
  CableType,
  Connection,
  ConnectionStatus,
  Device,
  DeviceInterface,
  DevicePowerState,
  InterfaceMedium,
  NetworkProject,
  ProjectAnnotation,
  ProjectDifficulty,
} from '../../types';
import { createId } from '../../utilities';

export const NETVERSE_EXPORT_SCHEMA = 'netverse-project' as const;
export const NETVERSE_EXPORT_VERSION = 1 as const;

export interface ExportedProjectEnvelope {
  schema: typeof NETVERSE_EXPORT_SCHEMA;
  schemaVersion: number;
  exportedAt: string;
  project: NetworkProject;
}

export type ProjectImportResult =
  | {
      ok: true;
      project: NetworkProject;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
      details: string[];
    };

const VALID_CABLE_TYPES = new Set<string>(CABLE_TYPE_CATALOG.map((c) => c.id));
const VALID_MEDIA = new Set<InterfaceMedium>([
  'copper',
  'fiber',
  'wireless',
  'virtual',
  'pon',
  'serial',
  'coaxial',
  'dsl',
  'console',
]);
const VALID_POWER_STATES = new Set<DevicePowerState>(['on', 'off', 'booting', 'standby']);
const VALID_CONNECTION_STATUSES = new Set<ConnectionStatus>([
  'active',
  'disconnected',
  'negotiating',
  'fault',
]);
const VALID_DIFFICULTIES = new Set<ProjectDifficulty>([
  'beginner',
  'intermediate',
  'advanced',
  'expert',
]);

export function isValidIpv4Address(value: string): boolean {
  const parts = value.trim().split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const num = Number(part);
    return num >= 0 && num <= 255;
  });
}

export function isValidIpv4Mask(value: string): boolean {
  if (!isValidIpv4Address(value)) return false;
  const octets = value.trim().split('.').map(Number);
  const maskInt =
    ((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0;
  if (maskInt === 0) return false;
  const inverted = (~maskInt) >>> 0;
  return ((inverted + 1) & inverted) === 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function reconcileProjectTopology(
  devices: Device[],
  connections: Connection[],
): { devices: Device[]; connections: Connection[] } {
  const deviceMap = new Map(devices.map((d) => [d.id, d]));
  const validConnections: Connection[] = [];
  const bindingMap = new Map<
    string,
    {
      connectionId: string;
      peerDeviceId: string;
      peerInterfaceId: string;
      status: ConnectionStatus;
    }
  >();

  for (const conn of connections) {
    const srcDev = deviceMap.get(conn.source.deviceId);
    const dstDev = deviceMap.get(conn.target.deviceId);
    if (!srcDev || !dstDev) continue;

    const srcIface = srcDev.interfaces.find((i) => i.id === conn.source.interfaceId);
    const dstIface = dstDev.interfaces.find((i) => i.id === conn.target.interfaceId);
    if (!srcIface || !dstIface) continue;

    const computedStatus = computeConnectionStatus(
      conn,
      srcDev,
      dstDev,
      srcIface,
      dstIface,
    );
    validConnections.push({ ...conn, status: computedStatus });

    bindingMap.set(`${srcDev.id}:${srcIface.id}`, {
      connectionId: conn.id,
      peerDeviceId: dstDev.id,
      peerInterfaceId: dstIface.id,
      status: computedStatus,
    });
    bindingMap.set(`${dstDev.id}:${dstIface.id}`, {
      connectionId: conn.id,
      peerDeviceId: srcDev.id,
      peerInterfaceId: srcIface.id,
      status: computedStatus,
    });
  }

  const nextDevices = devices.map((device) => ({
    ...device,
    interfaces: device.interfaces.map((iface) => {
      const binding = bindingMap.get(`${device.id}:${iface.id}`);
      if (!binding) {
        return {
          ...iface,
          operationalState: 'down' as const,
          connectionState: 'disconnected' as const,
          status: iface.adminState === 'down' ? ('admin-down' as const) : ('down' as const),
          connectedConnectionId: null,
          connectedDeviceId: null,
          connectedInterfaceId: null,
        };
      }

      const operationalState =
        binding.status === 'active'
          ? ('up' as const)
          : binding.status === 'negotiating'
            ? ('negotiating' as const)
            : binding.status === 'fault'
              ? ('fault' as const)
              : ('down' as const);

      const connectionState =
        binding.status === 'active'
          ? ('connected' as const)
          : binding.status === 'negotiating'
            ? ('negotiating' as const)
            : binding.status === 'fault'
              ? ('fault' as const)
              : ('disconnected' as const);

      const legacyStatus =
        iface.adminState === 'down'
          ? ('admin-down' as const)
          : binding.status === 'fault'
            ? ('err-disabled' as const)
            : binding.status === 'active'
              ? ('up' as const)
              : ('down' as const);

      return {
        ...iface,
        operationalState,
        connectionState,
        status: legacyStatus,
        connectedConnectionId: binding.connectionId,
        connectedDeviceId: binding.peerDeviceId,
        connectedInterfaceId: binding.peerInterfaceId,
      };
    }),
  }));

  return { devices: nextDevices, connections: validConnections };
}

export function exportProjectToEnvelope(project: NetworkProject): ExportedProjectEnvelope {
  return {
    schema: NETVERSE_EXPORT_SCHEMA,
    schemaVersion: NETVERSE_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    project: JSON.parse(JSON.stringify(project)) as NetworkProject,
  };
}

export function serializeProjectToJson(project: NetworkProject): string {
  return JSON.stringify(exportProjectToEnvelope(project), null, 2);
}

export function validateAndImportProjectJson(
  rawInput: string | unknown,
  existingProjectIds: string[] = [],
): ProjectImportResult {
  let parsed: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return {
        ok: false,
        error: 'Import failed: JSON input is empty.',
        details: ['Provide a valid NetVerse project JSON file or paste exported JSON content.'],
      };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      return {
        ok: false,
        error: 'Import failed: malformed JSON syntax.',
        details: [
          err instanceof Error ? err.message : 'Unable to parse JSON document.',
        ],
      };
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Import failed: root JSON value must be an object.',
      details: ['Expected a NetVerse project object or export envelope.'],
    };
  }

  const root = parsed as Record<string, unknown>;
  let projectCandidate: unknown = root;

  if ('schema' in root || 'project' in root) {
    if (root.schema !== undefined && root.schema !== NETVERSE_EXPORT_SCHEMA) {
      return {
        ok: false,
        error: `Unsupported project schema "${String(root.schema)}".`,
        details: [`Expected schema "${NETVERSE_EXPORT_SCHEMA}".`],
      };
    }
    if (!root.project || typeof root.project !== 'object' || Array.isArray(root.project)) {
      return {
        ok: false,
        error: 'Import envelope is missing a valid "project" payload.',
        details: ['Envelope property "project" must be an object.'],
      };
    }
    projectCandidate = root.project;
  }

  const candidate = projectCandidate as Record<string, unknown>;
  const errors: string[] = [];
  const warnings: string[] = [];

  // 1. Validate metadata
  const rawMeta = candidate.metadata as Record<string, unknown> | undefined;
  if (!rawMeta || typeof rawMeta !== 'object' || Array.isArray(rawMeta)) {
    errors.push('Missing or invalid "metadata" object.');
  }

  const projectName =
    rawMeta && typeof rawMeta.name === 'string' ? rawMeta.name.trim() : '';
  if (rawMeta && !projectName) {
    errors.push('Project metadata "name" must be a non-empty string.');
  }

  const rawId = rawMeta && typeof rawMeta.id === 'string' ? rawMeta.id.trim() : '';
  if (rawMeta && rawMeta.id !== undefined && !rawId) {
    errors.push('Project metadata "id" must be a non-empty string when provided.');
  }

  if (
    rawMeta?.difficulty !== undefined &&
    !VALID_DIFFICULTIES.has(rawMeta.difficulty as ProjectDifficulty)
  ) {
    errors.push(`Unsupported project difficulty "${String(rawMeta.difficulty)}".`);
  }

  if (rawMeta?.tags !== undefined && !Array.isArray(rawMeta.tags)) {
    errors.push('Project metadata "tags" must be an array of strings.');
  }

  // 2. Validate devices & connections top-level arrays
  if (!Array.isArray(candidate.devices)) {
    errors.push('Project "devices" field must be an array.');
  }
  if (!Array.isArray(candidate.connections)) {
    errors.push('Project "connections" field must be an array.');
  }

  if (errors.length > 0) {
    return {
      ok: false,
      error: `Project validation failed (${errors.length} structural ${errors.length === 1 ? 'error' : 'errors'}).`,
      details: errors,
    };
  }

  const rawDevices = candidate.devices as unknown[];
  const rawConnections = candidate.connections as unknown[];

  const seenDeviceIds = new Set<string>();
  const validatedDevices: Device[] = [];

  for (let dIdx = 0; dIdx < rawDevices.length; dIdx += 1) {
    const item = rawDevices[dIdx];
    const prefix = `Device #${dIdx + 1}`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${prefix}: must be an object.`);
      continue;
    }

    const d = item as Record<string, unknown>;
    const id = typeof d.id === 'string' ? d.id.trim() : '';
    const name = typeof d.name === 'string' ? d.name.trim() : '';
    const hostname = typeof d.hostname === 'string' ? d.hostname.trim() : name;
    const modelId = typeof d.modelId === 'string' ? d.modelId.trim() : '';

    if (!id) {
      errors.push(`${prefix}: missing non-empty "id".`);
      continue;
    }
    if (seenDeviceIds.has(id)) {
      errors.push(`${prefix} (${id}): duplicate device ID.`);
      continue;
    }
    seenDeviceIds.add(id);

    if (!name) {
      errors.push(`${prefix} (${id}): missing non-empty "name".`);
    }

    const model = getDeviceModelById(modelId);
    if (!model) {
      errors.push(`${prefix} (${id}): unknown device modelId "${modelId}".`);
    }

    const pos = d.position as Record<string, unknown> | undefined;
    if (!pos || typeof pos !== 'object' || !isFiniteNumber(pos.x) || !isFiniteNumber(pos.y)) {
      errors.push(`${prefix} (${id}): position must have finite numeric x and y coordinates.`);
    }

    const powerState = (d.powerState ?? 'on') as DevicePowerState;
    if (!VALID_POWER_STATES.has(powerState)) {
      errors.push(`${prefix} (${id}): invalid powerState "${String(d.powerState)}".`);
    }

    if (typeof d.defaultGateway === 'string' && d.defaultGateway.trim()) {
      if (!isValidIpv4Address(d.defaultGateway)) {
        errors.push(`${prefix} (${id}): invalid defaultGateway IPv4 "${d.defaultGateway}".`);
      }
    }
    if (typeof d.dnsServer === 'string' && d.dnsServer.trim()) {
      if (!isValidIpv4Address(d.dnsServer)) {
        errors.push(`${prefix} (${id}): invalid dnsServer IPv4 "${d.dnsServer}".`);
      }
    }

    // Validate VLANs
    if (d.vlans !== undefined) {
      if (!Array.isArray(d.vlans)) {
        errors.push(`${prefix} (${id}): "vlans" must be an array.`);
      } else {
        for (const v of d.vlans) {
          if (!v || typeof v !== 'object') {
            errors.push(`${prefix} (${id}): VLAN entry must be an object.`);
            break;
          }
          const vlanObj = v as Record<string, unknown>;
          if (
            !Number.isInteger(vlanObj.id) ||
            (vlanObj.id as number) < 1 ||
            (vlanObj.id as number) > 4094
          ) {
            errors.push(`${prefix} (${id}): invalid VLAN ID "${String(vlanObj.id)}" (must be 1–4094).`);
          }
        }
      }
    }

    // Validate static routes
    if (d.staticRoutes !== undefined) {
      if (!Array.isArray(d.staticRoutes)) {
        errors.push(`${prefix} (${id}): "staticRoutes" must be an array.`);
      } else {
        for (const r of d.staticRoutes) {
          if (!r || typeof r !== 'object') {
            errors.push(`${prefix} (${id}): staticRoute entry must be an object.`);
            break;
          }
          const routeObj = r as Record<string, unknown>;
          if (
            typeof routeObj.destination !== 'string' ||
            !isValidIpv4Address(routeObj.destination)
          ) {
            errors.push(
              `${prefix} (${id}): static route has invalid destination "${String(routeObj.destination)}".`,
            );
          }
          const isDefaultRouteMask =
            routeObj.destination === '0.0.0.0' && routeObj.subnetMask === '0.0.0.0';
          if (
            typeof routeObj.subnetMask !== 'string' ||
            (!isDefaultRouteMask && !isValidIpv4Mask(routeObj.subnetMask))
          ) {
            errors.push(
              `${prefix} (${id}): static route has invalid subnetMask "${String(routeObj.subnetMask)}".`,
            );
          }
          if (typeof routeObj.nextHop !== 'string' || !isValidIpv4Address(routeObj.nextHop)) {
            errors.push(
              `${prefix} (${id}): static route has invalid nextHop "${String(routeObj.nextHop)}".`,
            );
          }
        }
      }
    }

    // Validate interfaces
    if (!Array.isArray(d.interfaces) || d.interfaces.length === 0) {
      errors.push(`${prefix} (${id}): must declare at least one interface.`);
      continue;
    }

    const seenIfaceIds = new Set<string>();
    const validatedIfaces: DeviceInterface[] = [];

    for (let iIdx = 0; iIdx < d.interfaces.length; iIdx += 1) {
      const rawIface = d.interfaces[iIdx];
      if (!rawIface || typeof rawIface !== 'object' || Array.isArray(rawIface)) {
        errors.push(`${prefix} (${id}) interface #${iIdx + 1}: must be an object.`);
        continue;
      }
      const iface = rawIface as Record<string, unknown>;
      const ifaceId = typeof iface.id === 'string' ? iface.id.trim() : '';
      const ifaceName = typeof iface.name === 'string' ? iface.name.trim() : '';

      if (!ifaceId) {
        errors.push(`${prefix} (${id}) interface #${iIdx + 1}: missing interface "id".`);
        continue;
      }
      if (seenIfaceIds.has(ifaceId)) {
        errors.push(`${prefix} (${id}): duplicate interface ID "${ifaceId}".`);
        continue;
      }
      seenIfaceIds.add(ifaceId);

      if (!ifaceName) {
        errors.push(`${prefix} (${id}) interface "${ifaceId}": missing interface "name".`);
      }

      const medium = iface.medium as InterfaceMedium;
      if (!VALID_MEDIA.has(medium)) {
        errors.push(
          `${prefix} (${id}) interface "${ifaceName || ifaceId}": unsupported medium "${String(iface.medium)}".`,
        );
      }

      const adminState = iface.adminState === 'down' ? 'down' : iface.adminState === 'up' ? 'up' : null;
      if (!adminState) {
        errors.push(
          `${prefix} (${id}) interface "${ifaceName || ifaceId}": invalid adminState "${String(iface.adminState)}".`,
        );
      }

      if (!isFiniteNumber(iface.speedMbps) || iface.speedMbps <= 0) {
        errors.push(
          `${prefix} (${id}) interface "${ifaceName || ifaceId}": speedMbps must be a positive number.`,
        );
      }

      if (typeof iface.ipAddress === 'string' && iface.ipAddress.trim()) {
        if (!isValidIpv4Address(iface.ipAddress)) {
          errors.push(
            `${prefix} (${id}) interface "${ifaceName || ifaceId}": invalid IPv4 address "${iface.ipAddress}".`,
          );
        }
      }

      if (typeof iface.subnetMask === 'string' && iface.subnetMask.trim()) {
        if (!isValidIpv4Mask(iface.subnetMask)) {
          errors.push(
            `${prefix} (${id}) interface "${ifaceName || ifaceId}": invalid subnet mask "${iface.subnetMask}".`,
          );
        }
      }

      if (iface.vlanId !== undefined) {
        if (
          !Number.isInteger(iface.vlanId) ||
          (iface.vlanId as number) < 1 ||
          (iface.vlanId as number) > 4094
        ) {
          errors.push(
            `${prefix} (${id}) interface "${ifaceName || ifaceId}": invalid vlanId "${String(iface.vlanId)}".`,
          );
        }
      }

      let supportedCableTypes: CableType[] = [];
      if (Array.isArray(iface.supportedCableTypes)) {
        for (const cable of iface.supportedCableTypes) {
          if (typeof cable !== 'string' || !VALID_CABLE_TYPES.has(cable)) {
            errors.push(
              `${prefix} (${id}) interface "${ifaceName || ifaceId}": unsupported cable type "${String(cable)}".`,
            );
          } else {
            supportedCableTypes.push(cable as CableType);
          }
        }
      } else if (VALID_MEDIA.has(medium)) {
        supportedCableTypes = getSupportedCableTypesForInterface(
          medium,
          ifaceName || ifaceId,
          iface.mode as DeviceInterface['mode'],
        );
      }

      if (errors.length === 0) {
        const castIface = rawIface as DeviceInterface;
        validatedIfaces.push({
          ...castIface,
          id: ifaceId,
          name: ifaceName,
          label: typeof castIface.label === 'string' && castIface.label.trim() ? castIface.label : ifaceName,
          medium,
          supportedMedia:
            Array.isArray(castIface.supportedMedia) && castIface.supportedMedia.length > 0
              ? castIface.supportedMedia
              : getSupportedMediaForInterface(medium, ifaceName),
          supportedCableTypes,
          adminState: adminState ?? 'up',
          operationalState: 'down',
          connectionState: 'disconnected',
          status: adminState === 'down' ? 'admin-down' : 'down',
          connectedConnectionId: null,
          connectedDeviceId: null,
          connectedInterfaceId: null,
        });
      }
    }

    if (model && pos && isFiniteNumber(pos.x) && isFiniteNumber(pos.y)) {
      const castDev = item as Device;
      validatedDevices.push({
        ...castDev,
        id,
        name,
        hostname: hostname || name,
        modelId: model.id,
        category: model.category,
        position: { x: Math.round(pos.x), y: Math.round(pos.y) },
        powerState,
        interfaces: validatedIfaces,
      });
    }
  }

  // Stop early if device validation already failed so connection errors remain meaningful
  if (errors.length > 0) {
    return {
      ok: false,
      error: `Project validation failed (${errors.length} ${errors.length === 1 ? 'issue' : 'issues'}).`,
      details: errors.slice(0, 12),
    };
  }

  const deviceMap = new Map(validatedDevices.map((d) => [d.id, d]));
  const seenConnIds = new Set<string>();
  const usedInterfaceBindings = new Set<string>();
  const validatedConnections: Connection[] = [];

  for (let cIdx = 0; cIdx < rawConnections.length; cIdx += 1) {
    const rawConn = rawConnections[cIdx];
    const prefix = `Connection #${cIdx + 1}`;
    if (!rawConn || typeof rawConn !== 'object' || Array.isArray(rawConn)) {
      errors.push(`${prefix}: must be an object.`);
      continue;
    }

    const c = rawConn as Record<string, unknown>;
    const connId = typeof c.id === 'string' ? c.id.trim() : '';
    if (!connId) {
      errors.push(`${prefix}: missing non-empty "id".`);
      continue;
    }
    if (seenConnIds.has(connId)) {
      errors.push(`${prefix} (${connId}): duplicate connection ID.`);
      continue;
    }
    seenConnIds.add(connId);

    if (typeof c.cableType !== 'string' || !VALID_CABLE_TYPES.has(c.cableType)) {
      errors.push(`${prefix} (${connId}): unsupported cableType "${String(c.cableType)}".`);
      continue;
    }
    const cableType = c.cableType as CableType;

    const status = (c.status ?? 'active') as ConnectionStatus;
    if (!VALID_CONNECTION_STATUSES.has(status)) {
      errors.push(`${prefix} (${connId}): invalid connection status "${String(c.status)}".`);
      continue;
    }

    const src = c.source as Record<string, unknown> | undefined;
    const dst = c.target as Record<string, unknown> | undefined;
    if (
      !src ||
      typeof src !== 'object' ||
      typeof src.deviceId !== 'string' ||
      typeof src.interfaceId !== 'string' ||
      !dst ||
      typeof dst !== 'object' ||
      typeof dst.deviceId !== 'string' ||
      typeof dst.interfaceId !== 'string'
    ) {
      errors.push(`${prefix} (${connId}): source and target must define deviceId and interfaceId.`);
      continue;
    }

    const srcDev = deviceMap.get(src.deviceId);
    const dstDev = deviceMap.get(dst.deviceId);
    if (!srcDev) {
      errors.push(`${prefix} (${connId}): source device "${src.deviceId}" does not exist.`);
      continue;
    }
    if (!dstDev) {
      errors.push(`${prefix} (${connId}): target device "${dst.deviceId}" does not exist.`);
      continue;
    }

    const srcIface = srcDev.interfaces.find((i) => i.id === src.interfaceId);
    const dstIface = dstDev.interfaces.find((i) => i.id === dst.interfaceId);
    if (!srcIface) {
      errors.push(
        `${prefix} (${connId}): source interface "${src.interfaceId}" does not exist on device "${srcDev.name}".`,
      );
      continue;
    }
    if (!dstIface) {
      errors.push(
        `${prefix} (${connId}): target interface "${dst.interfaceId}" does not exist on device "${dstDev.name}".`,
      );
      continue;
    }

    const srcBinding = `${srcDev.id}:${srcIface.id}`;
    const dstBinding = `${dstDev.id}:${dstIface.id}`;
    if (usedInterfaceBindings.has(srcBinding)) {
      errors.push(
        `${prefix} (${connId}): interface "${srcIface.name}" on "${srcDev.name}" is already referenced by another connection.`,
      );
      continue;
    }
    if (usedInterfaceBindings.has(dstBinding)) {
      errors.push(
        `${prefix} (${connId}): interface "${dstIface.name}" on "${dstDev.name}" is already referenced by another connection.`,
      );
      continue;
    }

    const linkValidation = validateConnectionAttempt({
      sourceDevice: srcDev,
      sourceInterface: srcIface,
      targetDevice: dstDev,
      targetInterface: dstIface,
      cableType,
      existingConnections: validatedConnections,
    });

    if (!linkValidation.valid) {
      errors.push(`${prefix} (${connId}): ${linkValidation.reason ?? 'Invalid connection.'}`);
      continue;
    }

    usedInterfaceBindings.add(srcBinding);
    usedInterfaceBindings.add(dstBinding);

    const castConn = rawConn as Connection;
    validatedConnections.push({
      ...castConn,
      id: connId,
      source: { deviceId: srcDev.id, interfaceId: srcIface.id },
      target: { deviceId: dstDev.id, interfaceId: dstIface.id },
      cableType,
      status,
    });
  }

  // Validate annotations if present
  let validatedAnnotations: ProjectAnnotation[] | undefined;
  if (candidate.annotations !== undefined) {
    if (!Array.isArray(candidate.annotations)) {
      errors.push('Project "annotations" must be an array.');
    } else {
      validatedAnnotations = [];
      for (let idx = 0; idx < candidate.annotations.length; idx += 1) {
        const rawAnn = candidate.annotations[idx];
        if (!rawAnn || typeof rawAnn !== 'object' || Array.isArray(rawAnn)) {
          errors.push(`Annotation #${idx + 1}: must be an object.`);
          continue;
        }
        const a = rawAnn as Record<string, unknown>;
        if (typeof a.id !== 'string' || !a.id.trim()) {
          errors.push(`Annotation #${idx + 1}: missing non-empty id.`);
          continue;
        }
        if (typeof a.text !== 'string') {
          errors.push(`Annotation #${idx + 1}: text must be a string.`);
          continue;
        }
        if (!isFiniteNumber(a.x) || !isFiniteNumber(a.y)) {
          errors.push(`Annotation #${idx + 1}: x and y must be finite numbers.`);
          continue;
        }
        validatedAnnotations.push({
          id: a.id.trim(),
          text: a.text,
          x: Math.round(a.x),
          y: Math.round(a.y),
          width: isFiniteNumber(a.width) ? Math.round(a.width) : undefined,
          tone:
            a.tone === 'sky' || a.tone === 'amber' || a.tone === 'emerald' || a.tone === 'slate'
              ? a.tone
              : undefined,
        });
      }
    }
  }

  // Validate viewport if present
  let validatedViewport: NetworkProject['viewport'];
  if (candidate.viewport !== undefined) {
    const vp = candidate.viewport as Record<string, unknown>;
    if (
      !vp ||
      typeof vp !== 'object' ||
      !isFiniteNumber(vp.zoom) ||
      vp.zoom <= 0 ||
      !isFiniteNumber(vp.panX) ||
      !isFiniteNumber(vp.panY)
    ) {
      errors.push('Project "viewport" must define positive numeric zoom and finite panX/panY.');
    } else {
      validatedViewport = {
        zoom: vp.zoom,
        panX: vp.panX,
        panY: vp.panY,
      };
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      error: `Project validation failed (${errors.length} ${errors.length === 1 ? 'issue' : 'issues'}).`,
      details: errors.slice(0, 12),
    };
  }

  const now = new Date().toISOString();
  const existingSet = new Set(existingProjectIds);
  let finalProjectId = rawId || createId('proj');
  if (existingSet.has(finalProjectId)) {
    finalProjectId = createId('proj');
    warnings.push(
      'An existing project used the same ID. Imported topology was assigned a new project ID so existing work was preserved.',
    );
  }

  const reconciled = reconcileProjectTopology(validatedDevices, validatedConnections);

  const finalProject: NetworkProject = {
    metadata: {
      id: finalProjectId,
      name: projectName,
      description:
        typeof rawMeta?.description === 'string' ? rawMeta.description.trim() : '',
      author: typeof rawMeta?.author === 'string' ? rawMeta.author : undefined,
      tags: Array.isArray(rawMeta?.tags)
        ? rawMeta.tags.filter((t): t is string => typeof t === 'string')
        : [],
      difficulty: VALID_DIFFICULTIES.has(rawMeta?.difficulty as ProjectDifficulty)
        ? (rawMeta?.difficulty as ProjectDifficulty)
        : undefined,
      createdAt:
        typeof rawMeta?.createdAt === 'string' && !Number.isNaN(Date.parse(rawMeta.createdAt))
          ? rawMeta.createdAt
          : now,
      updatedAt: now,
      version:
        typeof rawMeta?.version === 'string' && rawMeta.version.trim()
          ? rawMeta.version
          : '1.0.0',
      schemaVersion:
        typeof rawMeta?.schemaVersion === 'number' && rawMeta.schemaVersion > 0
          ? rawMeta.schemaVersion
          : 1,
      templateId:
        typeof rawMeta?.templateId === 'string' ? rawMeta.templateId : undefined,
    },
    devices: reconciled.devices,
    connections: reconciled.connections,
    viewport: validatedViewport ?? { zoom: 1, panX: 0, panY: 0 },
    notes: typeof candidate.notes === 'string' ? candidate.notes : undefined,
    annotations: validatedAnnotations,
  };

  return {
    ok: true,
    project: finalProject,
    warnings,
  };
}
