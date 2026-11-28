"use client";

import type { Session } from "@supabase/supabase-js";
import { useEffect } from "react";
import { localRepository, setRepository } from "@/lib/data";
import { createSyncedRepository, type SyncedRepository } from "@/lib/data/synced-repository";
import { getSupabase } from "@/lib/supabase/client";
import { useAuth } from "@/store/useAuth";
import { useUniverseStore } from "@/store/useUniverseStore";

/**
 * Decides where data lives: this browser only (signed out) or your account (signed in),
 * and switches cleanly when you sign in or out.
 */
export function AuthProvider() {
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setRepository(localRepository);
      useAuth.getState().set({ status: "local" });
      return;
    }

    let currentUser: string | null | undefined;
    let synced: SyncedRepository | null = null;

    const handle = (session: Session | null) => {
      const uid = session?.user.id ?? null;
      if (uid === currentUser) return;
      currentUser = uid;
      synced?.dispose();
      synced = null;
      if (uid) {
        synced = createSyncedRepository(sb, uid, (change) => useUniverseStore.getState().applyRemote(change));
        setRepository(synced);
        useAuth.getState().set({ status: "signed-in", userId: uid, email: session?.user.email ?? null, sync: "idle" });
      } else {
        setRepository(localRepository);
        useAuth.getState().set({ status: "local", userId: null, email: null, sync: "idle", pending: 0 });
      }
      void useUniverseStore.getState().reload();
    };

    // If Supabase sent the email link to the site root instead of /auth/callback, finish sign-in here.
    const url = new URL(window.location.href);
    const code = url.searchParams.get("code");
    const finishLink = code
      ? sb.auth.exchangeCodeForSession(code).finally(() => {
          url.searchParams.delete("code");
          window.history.replaceState(null, "", url.pathname + url.search + url.hash);
        })
      : Promise.resolve();

    void finishLink.then(() => sb.auth.getSession()).then(({ data }) => handle(data.session));
    const { data } = sb.auth.onAuthStateChange((_event, session) => handle(session));
    return () => {
      data.subscription.unsubscribe();
      synced?.dispose();
    };
  }, []);

  return null;
}
