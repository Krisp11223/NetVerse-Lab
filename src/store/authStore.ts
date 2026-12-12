import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AuthSessionMode = 'unauthenticated' | 'guest' | 'authenticated';

export interface AuthUserProfile {
  id: string;
  email: string;
  fullName: string;
}

export interface AuthState {
  mode: AuthSessionMode;
  user: AuthUserProfile | null;
  guestStartedAt: string | null;
  enterAsGuest: () => void;
  exitGuestSession: () => void;
  signOut: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      mode: 'unauthenticated',
      user: null,
      guestStartedAt: null,
      enterAsGuest: () =>
        set({
          mode: 'guest',
          user: null,
          guestStartedAt: new Date().toISOString(),
        }),
      exitGuestSession: () =>
        set({
          mode: 'unauthenticated',
          user: null,
          guestStartedAt: null,
        }),
      signOut: () =>
        set({
          mode: 'unauthenticated',
          user: null,
          guestStartedAt: null,
        }),
    }),
    {
      name: 'netverse-auth-session',
      partialize: (state) => ({
        mode: state.mode === 'guest' ? 'guest' : 'unauthenticated',
        guestStartedAt: state.mode === 'guest' ? state.guestStartedAt : null,
      }),
    },
  ),
);
