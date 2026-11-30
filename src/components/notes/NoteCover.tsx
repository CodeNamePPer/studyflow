"use client";

import { Check, ImagePlus, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { paintStrokes } from "@/components/notebook/engine/InkEngine";
import { paperStyle } from "@/components/notebook/paper";
import type { PdfStore } from "@/components/notebook/pdf/pdfStore";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { getRepository } from "@/lib/data";
import { onNotebookRemote } from "@/lib/data/notebook-events";
import { useT } from "@/lib/i18n/useT";
import { decodeStrokes } from "@/lib/ink/encode";
import { byOrder } from "@/lib/ink/order";
import { subjectLabel } from "@/lib/study";
import { A4, NOTE_COVERS, NOTE_KINDS, type Note, type NoteCoverPreset, type NotebookPage, type Universe } from "@/lib/types";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";

const DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export const isImageCover = (cover?: string | null): cover is string => typeof cover === "string" && DATA_IMAGE_RE.test(cover);

export const findCoverPreset = (cover?: string | null): NoteCoverPreset | undefined =>
  cover ? NOTE_COVERS.find((c) => c.id === cover) : undefined;

function coverPatternStyle(preset: NoteCoverPreset): CSSProperties {
  const lightInk = preset.id === "sky" || preset.id === "rose" || preset.id === "kraft" ? "rgba(15, 23, 42, 0.1)" : "rgba(255, 255, 255, 0.14)";
  switch (preset.pattern) {
    case "grid":
      return {
        backgroundImage: `linear-gradient(to right, ${lightInk} 1px, transparent 1px), linear-gradient(to bottom, ${lightInk} 1px, transparent 1px)`,
        backgroundSize: "14px 14px",
      };
    case "dots":
      return {
        backgroundImage: `radial-gradient(circle, ${lightInk} 1.25px, transparent 1.5px)`,
        backgroundSize: "12px 12px",
      };
    case "lines":
      return {
        backgroundImage: `linear-gradient(to bottom, transparent 13px, ${lightInk} 13px, ${lightInk} 14px)`,
        backgroundSize: "100% 14px",
      };
    default:
      return {};
  }
}

function CoverGraphic({
  cover,
  title,
  sub,
  width = 108,
  height = 144,
  compact = false,
}: {
  cover: string;
  title: string;
  sub?: string;
  width?: number;
  height?: number;
  compact?: boolean;
}) {
  const preset = findCoverPreset(cover);
  const image = isImageCover(cover) ? cover : null;

  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-l-[3px] rounded-r-[7px] ring-1 ring-slate-900/20 shadow-[0_6px_16px_rgba(15,23,42,0.18),0_1px_3px_rgba(15,23,42,0.12)]"
      style={{
        width,
        height,
        backgroundColor: preset?.bg ?? "#1e293b",
        ...(preset ? coverPatternStyle(preset) : {}),
        ...(image ? { backgroundImage: `url("${image}")`, backgroundSize: "cover", backgroundPosition: "center" } : {}),
      }}
    >
      {/* Left spine fold */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 z-10 w-[10%]"
        style={{
          background: preset ? preset.spine : "linear-gradient(to right, rgba(0,0,0,0.42), rgba(0,0,0,0.12))",
        }}
      />
      <span aria-hidden className="absolute inset-y-0 left-[10%] z-10 w-px bg-white/25" />

      {/* Title label plaque on preset covers */}
      {preset && !image && (
        <div
          className={`relative z-10 mx-auto rounded-[4px] border border-black/10 shadow-sm ${
            compact ? "ml-[18%] mr-[10%] mt-[18%] px-1.5 py-1.5" : "ml-[18%] mr-[10%] mt-[20%] px-2 py-2"
          }`}
          style={{ backgroundColor: preset.plaqueBg, color: preset.plaqueText }}
        >
          <span
            className={`block font-semibold leading-tight ${compact ? "line-clamp-2 text-[8.5px]" : "line-clamp-3 text-[10.5px]"}`}
          >
            {title}
          </span>
          {!compact && sub && <span className="mt-1 block truncate text-[8.5px] opacity-75">{sub}</span>}
        </div>
      )}
    </div>
  );
}

/** Miniature live preview of page 1 of a handwritten notebook or PDF (lazy-rendered while in view). */
function NotebookFirstPagePreview({
  noteId,
  updatedAt,
  pdfStore,
  maxW,
  maxH,
  showBadge = true,
}: {
  noteId: string;
  updatedAt: string;
  pdfStore?: PdfStore | null;
  maxW: number;
  maxH: number;
  showBadge?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLCanvasElement>(null);
  const pdfRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [page, setPage] = useState<NotebookPage | null>(null);
  const [rev, setRev] = useState(0);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "200px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    return onNotebookRemote((c) => {
      if (c.pages?.some((p) => p.noteId === noteId) || (c.deletedPages && c.deletedPages.length > 0)) {
        setRev((n) => n + 1);
      }
    });
  }, [noteId]);

  useEffect(() => {
    if (!inView) return;
    let active = true;
    void getRepository()
      .listPages(noteId)
      .then((pages) => {
        if (!active) return;
        const sorted = [...pages].sort(byOrder);
        setPage(sorted[0] ?? null);
      })
      .catch(() => {
        // leave current preview intact when cache/network is unavailable
      });
    return () => {
      active = false;
    };
  }, [inView, noteId, updatedAt, rev]);

  const srcW = page?.width || A4.width;
  const srcH = page?.height || A4.height;
  const scale = Math.min(maxW / srcW, maxH / srcH);
  const pw = Math.max(44, Math.round(srcW * scale));
  const ph = Math.max(44, Math.round(srcH * scale));

  useEffect(() => {
    const c = inkRef.current;
    if (!inView || !c || !page) return;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.max(1, Math.round(pw * d));
    c.height = Math.max(1, Math.round(ph * d));
    const ctx = c.getContext("2d");
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      if (page.strokes) {
        ctx.setTransform(scale * d, 0, 0, scale * d, 0, 0);
        paintStrokes(ctx, decodeStrokes(page.strokes));
      }
    }
    return () => {
      c.width = 0;
      c.height = 0;
    };
  }, [inView, page, pw, ph, scale]);

  useEffect(() => {
    const el = pdfRef.current;
    if (!inView || !el || !page?.pdfId || !page.pdfPage || !pdfStore) return;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 h-full w-full";
    el.appendChild(canvas);
    const cancel = pdfStore.render(page.pdfId, page.pdfPage, canvas, scale * d, (status) => {
      if (status !== "ok") canvas.remove();
    });
    return () => {
      cancel();
      canvas.remove();
    };
  }, [inView, page?.pdfId, page?.pdfPage, pdfStore, scale]);

  return (
    <div ref={boxRef} className="relative flex items-center justify-center">
      <div
        className="relative overflow-hidden rounded-[4px] ring-1 ring-slate-900/15 shadow-[0_6px_16px_rgba(15,23,42,0.14),0_1px_3px_rgba(15,23,42,0.1)]"
        style={{ width: pw, height: ph }}
      >
        <div
          className="absolute inset-0 origin-top-left"
          style={{
            width: srcW,
            height: srcH,
            transform: `scale(${scale})`,
            ...(page?.pdfId ? { backgroundColor: "#ffffff" } : paperStyle(page?.template ?? "lined", 1, page?.paperColor ?? "white")),
          }}
        />
        <div ref={pdfRef} className="absolute inset-0" />
        <canvas ref={inkRef} className="pointer-events-none absolute inset-0 h-full w-full" />
        {showBadge && page?.pdfId && (
          <span className="absolute right-1 bottom-1 rounded bg-slate-900/80 px-1 py-0.5 text-[9px] font-semibold tracking-wide text-white">
            PDF
          </span>
        )}
      </div>
    </div>
  );
}

/** Miniature preview of page 1 for a rich-text note. */
function TextNoteFirstPagePreview({ note, width = 108, height = 144 }: { note: Note; width?: number; height?: number }) {
  const t = useT();
  const title = note.title || t("Untitled note");
  const body = note.plainText.trim();
  return (
    <div
      className="relative overflow-hidden rounded-[4px] bg-white px-2.5 py-2 text-left text-slate-900 ring-1 ring-slate-900/15 shadow-[0_6px_16px_rgba(15,23,42,0.14),0_1px_3px_rgba(15,23,42,0.1)]"
      style={{ width, height }}
    >
      <span className="line-clamp-2 block border-b border-slate-200 pb-1 text-[9.5px] font-semibold leading-tight text-slate-900">
        {title}
      </span>
      {body ? (
        <p className="mt-1.5 line-clamp-6 whitespace-pre-line text-[8px] leading-[1.45] text-slate-600">{body}</p>
      ) : (
        <div aria-hidden className="mt-2 space-y-1.5">
          <span className="block h-1 w-full rounded bg-slate-100" />
          <span className="block h-1 w-4/5 rounded bg-slate-100" />
          <span className="block h-1 w-3/5 rounded bg-slate-100" />
        </div>
      )}
    </div>
  );
}

function AutoFirstPagePreview({
  note,
  pdfStore,
  maxW,
  maxH,
  showBadge,
}: {
  note: Note;
  pdfStore?: PdfStore | null;
  maxW: number;
  maxH: number;
  showBadge?: boolean;
}) {
  if (note.format === "notebook") {
    return (
      <NotebookFirstPagePreview
        noteId={note.id}
        updatedAt={note.updatedAt}
        pdfStore={pdfStore}
        maxW={maxW}
        maxH={maxH}
        showBadge={showBadge}
      />
    );
  }
  const w = Math.min(maxW, Math.round(maxH * (3 / 4)));
  const h = Math.min(maxH, Math.round(w * (4 / 3)));
  return <TextNoteFirstPagePreview note={note} width={w} height={h} />;
}

/** Visual card header showing custom cover or live page-1 content preview when no cover is set. */
export function NoteCardPreview({ note, space, pdfStore }: { note: Note; space?: Universe; pdfStore?: PdfStore | null }) {
  const t = useT();
  const hasCustomCover = Boolean(findCoverPreset(note.cover) || isImageCover(note.cover));
  const fallbackTitle = note.title || (note.format === "notebook" ? t("Untitled notebook") : t("Untitled note"));
  const kindText = t(NOTE_KINDS.find((k) => k.value === note.kind)?.label ?? "General");
  const sub = space ? (space.type === "subject" ? subjectLabel(space) : space.name) : kindText;

  return (
    <div className="relative flex h-44 w-full items-center justify-center overflow-hidden border-b border-line bg-sunken/70 p-3">
      {hasCustomCover && note.cover ? (
        <CoverGraphic cover={note.cover} title={fallbackTitle} sub={sub} width={108} height={144} />
      ) : (
        <AutoFirstPagePreview note={note} pdfStore={pdfStore} maxW={220} maxH={146} />
      )}
    </div>
  );
}

async function compressCoverImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image load failed"));
      el.src = url;
    });
    const W = 360;
    const H = 480;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unsupported");
    const srcRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const dstRatio = W / H;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (srcRatio > dstRatio) {
      sw = sh * dstRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = sw / dstRatio;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
    let data = canvas.toDataURL("image/webp", 0.82);
    if (!data.startsWith("data:image/webp") || data.length > 240_000) {
      data = canvas.toDataURL("image/jpeg", 0.82);
    }
    if (data.length > 240_000) {
      data = canvas.toDataURL("image/jpeg", 0.6);
    }
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Responsive cover customization modal: automatic page-1 content, preset covers, or image upload. */
export function CoverPickerDialog({
  open,
  note,
  space,
  pdfStore,
  onClose,
}: {
  open: boolean;
  note: Note;
  space?: Universe;
  pdfStore?: PdfStore | null;
  onClose: () => void;
}) {
  const t = useT();
  const updateNote = useUniverseStore((s) => s.updateNote);
  const fileRef = useRef<HTMLInputElement>(null);
  const [localPdfStore, setLocalPdfStore] = useState<PdfStore | null>(null);

  useEffect(() => {
    if (!open || pdfStore || note.format !== "notebook") return;
    let active = true;
    let created: PdfStore | null = null;
    void import("@/components/notebook/pdf/pdfStore").then(({ PdfStore: Store }) => {
      if (!active) return;
      created = new Store();
      setLocalPdfStore(created);
    });
    return () => {
      active = false;
      created?.dispose();
      setLocalPdfStore(null);
    };
  }, [open, pdfStore, note.format]);

  const activePdfStore = pdfStore ?? localPdfStore;
  const fallbackTitle = note.title || (note.format === "notebook" ? t("Untitled notebook") : t("Untitled note"));
  const kindText = t(NOTE_KINDS.find((k) => k.value === note.kind)?.label ?? "General");
  const sub = space ? (space.type === "subject" ? subjectLabel(space) : space.name) : kindText;
  const usingAuto = !findCoverPreset(note.cover) && !isImageCover(note.cover);
  const hasUploaded = isImageCover(note.cover);

  const onPickImage = async (file: File) => {
    try {
      const dataUrl = await compressCoverImage(file);
      await updateNote(note.id, { cover: dataUrl });
    } catch (e) {
      console.error("Cover image load failed", e);
      toast(t("Couldn’t load that image."), "error");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("Cover settings")}
      size="md"
      zIndex="z-[55]"
      footer={
        <Button variant="primary" onClick={onClose}>
          {t("Done")}
        </Button>
      }
    >
      <div className="space-y-5">
        {/* Automatic page-1 preview option */}
        <button
          type="button"
          onClick={() => void updateNote(note.id, { cover: null })}
          className={`flex w-full items-center gap-3.5 rounded-xl border-2 p-3 text-left transition-colors ${
            usingAuto ? "border-ink bg-sunken/70" : "border-line hover:border-ink/40"
          }`}
        >
          <div className="flex h-[98px] w-[78px] shrink-0 items-center justify-center rounded-lg bg-sunken p-1.5">
            <AutoFirstPagePreview note={note} pdfStore={activePdfStore} maxW={68} maxH={88} showBadge={false} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Sparkles size={15} strokeWidth={2} className="shrink-0" aria-hidden />
              <span>{t("First page preview")}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">{t("Shows page 1 of your PDF or handwriting automatically.")}</p>
          </div>
          {usingAuto && (
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ink text-paper">
              <Check size={14} strokeWidth={2.5} />
            </span>
          )}
        </button>

        {/* Upload custom cover image */}
        <section aria-labelledby="cover-upload-heading">
          <p id="cover-upload-heading" className="mb-2 text-xs font-semibold text-muted">
            {t("Upload cover image")}
          </p>
          <div className="flex items-center gap-3 rounded-xl border border-line bg-sunken/40 p-3">
            {hasUploaded && note.cover && <CoverGraphic cover={note.cover} title={fallbackTitle} width={48} height={64} compact />}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-muted">{t("Choose a custom image")}</p>
            </div>
            <Button size="sm" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={15} strokeWidth={2} /> {t("Upload image")}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onPickImage(f);
                e.target.value = "";
              }}
            />
          </div>
        </section>

        {/* Preset book covers */}
        <section aria-labelledby="cover-presets-heading">
          <p id="cover-presets-heading" className="mb-2 text-xs font-semibold text-muted">
            {t("Cover presets")}
          </p>
          <div role="radiogroup" aria-label={t("Cover presets")} className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {NOTE_COVERS.map((preset) => {
              const active = note.cover === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => void updateNote(note.id, { cover: preset.id })}
                  className={`flex flex-col items-center gap-2 rounded-xl border-2 p-2.5 transition-all ${
                    active ? "border-ink bg-sunken/70 shadow-ink" : "border-line hover:border-ink/40"
                  }`}
                >
                  <div className="relative">
                    <CoverGraphic cover={preset.id} title={fallbackTitle} sub={sub} width={66} height={88} compact />
                    {active && (
                      <span className="absolute -right-1.5 -top-1.5 z-20 grid h-5 w-5 place-items-center rounded-full bg-ink text-paper shadow-sm">
                        <Check size={12} strokeWidth={2.5} />
                      </span>
                    )}
                  </div>
                  <span className="line-clamp-1 text-center text-[11px] font-medium leading-tight text-ink">{t(preset.label)}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </Dialog>
  );
}

/** Rename dialog triggered from the card context menu. */
export function RenameNoteDialog({ open, note, onClose }: { open: boolean; note: Note; onClose: () => void }) {
  const t = useT();
  const title = note.format === "notebook" ? t("Rename notebook") : t("Rename note");
  return (
    <Dialog open={open} onClose={onClose} title={title} zIndex="z-[55]">
      {open && <RenameNoteForm key={note.id} note={note} onClose={onClose} />}
    </Dialog>
  );
}

function RenameNoteForm({ note, onClose }: { note: Note; onClose: () => void }) {
  const t = useT();
  const updateNote = useUniverseStore((s) => s.updateNote);
  const [draft, setDraft] = useState(note.title);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void updateNote(note.id, { title: draft.trim() });
    onClose();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <input
        autoFocus
        value={draft}
        maxLength={200}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={note.format === "notebook" ? t("Untitled notebook") : t("Untitled note")}
        aria-label={t("Note title")}
        className="h-10 w-full rounded-md border border-line bg-paper px-3 text-[15px] outline-none focus:border-ink"
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button type="submit" variant="primary">
          {t("Save")}
        </Button>
      </div>
    </form>
  );
}
