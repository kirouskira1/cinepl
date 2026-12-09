import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface Profile {
  id: number;
  user_id?: number;
  name: string;
  username?: string | null;
  avatar_id?: number | null;
  avatar_url?: string | null;
  is_kids?: boolean;
  allow_adult?: boolean;
  has_pin?: boolean;
  in_use?: boolean;
  pin?: string | null;
}

export interface User {
  id: number;
  name: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  profile: Profile | null;
  setAuth: (user: User, token: string, profile: Profile | null) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      profile: null,
      setAuth: (user, token, profile) => set({ user, token, profile }),
    }),
    {
      name: 'cinepl-curated-session',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        profile: state.profile,
      }),
    },
  ),
);
