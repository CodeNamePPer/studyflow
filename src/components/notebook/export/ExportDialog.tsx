"use client";

import { Download, FileText, Image as ImageIcon, Share } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useT } from "@/lib/i18n/useT";
import { toast } from "@/store/useToast";
import type { NotebookDoc } from "../engine/NotebookDoc";
import type { PdfStore } from "../pdf/pdfStore";
import { downloadFile, exportNotebookPdf, exportPagePng, shareOrDownload } from "./exportNotebook";

interface Props {
  open: boolean;
  doc: NotebookDoc;
  pdfStore: PdfStore;
  currentPageId: string | null;
  title: string;
  onClose: () => void;
}

type ExportBusy =
  | { kind: "pdf"; done: number; total: number }
  | { kind: "png" };

export function ExportDialog({ open, doc, pdfStore, currentPageId, title, onClose }: Props) {
  const t = useT();
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [busy, setBusy] = useState<ExportBusy | null>(null);
  const [ready, setReady] = useState<{ file: File; missingPdfs: number } | null>(null);

  const pageCount = doc.pages.length;
  const targetPageId = currentPageId ?? doc.pages[0]?.id ?? null;
  const currentPageIndex = targetPageId ? doc.pages.findIndex((p) => p.id === targetPageId) : -1;
  const pageNumber = currentPageIndex >= 0 ? currentPageIndex + 1 : 1;

  const handleClose = () => {
    if (busy) return;
    setReady(null);
    onClose();
  };

  const finishDelivery = async (file: File, missingPdfs: number) => {
    const result = await shareOrDownload(file);
    if (!mountedRef.current) return;
    if (result === "blocked") {
      setReady({ file, missingPdfs });
      return;
    }
    setReady(null);
    if (result === "cancelled") return;
    if (missingPdfs > 0) {
      toast(
        missingPdfs === 1
          ? t("1 PDF page wasn’t on this device yet and exported blank.")
          : t("{n} PDF pages weren’t on this device yet and exported blank.", { n: missingPdfs }),
      );
    } else {
      toast(
        result === "shared" ? t("Shared {name}", { name: file.name }) : t("Saved {name}", { name: file.name }),
        "success",
      );
    }
    onClose();
  };

  const runPdf = async () => {
    if (busy || pageCount === 0) return;
    setReady(null);
    setBusy({ kind: "pdf", done: 0, total: pageCount });
    try {
      const { file, missingPdfs } = await exportNotebookPdf(doc, title, (done, total) => {
        if (mountedRef.current) setBusy({ kind: "pdf", done, total });
      });
      if (!mountedRef.current) return;
      setBusy(null);
      await finishDelivery(file, missingPdfs);
    } catch (e) {
      console.error("PDF export failed", e);
      if (mountedRef.current) {
        setBusy(null);
        toast(t("Couldn’t export this notebook."), "error");
      }
    }
  };

  const runPng = async () => {
    if (busy || !targetPageId) return;
    setReady(null);
    setBusy({ kind: "png" });
    try {
      const file = await exportPagePng(doc, targetPageId, pdfStore, title);
      if (!mountedRef.current) return;
      setBusy(null);
      if (!file) {
        toast(t("Couldn’t export this page."), "error");
        return;
      }
      await finishDelivery(file, 0);
    } catch (e) {
      console.error("PNG export failed", e);
      if (mountedRef.current) {
        setBusy(null);
        toast(t("Couldn’t export this page."), "error");
      }
    }
  };

  const pct = busy?.kind === "pdf" && busy.total > 0 ? Math.round((busy.done / busy.total) * 100) : 0;

  return (
    <Dialog open={open} onClose={handleClose} title={t("Export")}>
      {busy ? (
        <div role="status" aria-live="polite" className="space-y-3 py-2">
          <p className="tabular text-sm font-medium text-ink">
            {busy.kind === "pdf"
              ? busy.total > 0
                ? t("Exporting PDF ({done}/{total})…", { done: busy.done, total: busy.total })
                : t("Exporting PDF…")
              : t("Exporting PNG…")}
          </p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-sunken">
            <div
              className={`h-full rounded-full bg-ink transition-[width] duration-150 ${busy.kind === "png" ? "w-2/3 animate-pulse" : ""}`}
              style={busy.kind === "pdf" ? { width: `${Math.max(6, pct)}%` } : undefined}
            />
          </div>
        </div>
      ) : ready ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            {t("Your file is ready. Tap below to share or save it.")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              className="min-h-10 flex-1 justify-center"
              onClick={() => void finishDelivery(ready.file, ready.missingPdfs)}
            >
              <Share size={16} strokeWidth={2} />
              <span>{t("Share {name}", { name: ready.file.name })}</span>
            </Button>
            <Button
              variant="paper"
              className="min-h-10"
              onClick={() => {
                downloadFile(ready.file);
                toast(t("Saved {name}", { name: ready.file.name }), "success");
                setReady(null);
                onClose();
              }}
            >
              <Download size={16} strokeWidth={2} />
              <span>{t("Download")}</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={pageCount === 0}
            onClick={() => void runPdf()}
            className="flex min-h-[60px] w-full items-center gap-3.5 rounded-xl border border-line bg-paper px-4 py-3 text-left transition-colors hover:border-ink/40 hover:bg-sunken/60 active:opacity-85 disabled:pointer-events-none disabled:opacity-40"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sunken text-ink">
              <FileText size={20} strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink">{t("Whole notebook (PDF)")}</span>
              <span className="block text-xs text-muted">
                {pageCount === 1
                  ? t("1 page · vector ink")
                  : t("{n} pages · vector ink", { n: pageCount })}
              </span>
            </span>
          </button>

          <button
            type="button"
            disabled={!targetPageId}
            onClick={() => void runPng()}
            className="flex min-h-[60px] w-full items-center gap-3.5 rounded-xl border border-line bg-paper px-4 py-3 text-left transition-colors hover:border-ink/40 hover:bg-sunken/60 active:opacity-85 disabled:pointer-events-none disabled:opacity-40"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sunken text-ink">
              <ImageIcon size={20} strokeWidth={1.8} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink">{t("Current page (PNG)")}</span>
              <span className="block text-xs text-muted">
                {t("Page {n} of {total}", { n: pageNumber, total: Math.max(1, pageCount) })}
              </span>
            </span>
          </button>
        </div>
      )}
    </Dialog>
  );
}
