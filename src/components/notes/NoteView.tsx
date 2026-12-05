"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { ArrowLeft, History, Image as ImageIcon, Link2, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NotebookView } from "@/components/notebook/NotebookView";
import { NodePanel } from "@/components/panel/NodePanel";
import type { SaveStatus } from "@/components/panel/NoteEditor";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { describeWhen } from "@/lib/time";
import type { TaskNode } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { tr, useT } from "@/lib/i18n/useT";
import { CoverPickerDialog } from "./NoteCover";
import { KindSelect, LinkPicker, SaveIndicator, SpaceSelect } from "./parts";

const NoteEditor = dynamic(() => import("@/components/panel/NoteEditor"), {
  ssr: false,
  loading: () => <p className="py-6 text-sm text-muted">{tr("Opening note…")}</p>,
});

export function NoteView() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const ready = useUniverseStore((s) => s.ready);
  const openHistory = useUI((s) => s.openHistory);
  const note = useUniverseStore((s) => s.notes[id]);
  const universes = useUniverseStore((s) => s.universes);
  const { loadNote, updateNote, deleteNote } = useUniverseStore.getState();

  // the content lives outside the store: load it once per text note
  const [loaded, setLoaded] = useState<{ id: string; content: unknown[] | null } | null>(null);
  const exists = !!note;
  const isNotebook = note?.format === "notebook";
  useEffect(() => {
    if (!ready || !exists || isNotebook) return;
    let live = true;
    void loadNote(id).then((full) => live && setLoaded({ id, content: full?.content ?? null }));
    return () => {
      live = false;
    };
  }, [ready, exists, isNotebook, id, loadNote]);

  const [status, setStatus] = useState<SaveStatus | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [confirmTask, setConfirmTask] = useState<string | null>(null);
  const opened = useUniverseStore((s) => (openTask ? s.nodes[openTask] : undefined));

  // title: saved 400 ms after typing stops, and right away when leaving
  const [title, setTitle] = useState<string | null>(null);
  // moving from one note to another keeps this component: start fresh
  const [prevId, setPrevId] = useState(id);
  if (prevId !== id) {
    setPrevId(id);
    setTitle(null);
    setStatus(null);
    setOpenTask(null);
  }
  const pendingTitle = useRef<string | null>(null);
  useEffect(() => {
    if (title === null || !note || title === note.title) return;
    pendingTitle.current = title;
    const timer = setTimeout(() => {
      pendingTitle.current = null;
      void updateNote(id, { title }).then(() => setStatus("saved"));
    }, 400);
    return () => clearTimeout(timer);
  }, [title, note, id, updateNote]);
  useEffect(
    () => () => {
      if (pendingTitle.current === null) return;
      void updateNote(id, { title: pendingTitle.current });
      pendingTitle.current = null;
    },
    [id, updateNote],
  );
  // hidden by a navigation (the page stays alive): load the note again when it's shown, it may have changed
  useLayoutEffect(
    () => () => {
      setLoaded(null);
      setTitle(null);
      setStatus(null);
    },
    [],
  );

  const saveContent = useCallback((doc: unknown[]) => updateNote(id, { content: doc }), [updateNote, id]);

  if (ready && !note) {
    return (
      <div className="mx-auto max-w-[760px] px-5 pt-14 text-center sm:px-8">
        <p className="text-[15px]">{t("This note doesn’t exist anymore.")}</p>
        <Link href="/notes" className="mt-3 inline-block text-sm text-muted underline">
          {t("Back to Notes")}
        </Link>
      </div>
    );
  }
  if (!note) return <div className="min-h-dvh" />;

  const space = note.spaceId ? universes[note.spaceId] : undefined;

  const overlays = (
    <>
      <div className="pointer-events-none fixed inset-y-0 right-0 z-40 flex lg:z-30">
        <AnimatePresence>
          {opened && (
            <NodePanel
              node={opened}
              universe={opened.universeId ? universes[opened.universeId] : undefined}
              blocked={false}
              autoFocusTitle={false}
              onClose={() => setOpenTask(null)}
              onOpen={setOpenTask}
              onDelete={() => setConfirmTask(opened.id)}
            />
          )}
        </AnimatePresence>
      </div>

      <ConfirmDialog
        open={!!confirmTask}
        title={t("Delete task?")}
        message={t("Deleted tasks can’t be brought back.")}
        confirmLabel={t("Delete")}
        onClose={() => setConfirmTask(null)}
        onConfirm={async () => {
          if (!confirmTask) return;
          setOpenTask(null);
          await useUniverseStore.getState().deleteNodes([confirmTask]);
          toast(t("Task deleted"));
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        title={isNotebook ? t("Delete notebook?") : t("Delete note?")}
        message={t("“{title}” will be deleted. This can’t be undone.", {
          title: note.title || (isNotebook ? t("Untitled notebook") : t("Untitled note")),
        })}
        confirmLabel={t("Delete")}
        onClose={() => setConfirmDelete(false)}
        onConfirm={async () => {
          router.push(space ? `/notes?space=${space.id}` : "/notes");
          await deleteNote(id);
          toast(isNotebook ? t("Notebook deleted") : t("Note deleted"));
        }}
      />
      <CoverPickerDialog open={coverOpen} note={note} space={space} onClose={() => setCoverOpen(false)} />
    </>
  );

  if (isNotebook) {
    return (
      <>
        <NotebookView
          note={note}
          space={space}
          details={
            <>
              <div className="space-y-2">
                <KindSelect value={note.kind} onChange={(kind) => void updateNote(id, { kind })} />
                <SpaceSelect
                  value={note.spaceId ?? ""}
                  onChange={(v) => void updateNote(id, { spaceId: v || null })}
                  ariaLabel={t("Subject or project")}
                  className="w-full"
                />
                <Button size="sm" variant="ghost" onClick={() => setCoverOpen(true)}>
                  <ImageIcon size={15} strokeWidth={2} /> {t("Cover settings…")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => openHistory({ entityType: "note", entityId: id, title: note.title })}>
                  <History size={15} strokeWidth={2} /> {t("History")}
                </Button>
              </div>
              <LinkedTasks noteId={id} spaceId={note.spaceId} onOpen={setOpenTask} />
              <div className="border-t border-line pt-4">
                <Button size="sm" variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
                  <Trash2 size={15} strokeWidth={2} /> {t("Delete notebook")}
                </Button>
              </div>
            </>
          }
        />
        {overlays}
      </>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1080px] px-5 pb-24 pt-12 sm:px-8 lg:pt-10">
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/notes" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft size={16} strokeWidth={2} /> {t("Notes")}
        </Link>
        {space && (
          <Link
            href={space.type === "subject" ? `/subjects/${space.id}` : `/projects/${space.id}`}
            className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted hover:text-ink"
          >
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: space.color }} />
            <span className="truncate">{space.name}</span>
          </Link>
        )}
        <span className="ml-auto">
          <SaveIndicator status={status} />
        </span>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article className="min-w-0">
          <textarea
            rows={1}
            aria-label={t("Note title")}
            placeholder={t("Untitled note")}
            value={title ?? note.title}
            maxLength={200}
            onChange={(e) => {
              setTitle(e.target.value.replace(/\n/g, ""));
              setStatus("saving");
            }}
            className="field-sizing-content mb-3 w-full resize-none overflow-hidden bg-transparent py-1 text-[28px] font-semibold leading-snug tracking-[-0.02em] outline-none placeholder:text-muted/60"
          />
          <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-line pb-4">
            <KindSelect value={note.kind} onChange={(kind) => void updateNote(id, { kind })} />
            <SpaceSelect
              value={note.spaceId ?? ""}
              onChange={(v) => void updateNote(id, { spaceId: v || null })}
              ariaLabel={t("Subject or project")}
              className="max-w-full"
            />
            <Button size="sm" variant="ghost" onClick={() => setCoverOpen(true)}>
              <ImageIcon size={15} strokeWidth={2} /> {t("Cover settings…")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => openHistory({ entityType: "note", entityId: id, title: note.title })}>
              <History size={15} strokeWidth={2} /> {t("History")}
            </Button>
            <Button size="sm" variant="ghost" className="ml-auto text-danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={15} strokeWidth={2} /> {t("Delete")}
            </Button>
          </div>
          {loaded?.id === id ? (
            <NoteEditor key={id} initial={loaded.content} onSave={saveContent} onStatus={setStatus} placeholder={t("Start writing… type / for headings, lists, checklists and more")} />
          ) : (
            <p className="py-6 text-sm text-muted">{t("Opening note…")}</p>
          )}
        </article>

        <aside className="space-y-6 lg:border-l lg:border-line lg:pl-6">
          <LinkedTasks noteId={id} spaceId={note.spaceId} onOpen={setOpenTask} />
        </aside>
      </div>

      {overlays}
    </div>
  );
}

/** Tasks attached to this note, plus the open tasks of its subject/project to attach in one click. */
function LinkedTasks({ noteId, spaceId, onOpen }: { noteId: string; spaceId: string | null; onOpen: (id: string) => void }) {
  const t = useT();
  const nodes = useUniverseStore((s) => s.nodes);
  const noteLinks = useUniverseStore((s) => s.noteLinks);
  const universes = useUniverseStore((s) => s.universes);
  const { linkNote, unlinkNote } = useUniverseStore.getState();
  const use24h = useSettings((s) => s.use24h);

  const linked = useMemo(
    () =>
      Object.values(noteLinks)
        .filter((l) => l.noteId === noteId)
        .map((l) => nodes[l.taskId])
        .filter((n): n is TaskNode => !!n),
    [noteLinks, nodes, noteId],
  );
  const candidates = useMemo(() => {
    const linkedIds = new Set(linked.map((n) => n.id));
    return Object.values(nodes)
      .filter((n) => n.kind === "task" && !linkedIds.has(n.id))
      .sort(
        (a, b) =>
          Number(b.universeId === spaceId) - Number(a.universeId === spaceId) ||
          Number(a.status === "done") - Number(b.status === "done") ||
          b.updatedAt.localeCompare(a.updatedAt),
      );
  }, [nodes, spaceId, linked]);
  const sameSpaceOpen = candidates.filter((n) => spaceId && n.universeId === spaceId && n.status !== "done").slice(0, 5);
  const space = spaceId ? universes[spaceId] : undefined;

  return (
    <>
      <section aria-labelledby="linked-tasks">
        <h2 id="linked-tasks" className="mb-2 text-[15px] font-semibold">
          {t("Linked tasks")}
        </h2>
        {linked.length > 0 ? (
          <ul className="mb-2 space-y-1.5">
            {linked.map((n) => {
              const when = describeWhen(n, use24h);
              return (
                <li key={n.id} className="flex items-center gap-1 rounded-md border border-line bg-paper pl-3 pr-1">
                  <button type="button" onClick={() => onOpen(n.id)} className="min-w-0 flex-1 py-2 text-left">
                    <span className={`block truncate text-sm ${n.status === "done" ? "text-muted line-through" : ""}`}>{n.title}</span>
                    {when && n.status !== "done" && <span className={`block text-xs ${when.overdue ? "text-danger" : "text-muted"}`}>{when.label}</span>}
                  </button>
                  <button
                    type="button"
                    aria-label={t("Unlink “{title}”", { title: n.title })}
                    title={t("Unlink")}
                    onClick={() => void unlinkNote(noteId, n.id)}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded text-muted hover:bg-ink/5 hover:text-ink"
                  >
                    <X size={15} strokeWidth={2} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mb-2 text-sm text-muted">{t("Link the assignment or task this note is for.")}</p>
        )}
        <LinkPicker
          items={candidates.map((n) => ({
            id: n.id,
            label: n.title,
            sub: n.universeId ? universes[n.universeId]?.name : t("Inbox"),
            color: n.universeId ? (universes[n.universeId]?.color ?? "") : "",
          }))}
          onPick={(taskId) => void linkNote(noteId, taskId)}
          buttonLabel={t("Link a task")}
          placeholder={t("Find a task")}
          emptyLabel={t("No tasks match.")}
        />
      </section>

      {space && sameSpaceOpen.length > 0 && (
        <section aria-labelledby="space-tasks">
          <h2 id="space-tasks" className="mb-2 text-[15px] font-semibold">
            {t("Open in {name}", { name: space.name })}
          </h2>
          <ul className="space-y-1">
            {sameSpaceOpen.map((n) => (
              <li key={n.id} className="flex items-center gap-1">
                <button type="button" onClick={() => onOpen(n.id)} className="min-w-0 flex-1 truncate rounded px-2 py-1.5 text-left text-sm hover:bg-sunken">
                  {n.title}
                </button>
                <button
                  type="button"
                  aria-label={t("Link “{title}”", { title: n.title })}
                  title={t("Link to this note")}
                  onClick={() => void linkNote(noteId, n.id)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded text-muted hover:bg-ink/5 hover:text-ink"
                >
                  <Link2 size={15} strokeWidth={2} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
