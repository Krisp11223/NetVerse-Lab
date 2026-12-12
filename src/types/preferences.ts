export type ApplicationTheme = 'dark' | 'light' | 'system';

export type GridStyle = 'dots' | 'lines' | 'none';

export interface UserPreferences {
  theme: ApplicationTheme;
  showGrid: boolean;
  gridStyle: GridStyle;
  snapToGrid: boolean;
  gridSizePx: number;
  showInterfaceLabels: boolean;
  showLinkMetrics: boolean;
  reducedMotion: boolean;
  autoSave: boolean;
  autoSaveDelayMs: number;
}
