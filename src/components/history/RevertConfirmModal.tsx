"use client";

import { AlertCircle, AlertTriangle, History, Info, Loader2, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import type { HistoryEntry, RevertParentStrategy } from "@/lib/history";
import { useT } from "@/lib/i18n/useT";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { EntityTypeIcon } from "./EntityTypeIcon";
import {
  detachOptionCopy,
  entityLabel,
  fallbackEntityTitle,
  formatExactTimestamp,
  revertErrorMessage,
  warningMessage,
} from "./format";
import { HistoryDiffView } from "./HistoryDiffView";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function RevertConfirmModal({
  entry,
  onClose,
}: {
  entry: HistoryEntry | null;
  onClose: () => void;
}) {
  const t = useT();
  const use24h = useSettings((s) => s.use24h);
  const previewRevert = useUniverseStore((s) => s.previewRevert);
  const revertHistoryEntry = useUniverseStore((s) => s.revertHistoryEntry);
  // Subscribe to live slices so the preview updates if state changes under the modal
  const universes = useUniverseStore((s) => s.universes);
  const nodes = useUniverseStore((s) => s.nodes);
  const notes = useUniverseStore((s) => s.notes);
  const semesters = useUniverseStore((s) => s.semesters);
  const events = useUniverseStore((s) => s.events);
  const history = useUniverseStore((s) => s.history);

  const [selectedStrategy, setSelectedStrategy] = useState<RevertParentStrategy | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  const entryId = entry?.id ?? null;
  const [prevEntryId, setPrevEntryId] = useState(entryId);
  if (prevEntryId !== entryId) {
    setPrevEntryId(entryId);
    setSelectedStrategy(undefined);
    setSubmitting(false);
    setErrorMsg(null);
  }

  // Move focus into the confirmation dialog on open, trap Tab inside it, and restore trigger focus on close
  useEffect(() => {
    if (!entryId) {
      const prev = triggerRef.current;
      triggerRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
      return;
    }

    triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const frame = requestAnimationFrame(() => {
      const dialogEl = bodyRef.current?.closest<HTMLElement>('[role="dialog"]');
      if (!dialogEl) return;
      const focusables = Array.from(dialogEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      focusables[0]?.focus();
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const dialogEl = bodyRef.current?.closest<HTMLElement>('[role="dialog"]');
      if (!dialogEl) return;
      const focusables = Array.from(dialogEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!dialogEl.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [entryId]);

  const preview = useMemo(() => {
    if (!entryId) return null;
    // Reference live slices to keep memo reactive
    void universes;
    void nodes;
    void notes;
    void semesters;
    void events;
    void history;
    return previewRevert(entryId, selectedStrategy ? { parentStrategy: selectedStrategy } : undefined);
  }, [entryId, selectedStrategy, previewRevert, universes, nodes, notes, semesters, events, history]);

  const effectiveStrategy = selectedStrategy ?? preview?.recommendedParentStrategy;

  const subtype = entry?.metadata?.subtype;
  const typeText = entry ? entityLabel(entry.entityType, subtype, t) : "";
  const titleText = entry ? entry.entityTitle || fallbackEntityTitle(entry.entityType, subtype, t) : "";

  const modalTitle = useMemo(() => {
    if (!preview) return t("Restore earlier version?");
    switch (preview.effect) {
      case "restore":
        return t("Restore deleted {entity}?", { entity: typeText });
      case "delete":
        return t("Undo creation of {entity}?", { entity: typeText });
      case "noop":
        return t("Already up to date");
      case "update":
      default:
        return t("Restore earlier version?");
    }
  }, [preview, typeText, t]);

  const ctaLabel = useMemo(() => {
    if (!preview) return t("Restore");
    switch (preview.effect) {
      case "restore":
        return t("Restore");
      case "delete":
        return t("Remove item");
      case "update":
      case "noop":
      default:
        return t("Revert changes");
    }
  }, [preview, t]);

  const handleConfirm = async () => {
    if (!entry || !preview || !preview.canRevert || preview.isNoOp || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await revertHistoryEntry(
        entry.id,
        effectiveStrategy ? { parentStrategy: effectiveStrategy } : undefined,
      );
      if (!result.ok) {
        setErrorMsg(revertErrorMessage(result.reason, t));
        setSubmitting(false);
        return;
      }
      toast(
        preview.effect === "delete"
          ? t("Removed “{title}”", { title: titleText })
          : t("Restored “{title}”", { title: titleText }),
        "success",
      );
      onClose();
    } catch (err) {
      console.error(err);
      setErrorMsg(t("Couldn’t restore this version. Try again."));
      setSubmitting(false);
    }
  };

  const strategies = preview?.availableParentStrategies ?? [];
  const showStrategySelector = strategies.length > 1;
  const missingParentWarning = preview?.warnings.find(
    (w) => w.code === "missing_parent_universe" || w.code === "missing_parent_semester",
  );
  const parentName =
    missingParentWarning?.parentTitle ||
    (missingParentWarning?.code === "missing_parent_semester" ? t("Deleted semester") : t("Deleted space"));
  const detachCopy = entry ? detachOptionCopy(entry.entityType, t) : { label: "", hint: "" };

  return (
    <Dialog
      open={!!entry}
      onClose={() => !submitting && onClose()}
      title={modalTitle}
      size="md"
      zIndex="z-[55]"
      footer={
        <>
          <Button variant="ghost" disabled={submitting} onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            variant={preview?.effect === "delete" ? "danger" : "primary"}
            disabled={!preview || !preview.canRevert || preview.isNoOp || submitting}
            onClick={handleConfirm}
          >
            {submitting ? (
              <Loader2 size={15} strokeWidth={2} className="animate-spin" aria-hidden />
            ) : (
              <RotateCcw size={15} strokeWidth={2} aria-hidden />
            )}
            <span>{ctaLabel}</span>
          </Button>
        </>
      }
    >
      {entry && preview ? (
        <div ref={bodyRef} className="space-y-4">
          {/* Target context header */}
          <div className="flex items-start gap-2.5 rounded-[6px] bg-sunken/70 px-3 py-2.5">
            <EntityTypeIcon entityType={entry.entityType} subtype={subtype} size={16} className="mt-0.5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{titleText}</p>
              <p className="tabular text-xs text-muted">
                {t("State from {time}", { time: formatExactTimestamp(entry.timestamp, use24h) })}
              </p>
            </div>
          </div>

          {/* Warnings & Cascade Info */}
          {preview.warnings.length > 0 && (
            <div className="space-y-2">
              {preview.warnings.map((w, i) => {
                const msg = warningMessage(w, entry.entityType, t);
                if (w.severity === "blocking") {
                  return (
                    <div
                      key={`${w.code}-${i}`}
                      role="alert"
                      className="flex items-start gap-2.5 border-l-[3px] border-danger bg-danger/10 px-3 py-2.5 text-[13px] leading-snug text-ink"
                    >
                      <AlertCircle size={16} strokeWidth={2} className="mt-0.5 shrink-0 text-danger" aria-hidden />
                      <p className="min-w-0 flex-1">{msg}</p>
                    </div>
                  );
                }
                if (w.severity === "warning") {
                  return (
                    <div
                      key={`${w.code}-${i}`}
                      className="flex items-start gap-2.5 border-l-[3px] border-warning bg-warning/10 px-3 py-2.5 text-[13px] leading-snug text-ink"
                    >
                      <AlertTriangle size={16} strokeWidth={2} className="mt-0.5 shrink-0 text-warning" aria-hidden />
                      <p className="min-w-0 flex-1">{msg}</p>
                    </div>
                  );
                }
                return (
                  <div
                    key={`${w.code}-${i}`}
                    className="flex items-start gap-2.5 border-l-[3px] border-ink/30 bg-sunken/70 px-3 py-2 text-[13px] leading-snug text-ink"
                  >
                    <Info size={16} strokeWidth={2} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                    <p className="min-w-0 flex-1">{msg}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Deleted parent strategy selector */}
          {showStrategySelector && (
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-ink">{t("How to handle the deleted parent")}</legend>
              <div role="radiogroup" aria-label={t("How to handle the deleted parent")} className="space-y-2">
                {strategies.includes("restore_parent") && (
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-[6px] border px-3 py-2.5 text-sm transition-colors ${
                      effectiveStrategy === "restore_parent"
                        ? "border-ink bg-sunken/60"
                        : "border-line bg-paper hover:bg-sunken/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="parent-strategy"
                      value="restore_parent"
                      checked={effectiveStrategy === "restore_parent"}
                      onChange={() => setSelectedStrategy("restore_parent")}
                      className="mt-1 h-4 w-4 shrink-0 accent-[var(--ink)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink">
                        {t("Restore “{name}” too", { name: parentName })}
                      </span>
                      <span className="block text-xs text-muted">
                        {t("Keeps this item in its original location.")}
                      </span>
                    </span>
                  </label>
                )}

                {strategies.includes("detach_to_inbox") && (
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-[6px] border px-3 py-2.5 text-sm transition-colors ${
                      effectiveStrategy === "detach_to_inbox"
                        ? "border-ink bg-sunken/60"
                        : "border-line bg-paper hover:bg-sunken/40"
                    }`}
                  >
                    <input
                      type="radio"
                      name="parent-strategy"
                      value="detach_to_inbox"
                      checked={effectiveStrategy === "detach_to_inbox"}
                      onChange={() => setSelectedStrategy("detach_to_inbox")}
                      className="mt-1 h-4 w-4 shrink-0 accent-[var(--ink)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-ink">{detachCopy.label}</span>
                      <span className="block text-xs text-muted">{detachCopy.hint}</span>
                    </span>
                  </label>
                )}
              </div>
            </fieldset>
          )}

          {/* Exact Field Preview */}
          {preview.isNoOp ? (
            <p className="rounded-[6px] bg-sunken/70 px-3 py-2.5 text-sm text-muted">
              {t("Current version already matches this snapshot.")}
            </p>
          ) : preview.diffs.length > 0 ? (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted">{t("Changes that will be applied")}</p>
              <div className="max-h-56 overflow-y-auto">
                <HistoryDiffView
                  diffs={preview.diffs}
                  entityType={entry.entityType}
                  tone={preview.effect === "delete" ? "delete" : "neutral"}
                  maxVisible={Number.POSITIVE_INFINITY}
                  className="mt-0"
                />
              </div>
            </div>
          ) : null}

          {/* Inline Error Recovery */}
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 border-l-[3px] border-danger bg-danger/10 px-3 py-2 text-xs text-danger"
            >
              <AlertCircle size={15} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Non-destructive Reassurance */}
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
            <History size={14} strokeWidth={2} className="mt-0.5 shrink-0" aria-hidden />
            <span>{t("Nothing is erased. Restoring adds a new entry to History so you can undo it anytime.")}</span>
          </p>
        </div>
      ) : entry ? (
        <div ref={bodyRef} className="py-2">
          <p className="text-sm text-muted">{t("This history entry is no longer available.")}</p>
        </div>
      ) : null}
    </Dialog>
  );
}
