/** Supabase is optional: without these env vars the app runs local-only (IndexedDB). */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const supabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Sign-in is handled by Clerk (Google + GitHub). Without its key the app stays local-only too. */
export const CLERK_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
export const clerkConfigured = Boolean(CLERK_PUBLISHABLE_KEY);

/** Accounts + sync need both: Clerk says who you are, Supabase stores your data. */
export const syncConfigured = supabaseConfigured && clerkConfigured;
