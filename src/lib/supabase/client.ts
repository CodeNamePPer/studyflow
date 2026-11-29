"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL, supabaseConfigured } from "./config";

/** Returns the signed-in user's Clerk session token, or null when signed out. */
export type TokenGetter = () => Promise<string | null>;

/**
 * Browser client that sends the Clerk session token with every request (Supabase's Clerk
 * third-party auth). Supabase verifies it, and RLS reads the Clerk user id from auth.jwt()->>'sub'.
 * Create one per signed-in user; Supabase Auth itself is not used.
 */
export function createSupabase(getToken: TokenGetter): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    accessToken: getToken,
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
