import { create } from 'zustand';
import {
  appendLogEntry,
  buildDeviceStartupSnapshot,
  getDeviceModelById,
  normalizeDeviceRoutes,
  normalizeDeviceServices,
  normalizeDeviceVlans,
} from '../features/devices';
import {
  cloneConnectionsSnapshot,
  cloneDevicesForPaste,
  cloneDevicesSnapshot,
  computeConnectionStatus,
  findAutoConnectionMatch,
  getCableDescriptor,
  validateConnectionAttempt,
  type CanvasPoint,
  type TopologySnapshot,
} from '../features/workspace';
import {
  instantiateNetworkTemplate,
  validateAndImportProjectJson,
  type ProjectImportResult,
} from '../features/projects';
import {
  deleteProjectFromDb,
  getAppMetaFromDb,
  loadAllProjectsFromDb,
  loadProjectVersionsFromDb,
  saveProjectToDb,
  saveProjectVersionToDb,
  setAppMetaInDb,
} from '../services';
import type {
  AclRuleEntry,
  CableType,
  Connection,
  ConnectionBendPoint,
  ConnectionStatus,
  Device,
  DeviceInterface,
  DeviceLogEntry,
  DeviceLogSource,
  DeviceNatConfig,
  DevicePosition,
  DevicePowerState,
  DeviceServicesConfig,
  InterfaceAdminState,
  NetworkProject,
  ProjectAnnotation,
  ProjectDifficulty,
  ProjectMetadata,
  ProjectSaveStatus,
  ProjectVersionReason,
  ProjectVersionSnapshot,
  SimulationDevicePatch,
  StaticRouteEntry,
  VlanEntry,
  WorkspaceViewport,
} from '../types';
import { createId } from '../utilities';
import { DEFAULT_VIEWPORT, useWorkspaceStore } from './workspaceStore';

export interface ProjectActivityEntry {
  id: string;
  action:
    | 'created'
    | 'opened'
    | 'saved'
    | 'renamed'
    | 'duplicated'
    | 'deleted'
    | 'imported'
    | 'restored';
  projectName: string;
  timestamp: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  difficulty?: ProjectDifficulty;
  tags?: string[];
}

const MAX_HISTORY_ENTRIES = 50;
const AUTOSAVE_SNAPSHOT_MIN_INTERVAL_MS = 45_000;

export type CreateConnectionOutcome =
  | { ok: true; connection: Connection }
  | { ok: false; reason: string };

export type AutoConnectOutcome =
  | {
      ok: true;
      connection: Connection;
      sourceDeviceName: string;
      sourceInterfaceName: string;
      targetDeviceName: string;
      targetInterfaceName: string;
      cableLabel: string;
    }
  | { ok: false; reason: string };

export interface ProjectsState {
  projects: NetworkProject[];
  projectIndex: ProjectMetadata[];
  activeProject: NetworkProject | null;
  favoriteDeviceModelIds: string[];
  recentActivity: ProjectActivityEntry[];
  isDirty: boolean;
  storageHydrated: boolean;
  isHydrating: boolean;
  saveStatus: ProjectSaveStatus;
  lastSavedAt: string | null;
  persistenceError: string | null;
  projectVersionsById: Record<string, ProjectVersionSnapshot[]>;
  undoStack: TopologySnapshot[];
  redoStack: TopologySnapshot[];
  clipboardDevices: Device[];
  pasteSerial: number;
  hydrateFromStorage: () => Promise<void>;
  saveActiveProjectNow: (
    reason?: ProjectVersionReason,
    label?: string,
  ) => Promise<boolean>;
  importProjectFromJson: (rawInput: string | unknown) => Promise<ProjectImportResult>;
  createProjectFromTemplate: (
    templateId: string,
    customName?: string,
  ) => NetworkProject | null;
  loadVersionsForProject: (projectId: string) => Promise<ProjectVersionSnapshot[]>;
  restoreProjectVersion: (projectId: string, versionId: string) => Promise<boolean>;
  clearPersistenceError: () => void;
  updateActiveProjectNotes: (notes: string) => void;
  updateActiveProjectViewport: (viewport: WorkspaceViewport) => void;
  addAnnotationToActiveProject: (
    annotation: Omit<ProjectAnnotation, 'id'> & { id?: string },
  ) => ProjectAnnotation | null;
  updateAnnotationInActiveProject: (
    annotationId: string,
    patch: Partial<Omit<ProjectAnnotation, 'id'>>,
  ) => void;
  deleteAnnotationFromActiveProject: (annotationId: string) => void;
  createProject: (input: CreateProjectInput) => NetworkProject;
  openProject: (projectId: string) => NetworkProject | null;
  renameProject: (projectId: string, name: string, description?: string) => void;
  duplicateProject: (projectId: string) => NetworkProject | null;
  deleteProject: (projectId: string) => void;
  toggleFavoriteDevice: (modelId: string) => void;
  setProjectIndex: (projects: ProjectMetadata[]) => void;
  setActiveProject: (project: NetworkProject | null) => void;
  markDirty: (dirty: boolean) => void;
  upsertProjectMetadata: (metadata: ProjectMetadata) => void;
  removeProjectFromIndex: (projectId: string) => void;
  ensureActiveProject: () => NetworkProject;
  addDeviceToActiveProject: (device: Device) => void;
  setDevicesPositionsLive: (updates: Array<{ id: string; position: DevicePosition }>) => void;
  commitDeviceSnapshot: (previousDevices: Device[]) => void;
  commitTopologySnapshot: (previousSnapshot: TopologySnapshot) => void;
  toggleDevicesLock: (deviceIds: string[], forcedLocked?: boolean) => void;
  deleteDevicesFromActiveProject: (deviceIds: string[]) => string[];
  duplicateDevicesInActiveProject: (deviceIds: string[], offset?: CanvasPoint) => Device[];
  copyDevicesToClipboard: (deviceIds: string[]) => number;
  pasteClipboardDevices: (targetCenter?: CanvasPoint) => Device[];
  createConnection: (params: {
    sourceDeviceId: string;
    sourceInterfaceId: string;
    targetDeviceId: string;
    targetInterfaceId: string;
    cableType: CableType;
  }) => CreateConnectionOutcome;
  autoConnectDevices: (
    sourceDeviceId: string,
    targetDeviceId: string,
    preferredCableType?: CableType,
  ) => AutoConnectOutcome;
  deleteConnections: (connectionIds: string[]) => string[];
  reconnectConnectionEndpoint: (params: {
    connectionId: string;
    end: 'source' | 'target';
    newDeviceId: string;
    newInterfaceId: string;
  }) => CreateConnectionOutcome;
  setConnectionStatus: (connectionId: string, status: ConnectionStatus) => void;
  setConnectionBendPointsLive: (
    connectionId: string,
    bendPoints: ConnectionBendPoint[],
  ) => void;
  resetConnectionRouting: (connectionId: string) => void;
  updateConnectionLabel: (connectionId: string, label: string) => void;
  toggleInterfaceAdminState: (deviceId: string, interfaceId: string) => void;
  updateDeviceGeneralConfig: (
    deviceId: string,
    patch: Partial<{
      name: string;
      hostname: string;
      defaultGateway: string;
      dnsServer: string;
      domainName: string;
      ipRouting: boolean;
      powerState: DevicePowerState;
    }>,
    logSource?: DeviceLogSource,
  ) => void;
  updateDeviceInterfaceConfig: (
    deviceId: string,
    interfaceId: string,
    patch: Partial<
      Pick<
        DeviceInterface,
        | 'adminState'
        | 'ipAddress'
        | 'subnetMask'
        | 'ipv6Address'
        | 'dhcpEnabled'
        | 'description'
        | 'vlanId'
        | 'switchportMode'
        | 'trunkAllowedVlans'
        | 'duplex'
        | 'mtu'
        | 'speedMbps'
      >
    >,
    logSource?: DeviceLogSource,
  ) => void;
  upsertDeviceStaticRoute: (
    deviceId: string,
    route: Omit<StaticRouteEntry, 'id'> & { id?: string },
    logSource?: DeviceLogSource,
  ) => void;
  deleteDeviceStaticRoute: (
    deviceId: string,
    routeId: string,
    logSource?: DeviceLogSource,
  ) => void;
  upsertDeviceVlan: (
    deviceId: string,
    vlan: VlanEntry,
    logSource?: DeviceLogSource,
  ) => void;
  deleteDeviceVlan: (
    deviceId: string,
    vlanId: number,
    logSource?: DeviceLogSource,
  ) => void;
  updateDeviceServices: (
    deviceId: string,
    updater: (current: DeviceServicesConfig) => DeviceServicesConfig,
    summary?: string,
    logSource?: DeviceLogSource,
  ) => void;
  updateDeviceModuleSlot: (
    deviceId: string,
    slotId: string,
    moduleName: string,
  ) => void;
  saveDeviceStartupConfig: (
    deviceId: string,
    logSource?: DeviceLogSource,
  ) => boolean;
  appendDeviceLog: (
    deviceId: string,
    source: DeviceLogSource,
    severity: DeviceLogEntry['severity'],
    message: string,
  ) => void;
  updateDeviceNatConfig: (
    deviceId: string,
    natConfig: DeviceNatConfig,
    summary?: string,
  ) => void;
  updateDeviceConfigRecord: (
    deviceId: string,
    configPatch: Record<string, unknown>,
    summary?: string,
    logSource?: DeviceLogSource,
  ) => void;
  updateConnectionOpticalSpecs: (
    connectionId: string,
    patch: { lengthMeters?: number; attenuationDb?: number; label?: string },
  ) => void;
  upsertDeviceAclRule: (
    deviceId: string,
    rule: Omit<AclRuleEntry, 'id'> & { id?: string },
  ) => void;
  deleteDeviceAclRule: (deviceId: string, ruleId: string) => void;
  applySimulationDevicePatches: (
    patches: SimulationDevicePatch[],
    summary?: string,
  ) => void;
  applyDeviceSnapshotUpdate: (deviceId: string, nextDevice: Device) => void;
  undoTopologyAction: () => boolean;
  redoTopologyAction: () => boolean;
  resetProjectsState: () => void;
}

function buildIndex(projects: NetworkProject[]): ProjectMetadata[] {
  return [...projects]
    .sort((a, b) => b.metadata.updatedAt.localeCompare(a.metadata.updatedAt))
    .map((project) => project.metadata);
}

function createActivity(
  action: ProjectActivityEntry['action'],
  projectName: string,
): ProjectActivityEntry {
  return {
    id: createId('act'),
    action,
    projectName,
    timestamp: new Date().toISOString(),
  };
}

function createSnapshot(project: NetworkProject): TopologySnapshot {
  return {
    devices: cloneDevicesSnapshot(project.devices),
    connections: cloneConnectionsSnapshot(project.connections),
  };
}

export function reconcileTopologyStates(
  devices: Device[],
  connections: Connection[],
): TopologySnapshot {
  const deviceMap = new Map(devices.map((d) => [d.id, d]));

  const validConnections: Connection[] = [];
  const interfaceBinding = new Map<
    string,
    {
      connection: Connection;
      peerDevice: Device;
      peerInterface: Device['interfaces'][number];
      computedStatus: ConnectionStatus;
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
    const nextConn: Connection = {
      ...conn,
      status: computedStatus,
    };
    validConnections.push(nextConn);

    interfaceBinding.set(`${srcDev.id}:${srcIface.id}`, {
      connection: nextConn,
      peerDevice: dstDev,
      peerInterface: dstIface,
      computedStatus,
    });
    interfaceBinding.set(`${dstDev.id}:${dstIface.id}`, {
      connection: nextConn,
      peerDevice: srcDev,
      peerInterface: srcIface,
      computedStatus,
    });
  }

  const nextDevices: Device[] = devices.map((device) => ({
    ...device,
    interfaces: device.interfaces.map((iface) => {
      const binding = interfaceBinding.get(`${device.id}:${iface.id}`);
      if (!binding) {
        return {
          ...iface,
          operationalState: 'down',
          connectionState: 'disconnected',
          status: iface.adminState === 'down' ? 'admin-down' : 'down',
          connectedConnectionId: null,
          connectedDeviceId: null,
          connectedInterfaceId: null,
        };
      }

      const linkState = binding.computedStatus;
      const operationalState =
        linkState === 'active'
          ? 'up'
          : linkState === 'negotiating'
            ? 'negotiating'
            : linkState === 'fault'
              ? 'fault'
              : 'down';
      const connectionState =
        linkState === 'active'
          ? 'connected'
          : linkState === 'negotiating'
            ? 'negotiating'
            : linkState === 'fault'
              ? 'fault'
              : 'disconnected';
      const legacyStatus =
        iface.adminState === 'down'
          ? 'admin-down'
          : linkState === 'fault'
            ? 'err-disabled'
            : linkState === 'active'
              ? 'up'
              : 'down';

      return {
        ...iface,
        operationalState,
        connectionState,
        status: legacyStatus,
        connectedConnectionId: binding.connection.id,
        connectedDeviceId: binding.peerDevice.id,
        connectedInterfaceId: binding.peerInterface.id,
      };
    }),
  }));

  return {
    devices: nextDevices,
    connections: validConnections,
  };
}

function restoreRecoverableConnections(
  devices: Device[],
  connections: Connection[],
): Connection[] {
  const deviceMap = new Map(devices.map((d) => [d.id, d]));
  return connections.map((conn) => {
    if (conn.status !== 'disconnected') return conn;
    const srcDev = deviceMap.get(conn.source.deviceId);
    const dstDev = deviceMap.get(conn.target.deviceId);
    const srcIface = srcDev?.interfaces.find((i) => i.id === conn.source.interfaceId);
    const dstIface = dstDev?.interfaces.find((i) => i.id === conn.target.interfaceId);
    if (
      srcDev?.powerState === 'on' &&
      dstDev?.powerState === 'on' &&
      srcIface?.adminState === 'up' &&
      dstIface?.adminState === 'up'
    ) {
      return { ...conn, status: 'active' as const };
    }
    return conn;
  });
}

function syncProjectUpdate(
  state: ProjectsState,
  updatedProject: NetworkProject,
  extra?: Partial<ProjectsState>,
): Partial<ProjectsState> {
  const exists = state.projects.some((p) => p.metadata.id === updatedProject.metadata.id);
  const nextProjects = exists
    ? state.projects.map((p) =>
        p.metadata.id === updatedProject.metadata.id ? updatedProject : p,
      )
    : [updatedProject, ...state.projects];

  const nextDirty = extra?.isDirty ?? state.isDirty;
  const nextSaveStatus =
    extra?.saveStatus ?? (nextDirty ? 'unsaved' : state.saveStatus);

  return {
    projects: nextProjects,
    projectIndex: buildIndex(nextProjects),
    activeProject: updatedProject,
    saveStatus: nextSaveStatus,
    ...extra,
  };
}

function shouldSaveAutosaveVersionSnapshot(
  existingVersions: ProjectVersionSnapshot[],
  project: NetworkProject,
): boolean {
  if (existingVersions.length === 0) return true;
  const latest = existingVersions[0];
  if (
    latest.deviceCount !== project.devices.length ||
    latest.connectionCount !== project.connections.length
  ) {
    return true;
  }
  const latestMs = Date.parse(latest.savedAt);
  if (Number.isNaN(latestMs)) return true;
  return Date.now() - latestMs >= AUTOSAVE_SNAPSHOT_MIN_INTERVAL_MS;
}

function syncCanvasViewportToProject(viewport?: WorkspaceViewport): void {
  try {
    useWorkspaceStore.getState().setViewport(viewport ?? DEFAULT_VIEWPORT);
  } catch {
    // Ignore when running outside UI context
  }
}

export const useProjectsStore = create<ProjectsState>()((set, get) => ({
  projects: [],
  projectIndex: [],
  activeProject: null,
  favoriteDeviceModelIds: [],
  recentActivity: [],
  isDirty: false,
  storageHydrated: false,
  isHydrating: false,
  saveStatus: 'idle',
  lastSavedAt: null,
  persistenceError: null,
  projectVersionsById: {},
  undoStack: [],
  redoStack: [],
  clipboardDevices: [],
  pasteSerial: 0,

  hydrateFromStorage: async () => {
    if (get().storageHydrated || get().isHydrating) return;
    set({ isHydrating: true });

    const [projectsRes, lastActiveRes, favRes, activityRes] = await Promise.all([
      loadAllProjectsFromDb(),
      getAppMetaFromDb('lastActiveProjectId'),
      getAppMetaFromDb('favoriteDeviceModelIds'),
      getAppMetaFromDb('recentActivity'),
    ]);

    const currentState = get();
    const loadedProjects = (projectsRes.data ?? []).map((proj) => {
      const reconciled = reconcileTopologyStates(proj.devices, proj.connections);
      return {
        ...proj,
        devices: reconciled.devices,
        connections: reconciled.connections,
      };
    });

    // Preserve any in-session edits created before async hydration resolved
    const inMemoryById = new Map(
      currentState.projects.map((p) => [p.metadata.id, p]),
    );
    const mergedProjects: NetworkProject[] = [...currentState.projects];
    for (const stored of loadedProjects) {
      if (!inMemoryById.has(stored.metadata.id)) {
        mergedProjects.push(stored);
      }
    }
    mergedProjects.sort((a, b) =>
      b.metadata.updatedAt.localeCompare(a.metadata.updatedAt),
    );

    const lastActiveId = lastActiveRes.data;
    const restoredActive =
      currentState.activeProject ??
      (lastActiveId
        ? mergedProjects.find((p) => p.metadata.id === lastActiveId) ?? null
        : mergedProjects[0] ?? null);

    if (restoredActive && !currentState.activeProject) {
      syncCanvasViewportToProject(restoredActive.viewport);
    }

    const warningOrError =
      projectsRes.error ??
      (projectsRes.warnings && projectsRes.warnings.length > 0
        ? projectsRes.warnings[0]
        : null);

    set({
      projects: mergedProjects,
      projectIndex: buildIndex(mergedProjects),
      activeProject: restoredActive,
      favoriteDeviceModelIds:
        currentState.favoriteDeviceModelIds.length > 0
          ? currentState.favoriteDeviceModelIds
          : favRes.data ?? [],
      recentActivity:
        currentState.recentActivity.length > 0
          ? currentState.recentActivity
          : activityRes.data ?? [],
      storageHydrated: true,
      isHydrating: false,
      saveStatus: currentState.isDirty
        ? 'unsaved'
        : restoredActive
          ? 'saved'
          : 'idle',
      lastSavedAt: restoredActive?.metadata.updatedAt ?? currentState.lastSavedAt,
      persistenceError: warningOrError,
    });
  },

  saveActiveProjectNow: async (reason = 'manual', label) => {
    const active = get().activeProject;
    if (!active) return false;

    const currentViewport = useWorkspaceStore.getState().viewport;
    const now = new Date().toISOString();
    const projectToSave: NetworkProject = {
      ...active,
      metadata: {
        ...active.metadata,
        updatedAt: now,
      },
      viewport: { ...currentViewport },
    };

    set((state) =>
      syncProjectUpdate(state, projectToSave, {
        saveStatus: 'saving',
        persistenceError: null,
      }),
    );

    const saveRes = await saveProjectToDb(projectToSave);
    if (!saveRes.ok) {
      set({
        saveStatus: 'error',
        persistenceError:
          saveRes.error ?? 'Failed to persist project changes to IndexedDB.',
      });
      return false;
    }

    await setAppMetaInDb('lastActiveProjectId', projectToSave.metadata.id);

    const projectId = projectToSave.metadata.id;
    let existingVersions = get().projectVersionsById[projectId];
    if (!existingVersions) {
      const loadedVersions = await loadProjectVersionsFromDb(projectId);
      existingVersions = loadedVersions.data ?? [];
    }

    const shouldSnapshot =
      reason !== 'autosave' ||
      shouldSaveAutosaveVersionSnapshot(existingVersions, projectToSave);

    let nextVersions = existingVersions;
    if (shouldSnapshot) {
      const snapRes = await saveProjectVersionToDb(projectToSave, reason, label);
      if (snapRes.ok && snapRes.data) {
        nextVersions = [snapRes.data, ...existingVersions].slice(0, 15);
      }
    }

    const latestActive = get().activeProject;
    const editedWhileSaving =
      latestActive &&
      latestActive.metadata.id === projectId &&
      latestActive.metadata.updatedAt !== now;

    set((state) => {
      const nextActivity =
        reason === 'manual'
          ? [createActivity('saved', projectToSave.metadata.name), ...state.recentActivity].slice(0, 15)
          : state.recentActivity;
      if (reason === 'manual') {
        void setAppMetaInDb('recentActivity', nextActivity);
      }
      return {
        isDirty: editedWhileSaving ? true : false,
        saveStatus: editedWhileSaving ? 'unsaved' : 'saved',
        lastSavedAt: now,
        persistenceError: null,
        recentActivity: nextActivity,
        projectVersionsById: {
          ...state.projectVersionsById,
          [projectId]: nextVersions,
        },
      };
    });

    return true;
  },

  importProjectFromJson: async (rawInput) => {
    const existingIds = get().projects.map((p) => p.metadata.id);
    const result = validateAndImportProjectJson(rawInput, existingIds);
    if (!result.ok) {
      return result;
    }

    const imported = result.project;
    const saveRes = await saveProjectToDb(imported);
    if (!saveRes.ok) {
      return {
        ok: false,
        error: saveRes.error ?? 'Failed to save imported project to IndexedDB.',
        details: [saveRes.error ?? 'IndexedDB write failed.'],
      };
    }

    await setAppMetaInDb('lastActiveProjectId', imported.metadata.id);
    const snapRes = await saveProjectVersionToDb(imported, 'import', 'Imported JSON');

    syncCanvasViewportToProject(imported.viewport);

    set((state) => {
      const nextProjects = [imported, ...state.projects];
      const nextActivity = [
        createActivity('imported', imported.metadata.name),
        ...state.recentActivity,
      ].slice(0, 15);
      void setAppMetaInDb('recentActivity', nextActivity);

      return {
        projects: nextProjects,
        projectIndex: buildIndex(nextProjects),
        activeProject: imported,
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: imported.metadata.updatedAt,
        persistenceError: null,
        undoStack: [],
        redoStack: [],
        pasteSerial: 0,
        recentActivity: nextActivity,
        projectVersionsById:
          snapRes.ok && snapRes.data
            ? {
                ...state.projectVersionsById,
                [imported.metadata.id]: [snapRes.data],
              }
            : state.projectVersionsById,
      };
    });

    return result;
  },

  createProjectFromTemplate: (templateId, customName) => {
    const project = instantiateNetworkTemplate(templateId, customName);
    if (!project) return null;

    syncCanvasViewportToProject(project.viewport);

    set((state) => {
      const nextProjects = [project, ...state.projects];
      const nextActivity = [
        createActivity('created', project.metadata.name),
        ...state.recentActivity,
      ].slice(0, 15);
      void setAppMetaInDb('recentActivity', nextActivity);

      return {
        projects: nextProjects,
        projectIndex: buildIndex(nextProjects),
        activeProject: project,
        isDirty: false,
        saveStatus: 'saving',
        lastSavedAt: project.metadata.updatedAt,
        persistenceError: null,
        undoStack: [],
        redoStack: [],
        pasteSerial: 0,
        recentActivity: nextActivity,
      };
    });

    void (async () => {
      const saveRes = await saveProjectToDb(project);
      if (!saveRes.ok) {
        set({
          saveStatus: 'error',
          persistenceError: saveRes.error ?? 'Failed to save template project to IndexedDB.',
        });
        return;
      }
      await setAppMetaInDb('lastActiveProjectId', project.metadata.id);
      const snapRes = await saveProjectVersionToDb(
        project,
        'template',
        `Created from template`,
      );
      set((state) => ({
        saveStatus: state.isDirty ? 'unsaved' : 'saved',
        lastSavedAt: project.metadata.updatedAt,
        projectVersionsById:
          snapRes.ok && snapRes.data
            ? {
                ...state.projectVersionsById,
                [project.metadata.id]: [snapRes.data],
              }
            : state.projectVersionsById,
      }));
    })();

    return project;
  },

  loadVersionsForProject: async (projectId) => {
    const res = await loadProjectVersionsFromDb(projectId);
    const list = res.data ?? [];
    set((state) => ({
      projectVersionsById: {
        ...state.projectVersionsById,
        [projectId]: list,
      },
      persistenceError: res.ok ? state.persistenceError : res.error ?? state.persistenceError,
    }));
    return list;
  },

  restoreProjectVersion: async (projectId, versionId) => {
    let versions = get().projectVersionsById[projectId];
    if (!versions) {
      versions = await get().loadVersionsForProject(projectId);
    }
    const targetSnapshot = versions.find((v) => v.id === versionId);
    if (!targetSnapshot) return false;

    const existingProject = get().projects.find((p) => p.metadata.id === projectId);
    if (existingProject) {
      await saveProjectVersionToDb(
        existingProject,
        'pre-restore',
        `Before restoring ${new Date(targetSnapshot.savedAt).toLocaleTimeString()}`,
      );
    }

    const now = new Date().toISOString();
    const reconciled = reconcileTopologyStates(
      cloneDevicesSnapshot(targetSnapshot.project.devices),
      cloneConnectionsSnapshot(targetSnapshot.project.connections),
    );
    const restored: NetworkProject = {
      ...targetSnapshot.project,
      metadata: {
        ...targetSnapshot.project.metadata,
        id: projectId,
        updatedAt: now,
      },
      devices: reconciled.devices,
      connections: reconciled.connections,
      annotations: targetSnapshot.project.annotations
        ? targetSnapshot.project.annotations.map((a) => ({ ...a }))
        : undefined,
      viewport: targetSnapshot.project.viewport
        ? { ...targetSnapshot.project.viewport }
        : { ...DEFAULT_VIEWPORT },
    };

    const saveRes = await saveProjectToDb(restored);
    if (!saveRes.ok) {
      set({
        saveStatus: 'error',
        persistenceError: saveRes.error ?? 'Failed to save restored version.',
      });
      return false;
    }

    await setAppMetaInDb('lastActiveProjectId', restored.metadata.id);
    const refreshedVersions = await loadProjectVersionsFromDb(projectId);
    syncCanvasViewportToProject(restored.viewport);

    set((state) => {
      const nextActivity = [
        createActivity('restored', restored.metadata.name),
        ...state.recentActivity,
      ].slice(0, 15);
      void setAppMetaInDb('recentActivity', nextActivity);

      const exists = state.projects.some((p) => p.metadata.id === projectId);
      const nextProjects = exists
        ? state.projects.map((p) => (p.metadata.id === projectId ? restored : p))
        : [restored, ...state.projects];

      return {
        projects: nextProjects,
        projectIndex: buildIndex(nextProjects),
        activeProject: restored,
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: now,
        persistenceError: null,
        undoStack: [],
        redoStack: [],
        recentActivity: nextActivity,
        projectVersionsById: {
          ...state.projectVersionsById,
          [projectId]: refreshedVersions.data ?? versions,
        },
      };
    });

    return true;
  },

  clearPersistenceError: () => set({ persistenceError: null }),

  updateActiveProjectNotes: (notes) => {
    set((state) => {
      if (!state.activeProject) return state;
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        notes,
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  updateActiveProjectViewport: (viewport) => {
    set((state) => {
      if (!state.activeProject) return state;
      const prev = state.activeProject.viewport;
      if (
        prev &&
        prev.zoom === viewport.zoom &&
        prev.panX === viewport.panX &&
        prev.panY === viewport.panY
      ) {
        return state;
      }
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        viewport: { ...viewport },
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  addAnnotationToActiveProject: (annotation) => {
    const active = get().activeProject;
    if (!active) return null;
    const created: ProjectAnnotation = {
      id: annotation.id ?? createId('note'),
      text: annotation.text.trim() || 'Topology Note',
      x: Math.round(annotation.x),
      y: Math.round(annotation.y),
      width: annotation.width,
      tone: annotation.tone ?? 'slate',
    };
    const updatedProject: NetworkProject = {
      ...active,
      metadata: { ...active.metadata, updatedAt: new Date().toISOString() },
      annotations: [...(active.annotations ?? []), created],
    };
    set((state) => syncProjectUpdate(state, updatedProject, { isDirty: true }));
    return created;
  },

  updateAnnotationInActiveProject: (annotationId, patch) => {
    set((state) => {
      if (!state.activeProject || !state.activeProject.annotations) return state;
      const nextAnnotations = state.activeProject.annotations.map((ann) =>
        ann.id === annotationId
          ? {
              ...ann,
              ...patch,
              x: patch.x !== undefined ? Math.round(patch.x) : ann.x,
              y: patch.y !== undefined ? Math.round(patch.y) : ann.y,
            }
          : ann,
      );
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        annotations: nextAnnotations,
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  deleteAnnotationFromActiveProject: (annotationId) => {
    set((state) => {
      if (!state.activeProject || !state.activeProject.annotations) return state;
      const nextAnnotations = state.activeProject.annotations.filter(
        (ann) => ann.id !== annotationId,
      );
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        annotations: nextAnnotations,
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  createProject: (input) => {
    const now = new Date().toISOString();
    const trimmedName = input.name.trim();
    const project: NetworkProject = {
      metadata: {
        id: createId('proj'),
        name: trimmedName,
        description: input.description?.trim() ?? '',
        tags: input.tags ?? [],
        difficulty: input.difficulty,
        createdAt: now,
        updatedAt: now,
        version: '1.0.0',
        schemaVersion: 1,
      },
      devices: [],
      connections: [],
      viewport: { zoom: 1, panX: 0, panY: 0 },
      annotations: [],
    };

    syncCanvasViewportToProject(project.viewport);

    set((state) => {
      const nextProjects = [project, ...state.projects];
      const nextActivity = [
        createActivity('created', project.metadata.name),
        ...state.recentActivity,
      ].slice(0, 15);
      void setAppMetaInDb('recentActivity', nextActivity);
      return {
        projects: nextProjects,
        projectIndex: buildIndex(nextProjects),
        activeProject: project,
        isDirty: false,
        saveStatus: 'saving',
        lastSavedAt: now,
        persistenceError: null,
        undoStack: [],
        redoStack: [],
        pasteSerial: 0,
        recentActivity: nextActivity,
      };
    });

    void (async () => {
      const saveRes = await saveProjectToDb(project);
      if (!saveRes.ok) {
        set({
          saveStatus: 'error',
          persistenceError: saveRes.error ?? 'Failed to persist new project to IndexedDB.',
        });
        return;
      }
      await setAppMetaInDb('lastActiveProjectId', project.metadata.id);
      const snapRes = await saveProjectVersionToDb(project, 'manual', 'Project created');
      set((state) => ({
        saveStatus: state.isDirty ? 'unsaved' : 'saved',
        lastSavedAt: project.metadata.updatedAt,
        projectVersionsById:
          snapRes.ok && snapRes.data
            ? {
                ...state.projectVersionsById,
                [project.metadata.id]: [snapRes.data],
              }
            : state.projectVersionsById,
      }));
    })();

    return project;
  },

  openProject: (projectId) => {
    const found = get().projects.find((p) => p.metadata.id === projectId) ?? null;
    if (!found) return null;

    const now = new Date().toISOString();
    const reconciled = reconcileTopologyStates(found.devices, found.connections);
    const updated: NetworkProject = {
      ...found,
      devices: reconciled.devices,
      connections: reconciled.connections,
      metadata: { ...found.metadata, updatedAt: now },
    };

    syncCanvasViewportToProject(updated.viewport);

    set((state) => {
      const nextProjects = state.projects.map((p) =>
        p.metadata.id === projectId ? updated : p,
      );
      const nextActivity = [
        createActivity('opened', updated.metadata.name),
        ...state.recentActivity,
      ].slice(0, 15);
      void setAppMetaInDb('recentActivity', nextActivity);
      return {
        projects: nextProjects,
        projectIndex: buildIndex(nextProjects),
        activeProject: updated,
        isDirty: false,
        saveStatus: 'saved',
        lastSavedAt: now,
        persistenceError: null,
        undoStack: [],
        redoStack: [],
        pasteSerial: 0,
        recentActivity: nextActivity,
      };
    });

    void (async () => {
      await saveProjectToDb(updated);
      await setAppMetaInDb('lastActiveProjectId', updated.metadata.id);
    })();

    return updated;
  },

  renameProject: (projectId, name, description) => {
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const now = new Date().toISOString();
    let renamedProject: NetworkProject | null = null;

    set((state) => {
      const target = state.projects.find((p) => p.metadata.id === projectId);
      if (!target) return state;

      const nextProjects = state.projects.map((project) => {
        if (project.metadata.id !== projectId) return project;
        renamedProject = {
          ...project,
          metadata: {
            ...project.metadata,
            name: trimmedName,
            description:
              description !== undefined ? description.trim() : project.metadata.description,
            updatedAt: now,
          },
        };
        return renamedProject;
      });

      const updatedActive =
        state.activeProject?.metadata.id === projectId
          ? nextProjects.find((p) => p.metadata.id === projectId) ?? null
          : state.activeProject;

      const nextActivity = [
        createActivity('renamed', trimmedName),
        ...state.recentActivity,
      ].slice(0, 15);
      void setAppMetaInDb('recentActivity', nextActivity);

      return {
        projects: nextProjects,
        projectIndex: buildIndex(nextProjects),
        activeProject: updatedActive,
        recentActivity: nextActivity,
      };
    });

    if (renamedProject) {
      const targetToSave = renamedProject;
      void saveProjectToDb(targetToSave).then((res) => {
        if (!res.ok) {
          set({
            saveStatus: 'error',
            persistenceError: res.error ?? 'Failed to save renamed project.',
          });
        }
      });
    }
  },

  duplicateProject: (projectId) => {
    const source = get().projects.find((p) => p.metadata.id === projectId);
    if (!source) return null;

    const now = new Date().toISOString();
    const copyName = `${source.metadata.name} (Copy)`;
    const cloned: NetworkProject = {
      ...source,
      metadata: {
        ...source.metadata,
        id: createId('proj'),
        name: copyName,
        createdAt: now,
        updatedAt: now,
      },
      devices: cloneDevicesSnapshot(source.devices),
      connections: cloneConnectionsSnapshot(source.connections),
      viewport: source.viewport ? { ...source.viewport } : { ...DEFAULT_VIEWPORT },
      annotations: source.annotations
        ? source.annotations.map((ann) => ({ ...ann }))
        : undefined,
    };

    set((state) => {
      const nextProjects = [cloned, ...state.projects];
      const nextActivity = [
        createActivity('duplicated', copyName),
        ...state.recentActivity,
      ].slice(0, 15);
      void setAppMetaInDb('recentActivity', nextActivity);
      return {
        projects: nextProjects,
        projectIndex: buildIndex(nextProjects),
        recentActivity: nextActivity,
      };
    });

    void (async () => {
      const saveRes = await saveProjectToDb(cloned);
      if (saveRes.ok) {
        await saveProjectVersionToDb(cloned, 'manual', 'Duplicated project');
      } else {
        set({
          saveStatus: 'error',
          persistenceError: saveRes.error ?? 'Failed to persist duplicated project.',
        });
      }
    })();

    return cloned;
  },

  deleteProject: (projectId) => {
    const deletingActive = get().activeProject?.metadata.id === projectId;

    set((state) => {
      const target = state.projects.find((p) => p.metadata.id === projectId);
      if (!target) return state;

      const nextProjects = state.projects.filter((p) => p.metadata.id !== projectId);
      const nextActivity = [
        createActivity('deleted', target.metadata.name),
        ...state.recentActivity,
      ].slice(0, 15);
      void setAppMetaInDb('recentActivity', nextActivity);

      const nextVersionsMap = { ...state.projectVersionsById };
      delete nextVersionsMap[projectId];

      return {
        projects: nextProjects,
        projectIndex: buildIndex(nextProjects),
        activeProject: deletingActive ? null : state.activeProject,
        isDirty: deletingActive ? false : state.isDirty,
        saveStatus: deletingActive ? 'idle' : state.saveStatus,
        undoStack: deletingActive ? [] : state.undoStack,
        redoStack: deletingActive ? [] : state.redoStack,
        projectVersionsById: nextVersionsMap,
        recentActivity: nextActivity,
      };
    });

    void (async () => {
      const delRes = await deleteProjectFromDb(projectId);
      if (!delRes.ok) {
        set({
          persistenceError: delRes.error ?? 'Failed to remove project from IndexedDB.',
        });
      }
      if (deletingActive) {
        await setAppMetaInDb('lastActiveProjectId', null);
      }
    })();
  },

  toggleFavoriteDevice: (modelId) =>
    set((state) => {
      const exists = state.favoriteDeviceModelIds.includes(modelId);
      const nextFavorites = exists
        ? state.favoriteDeviceModelIds.filter((id) => id !== modelId)
        : [...state.favoriteDeviceModelIds, modelId];
      void setAppMetaInDb('favoriteDeviceModelIds', nextFavorites);
      return {
        favoriteDeviceModelIds: nextFavorites,
      };
    }),

  setProjectIndex: (projectIndex) => set({ projectIndex }),
  setActiveProject: (activeProject) =>
    set({
      activeProject,
      isDirty: false,
      saveStatus: activeProject ? 'saved' : 'idle',
      undoStack: [],
      redoStack: [],
      pasteSerial: 0,
    }),
  markDirty: (isDirty) =>
    set((state) => ({
      isDirty,
      saveStatus: isDirty ? 'unsaved' : state.activeProject ? 'saved' : 'idle',
    })),
  upsertProjectMetadata: (metadata) =>
    set((state) => {
      const exists = state.projectIndex.some((item) => item.id === metadata.id);
      const projectIndex = exists
        ? state.projectIndex.map((item) => (item.id === metadata.id ? metadata : item))
        : [metadata, ...state.projectIndex];
      return { projectIndex };
    }),
  removeProjectFromIndex: (projectId) =>
    set((state) => ({
      projectIndex: state.projectIndex.filter((item) => item.id !== projectId),
      activeProject:
        state.activeProject?.metadata.id === projectId ? null : state.activeProject,
    })),

  ensureActiveProject: () => {
    const current = get().activeProject;
    if (current) return current;
    return get().createProject({
      name: 'Untitled Topology',
      description: 'Interactive workspace topology session',
    });
  },

  addDeviceToActiveProject: (device) => {
    const active = get().ensureActiveProject();
    const now = new Date().toISOString();
    const prevSnapshot = createSnapshot(active);

    const updatedProject: NetworkProject = {
      ...active,
      metadata: { ...active.metadata, updatedAt: now },
      devices: [...active.devices, device],
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      }),
    );
  },

  setDevicesPositionsLive: (updates) => {
    if (updates.length === 0) return;
    const updateMap = new Map(updates.map((u) => [u.id, u.position]));

    set((state) => {
      if (!state.activeProject) return state;
      let changed = false;
      const nextDevices = state.activeProject.devices.map((device) => {
        if (device.locked) return device;
        const nextPos = updateMap.get(device.id);
        if (!nextPos) return device;
        if (device.position.x === nextPos.x && device.position.y === nextPos.y) {
          return device;
        }
        changed = true;
        return {
          ...device,
          position: { x: Math.round(nextPos.x), y: Math.round(nextPos.y) },
        };
      });

      if (!changed) return state;

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };

      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  commitDeviceSnapshot: (previousDevices) => {
    set((state) => {
      if (!state.activeProject) return state;
      return {
        undoStack: [
          ...state.undoStack,
          {
            devices: cloneDevicesSnapshot(previousDevices),
            connections: cloneConnectionsSnapshot(state.activeProject.connections),
          },
        ].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
        isDirty: true,
      };
    });
  },

  commitTopologySnapshot: (previousSnapshot) => {
    set((state) => {
      if (!state.activeProject) return state;
      return {
        undoStack: [
          ...state.undoStack,
          {
            devices: cloneDevicesSnapshot(previousSnapshot.devices),
            connections: cloneConnectionsSnapshot(previousSnapshot.connections),
          },
        ].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
        isDirty: true,
      };
    });
  },

  toggleDevicesLock: (deviceIds, forcedLocked) => {
    if (deviceIds.length === 0) return;
    const idSet = new Set(deviceIds);

    set((state) => {
      if (!state.activeProject) return state;
      const targetDevices = state.activeProject.devices.filter((d) => idSet.has(d.id));
      if (targetDevices.length === 0) return state;

      const nextLocked =
        forcedLocked !== undefined
          ? forcedLocked
          : !targetDevices.every((d) => Boolean(d.locked));

      const prevSnapshot = createSnapshot(state.activeProject);
      const nextDevices = state.activeProject.devices.map((device) =>
        idSet.has(device.id) ? { ...device, locked: nextLocked } : device,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  deleteDevicesFromActiveProject: (deviceIds) => {
    const active = get().activeProject;
    if (!active || deviceIds.length === 0) return [];

    const idSet = new Set(deviceIds);
    const removableIds = active.devices
      .filter((d) => idSet.has(d.id) && !d.locked)
      .map((d) => d.id);

    if (removableIds.length === 0) return [];

    const removeSet = new Set(removableIds);
    const prevSnapshot = createSnapshot(active);

    const remainingDevices = active.devices.filter((d) => !removeSet.has(d.id));
    const remainingConnections = active.connections.filter(
      (c) => !removeSet.has(c.source.deviceId) && !removeSet.has(c.target.deviceId),
    );
    const reconciled = reconcileTopologyStates(remainingDevices, remainingConnections);

    const updatedProject: NetworkProject = {
      ...active,
      metadata: { ...active.metadata, updatedAt: new Date().toISOString() },
      devices: reconciled.devices,
      connections: reconciled.connections,
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      }),
    );

    return removableIds;
  },

  duplicateDevicesInActiveProject: (deviceIds, offset = { x: 48, y: 48 }) => {
    const active = get().activeProject;
    if (!active || deviceIds.length === 0) return [];

    const idSet = new Set(deviceIds);
    const sourceDevices = active.devices.filter((d) => idSet.has(d.id));
    if (sourceDevices.length === 0) return [];

    const prevSnapshot = createSnapshot(active);
    const cloned = cloneDevicesForPaste(sourceDevices, active.devices, offset);

    const updatedProject: NetworkProject = {
      ...active,
      metadata: { ...active.metadata, updatedAt: new Date().toISOString() },
      devices: [...active.devices, ...cloned],
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      }),
    );

    return cloned;
  },

  copyDevicesToClipboard: (deviceIds) => {
    const active = get().activeProject;
    if (!active || deviceIds.length === 0) return 0;

    const idSet = new Set(deviceIds);
    const selected = active.devices.filter((d) => idSet.has(d.id));
    if (selected.length === 0) return 0;

    set({
      clipboardDevices: cloneDevicesSnapshot(selected),
      pasteSerial: 0,
    });

    return selected.length;
  },

  pasteClipboardDevices: (targetCenter) => {
    const { clipboardDevices, pasteSerial } = get();
    if (clipboardDevices.length === 0) return [];

    const active = get().ensureActiveProject();
    const prevSnapshot = createSnapshot(active);

    let offset: CanvasPoint;
    if (targetCenter) {
      const avgX =
        clipboardDevices.reduce((sum, d) => sum + d.position.x, 0) / clipboardDevices.length;
      const avgY =
        clipboardDevices.reduce((sum, d) => sum + d.position.y, 0) / clipboardDevices.length;
      offset = {
        x: Math.round(targetCenter.x - avgX),
        y: Math.round(targetCenter.y - avgY),
      };
    } else {
      const step = (pasteSerial + 1) * 36;
      offset = { x: step, y: step };
    }

    const pasted = cloneDevicesForPaste(clipboardDevices, active.devices, offset);
    const updatedProject: NetworkProject = {
      ...active,
      metadata: { ...active.metadata, updatedAt: new Date().toISOString() },
      devices: [...active.devices, ...pasted],
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        pasteSerial: targetCenter ? state.pasteSerial : state.pasteSerial + 1,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      }),
    );

    return pasted;
  },

  createConnection: ({
    sourceDeviceId,
    sourceInterfaceId,
    targetDeviceId,
    targetInterfaceId,
    cableType,
  }) => {
    const active = get().activeProject;
    if (!active) {
      return { ok: false, reason: 'No active project in workspace.' };
    }

    const sourceDevice = active.devices.find((d) => d.id === sourceDeviceId);
    const targetDevice = active.devices.find((d) => d.id === targetDeviceId);
    if (!sourceDevice || !targetDevice) {
      return { ok: false, reason: 'Source or target device no longer exists.' };
    }

    const sourceInterface = sourceDevice.interfaces.find((i) => i.id === sourceInterfaceId);
    const targetInterface = targetDevice.interfaces.find((i) => i.id === targetInterfaceId);
    if (!sourceInterface || !targetInterface) {
      return { ok: false, reason: 'Selected source or target interface was not found.' };
    }

    const validation = validateConnectionAttempt({
      sourceDevice,
      sourceInterface,
      targetDevice,
      targetInterface,
      cableType,
      existingConnections: active.connections,
    });

    if (!validation.valid) {
      return {
        ok: false,
        reason: validation.reason ?? 'Connection failed validation.',
      };
    }

    const cableMeta = getCableDescriptor(cableType);
    const rawConnection: Connection = {
      id: createId('conn'),
      source: { deviceId: sourceDevice.id, interfaceId: sourceInterface.id },
      target: { deviceId: targetDevice.id, interfaceId: targetInterface.id },
      cableType,
      status: 'active',
      bandwidthMbps: Math.min(sourceInterface.speedMbps, targetInterface.speedMbps),
      latencyMs: cableMeta.defaultLatencyMs,
      attenuationDb: cableMeta.defaultAttenuationDb,
      routingMode: 'auto',
    };

    const prevSnapshot = createSnapshot(active);
    const reconciled = reconcileTopologyStates(active.devices, [
      ...active.connections,
      rawConnection,
    ]);
    const finalConnection =
      reconciled.connections.find((c) => c.id === rawConnection.id) ?? rawConnection;

    const updatedProject: NetworkProject = {
      ...active,
      metadata: { ...active.metadata, updatedAt: new Date().toISOString() },
      devices: reconciled.devices,
      connections: reconciled.connections,
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      }),
    );

    return { ok: true, connection: finalConnection };
  },

  autoConnectDevices: (sourceDeviceId, targetDeviceId, preferredCableType) => {
    const active = get().activeProject;
    if (!active) {
      return { ok: false, reason: 'No active project in workspace.' };
    }

    const sourceDevice = active.devices.find((d) => d.id === sourceDeviceId);
    const targetDevice = active.devices.find((d) => d.id === targetDeviceId);
    if (!sourceDevice || !targetDevice) {
      return { ok: false, reason: 'Select two placed devices to auto-connect.' };
    }

    const match = findAutoConnectionMatch(
      sourceDevice,
      targetDevice,
      active.connections,
      preferredCableType,
    );
    if (!match.valid) {
      return { ok: false, reason: match.reason };
    }

    const created = get().createConnection({
      sourceDeviceId: sourceDevice.id,
      sourceInterfaceId: match.sourceInterface.id,
      targetDeviceId: targetDevice.id,
      targetInterfaceId: match.targetInterface.id,
      cableType: match.cableType,
    });

    if (!created.ok) {
      return { ok: false, reason: created.reason };
    }

    return {
      ok: true,
      connection: created.connection,
      sourceDeviceName: sourceDevice.name,
      sourceInterfaceName: match.sourceInterface.name,
      targetDeviceName: targetDevice.name,
      targetInterfaceName: match.targetInterface.name,
      cableLabel: getCableDescriptor(match.cableType).label,
    };
  },

  deleteConnections: (connectionIds) => {
    const active = get().activeProject;
    if (!active || connectionIds.length === 0) return [];

    const idSet = new Set(connectionIds);
    const removed = active.connections
      .filter((c) => idSet.has(c.id))
      .map((c) => c.id);
    if (removed.length === 0) return [];

    const prevSnapshot = createSnapshot(active);
    const nextConnections = active.connections.filter((c) => !idSet.has(c.id));
    const reconciled = reconcileTopologyStates(active.devices, nextConnections);

    const updatedProject: NetworkProject = {
      ...active,
      metadata: { ...active.metadata, updatedAt: new Date().toISOString() },
      devices: reconciled.devices,
      connections: reconciled.connections,
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      }),
    );

    return removed;
  },

  reconnectConnectionEndpoint: ({
    connectionId,
    end,
    newDeviceId,
    newInterfaceId,
  }) => {
    const active = get().activeProject;
    if (!active) {
      return { ok: false, reason: 'No active project in workspace.' };
    }

    const existing = active.connections.find((c) => c.id === connectionId);
    if (!existing) {
      return { ok: false, reason: 'Selected cable no longer exists.' };
    }

    const nextSource =
      end === 'source'
        ? { deviceId: newDeviceId, interfaceId: newInterfaceId }
        : existing.source;
    const nextTarget =
      end === 'target'
        ? { deviceId: newDeviceId, interfaceId: newInterfaceId }
        : existing.target;

    const srcDev = active.devices.find((d) => d.id === nextSource.deviceId);
    const dstDev = active.devices.find((d) => d.id === nextTarget.deviceId);
    const srcIface = srcDev?.interfaces.find((i) => i.id === nextSource.interfaceId);
    const dstIface = dstDev?.interfaces.find((i) => i.id === nextTarget.interfaceId);

    if (!srcDev || !dstDev || !srcIface || !dstIface) {
      return { ok: false, reason: 'Target endpoint device or interface not found.' };
    }

    const validation = validateConnectionAttempt({
      sourceDevice: srcDev,
      sourceInterface: srcIface,
      targetDevice: dstDev,
      targetInterface: dstIface,
      cableType: existing.cableType,
      existingConnections: active.connections,
      ignoreConnectionId: connectionId,
    });

    if (!validation.valid) {
      return {
        ok: false,
        reason: validation.reason ?? 'Reconnect target failed validation.',
      };
    }

    const prevSnapshot = createSnapshot(active);
    const updatedConnections = active.connections.map((conn) =>
      conn.id === connectionId
        ? {
            ...conn,
            source: nextSource,
            target: nextTarget,
            bandwidthMbps: Math.min(srcIface.speedMbps, dstIface.speedMbps),
            bendPoints: undefined,
            routingMode: 'auto' as const,
            status: 'active' as const,
          }
        : conn,
    );

    const reconciled = reconcileTopologyStates(active.devices, updatedConnections);
    const finalConnection =
      reconciled.connections.find((c) => c.id === connectionId) ?? existing;

    const updatedProject: NetworkProject = {
      ...active,
      metadata: { ...active.metadata, updatedAt: new Date().toISOString() },
      devices: reconciled.devices,
      connections: reconciled.connections,
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      }),
    );

    return { ok: true, connection: finalConnection };
  },

  setConnectionStatus: (connectionId, status) => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.connections.find((c) => c.id === connectionId);
      if (!target || target.status === status) return state;

      const prevSnapshot = createSnapshot(state.activeProject);
      const nextConnections = state.activeProject.connections.map((conn) =>
        conn.id === connectionId
          ? {
              ...conn,
              status,
              manualStatus: status === 'active' ? undefined : status,
            }
          : conn,
      );
      const reconciled = reconcileTopologyStates(
        state.activeProject.devices,
        nextConnections,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: reconciled.devices,
        connections: reconciled.connections,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  setConnectionBendPointsLive: (connectionId, bendPoints) => {
    set((state) => {
      if (!state.activeProject) return state;
      const nextConnections = state.activeProject.connections.map((conn) =>
        conn.id === connectionId
          ? {
              ...conn,
              bendPoints: bendPoints.map((pt) => ({
                x: Math.round(pt.x),
                y: Math.round(pt.y),
              })),
              routingMode: bendPoints.length > 0 ? ('manual' as const) : ('auto' as const),
            }
          : conn,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        connections: nextConnections,
      };

      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  resetConnectionRouting: (connectionId) => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.connections.find((c) => c.id === connectionId);
      if (!target || !target.bendPoints?.length) return state;

      const prevSnapshot = createSnapshot(state.activeProject);
      const nextConnections = state.activeProject.connections.map((conn) =>
        conn.id === connectionId
          ? { ...conn, bendPoints: undefined, routingMode: 'auto' as const }
          : conn,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        connections: nextConnections,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  updateConnectionLabel: (connectionId, label) => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.connections.find((c) => c.id === connectionId);
      if (!target) return state;

      const trimmed = label.trim();
      const prevSnapshot = createSnapshot(state.activeProject);
      const nextConnections = state.activeProject.connections.map((conn) =>
        conn.id === connectionId ? { ...conn, label: trimmed || undefined } : conn,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        connections: nextConnections,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  toggleInterfaceAdminState: (deviceId, interfaceId) => {
    set((state) => {
      if (!state.activeProject) return state;
      const prevSnapshot = createSnapshot(state.activeProject);
      let changed = false;

      const nextDevices = state.activeProject.devices.map((device) => {
        if (device.id !== deviceId) return device;
        let toggledName = '';
        let nextAdminState: InterfaceAdminState | undefined;
        const nextIfaces = device.interfaces.map((iface) => {
          if (iface.id !== interfaceId) return iface;
          changed = true;
          toggledName = iface.name;
          const nextAdmin: InterfaceAdminState =
            iface.adminState === 'up' ? 'down' : 'up';
          nextAdminState = nextAdmin;
          return { ...iface, adminState: nextAdmin };
        });
        if (!toggledName || !nextAdminState) return device;
        return {
          ...device,
          interfaces: nextIfaces,
          logs: appendLogEntry(
            device.logs,
            'interface',
            nextAdminState === 'down' ? 'warning' : 'info',
            `Interface ${toggledName} administratively changed to ${nextAdminState}.`,
          ),
        };
      });

      if (!changed) return state;

      const restoredConnections = restoreRecoverableConnections(
        nextDevices,
        state.activeProject.connections,
      );
      const reconciled = reconcileTopologyStates(nextDevices, restoredConnections);

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: reconciled.devices,
        connections: reconciled.connections,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  updateDeviceGeneralConfig: (deviceId, patch, logSource = 'config') => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;

      const prevSnapshot = createSnapshot(state.activeProject);
      const changes: string[] = [];

      const nextHostname =
        patch.hostname !== undefined ? patch.hostname.trim() : target.hostname;
      const nextName =
        patch.name !== undefined
          ? patch.name.trim() || target.name
          : patch.hostname !== undefined && target.name === target.hostname
            ? nextHostname || target.name
            : target.name;

      if (patch.hostname !== undefined && nextHostname !== target.hostname && nextHostname) {
        changes.push(`hostname=${nextHostname}`);
      }
      if (patch.name !== undefined && nextName !== target.name) {
        changes.push(`label=${nextName}`);
      }
      if (patch.defaultGateway !== undefined && patch.defaultGateway !== target.defaultGateway) {
        changes.push(`default-gateway=${patch.defaultGateway || 'cleared'}`);
      }
      if (patch.dnsServer !== undefined && patch.dnsServer !== target.dnsServer) {
        changes.push(`dns-server=${patch.dnsServer || 'cleared'}`);
      }
      if (patch.domainName !== undefined && patch.domainName !== target.domainName) {
        changes.push(`domain=${patch.domainName || 'cleared'}`);
      }
      if (patch.ipRouting !== undefined && patch.ipRouting !== target.ipRouting) {
        changes.push(`ip-routing=${patch.ipRouting ? 'enabled' : 'disabled'}`);
      }
      if (patch.powerState !== undefined && patch.powerState !== target.powerState) {
        changes.push(`power=${patch.powerState}`);
      }

      if (changes.length === 0) return state;

      const nextDevices = state.activeProject.devices.map((device) => {
        if (device.id !== deviceId) return device;
        return {
          ...device,
          name: nextName,
          hostname: nextHostname || device.hostname,
          defaultGateway:
            patch.defaultGateway !== undefined
              ? patch.defaultGateway.trim() || undefined
              : device.defaultGateway,
          dnsServer:
            patch.dnsServer !== undefined
              ? patch.dnsServer.trim() || undefined
              : device.dnsServer,
          domainName:
            patch.domainName !== undefined
              ? patch.domainName.trim() || undefined
              : device.domainName,
          ipRouting:
            patch.ipRouting !== undefined ? patch.ipRouting : device.ipRouting,
          powerState: patch.powerState ?? device.powerState,
          config: {
            ...(device.config ?? {}),
            hostname: nextHostname || device.hostname,
          },
          logs: appendLogEntry(
            device.logs,
            patch.powerState !== undefined && patch.powerState !== device.powerState
              ? 'system'
              : logSource,
            patch.powerState === 'off' ? 'warning' : 'info',
            `Updated settings: ${changes.join(', ')}.`,
          ),
        };
      });

      const restoredConnections = restoreRecoverableConnections(
        nextDevices,
        state.activeProject.connections,
      );
      const reconciled = reconcileTopologyStates(nextDevices, restoredConnections);

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: reconciled.devices,
        connections: reconciled.connections,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  updateDeviceInterfaceConfig: (deviceId, interfaceId, patch, logSource = 'interface') => {
    set((state) => {
      if (!state.activeProject) return state;
      const targetDevice = state.activeProject.devices.find((d) => d.id === deviceId);
      const targetIface = targetDevice?.interfaces.find((i) => i.id === interfaceId);
      if (!targetDevice || !targetIface) return state;

      const prevSnapshot = createSnapshot(state.activeProject);

      const nextDevices = state.activeProject.devices.map((device) => {
        if (device.id !== deviceId) return device;
        const updatedInterfaces = device.interfaces.map((iface) => {
          if (iface.id !== interfaceId) return iface;
          return {
            ...iface,
            adminState: patch.adminState ?? iface.adminState,
            ipAddress:
              patch.ipAddress !== undefined
                ? patch.ipAddress.trim() || undefined
                : iface.ipAddress,
            subnetMask:
              patch.subnetMask !== undefined
                ? patch.subnetMask.trim() || undefined
                : iface.subnetMask,
            ipv6Address:
              patch.ipv6Address !== undefined
                ? patch.ipv6Address.trim() || undefined
                : iface.ipv6Address,
            dhcpEnabled:
              patch.dhcpEnabled !== undefined ? patch.dhcpEnabled : iface.dhcpEnabled,
            description:
              patch.description !== undefined
                ? patch.description.trim() || undefined
                : iface.description,
            vlanId: patch.vlanId !== undefined ? patch.vlanId : iface.vlanId,
            switchportMode:
              patch.switchportMode !== undefined
                ? patch.switchportMode
                : iface.switchportMode,
            trunkAllowedVlans:
              patch.trunkAllowedVlans !== undefined
                ? patch.trunkAllowedVlans
                : iface.trunkAllowedVlans,
            duplex: patch.duplex !== undefined ? patch.duplex : iface.duplex,
            mtu: patch.mtu !== undefined ? patch.mtu : iface.mtu,
            speedMbps: patch.speedMbps !== undefined ? patch.speedMbps : iface.speedMbps,
          };
        });

        const summaryParts: string[] = [];
        if (patch.adminState !== undefined && patch.adminState !== targetIface.adminState) {
          summaryParts.push(`admin=${patch.adminState}`);
        }
        if (patch.ipAddress !== undefined || patch.subnetMask !== undefined) {
          summaryParts.push(
            patch.ipAddress
              ? `ip=${patch.ipAddress}${patch.subnetMask ? `/${patch.subnetMask}` : ''}`
              : 'ip=unassigned',
          );
        }
        if (patch.dhcpEnabled !== undefined && patch.dhcpEnabled !== targetIface.dhcpEnabled) {
          summaryParts.push(`dhcp=${patch.dhcpEnabled ? 'enabled' : 'disabled'}`);
        }
        if (patch.vlanId !== undefined && patch.vlanId !== targetIface.vlanId) {
          summaryParts.push(`vlan=${patch.vlanId}`);
        }
        if (patch.switchportMode !== undefined && patch.switchportMode !== targetIface.switchportMode) {
          summaryParts.push(`mode=${patch.switchportMode}`);
        }
        if (patch.description !== undefined && patch.description !== targetIface.description) {
          summaryParts.push(
            patch.description ? `desc="${patch.description}"` : 'desc=cleared',
          );
        }

        const logMessage =
          summaryParts.length > 0
            ? `${targetIface.name}: ${summaryParts.join(', ')}.`
            : `${targetIface.name} configuration updated.`;

        return {
          ...device,
          interfaces: updatedInterfaces,
          logs: appendLogEntry(
            device.logs,
            logSource,
            patch.adminState === 'down' ? 'warning' : 'info',
            logMessage,
          ),
        };
      });

      const restoredConnections = restoreRecoverableConnections(
        nextDevices,
        state.activeProject.connections,
      );
      const reconciled = reconcileTopologyStates(nextDevices, restoredConnections);

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: reconciled.devices,
        connections: reconciled.connections,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  upsertDeviceStaticRoute: (deviceId, route, logSource = 'routing') => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;

      const prevSnapshot = createSnapshot(state.activeProject);
      const existingRoutes = normalizeDeviceRoutes(target);
      const routeId = route.id ?? createId('route');
      const nextEntry: StaticRouteEntry = {
        id: routeId,
        destination: route.destination.trim(),
        subnetMask: route.subnetMask.trim(),
        nextHop: route.nextHop.trim(),
        exitInterface: route.exitInterface?.trim() || undefined,
        metric: route.metric ?? 1,
      };

      const matchesExisting = existingRoutes.some(
        (r) =>
          r.id === routeId ||
          (r.destination === nextEntry.destination &&
            r.subnetMask === nextEntry.subnetMask &&
            r.nextHop === nextEntry.nextHop),
      );
      const nextRoutes = matchesExisting
        ? existingRoutes.map((r) =>
            r.id === routeId ||
            (r.destination === nextEntry.destination &&
              r.subnetMask === nextEntry.subnetMask &&
              r.nextHop === nextEntry.nextHop)
              ? nextEntry
              : r,
          )
        : [...existingRoutes, nextEntry];

      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              staticRoutes: nextRoutes,
              logs: appendLogEntry(
                device.logs,
                logSource,
                'info',
                `Static route configured: ${nextEntry.destination} ${nextEntry.subnetMask} via ${nextEntry.nextHop}.`,
              ),
            }
          : device,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  deleteDeviceStaticRoute: (deviceId, routeId, logSource = 'routing') => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;

      const existingRoutes = normalizeDeviceRoutes(target);
      const removed = existingRoutes.find((r) => r.id === routeId);
      if (!removed) return state;

      const prevSnapshot = createSnapshot(state.activeProject);
      const nextRoutes = existingRoutes.filter((r) => r.id !== routeId);

      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              staticRoutes: nextRoutes,
              logs: appendLogEntry(
                device.logs,
                logSource,
                'warning',
                `Static route removed: ${removed.destination} ${removed.subnetMask} via ${removed.nextHop}.`,
              ),
            }
          : device,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  upsertDeviceVlan: (deviceId, vlan, logSource = 'config') => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;

      const prevSnapshot = createSnapshot(state.activeProject);
      const existing = normalizeDeviceVlans(target);
      const exists = existing.some((v) => v.id === vlan.id);
      const cleanVlan: VlanEntry = {
        id: vlan.id,
        name: vlan.name.trim() || `VLAN${vlan.id}`,
        status: vlan.status,
      };
      const nextVlans = (
        exists
          ? existing.map((v) => (v.id === vlan.id ? cleanVlan : v))
          : [...existing, cleanVlan]
      ).sort((a, b) => a.id - b.id);

      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              vlans: nextVlans,
              logs: appendLogEntry(
                device.logs,
                logSource,
                'info',
                `${exists ? 'Updated' : 'Created'} VLAN ${cleanVlan.id} (${cleanVlan.name}).`,
              ),
            }
          : device,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  deleteDeviceVlan: (deviceId, vlanId, logSource = 'config') => {
    if (vlanId === 1) return;
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;

      const existing = normalizeDeviceVlans(target);
      if (!existing.some((v) => v.id === vlanId)) return state;

      const prevSnapshot = createSnapshot(state.activeProject);
      const nextVlans = existing.filter((v) => v.id !== vlanId);

      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              vlans: nextVlans,
              interfaces: device.interfaces.map((iface) =>
                iface.vlanId === vlanId ? { ...iface, vlanId: 1 } : iface,
              ),
              logs: appendLogEntry(
                device.logs,
                logSource,
                'warning',
                `Deleted VLAN ${vlanId}; member ports reassigned to VLAN 1.`,
              ),
            }
          : device,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  updateDeviceServices: (deviceId, updater, summary, logSource = 'service') => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;

      const model = getDeviceModelById(target.modelId);
      const currentServices = normalizeDeviceServices(target, model);
      const nextServices = updater(currentServices);
      const prevSnapshot = createSnapshot(state.activeProject);

      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              services: nextServices,
              logs: appendLogEntry(
                device.logs,
                logSource,
                'info',
                summary || 'Updated device network service configuration.',
              ),
            }
          : device,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  updateDeviceModuleSlot: (deviceId, slotId, moduleName) => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;

      const prevSnapshot = createSnapshot(state.activeProject);
      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              installedModules: {
                ...(device.installedModules ?? {}),
                [slotId]: moduleName,
              },
              logs: appendLogEntry(
                device.logs,
                'system',
                'info',
                `Hardware bay ${slotId} updated to ${moduleName}.`,
              ),
            }
          : device,
      );

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  saveDeviceStartupConfig: (deviceId, logSource = 'config') => {
    const active = get().activeProject;
    const target = active?.devices.find((d) => d.id === deviceId);
    if (!active || !target) return false;

    const model = getDeviceModelById(target.modelId);
    const snapshot = buildDeviceStartupSnapshot(target, model);
    const prevSnapshot = createSnapshot(active);

    const nextDevices = active.devices.map((device) =>
      device.id === deviceId
        ? {
            ...device,
            startupConfig: snapshot,
            logs: appendLogEntry(
              device.logs,
              logSource,
              'info',
              'Saved running configuration to startup-config (NVRAM).',
            ),
          }
        : device,
    );

    const updatedProject: NetworkProject = {
      ...active,
      metadata: { ...active.metadata, updatedAt: new Date().toISOString() },
      devices: nextDevices,
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      }),
    );

    return true;
  },

  appendDeviceLog: (deviceId, source, severity, message) => {
    set((state) => {
      if (!state.activeProject) return state;
      const exists = state.activeProject.devices.some((d) => d.id === deviceId);
      if (!exists) return state;

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        devices: state.activeProject.devices.map((device) =>
          device.id === deviceId
            ? { ...device, logs: appendLogEntry(device.logs, source, severity, message) }
            : device,
        ),
      };
      return syncProjectUpdate(state, updatedProject);
    });
  },

  updateDeviceNatConfig: (deviceId, natConfig, summary) => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;

      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              natConfig,
              logs: appendLogEntry(
                device.logs,
                'service',
                'info',
                summary ??
                  `NAT/PAT ${natConfig.enabled ? 'enabled' : 'disabled'} (${natConfig.insideInterfaceIds.length} inside port(s)).`,
              ),
            }
          : device,
      );
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  updateDeviceConfigRecord: (deviceId, configPatch, summary, logSource = 'config') => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;

      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              config: {
                ...(device.config ?? {}),
                ...configPatch,
              },
              logs: summary
                ? appendLogEntry(device.logs, logSource, 'info', summary)
                : device.logs,
            }
          : device,
      );
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  updateConnectionOpticalSpecs: (connectionId, patch) => {
    set((state) => {
      if (!state.activeProject) return state;
      const exists = state.activeProject.connections.some((c) => c.id === connectionId);
      if (!exists) return state;
      const nextConnections = state.activeProject.connections.map((conn) =>
        conn.id === connectionId
          ? {
              ...conn,
              ...(patch.lengthMeters !== undefined ? { lengthMeters: patch.lengthMeters } : {}),
              ...(patch.attenuationDb !== undefined ? { attenuationDb: patch.attenuationDb } : {}),
              ...(patch.label !== undefined ? { label: patch.label } : {}),
            }
          : conn,
      );
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        connections: nextConnections,
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  upsertDeviceAclRule: (deviceId, rule) => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;
      const existing = target.aclRules ?? [];
      const nextRule: AclRuleEntry = {
        ...rule,
        id: rule.id ?? createId('acl'),
      };
      const existsIdx = existing.findIndex((r) => r.id === nextRule.id);
      const nextRules =
        existsIdx >= 0
          ? existing.map((r, idx) => (idx === existsIdx ? nextRule : r))
          : [...existing, nextRule];

      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              aclRules: nextRules,
              logs: appendLogEntry(
                device.logs,
                'config',
                'info',
                `ACL rule ${nextRule.action.toUpperCase()} ${nextRule.protocol.toUpperCase()} added.`,
              ),
            }
          : device,
      );
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  deleteDeviceAclRule: (deviceId, ruleId) => {
    set((state) => {
      if (!state.activeProject) return state;
      const target = state.activeProject.devices.find((d) => d.id === deviceId);
      if (!target) return state;
      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              aclRules: (device.aclRules ?? []).filter((r) => r.id !== ruleId),
              logs: appendLogEntry(device.logs, 'config', 'warning', 'Removed ACL rule.'),
            }
          : device,
      );
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: nextDevices,
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  applySimulationDevicePatches: (patches, summary) => {
    if (patches.length === 0) return;
    set((state) => {
      if (!state.activeProject) return state;
      const patchMap = new Map(patches.map((p) => [p.deviceId, p.patch]));
      const nextDevices = state.activeProject.devices.map((device) => {
        const patch = patchMap.get(device.id);
        if (!patch) return device;
        return {
          ...device,
          ...patch,
          logs: summary
            ? appendLogEntry(device.logs, 'service', 'info', summary)
            : device.logs,
        };
      });
      const reconciled = reconcileTopologyStates(
        nextDevices,
        state.activeProject.connections,
      );
      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: reconciled.devices,
        connections: reconciled.connections,
      };
      return syncProjectUpdate(state, updatedProject, { isDirty: true });
    });
  },

  applyDeviceSnapshotUpdate: (deviceId, nextDevice) => {
    set((state) => {
      if (!state.activeProject) return state;
      const exists = state.activeProject.devices.some((d) => d.id === deviceId);
      if (!exists) return state;

      const prevSnapshot = createSnapshot(state.activeProject);
      const nextDevices = state.activeProject.devices.map((device) =>
        device.id === deviceId ? nextDevice : device,
      );
      const restoredConnections = restoreRecoverableConnections(
        nextDevices,
        state.activeProject.connections,
      );
      const reconciled = reconcileTopologyStates(nextDevices, restoredConnections);

      const updatedProject: NetworkProject = {
        ...state.activeProject,
        metadata: { ...state.activeProject.metadata, updatedAt: new Date().toISOString() },
        devices: reconciled.devices,
        connections: reconciled.connections,
      };

      return syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, prevSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: [],
      });
    });
  },

  undoTopologyAction: () => {
    const { activeProject, undoStack } = get();
    if (!activeProject || undoStack.length === 0) return false;

    const targetSnapshot = undoStack[undoStack.length - 1];
    const currentSnapshot = createSnapshot(activeProject);

    const updatedProject: NetworkProject = {
      ...activeProject,
      metadata: { ...activeProject.metadata, updatedAt: new Date().toISOString() },
      devices: cloneDevicesSnapshot(targetSnapshot.devices),
      connections: cloneConnectionsSnapshot(targetSnapshot.connections),
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack, currentSnapshot].slice(-MAX_HISTORY_ENTRIES),
      }),
    );

    return true;
  },

  redoTopologyAction: () => {
    const { activeProject, redoStack } = get();
    if (!activeProject || redoStack.length === 0) return false;

    const targetSnapshot = redoStack[redoStack.length - 1];
    const currentSnapshot = createSnapshot(activeProject);

    const updatedProject: NetworkProject = {
      ...activeProject,
      metadata: { ...activeProject.metadata, updatedAt: new Date().toISOString() },
      devices: cloneDevicesSnapshot(targetSnapshot.devices),
      connections: cloneConnectionsSnapshot(targetSnapshot.connections),
    };

    set((state) =>
      syncProjectUpdate(state, updatedProject, {
        isDirty: true,
        undoStack: [...state.undoStack, currentSnapshot].slice(-MAX_HISTORY_ENTRIES),
        redoStack: state.redoStack.slice(0, -1),
      }),
    );

    return true;
  },

  resetProjectsState: () =>
    set({
      projects: [],
      projectIndex: [],
      activeProject: null,
      favoriteDeviceModelIds: [],
      recentActivity: [],
      isDirty: false,
      storageHydrated: false,
      isHydrating: false,
      saveStatus: 'idle',
      lastSavedAt: null,
      persistenceError: null,
      projectVersionsById: {},
      undoStack: [],
      redoStack: [],
      clipboardDevices: [],
      pasteSerial: 0,
    }),
}));
