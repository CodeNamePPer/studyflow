"use client";

import { tr } from "@/lib/i18n/useT";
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

/** "2 projects and 3 Inbox items" */
export function describeLocal(d: BackupFile) {
  const c = countLocal(d);
  return [
    c.projects && tr(c.projects === 1 ? "{n} project" : "{n} projects", { n: c.projects }),
    c.inbox && tr(c.inbox === 1 ? "{n} Inbox item" : "{n} Inbox items", { n: c.inbox }),
  ]
    .filter(Boolean)
    .join(tr(" and "));
}

/** Copy them into the signed-in account. The browser copy stays untouched as a backup. */
export async function copyIntoAccount(data: BackupFile) {
  const repo = getRepository();
  await repo.importAll(data, "merge");
  // PDF files aren't part of the backup data: send the ones this browser has
  for (const asset of data.pdfAssets ?? []) {
    const file = await localRepository.getPdfBlob(asset.id);
    if (file) await repo.putPdf(asset, file);
  }
  const seenImages = new Set<string>();
  for (const page of data.notebookPages ?? []) {
    for (const item of page.items ?? []) {
      if (item.kind !== "image" || seenImages.has(item.imageId)) continue;
      seenImages.add(item.imageId);
      const blob = await localRepository.getImageBlob(item.imageId);
      if (blob) await repo.putImage(item.imageId, page.noteId, blob);
    }
  }
  await useUniverseStore.getState().reload();
}
