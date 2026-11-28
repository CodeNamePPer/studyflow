"use client";

import { create } from "zustand";

/**
 * local     = no account; data lives only in this browser (IndexedDB)
 * signed-in = Supabase account; data syncs between devices
 */
export type AuthStatus = "loading" | "local" | "signed-in";
export type SyncState = "idle" | "syncing" | "offline" | "error";

interface AuthState {
  status: AuthStatus;
  userId: string | null;
  email: string | null;
  sync: SyncState;
  pending: number;
  set: (patch: Partial<Omit<AuthState, "set">>) => void;
}

export const useAuth = create<AuthState>((set) => ({
  status: "loading",
  userId: null,
  email: null,
  sync: "idle",
  pending: 0,
  set: (patch) => set(patch),
}));
