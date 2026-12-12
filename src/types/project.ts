import type { Device } from './device';
import type { Connection } from './topology';

export type ProjectDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert';

export type ProjectSaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';

export type ProjectVersionReason =
  | 'manual'
  | 'autosave'
  | 'import'
  | 'template'
  | 'pre-restore';

export interface ProjectAnnotation {
  id: string;
  text: string;
  x: number;
  y: number;
  width?: number;
  tone?: 'slate' | 'sky' | 'amber' | 'emerald';
}

export interface ProjectMetadata {
  id: string;
  name: string;
  description: string;
  author?: string;
  tags: string[];
  difficulty?: ProjectDifficulty;
  createdAt: string;
  updatedAt: string;
  version: string;
  schemaVersion: number;
  templateId?: string;
}

export interface WorkspaceViewport {
  zoom: number;
  panX: number;
  panY: number;
}

export interface NetworkProject {
  metadata: ProjectMetadata;
  devices: Device[];
  connections: Connection[];
  viewport?: WorkspaceViewport;
  notes?: string;
  annotations?: ProjectAnnotation[];
}

export interface ProjectVersionSnapshot {
  id: string;
  projectId: string;
  savedAt: string;
  reason: ProjectVersionReason;
  label?: string;
  deviceCount: number;
  connectionCount: number;
  project: NetworkProject;
}
