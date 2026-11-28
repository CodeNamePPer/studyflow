"use client";

import type { BackupFile } from "@/lib/types";
import { useUniverseStore } from "@/store/useUniverseStore";
import { getRepository, localRepository } from "./index";

/** Projects saved in this browser (before signing in) that aren't in the account yet. */
export async function localOnlyData(accountProjectIds: Set<string>): Promise<BackupFile> {
  const data = await localRepository.exportAll();
  const universes = data.universes.filter((u) => !accountProjectIds.has(u.id));
  const ids = new Set(universes.map((u) => u.id));
  return {
    ...data,
    universes,
    nodes: data.nodes.filter((n) => ids.has(n.universeId)),
    edges: data.edges.filter((e) => ids.has(e.universeId)),
  };
}

/** Copy them into the signed-in account. The browser copy stays untouched as a backup. */
export async function copyIntoAccount(data: BackupFile) {
  await getRepository().importAll(data, "merge");
  await useUniverseStore.getState().reload();
}
