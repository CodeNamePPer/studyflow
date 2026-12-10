"use client";

import Link from "next/link";
import { ArrowLeft, FileUp, ImagePlus, Layers, MoreHorizontal, Plus, Share, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { SaveIndicator } from "@/components/notes/parts";
import { Button } from "@/components/ui/Button";
import { getRepository } from "@/lib/data";
import { useT } from "@/lib/i18n/useT";
import { getNotebookClipboard } from "@/lib/ink/clipboard";
import { fitImageOnPage, type ImageItem, type TextBoxItem } from "@/lib/ink/items";
import { inkId } from "@/lib/ink/model";
import type { Note, PdfAsset, Universe } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { type ToolState } from "./engine/InkEngine";
import { NotebookDoc, type SaveState } from "./engine/NotebookDoc";
import { ExportDialog } from "./export/ExportDialog";
import { ImageStore, prepareImageForNotebook } from "./image/imageStore";
import { NotebookCanvas, type CanvasApi } from "./NotebookCanvas";
import { PageSorter } from "./PageSorter";
import { PaperPickerDialog, PaperPreviewIcon, templateLabel } from "./PaperPicker";
import { looksLikePdf, PdfStore, readPdfInfo } from "./pdf/pdfStore";
import { Toolbar } from "./Toolbar";
import { ToolWheel, type WheelAnchor } from "./ToolWheel";

const pendingPdfImports = new Map<string, File>();

/** Hand off a File picked on the Notes list so the new notebook imports it as soon as it opens. */
export function queuePdfImport(noteId: string, file: File) {
  pendingPdfImports.set(noteId, file);
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

interface Props {
  note: Note;
  space?: Universe;
  details: ReactNode;
}

export function NotebookView({ note, space, details }: Props) {
  const t = useT();
  const [loaded, setLoaded] = useState<{ noteId: string; doc: NotebookDoc; pdfStore: PdfStore; imageStore: ImageStore } | null>(null);

  // React Activity keeps visited pages mounted while hidden and runs effect cleanups,
  // so rebuild NotebookDoc, PdfStore and ImageStore inside the effect when shown again.
  useEffect(() => {
    let active = true;
    let loadedDoc: NotebookDoc | null = null;
    const store = new PdfStore();
    const imgStore = new ImageStore();
    void NotebookDoc.load(note.id)
      .then((doc) => {
        if (!active) {
          void doc.dispose();
          return;
        }
        loadedDoc = doc;
        setLoaded({ noteId: note.id, doc, pdfStore: store, imageStore: imgStore });
      })
      .catch((e) => {
        console.error("Notebook load failed", e);
        if (active) toast(t("Couldn’t open your saved data."), "error");
      });
    return () => {
      active = false;
      store.dispose();
      imgStore.dispose();
      void loadedDoc?.dispose();
      setLoaded(null);
    };
  }, [note.id, t]);

  if (!loaded || loaded.noteId !== note.id) {
    return (
      <div className="pt-safe fixed inset-x-0 top-0 bottom-[var(--bottom-nav-h)] z-20 flex items-center justify-center bg-desk lg:bottom-0 lg:left-[var(--sidebar-w)]">
        <p className="text-sm text-muted">{t("Opening notebook…")}</p>
      </div>
    );
  }

  return (
    <NotebookWorkspace
      key={note.id}
      note={note}
      space={space}
      details={details}
      doc={loaded.doc}
      pdfStore={loaded.pdfStore}
      imageStore={loaded.imageStore}
    />
  );
}

function NotebookWorkspace({
  note,
  space,
  details,
  doc,
  pdfStore,
  imageStore,
}: Props & { doc: NotebookDoc; pdfStore: PdfStore; imageStore: ImageStore }) {
  const t = useT();
  useSyncExternalStore(doc.subscribe, doc.getVersion);
  const updateNote = useUniverseStore((s) => s.updateNote);

  const ink = useSettings((s) => s.ink);
  const fingerDraws = useSettings((s) => s.inkFingerDraws);
  const tool: ToolState = useMemo(
    () => ({
      tool: ink.tool,
      color: ink.tool === "highlighter" ? ink.highlighterColor : ink.penColor,
      size: ink.tool === "highlighter" ? ink.highlighterSize : ink.penSize,
      eraser: ink.eraser,
      eraserSize: ink.eraserSize,
      fingerDraws,
      shapes: ink.shapes,
    }),
    [ink, fingerDraws],
  );

  const canvas = useRef<CanvasApi>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const imgFileRef = useRef<HTMLInputElement>(null);
  const [draggingImage, setDraggingImage] = useState(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [currentPageId, setCurrentPageId] = useState<string | null>(() => doc.pages[0]?.id ?? null);
  const currentPageRef = useRef<string | null>(currentPageId);
  useEffect(() => {
    currentPageRef.current = currentPageId;
  }, [currentPageId]);

  const [selection, setSelection] = useState<{ count: number } | null>(null);
  const [activeText, setActiveText] = useState<TextBoxItem | null>(null);
  const [wheelAt, setWheelAt] = useState<WheelAnchor | null>(null);
  const [ruler, setRuler] = useState(false);
  const [panel, setPanel] = useState<"pages" | "details" | null>(null);
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const sidebarClosed = useUI((s) => s.sidebarMode === "closed");

  useEffect(() => {
    if (!moreOpen) return;
    const close = (e: PointerEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [moreOpen]);

  // Title: debounced 400 ms after typing stops, flushed on unmount
  const [title, setTitle] = useState<string | null>(null);
  const [titleStatus, setTitleStatus] = useState<SaveState>(null);
  const pendingTitle = useRef<string | null>(null);
  useEffect(() => {
    if (title === null || title === note.title) return;
    pendingTitle.current = title;
    const timer = setTimeout(() => {
      pendingTitle.current = null;
      void updateNote(note.id, { title }).then(() => {
        if (mountedRef.current) setTitleStatus("saved");
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [title, note.id, note.title, updateNote]);
  useEffect(
    () => () => {
      if (pendingTitle.current === null) return;
      void updateNote(note.id, { title: pendingTitle.current });
      pendingTitle.current = null;
    },
    [note.id, updateNote],
  );

  // Flush pending ink on pagehide / tab switch
  useEffect(() => {
    const flush = () => void doc.save();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [doc]);

  const pasteFromClipboard = useCallback(() => {
    if (!getNotebookClipboard()) return;
    // Switch to lasso so the pasted strokes/items stay selected and immediately draggable
    const cur = useSettings.getState().ink;
    if (cur.tool !== "lasso") useSettings.getState().set({ ink: { ...cur, tool: "lasso" } });
    requestAnimationFrame(() => {
      void canvas.current?.pasteSelection(currentPageRef.current);
    });
  }, []);

  // Undo / redo & lasso copy / cut / duplicate / delete keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector("[role=dialog]")) return;
      if ((e.key === "Delete" || e.key === "Backspace") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (selection) {
          e.preventDefault();
          canvas.current?.deleteSelection();
        }
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "z") {
        e.preventDefault();
        if (e.shiftKey) canvas.current?.redo();
        else canvas.current?.undo();
      } else if (k === "y" && !e.shiftKey) {
        e.preventDefault();
        canvas.current?.redo();
      } else if (k === "c" && !e.shiftKey && selection) {
        e.preventDefault();
        if (canvas.current?.copySelection()) toast(t("Copied"));
      } else if (k === "x" && !e.shiftKey && selection) {
        e.preventDefault();
        canvas.current?.cutSelection();
      } else if (k === "d" && !e.shiftKey && selection) {
        e.preventDefault();
        canvas.current?.duplicateSelection();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection, t]);

  const importPdf = useCallback(
    async (file: File) => {
      if (!(await looksLikePdf(file))) {
        toast(t("That file isn’t a PDF."), "error");
        return;
      }
      if (file.size > 100 * 1024 * 1024) {
        toast(t("This PDF is over 100 MB, so importing and syncing may take a while."));
      }
      setImporting({ done: 0, total: 0 });
      try {
        const { pageCount, sizes } = await readPdfInfo(file, (done, total) => {
          if (mountedRef.current) setImporting({ done, total });
        });
        if (!mountedRef.current) return;
        const asset: PdfAsset = {
          id: inkId(),
          noteId: doc.noteId,
          name: file.name,
          size: file.size,
          pageCount,
          createdAt: new Date().toISOString(),
        };
        await getRepository().putPdf(asset, file);
        if (!mountedRef.current) return;
        const firstId = doc.addPdfPages(asset, sizes, currentPageRef.current);
        if (firstId) requestAnimationFrame(() => canvas.current?.scrollToPage(firstId));
      } catch (e) {
        console.error("PDF import failed", e);
        toast(t("Couldn’t import that PDF."), "error");
      } finally {
        if (mountedRef.current) setImporting(null);
      }
    },
    [doc, t],
  );

  const insertImage = useCallback(
    async (file: Blob, dropClient?: { x: number; y: number }) => {
      try {
        const prepared = await prepareImageForNotebook(file);
        if (!mountedRef.current) return;
        const hit = dropClient ? canvas.current?.pageAtClient(dropClient.x, dropClient.y) : null;
        const page = (hit ? doc.page(hit.pageId) : undefined) ?? (currentPageRef.current ? doc.page(currentPageRef.current) : undefined) ?? doc.pages[0];
        if (!page) return;
        const imageId = inkId();
        imageStore.prime(imageId, prepared.blob);
        await getRepository().putImage(imageId, doc.noteId, prepared.blob);
        if (!mountedRef.current) return;
        const fit = fitImageOnPage(prepared.width, prepared.height, page.width, page.height, hit?.pt);
        const item: ImageItem = {
          id: inkId(),
          kind: "image",
          imageId,
          mime: prepared.mime,
          aspect: fit.aspect,
          x: fit.x,
          y: fit.y,
          w: fit.w,
          h: fit.h,
        };
        doc.applyItems({ kind: "items", pageId: page.id, removed: [], added: [item] });
        canvas.current?.selectImage(page.id, item.id);
      } catch (e) {
        console.error("Image insert failed", e);
        toast(t("Couldn’t load that image."), "error");
      }
    },
    [doc, imageStore, t],
  );

  // Paste image from OS clipboard, or paste notebook selection from the in-app clipboard
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isTyping(e.target) || document.querySelector("[role=dialog]")) return;
      const items = e.clipboardData?.items;
      if (items) {
        for (const it of items) {
          if (it.kind === "file" && it.type.startsWith("image/")) {
            const f = it.getAsFile();
            if (f) {
              e.preventDefault();
              void insertImage(f);
              return;
            }
          }
        }
      }
      if (getNotebookClipboard()) {
        e.preventDefault();
        pasteFromClipboard();
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [insertImage, pasteFromClipboard]);

  // Pick up any PDF file queued from the Notes list when creating a notebook from PDF
  useEffect(() => {
    const file = pendingPdfImports.get(doc.noteId);
    if (!file) return;
    const timer = setTimeout(() => {
      if (!mountedRef.current) return;
      pendingPdfImports.delete(doc.noteId);
      void importPdf(file);
    }, 0);
    return () => clearTimeout(timer);
  }, [doc.noteId, importPdf]);

  const addBlankPage = () => {
    const cur = currentPageId ? doc.page(currentPageId) : doc.pages[doc.pages.length - 1];
    const template = cur && !cur.pdfId ? cur.template : "lined";
    const id = doc.addPage(currentPageId ?? null, template);
    requestAnimationFrame(() => canvas.current?.scrollToPage(id));
  };

  const saveState: SaveState =
    doc.saveState === "saving" || titleStatus === "saving"
      ? "saving"
      : doc.saveState === "saved" || titleStatus === "saved"
        ? "saved"
        : null;

  const backHref = space ? `/notes?space=${space.id}` : "/notes";
  const currentPage = (currentPageId ? doc.page(currentPageId) : undefined) ?? doc.pages[0];
  const editingPaperPage = editingPaperId ? doc.page(editingPaperId) : undefined;

  return (
    <div className="fixed inset-x-0 top-0 bottom-[var(--bottom-nav-h)] z-20 flex flex-col bg-desk lg:bottom-0 lg:left-[var(--sidebar-w)]">
      <header className="pt-safe shrink-0 border-b border-line bg-paper">
        <div
          className={`flex h-12 items-center gap-1 pl-[6.25rem] pr-2 sm:gap-2 sm:pr-3 ${
            sidebarClosed ? "lg:pl-14" : "lg:pl-3"
          }`}
        >
        <Link href={backHref} aria-label={t("Notes")} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-1.5 text-sm text-muted hover:bg-ink/5 hover:text-ink sm:px-2">
          <ArrowLeft size={16} strokeWidth={2} />
          <span className="hidden sm:inline">{t("Notes")}</span>
        </Link>
        <input
          value={title ?? note.title}
          maxLength={200}
          aria-label={t("Note title")}
          placeholder={t("Untitled notebook")}
          onChange={(e) => {
            setTitle(e.target.value);
            setTitleStatus("saving");
          }}
          className="h-9 min-w-0 flex-1 bg-transparent px-1 text-[15px] font-semibold tracking-[-0.01em] outline-none placeholder:text-muted/60 sm:text-[16px]"
        />
        {importing ? (
          <span role="status" className="tabular shrink-0 text-xs text-muted">
            {importing.total > 0
              ? t("Importing PDF ({done}/{total})…", { done: importing.done, total: importing.total })
              : t("Importing PDF…")}
          </span>
        ) : (
          <SaveIndicator status={saveState} />
        )}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          {currentPage && !currentPage.pdfId && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setEditingPaperId(currentPage.id)}
              title={t("Paper style")}
              aria-label={t("Paper style")}
              className="px-1.5 sm:px-2 xl:px-2.5"
            >
              <PaperPreviewIcon template={currentPage.template} paperColor={currentPage.paperColor} />
              <span className="hidden whitespace-nowrap xl:inline">{t(templateLabel(currentPage.template))}</span>
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={addBlankPage}
            title={t("Add page")}
            aria-label={t("Add page")}
            className="px-1.5 sm:px-2 xl:px-2.5"
          >
            <Plus size={16} strokeWidth={2} />
            <span className="hidden whitespace-nowrap xl:inline">{t("Add page")}</span>
          </Button>
          <div className="hidden items-center gap-0.5 sm:flex sm:gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => imgFileRef.current?.click()}
              title={t("Insert image")}
              aria-label={t("Insert image")}
              className="px-2 xl:px-2.5"
            >
              <ImagePlus size={16} strokeWidth={2} />
              <span className="hidden whitespace-nowrap xl:inline">{t("Insert image")}</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!!importing}
              onClick={() => fileRef.current?.click()}
              title={t("Import PDF")}
              aria-label={t("Import PDF")}
              className="px-2 xl:px-2.5"
            >
              <FileUp size={16} strokeWidth={2} />
              <span className="hidden whitespace-nowrap xl:inline">{t("Import PDF")}</span>
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                canvas.current?.commitActiveText();
                setExportOpen(true);
              }}
              title={t("Export")}
              aria-label={t("Export")}
              className="px-2 xl:px-2.5"
            >
              <Share size={16} strokeWidth={2} />
              <span className="hidden whitespace-nowrap xl:inline">{t("Export")}</span>
            </Button>
          </div>
          <input
            ref={imgFileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void insertImage(f);
              e.target.value = "";
            }}
          />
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
          <Button
            size="sm"
            variant={panel === "pages" ? "primary" : "ghost"}
            onClick={() => setPanel((p) => (p === "pages" ? null : "pages"))}
            title={t("Pages")}
            aria-label={t("Pages")}
            aria-pressed={panel === "pages"}
            className="px-1.5 sm:px-2 xl:px-2.5"
          >
            <Layers size={16} strokeWidth={2} />
            <span className="tabular hidden sm:inline">{doc.pages.length}</span>
          </Button>
          <Button
            size="sm"
            variant={panel === "details" ? "primary" : "ghost"}
            onClick={() => setPanel((p) => (p === "details" ? null : "details"))}
            title={t("Details")}
            aria-label={t("Details")}
            aria-pressed={panel === "details"}
            className="px-1.5 sm:px-2 xl:px-2.5"
          >
            <SlidersHorizontal size={16} strokeWidth={2} />
            <span className="hidden whitespace-nowrap xl:inline">{t("Details")}</span>
          </Button>
          {/* Compact overflow menu on phones for image / PDF / export */}
          <div ref={moreRef} className="relative sm:hidden">
            <Button
              size="sm"
              variant={moreOpen ? "done" : "ghost"}
              onClick={() => setMoreOpen((v) => !v)}
              title={t("More options")}
              aria-label={t("More options")}
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              className="px-1.5"
            >
              <MoreHorizontal size={16} strokeWidth={2} />
            </Button>
            {moreOpen && (
              <div
                role="menu"
                aria-label={t("More options")}
                className="absolute right-0 top-full z-40 mt-1.5 w-48 overflow-hidden rounded-[10px] border border-line bg-paper p-1 shadow-ink-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    imgFileRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-sm text-ink hover:bg-sunken"
                >
                  <ImagePlus size={15} strokeWidth={2} className="shrink-0 text-muted" />
                  <span>{t("Insert image")}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  disabled={!!importing}
                  onClick={() => {
                    setMoreOpen(false);
                    fileRef.current?.click();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-sm text-ink hover:bg-sunken disabled:opacity-40"
                >
                  <FileUp size={15} strokeWidth={2} className="shrink-0 text-muted" />
                  <span>{t("Import PDF")}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMoreOpen(false);
                    canvas.current?.commitActiveText();
                    setExportOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-left text-sm text-ink hover:bg-sunken"
                >
                  <Share size={15} strokeWidth={2} className="shrink-0 text-muted" />
                  <span>{t("Export")}</span>
                </button>
              </div>
            )}
          </div>
        </div>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div
          className="relative min-w-0 flex-1"
          onDragOver={(e) => {
            if ([...e.dataTransfer.items].some((it) => it.kind === "file" && it.type.startsWith("image/"))) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
              if (!draggingImage) setDraggingImage(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setDraggingImage(false);
            }
          }}
          onDrop={(e) => {
            setDraggingImage(false);
            const img = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
            if (!img) return;
            e.preventDefault();
            void insertImage(img, { x: e.clientX, y: e.clientY });
          }}
        >
          <NotebookCanvas
            ref={canvas}
            doc={doc}
            pages={doc.pages}
            pdfStore={pdfStore}
            imageStore={imageStore}
            tool={tool}
            textColor={ink.textColor}
            textSize={ink.textSize}
            ruler={ruler}
            onCurrentPage={setCurrentPageId}
            onSelection={setSelection}
            onToolWheel={setWheelAt}
            onActiveText={setActiveText}
          />
          {draggingImage && (
            <div className="pointer-events-none absolute inset-3 z-40 flex items-center justify-center rounded-2xl border-2 border-dashed border-[#3e63dd] bg-paper/75 backdrop-blur-[1px]">
              <p className="rounded-lg bg-paper px-4 py-2 text-sm font-semibold text-ink shadow-md">{t("Drop image to insert")}</p>
            </div>
          )}
          <div className="pointer-events-none absolute inset-2 z-10 flex items-start justify-center">
            <Toolbar
              canUndo={doc.canUndo}
              canRedo={doc.canRedo}
              onUndo={() => canvas.current?.undo()}
              onRedo={() => canvas.current?.redo()}
              onZoom={(f) => canvas.current?.zoomBy(f)}
              selection={selection}
              onDeleteSelection={() => canvas.current?.deleteSelection()}
              onRecolorSelection={(c) => canvas.current?.recolorSelection(c)}
              onClearSelection={() => canvas.current?.clearSelection()}
              onCopySelection={() => {
                if (canvas.current?.copySelection()) toast(t("Copied"));
              }}
              onCutSelection={() => canvas.current?.cutSelection()}
              onPasteSelection={pasteFromClipboard}
              onDuplicateSelection={() => canvas.current?.duplicateSelection()}
              activeText={activeText}
              onStyleText={(patch) => canvas.current?.styleActiveText(patch)}
              ruler={ruler}
              onRuler={() => setRuler((r) => !r)}
            />
          </div>
          <ToolWheel
            anchor={wheelAt}
            onClose={() => setWheelAt(null)}
            canUndo={doc.canUndo}
            canRedo={doc.canRedo}
            onUndo={() => canvas.current?.undo()}
            onRedo={() => canvas.current?.redo()}
            onStyleText={(patch) => canvas.current?.styleActiveText(patch)}
          />
        </div>

        {panel && <div aria-hidden onClick={() => setPanel(null)} className="absolute inset-0 z-20 bg-black/30 sm:hidden" />}

        {panel === "pages" && (
          <div className="absolute inset-y-0 right-0 z-30 flex shadow-ink-lg sm:static sm:z-auto sm:shadow-none">
            <PageSorter
              doc={doc}
              pages={doc.pages}
              pdfStore={pdfStore}
              currentId={currentPageId}
              onGo={(id) => requestAnimationFrame(() => canvas.current?.scrollToPage(id))}
              onEditPaper={(id) => setEditingPaperId(id)}
              onClose={() => setPanel(null)}
            />
          </div>
        )}

        {panel === "details" && (
          <aside className="absolute inset-y-0 right-0 z-30 flex h-full w-72 max-w-[85vw] flex-col border-l border-line bg-paper shadow-ink-lg sm:static sm:z-auto sm:shadow-none" aria-label={t("Details")}>
            <div className="flex h-11 shrink-0 items-center justify-between border-b border-line pl-3 pr-1">
              <span className="text-[13px] font-semibold">{t("Details")}</span>
              <button
                type="button"
                aria-label={t("Close details")}
                title={t("Close details")}
                onClick={() => setPanel(null)}
                className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-ink/5 hover:text-ink"
              >
                <X size={16} strokeWidth={2} />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
              {details}
              <p className="rounded-md border border-line bg-sunken/70 p-3 text-xs leading-relaxed text-muted">
                {t(
                  "Apple Pencil in iPad Safari supports pressure, hover and 240 Hz ink, plus 2-finger tap to undo and 3-finger tap to redo. Pencil Pro squeeze, double-tap, haptics and barrel roll require a native app.",
                )}
              </p>
            </div>
          </aside>
        )}
      </div>

      <PaperPickerDialog
        open={!!editingPaperPage && !editingPaperPage.pdfId}
        template={editingPaperPage?.template ?? "lined"}
        paperColor={editingPaperPage?.paperColor ?? "white"}
        onSelect={(patch) => editingPaperPage && doc.setPaper(editingPaperPage.id, patch)}
        onApplyAll={() => editingPaperPage && doc.setAllPagesPaper({ template: editingPaperPage.template, paperColor: editingPaperPage.paperColor ?? "white" })}
        onClose={() => setEditingPaperId(null)}
      />

      <ExportDialog
        open={exportOpen}
        doc={doc}
        pdfStore={pdfStore}
        currentPageId={currentPageId}
        title={title ?? note.title}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
