import type { NetworkProject, ProjectMetadata } from '../types';
import { cloudSyncService } from './cloudSyncService';
import {
  deleteProjectFromDb,
  getActivePersistenceDriver,
  isIndexedDbAvailable,
  loadAllProjectsFromDb,
  saveProjectToDb,
} from './indexedDbStorage';

export type ProjectStorageBackend = 'indexeddb' | 'memory-fallback';

export interface ProjectPersistenceStatus {
  backend: ProjectStorageBackend;
  indexedDbReady: boolean;
  cloudSyncConnected: boolean;
  label: string;
  notice: string;
}

export interface ProjectPersistenceAdapter {
  readonly backend: ProjectStorageBackend;
  listProjects: () => Promise<ProjectMetadata[]>;
  loadProject: (projectId: string) => Promise<NetworkProject | null>;
  saveProject: (project: NetworkProject) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
}

export function getProjectPersistenceStatus(): ProjectPersistenceStatus {
  const driver = getActivePersistenceDriver();
  const indexedDbReady = isIndexedDbAvailable();
  const cloudStatus = cloudSyncService.getStatus();

  if (indexedDbReady && driver.backendName === 'indexeddb') {
    return {
      backend: 'indexeddb',
      indexedDbReady: true,
      cloudSyncConnected: cloudStatus.connected,
      label: 'IndexedDB Local Storage · Cloud Not Connected',
      notice:
        'Projects, device positions, interface configs, cables, annotations, and version recovery snapshots persist locally in IndexedDB across refreshes. Cloud synchronization is not connected.',
    };
  }

  return {
    backend: 'memory-fallback',
    indexedDbReady: false,
    cloudSyncConnected: cloudStatus.connected,
    label: 'Session Fallback (IndexedDB Unavailable)',
    notice:
      'IndexedDB is unavailable in this browser context. Active session editing continues normally; export JSON files to back up your topology.',
  };
}

export const PROJECT_PERSISTENCE_STATUS: ProjectPersistenceStatus =
  getProjectPersistenceStatus();

export const localIndexedDbPersistenceAdapter: ProjectPersistenceAdapter = {
  backend: getActivePersistenceDriver().backendName,
  async listProjects() {
    const res = await loadAllProjectsFromDb();
    return (res.data ?? []).map((p) => p.metadata);
  },
  async loadProject(projectId) {
    const res = await loadAllProjectsFromDb();
    return res.data?.find((p) => p.metadata.id === projectId) ?? null;
  },
  async saveProject(project) {
    const res = await saveProjectToDb(project);
    if (!res.ok) {
      throw new Error(res.error ?? 'Failed to save project.');
    }
  },
  async deleteProject(projectId) {
    const res = await deleteProjectFromDb(projectId);
    if (!res.ok) {
      throw new Error(res.error ?? 'Failed to delete project.');
    }
  },
};
