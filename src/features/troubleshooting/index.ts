export const TROUBLESHOOTING_FEATURE_ID = 'troubleshooting' as const;

export type DiagnosticSeverity = 'info' | 'warning' | 'critical';

export interface DiagnosticCheckDescriptor {
  id: string;
  title: string;
  severity: DiagnosticSeverity;
}
