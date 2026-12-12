export type WorkspaceTool = 'select' | 'pan' | 'move' | 'connect' | 'delete';

export type WorkspacePanelId = 'palette' | 'inspector' | 'bottom';

export type InspectorTabId =
  | 'overview'
  | 'interfaces'
  | 'configuration'
  | 'routing'
  | 'services'
  | 'cli'
  | 'logs';

export type BottomPanelTabId =
  | 'cli-console'
  | 'packet-simulation'
  | 'packet-inspector'
  | 'traffic-generator'
  | 'event-log'
  | 'fault-scenarios'
  | 'simulation-timeline';

export type DeviceConfigTabId =
  | 'physical'
  | 'config'
  | 'interfaces'
  | 'cli'
  | 'routing'
  | 'services'
  | 'logs';

