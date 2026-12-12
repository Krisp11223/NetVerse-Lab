import type { DeviceCategory, DeviceModel } from '../../types';

export const DEVICES_FEATURE_ID = 'devices' as const;

export interface DeviceCatalogFilter {
  category?: DeviceCategory | 'all';
  searchQuery?: string;
}

export type DeviceModelRegistry = ReadonlyArray<DeviceModel>;

export * from './catalog';
export * from './deviceConfig';
export * from './factory';
