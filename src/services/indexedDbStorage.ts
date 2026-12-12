import type {
  LearningProgress,
  NetworkProject,
  ProjectVersionReason,
  ProjectVersionSnapshot,
} from '../types';
import { createId } from '../utilities';

export const NETVERSE_DB_NAME = 'NetVerseLabDB';
export const NETVERSE_DB_VERSION = 1;
export const PROJECTS_STORE_NAME = 'projects';
export const VERSIONS_STORE_NAME = 'versions';
export const APP_META_STORE_NAME = 'appMeta';
export const MAX_VERSIONS_PER_PROJECT = 15;

export interface StorageOperationResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  warnings?: string[];
}

export interface PersistedAppMetaMap {
  lastActiveProjectId: string | null;
  favoriteDeviceModelIds: string[];
  'learning-progress': LearningProgress;
  recentActivity: Array<{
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
  }>;
}

export interface PersistenceDriver {
  isPersistent: boolean;
  backendName: 'indexeddb' | 'memory-fallback';
  loadAllProjects: () => Promise<StorageOperationResult<NetworkProject[]>>;
  saveProject: (project: NetworkProject) => Promise<StorageOperationResult<void>>;
  deleteProject: (projectId: string) => Promise<StorageOperationResult<void>>;
  loadVersions: (projectId: string) => Promise<StorageOperationResult<ProjectVersionSnapshot[]>>;
  saveVersion: (snapshot: ProjectVersionSnapshot) => Promise<StorageOperationResult<void>>;
  deleteVersionsForProject: (projectId: string) => Promise<StorageOperationResult<void>>;
  getMeta: <K extends keyof PersistedAppMetaMap>(
    key: K,
  ) => Promise<StorageOperationResult<PersistedAppMetaMap[K] | null>>;
  setMeta: <K extends keyof PersistedAppMetaMap>(
    key: K,
    value: PersistedAppMetaMap[K],
  ) => Promise<StorageOperationResult<void>>;
}

function cloneProjectForStorage(project: NetworkProject): NetworkProject {
  return JSON.parse(JSON.stringify(project)) as NetworkProject;
}

export function isMinimalValidStoredProject(value: unknown): value is NetworkProject {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<NetworkProject>;
  if (!candidate.metadata || typeof candidate.metadata !== 'object') return false;
  if (typeof candidate.metadata.id !== 'string' || !candidate.metadata.id.trim()) return false;
  if (typeof candidate.metadata.name !== 'string' || !candidate.metadata.name.trim()) return false;
  if (!Array.isArray(candidate.devices) || !Array.isArray(candidate.connections)) return false;
  return true;
}

function getNativeIndexedDbFactory(): IDBFactory | null {
  if (typeof globalThis === 'undefined') return null;
  try {
    const candidate = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
    if (candidate && typeof candidate.open === 'function') {
      return candidate;
    }
  } catch {
    return null;
  }
  return null;
}

export function isIndexedDbAvailable(): boolean {
  return getNativeIndexedDbFactory() !== null;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let customDriverOverride: PersistenceDriver | null = null;

function openNetVerseDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  const factory = getNativeIndexedDbFactory();
  if (!factory) {
    return Promise.reject(
      new Error('IndexedDB is unavailable in this browser or security context.'),
    );
  }

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    try {
      const request = factory.open(NETVERSE_DB_NAME, NETVERSE_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PROJECTS_STORE_NAME)) {
          db.createObjectStore(PROJECTS_STORE_NAME, { keyPath: 'metadata.id' });
        }
        if (!db.objectStoreNames.contains(VERSIONS_STORE_NAME)) {
          const versionStore = db.createObjectStore(VERSIONS_STORE_NAME, { keyPath: 'id' });
          versionStore.createIndex('by_projectId', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains(APP_META_STORE_NAME)) {
          db.createObjectStore(APP_META_STORE_NAME, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error('Failed to open IndexedDB storage.'));
      };

      request.onblocked = () => {
        dbPromise = null;
        reject(new Error('IndexedDB upgrade was blocked by another open tab.'));
      };
    } catch (err) {
      dbPromise = null;
      reject(err instanceof Error ? err : new Error('Failed to initialize IndexedDB.'));
    }
  });

  return dbPromise;
}

function idbRequestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function idbTxComplete(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

function formatStorageError(error: unknown, fallback: string): string {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return 'Browser storage quota exceeded. Export projects to JSON or remove unused projects.';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

const nativeIndexedDbDriver: PersistenceDriver = {
  isPersistent: true,
  backendName: 'indexeddb',

  async loadAllProjects() {
    try {
      const db = await openNetVerseDatabase();
      const tx = db.transaction(PROJECTS_STORE_NAME, 'readonly');
      const store = tx.objectStore(PROJECTS_STORE_NAME);
      const rawRecords = await idbRequestToPromise(store.getAll());
      await idbTxComplete(tx);

      const warnings: string[] = [];
      const validProjects: NetworkProject[] = [];
      for (const item of rawRecords) {
        if (isMinimalValidStoredProject(item)) {
          validProjects.push(cloneProjectForStorage(item));
        } else {
          warnings.push('Skipped an unreadable or corrupted project record in IndexedDB.');
        }
      }

      return {
        ok: true,
        data: validProjects.sort((a, b) =>
          b.metadata.updatedAt.localeCompare(a.metadata.updatedAt),
        ),
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (err) {
      return {
        ok: false,
        error: formatStorageError(err, 'Unable to read saved projects from IndexedDB.'),
      };
    }
  },

  async saveProject(project) {
    if (!isMinimalValidStoredProject(project)) {
      return {
        ok: false,
        error: 'Refused to overwrite IndexedDB with an invalid project structure.',
      };
    }
    try {
      const db = await openNetVerseDatabase();
      const tx = db.transaction(PROJECTS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(PROJECTS_STORE_NAME);
      store.put(cloneProjectForStorage(project));
      await idbTxComplete(tx);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: formatStorageError(err, 'Failed to save project to IndexedDB.'),
      };
    }
  },

  async deleteProject(projectId) {
    try {
      const db = await openNetVerseDatabase();
      const tx = db.transaction([PROJECTS_STORE_NAME, VERSIONS_STORE_NAME], 'readwrite');
      tx.objectStore(PROJECTS_STORE_NAME).delete(projectId);

      const versionsStore = tx.objectStore(VERSIONS_STORE_NAME);
      const index = versionsStore.index('by_projectId');
      const keys = await idbRequestToPromise(index.getAllKeys(projectId));
      for (const key of keys) {
        versionsStore.delete(key);
      }

      await idbTxComplete(tx);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: formatStorageError(err, 'Failed to delete project from IndexedDB.'),
      };
    }
  },

  async loadVersions(projectId) {
    try {
      const db = await openNetVerseDatabase();
      const tx = db.transaction(VERSIONS_STORE_NAME, 'readonly');
      const index = tx.objectStore(VERSIONS_STORE_NAME).index('by_projectId');
      const rows = (await idbRequestToPromise(index.getAll(projectId))) as unknown[];
      await idbTxComplete(tx);

      const valid = rows.filter((row): row is ProjectVersionSnapshot => {
        if (!row || typeof row !== 'object') return false;
        const snap = row as Partial<ProjectVersionSnapshot>;
        return (
          typeof snap.id === 'string' &&
          typeof snap.projectId === 'string' &&
          typeof snap.savedAt === 'string' &&
          isMinimalValidStoredProject(snap.project)
        );
      });

      valid.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      return { ok: true, data: valid };
    } catch (err) {
      return {
        ok: false,
        error: formatStorageError(err, 'Unable to load project version history.'),
      };
    }
  },

  async saveVersion(snapshot) {
    if (!isMinimalValidStoredProject(snapshot.project)) {
      return {
        ok: false,
        error: 'Skipped version snapshot because project data failed integrity checks.',
      };
    }
    try {
      const db = await openNetVerseDatabase();
      const tx = db.transaction(VERSIONS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(VERSIONS_STORE_NAME);
      store.put({
        ...snapshot,
        project: cloneProjectForStorage(snapshot.project),
      });

      const index = store.index('by_projectId');
      const existing = (await idbRequestToPromise(
        index.getAll(snapshot.projectId),
      )) as ProjectVersionSnapshot[];

      if (existing.length > MAX_VERSIONS_PER_PROJECT) {
        const sorted = [...existing].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
        const toPrune = sorted.slice(MAX_VERSIONS_PER_PROJECT);
        for (const item of toPrune) {
          store.delete(item.id);
        }
      }

      await idbTxComplete(tx);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: formatStorageError(err, 'Failed to store recovery snapshot.'),
      };
    }
  },

  async deleteVersionsForProject(projectId) {
    try {
      const db = await openNetVerseDatabase();
      const tx = db.transaction(VERSIONS_STORE_NAME, 'readwrite');
      const store = tx.objectStore(VERSIONS_STORE_NAME);
      const index = store.index('by_projectId');
      const keys = await idbRequestToPromise(index.getAllKeys(projectId));
      for (const key of keys) {
        store.delete(key);
      }
      await idbTxComplete(tx);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: formatStorageError(err, 'Failed to clear project version history.'),
      };
    }
  },

  async getMeta(key) {
    try {
      const db = await openNetVerseDatabase();
      const tx = db.transaction(APP_META_STORE_NAME, 'readonly');
      const record = (await idbRequestToPromise(
        tx.objectStore(APP_META_STORE_NAME).get(key),
      )) as { key: string; value: PersistedAppMetaMap[typeof key] } | undefined;
      await idbTxComplete(tx);
      return { ok: true, data: record ? record.value : null };
    } catch (err) {
      return {
        ok: false,
        error: formatStorageError(err, `Failed to load metadata key "${String(key)}".`),
      };
    }
  },

  async setMeta(key, value) {
    try {
      const db = await openNetVerseDatabase();
      const tx = db.transaction(APP_META_STORE_NAME, 'readwrite');
      tx.objectStore(APP_META_STORE_NAME).put({ key, value });
      await idbTxComplete(tx);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: formatStorageError(err, `Failed to persist metadata key "${String(key)}".`),
      };
    }
  },
};

export function createInMemoryPersistenceDriver(): PersistenceDriver {
  const projects = new Map<string, NetworkProject>();
  const versions = new Map<string, ProjectVersionSnapshot>();
  const meta = new Map<string, unknown>();

  return {
    isPersistent: false,
    backendName: 'memory-fallback',

    async loadAllProjects() {
      const all = Array.from(projects.values())
        .filter(isMinimalValidStoredProject)
        .map(cloneProjectForStorage)
        .sort((a, b) => b.metadata.updatedAt.localeCompare(a.metadata.updatedAt));
      return { ok: true, data: all };
    },

    async saveProject(project) {
      if (!isMinimalValidStoredProject(project)) {
        return { ok: false, error: 'Invalid project structure.' };
      }
      projects.set(project.metadata.id, cloneProjectForStorage(project));
      return { ok: true };
    },

    async deleteProject(projectId) {
      projects.delete(projectId);
      for (const [id, snap] of versions.entries()) {
        if (snap.projectId === projectId) {
          versions.delete(id);
        }
      }
      return { ok: true };
    },

    async loadVersions(projectId) {
      const list = Array.from(versions.values())
        .filter((v) => v.projectId === projectId)
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
        .map((v) => ({ ...v, project: cloneProjectForStorage(v.project) }));
      return { ok: true, data: list };
    },

    async saveVersion(snapshot) {
      if (!isMinimalValidStoredProject(snapshot.project)) {
        return { ok: false, error: 'Invalid version snapshot.' };
      }
      versions.set(snapshot.id, {
        ...snapshot,
        project: cloneProjectForStorage(snapshot.project),
      });
      const matching = Array.from(versions.values())
        .filter((v) => v.projectId === snapshot.projectId)
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      for (const extra of matching.slice(MAX_VERSIONS_PER_PROJECT)) {
        versions.delete(extra.id);
      }
      return { ok: true };
    },

    async deleteVersionsForProject(projectId) {
      for (const [id, snap] of versions.entries()) {
        if (snap.projectId === projectId) {
          versions.delete(id);
        }
      }
      return { ok: true };
    },

    async getMeta(key) {
      const val = meta.get(key);
      return {
        ok: true,
        data: (val !== undefined ? val : null) as PersistedAppMetaMap[typeof key] | null,
      };
    },

    async setMeta(key, value) {
      meta.set(key, JSON.parse(JSON.stringify(value)));
      return { ok: true };
    },
  };
}

let fallbackSessionDriver: PersistenceDriver | null = null;

export function setPersistenceDriverForTesting(driver: PersistenceDriver | null): void {
  customDriverOverride = driver;
}

export function getActivePersistenceDriver(): PersistenceDriver {
  if (customDriverOverride) return customDriverOverride;
  if (isIndexedDbAvailable()) return nativeIndexedDbDriver;
  if (!fallbackSessionDriver) {
    fallbackSessionDriver = createInMemoryPersistenceDriver();
  }
  return fallbackSessionDriver;
}

export function buildProjectVersionSnapshot(
  project: NetworkProject,
  reason: ProjectVersionReason,
  label?: string,
): ProjectVersionSnapshot {
  const savedAt = new Date().toISOString();
  return {
    id: createId('ver'),
    projectId: project.metadata.id,
    savedAt,
    reason,
    label,
    deviceCount: project.devices.length,
    connectionCount: project.connections.length,
    project: cloneProjectForStorage(project),
  };
}

export async function loadAllProjectsFromDb(): Promise<
  StorageOperationResult<NetworkProject[]>
> {
  return getActivePersistenceDriver().loadAllProjects();
}

export async function saveProjectToDb(
  project: NetworkProject,
): Promise<StorageOperationResult<void>> {
  return getActivePersistenceDriver().saveProject(project);
}

export async function deleteProjectFromDb(
  projectId: string,
): Promise<StorageOperationResult<void>> {
  return getActivePersistenceDriver().deleteProject(projectId);
}

export async function loadProjectVersionsFromDb(
  projectId: string,
): Promise<StorageOperationResult<ProjectVersionSnapshot[]>> {
  return getActivePersistenceDriver().loadVersions(projectId);
}

export async function saveProjectVersionToDb(
  project: NetworkProject,
  reason: ProjectVersionReason,
  label?: string,
): Promise<StorageOperationResult<ProjectVersionSnapshot>> {
  const snapshot = buildProjectVersionSnapshot(project, reason, label);
  const res = await getActivePersistenceDriver().saveVersion(snapshot);
  if (!res.ok) {
    return { ok: false, error: res.error };
  }
  return { ok: true, data: snapshot };
}

export async function getAppMetaFromDb<K extends keyof PersistedAppMetaMap>(
  key: K,
): Promise<StorageOperationResult<PersistedAppMetaMap[K] | null>> {
  return getActivePersistenceDriver().getMeta(key);
}

export async function setAppMetaInDb<K extends keyof PersistedAppMetaMap>(
  key: K,
  value: PersistedAppMetaMap[K],
): Promise<StorageOperationResult<void>> {
  return getActivePersistenceDriver().setMeta(key, value);
}
