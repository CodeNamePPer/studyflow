import type { Repository } from "./repository";
import { dexieRepository } from "./dexie-repository";

/**
 * Pick the storage backend. Today only "local" (IndexedDB) exists.
 * To add Supabase: implement Repository in ./supabase-repository.ts and
 * return it here when NEXT_PUBLIC_DATA_BACKEND === "supabase".
 */
export function getRepository(): Repository {
  const backend = process.env.NEXT_PUBLIC_DATA_BACKEND ?? "local";
  switch (backend) {
    case "local":
    default:
      return dexieRepository;
  }
}

export type { Repository };
