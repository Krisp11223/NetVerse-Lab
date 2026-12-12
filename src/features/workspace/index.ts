import type { WorkspacePanelId, WorkspaceTool } from '../../types';

export const WORKSPACE_FEATURE_ID = 'workspace' as const;

export interface WorkspaceModuleConfig {
  defaultTool: WorkspaceTool;
  availablePanels: WorkspacePanelId[];
}

export const WORKSPACE_MODULE_CONFIG: WorkspaceModuleConfig = {
  defaultTool: 'select',
  availablePanels: ['palette', 'inspector', 'bottom'],
};

export * from './connectionRules';
export * from './coordinates';
export * from './topologyOps';
