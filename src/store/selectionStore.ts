import { create } from 'zustand';

export interface SelectionState {
  selectedDeviceIds: string[];
  primarySelectedDeviceId: string | null;
  selectedConnectionId: string | null;
  selectDevice: (deviceId: string | null) => void;
  selectDevices: (deviceIds: string[]) => void;
  toggleDeviceSelection: (deviceId: string) => void;
  selectConnection: (connectionId: string | null) => void;
  clearSelection: () => void;
}

export const useSelectionStore = create<SelectionState>()((set) => ({
  selectedDeviceIds: [],
  primarySelectedDeviceId: null,
  selectedConnectionId: null,
  selectDevice: (deviceId) =>
    set({
      selectedDeviceIds: deviceId ? [deviceId] : [],
      primarySelectedDeviceId: deviceId,
      selectedConnectionId: null,
    }),
  selectDevices: (deviceIds) =>
    set({
      selectedDeviceIds: deviceIds,
      primarySelectedDeviceId: deviceIds.length > 0 ? deviceIds[0] : null,
      selectedConnectionId: null,
    }),
  toggleDeviceSelection: (deviceId) =>
    set((state) => {
      const exists = state.selectedDeviceIds.includes(deviceId);
      const nextIds = exists
        ? state.selectedDeviceIds.filter((id) => id !== deviceId)
        : [...state.selectedDeviceIds, deviceId];
      return {
        selectedDeviceIds: nextIds,
        primarySelectedDeviceId: nextIds.length > 0 ? nextIds[nextIds.length - 1] : null,
        selectedConnectionId: null,
      };
    }),
  selectConnection: (connectionId) =>
    set({
      selectedDeviceIds: [],
      primarySelectedDeviceId: null,
      selectedConnectionId: connectionId,
    }),
  clearSelection: () =>
    set({
      selectedDeviceIds: [],
      primarySelectedDeviceId: null,
      selectedConnectionId: null,
    }),
}));
