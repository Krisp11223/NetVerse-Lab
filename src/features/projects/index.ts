import type { NetworkProject, ProjectMetadata } from '../../types';

export const PROJECTS_FEATURE_ID = 'projects' as const;

export interface ProjectSummaryView {
  metadata: ProjectMetadata;
  deviceCount: number;
  connectionCount: number;
}

export type ProjectTemplateLoader = () => Promise<NetworkProject>;

export * from './networkTemplates';
export * from './projectSerializer';
