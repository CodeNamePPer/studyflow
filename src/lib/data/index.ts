import { dexieRepository } from "./dexie-repository";
import type { Repository } from "./repository";

/**
 * The active storage backend.
 * - signed out (or Supabase not configured): local IndexedDB only
 * - signed in: synced repository (cache + outbox + realtime), set by <AuthProvider/>
 * Nothing loads until the auth check has picked one, so data never flashes from the wrong place.
 */
let active: Repository = dexieRepository;
let resolveReady: () => void = () => {};
let isReady = false;

export const repositoryReady = new Promise<void>((resolve) => {
  resolveReady = resolve;
});

export function getRepository(): Repository {
  return active;
}

export function setRepository(repo: Repository) {
  active = repo;
  if (!isReady) {
    isReady = true;
    resolveReady();
  }
}

/** This browser's own data, even while signed in (used to move it into an account). */
export const localRepository = dexieRepository;

export type { Repository };
