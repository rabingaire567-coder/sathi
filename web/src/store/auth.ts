import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { User } from '../lib/types';

interface Badges {
  notifications: number;
  messages: number;
  friendRequests: number;
  unreadConversations: number;
}

interface AuthState {
  token: string | null;
  user: User | null;
  badges: Badges;
  setAuth: (token: string, user: User) => void;
  setUser: (user: User | null) => void;
  setBadges: (badges: Partial<Badges>) => void;
  logout: () => void;
}

const emptyBadges: Badges = {
  notifications: 0,
  messages: 0,
  friendRequests: 0,
  unreadConversations: 0,
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      badges: emptyBadges,
      setAuth: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      setBadges: (badges) => set((state) => ({ badges: { ...state.badges, ...badges } })),
      logout: () => set({ token: null, user: null, badges: emptyBadges }),
    }),
    {
      name: 'sathi-auth',
      partialize: (state) => ({ token: state.token, user: state.user, badges: state.badges }),
    },
  ),
);
