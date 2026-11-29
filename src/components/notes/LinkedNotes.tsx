"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { NotebookPen, Plus, X } from "lucide-react";
import { useMemo } from "react";
import { byRecent } from "@/lib/notes";
import type { Note, TaskNode } from "@/lib/types";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";
import { LinkPicker } from "./parts";

/** Notes attached to a task (the task's own page stays below, as before). */
export function LinkedNotes({ node }: { node: TaskNode }) {
  const t = useT();
  const router = useRouter();
  const notes = useUniverseStore((s) => s.notes);
  const noteLinks = useUniverseStore((s) => s.noteLinks);
  const universes = useUniverseStore((s) => s.universes);
  const { linkNote, unlinkNote, createNote } = useUniverseStore.getState();

  const linked = useMemo(
    () =>
      Object.values(noteLinks)
        .filter((l) => l.taskId === node.id)
        .map((l) => notes[l.noteId])
        .filter((n): n is Note => !!n)
        .sort(byRecent),
    [noteLinks, notes, node.id],
  );
  const candidates = useMemo(() => {
    const linkedIds = new Set(linked.map((n) => n.id));
    return Object.values(notes)
      .filter((n) => !linkedIds.has(n.id))
      .sort((a, b) => Number(b.spaceId === node.universeId) - Number(a.spaceId === node.universeId) || byRecent(a, b));
  }, [notes, linked, node.universeId]);

  return (
    <section aria-labelledby={`notes-of-${node.id}`} className="mb-5">
      <p id={`notes-of-${node.id}`} className="mb-1.5 text-xs font-semibold">
        {t("Linked notes")}
      </p>
      {linked.length > 0 && (
        <ul className="mb-1.5 space-y-1">
          {linked.map((n) => (
            <li key={n.id} className="flex items-center gap-1 rounded-md border border-line pl-2.5 pr-1">
              <NotebookPen size={14} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
              <Link href={`/notes/${n.id}`} className="min-w-0 flex-1 truncate py-2 text-sm hover:underline">
                {n.title || t("Untitled note")}
              </Link>
              <button
                type="button"
                aria-label={t("Unlink “{title}”", { title: n.title || t("Untitled note") })}
                title={t("Unlink")}
                onClick={() => void unlinkNote(n.id, node.id)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded text-muted hover:bg-ink/5 hover:text-ink"
              >
                <X size={14} strokeWidth={2} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-start gap-1">
        <div className="min-w-0 flex-1">
          <LinkPicker
            items={candidates.map((n) => ({
              id: n.id,
              label: n.title || t("Untitled note"),
              sub: n.spaceId ? universes[n.spaceId]?.name : t("Not filed"),
              color: n.spaceId ? (universes[n.spaceId]?.color ?? "") : "",
            }))}
            onPick={(noteId) => void linkNote(noteId, node.id)}
            buttonLabel={t("Link a note")}
            placeholder={t("Find a note")}
            emptyLabel={t("No notes match.")}
          />
        </div>
        <button
          type="button"
          onClick={async () => {
            const id = await createNote({
              spaceId: node.universeId,
              kind: node.taskType === "assignment" ? "assignment" : "general",
              title: node.title,
              taskId: node.id,
            });
            router.push(`/notes/${id}`);
          }}
          className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-muted hover:bg-ink/5 hover:text-ink"
        >
          <Plus size={15} strokeWidth={2} /> {t("New note")}
        </button>
      </div>
    </section>
  );
}
