"use client";

import { useAuth as useClerkAuth, useUser } from "@clerk/nextjs";
import { useEffect, useRef } from "react";
import { localRepository, setRepository } from "@/lib/data";
import { createSyncedRepository, type SyncedRepository } from "@/lib/data/synced-repository";
import { createSupabase, type TokenGetter } from "@/lib/supabase/client";
import { syncConfigured } from "@/lib/supabase/config";
import { useAuth } from "@/store/useAuth";
import { useUniverseStore } from "@/store/useUniverseStore";

/**
 * Decides where data lives: this browser only (signed out) or your account (signed in),
 * and switches cleanly when you sign in or out.
 */
export function AuthProvider() {
  return syncConfigured ? <ClerkSync /> : <LocalOnly />;
}

function LocalOnly() {
  useEffect(() => {
    setRepository(localRepository);
    useAuth.getState().set({ status: "local" });
    void useUniverseStore.getState().reload();
  }, []);
  return null;
}

/** Follows the Clerk session and points the data layer at that user's Supabase rows. */
function ClerkSync() {
  const { isLoaded, isSignedIn, userId, getToken } = useClerkAuth();
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? null;

  // getToken changes identity between renders; the Supabase client should always use the latest one.
  const tokenRef = useRef(getToken);
  useEffect(() => {
    tokenRef.current = getToken;
  }, [getToken]);

  const uid = isLoaded ? (isSignedIn ? userId : null) : undefined;

  useEffect(() => {
    if (uid === undefined) return; // Clerk still loading
    let synced: SyncedRepository | null = null;
    if (uid) {
      const tokens: TokenGetter = () => tokenRef.current();
      const sb = createSupabase(tokens);
      if (sb) {
        synced = createSyncedRepository(sb, uid, (change) => useUniverseStore.getState().applyRemote(change));
        setRepository(synced);
        useAuth.getState().set({ status: "signed-in", userId: uid, sync: "idle" });
      }
    } else {
      setRepository(localRepository);
      useAuth.getState().set({ status: "local", userId: null, email: null, sync: "idle", pending: 0 });
    }
    void useUniverseStore.getState().reload();
    return () => synced?.dispose();
  }, [uid]);

  useEffect(() => {
    if (uid) useAuth.getState().set({ email });
  }, [uid, email]);

  return null;
}
