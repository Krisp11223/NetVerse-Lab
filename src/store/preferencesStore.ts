import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ApplicationTheme, UserPreferences } from '../types';

export interface PreferencesState {
  preferences: UserPreferences;
  setTheme: (theme: ApplicationTheme) => void;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  resetPreferences: () => void;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'dark',
  showGrid: true,
  gridStyle: 'dots',
  snapToGrid: true,
  gridSizePx: 24,
  showInterfaceLabels: true,
  showLinkMetrics: false,
  reducedMotion: false,
  autoSave: true,
  autoSaveDelayMs: 1200,
};

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      preferences: DEFAULT_USER_PREFERENCES,
      setTheme: (theme) =>
        set((state) => ({
          preferences: { ...state.preferences, theme },
        })),
      updatePreferences: (patch) =>
        set((state) => ({
          preferences: { ...state.preferences, ...patch },
        })),
      resetPreferences: () => set({ preferences: DEFAULT_USER_PREFERENCES }),
    }),
    {
      name: 'netverse-preferences',
      merge: (persistedState, currentState) => {
        const persisted = persistedState as Partial<PreferencesState> | undefined;
        return {
          ...currentState,
          preferences: {
            ...DEFAULT_USER_PREFERENCES,
            ...(persisted?.preferences ?? {}),
          },
        };
      },
    },
  ),
);
