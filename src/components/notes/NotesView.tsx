"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FileUp, NotebookPen, PenLine, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { queuePdfImport } from "@/components/notebook/NotebookView";
import { looksLikePdf, PdfStore } from "@/components/notebook/pdf/pdfStore";
import { Button } from "@/components/ui/Button";
import { CardGridItems } from "@/components/ui/PageSkeleton";
import { useNow } from "@/lib/hooks";
import { byRecent, lectureTitle, noteMatches } from "@/lib/notes";
import { toDateStr } from "@/lib/time";
import { NOTE_KINDS, type NoteFormat, type NoteKind } from "@/lib/types";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { dateLocale, useT } from "@/lib/i18n/useT";
import { kindLabel, NoteCard, SpaceSelect } from "./parts";

type KindFilter = "all" | NoteKind;

export function NotesView() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const ready = useUniverseStore((s) => s.ready);
  const notes = useUniverseStore((s) => s.notes);
  const universes = useUniverseStore((s) => s.universes);
  const createNote = useUniverseStore((s) => s.createNote);
  const now = useNow();
  const today = now ? toDateStr(new Date(now)) : null;

  // ?space=<id> (or "none" for notes not filed anywhere); a space that no longer exists shows all
  const spaceParam = params.get("space");
  const space = spaceParam === "none" ? "" : spaceParam && universes[spaceParam] ? spaceParam : "all";
  const [kind, setKind] = useState<KindFilter>("all");
  const [q, setQ] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [pdfStore, setPdfStore] = useState<PdfStore | null>(null);

  useEffect(() => {
    let active = true;
    const store = new PdfStore();
    void Promise.resolve().then(() => {
      if (active) setPdfStore(store);
    });
    return () => {
      active = false;
      store.dispose();
      setPdfStore(null);
    };
  }, []);

  const setSpace = (v: string) => router.replace(v === "all" ? "/notes" : `/notes?space=${v || "none"}`, { scroll: false });

  const shown = useMemo(
    () =>
      Object.values(notes)
        .filter((n) => space === "all" || (n.spaceId ?? "") === space)
        .filter((n) => kind === "all" || n.kind === kind)
        .filter((n) => noteMatches(n, q))
        .sort(byRecent),
    [notes, space, kind, q],
  );
  const total = Object.keys(notes).length;
  const filtered = space !== "all" || kind !== "all" || q.trim() !== "";
  const current = space && space !== "all" ? universes[space] : undefined;

  const newNote = async (format: NoteFormat = "text") => {
    const spaceId = space === "all" ? null : space || null;
    const lecture = kind === "lecture" || (kind === "all" && universes[spaceId ?? ""]?.type === "subject");
    const id = await createNote({
      format,
      spaceId,
      kind: kind === "all" ? (lecture ? "lecture" : "general") : kind,
      title: lecture ? lectureTitle(t("Lecture"), new Date(), dateLocale()) : "",
    });
    router.push(`/notes/${id}`);
  };

  const importPdf = async (file: File) => {
    if (!(await looksLikePdf(file))) {
      toast(t("That file isn’t a PDF."), "error");
      return;
    }
    const spaceId = space === "all" ? null : space || null;
    const lecture = kind === "lecture" || (kind === "all" && universes[spaceId ?? ""]?.type === "subject");
    const id = await createNote({
      format: "notebook",
      spaceId,
      kind: kind === "all" ? (lecture ? "lecture" : "general") : kind,
      title: file.name.replace(/\.pdf$/i, "").slice(0, 200),
    });
    queuePdfImport(id, file);
    router.push(`/notes/${id}`);
  };

  return (
    <div className="mx-auto w-full max-w-[980px] px-5 pb-16 pt-12 sm:px-8 lg:pt-14">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{current ? t("Notes · {name}", { name: current.name }) : t("Notes")}</h1>
          <p className="mt-1 text-[15px] text-muted">{t("Lecture notes and everything else you write down, filed by subject or project.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => fileRef.current?.click()}>
            <FileUp size={16} strokeWidth={2} /> {t("Import PDF")}
          </Button>
          <Button onClick={() => void newNote("notebook")}>
            <PenLine size={16} strokeWidth={2} /> {t("New notebook")}
          </Button>
          <Button variant="primary" onClick={() => void newNote("text")}>
            <Plus size={16} strokeWidth={2} /> {t("New note")}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importPdf(f);
              e.target.value = "";
            }}
          />
        </div>
      </header>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <label className="flex h-9 min-w-0 flex-1 basis-56 items-center gap-2 rounded-md border border-line bg-paper px-2.5 focus-within:border-ink">
          <Search size={15} strokeWidth={2} className="shrink-0 text-muted" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("Search notes")}
            aria-label={t("Search notes")}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
          {q && (
            <button type="button" aria-label={t("Clear search")} onClick={() => setQ("")} className="text-muted hover:text-ink">
              <X size={15} strokeWidth={2} />
            </button>
          )}
        </label>
        <SpaceSelect value={space} onChange={setSpace} allLabel={t("All subjects and projects")} ariaLabel={t("Subject or project")} className="max-w-full basis-48" />
        <select
          aria-label={t("Note type")}
          value={kind}
          onChange={(e) => setKind(e.target.value as KindFilter)}
          className="h-9 rounded-md border border-line bg-paper px-2 text-sm outline-none focus:border-ink"
        >
          <option value="all">{t("All types")}</option>
          {NOTE_KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {kindLabel(k.value, t)}
            </option>
          ))}
        </select>
      </div>

      {!ready ? (
        <CardGridItems />
      ) : shown.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((n) => (
            <li key={n.id}>
              <NoteCard note={n} space={n.spaceId ? universes[n.spaceId] : undefined} today={today} pdfStore={pdfStore} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-[10px] border border-dashed border-line px-5 py-12 text-center">
          <NotebookPen size={26} strokeWidth={1.75} className="mx-auto mb-3 text-muted" aria-hidden />
          <p className="text-[15px]">{total && filtered ? t("No notes match.") : t("No notes yet.")}</p>
          <p className="mt-1 text-sm text-muted">
            {total && filtered
              ? t("Try other words, or show all subjects and types.")
              : t("Start one here, from a subject page, or type > in Quick add.")}
          </p>
        </div>
      )}
    </div>
  );
}
