"use client";

import type { BackupFile } from "@/lib/types";
import { useUniverseStore } from "@/store/useUniverseStore";
import { getRepository, localRepository } from "./index";

/** Projects and Inbox tasks saved in this browser (before signing in) that aren't in the account yet. */
export async function localOnlyData(accountProjectIds: Set<string>, accountTaskIds: Set<string>): Promise<BackupFile> {
  const data = await localRepository.exportAll();
  const universes = data.universes.filter((u) => !accountProjectIds.has(u.id));
  const ids = new Set(universes.map((u) => u.id));
  return {
    ...data,
    universes,
    nodes: data.nodes.filter((n) =>
      n.universeId === null || (n.universeId as unknown) === "" ? !accountTaskIds.has(n.id) : ids.has(n.universeId),
    ),
    edges: data.edges.filter((e) => ids.has(e.universeId)),
  };
}

/** How much a local-only backup holds, for the prompt text. */
export const countLocal = (d: BackupFile) => ({
  projects: d.universes.length,
  inbox: d.nodes.filter((n) => !n.universeId).length,
  tasks: d.nodes.filter((n) => n.kind === "task").length,
});

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "2 projects and 3 Inbox items" */
export function describeLocal(d: BackupFile) {
  const c = countLocal(d);
  return [c.projects && plural(c.projects, "project"), c.inbox && plural(c.inbox, "Inbox item")].filter(Boolean).join(" and ");
}

/** Copy them into the signed-in account. The browser copy stays untouched as a backup. */
export async function copyIntoAccount(data: BackupFile) {
  await getRepository().importAll(data, "merge");
  await useUniverseStore.getState().reload();
}
