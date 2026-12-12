export const ENGINEERING_TOOLS_FEATURE_ID = 'engineering-tools' as const;

export type EngineeringToolSuite =
  | 'ip-addressing'
  | 'network-planning'
  | 'learning-utilities'
  | 'fiber-engineering';

export * from './ipCalculators';
export * from './planningTools';
export * from './learningUtilities';
export * from './fiberTools';
