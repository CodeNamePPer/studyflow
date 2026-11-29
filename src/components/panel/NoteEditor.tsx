"use client";

import "@blocknote/mantine/style.css";
import type { PartialBlock } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { useEffect, useRef } from "react";
import { normalizeTheme, resolveMode } from "@/lib/themes";
import { useSettings } from "@/store/useSettings";
import { useT } from "@/lib/i18n/useT";

/** Notion-style block page for one node. Autosaves 500 ms after typing stops, and on close. */
export default function NoteEditor({
  initial,
  onSave,
}: {
  initial: unknown[] | null;
  onSave: (doc: unknown[]) => void;
}) {
  const t = useT();
  const editor = useCreateBlockNote({
    initialContent: initial?.length ? (initial as PartialBlock[]) : undefined,
    placeholders: { emptyDocument: t("Write notes, steps, links… type / for blocks"), default: t("Type / for blocks") },
  });
  const dark = useSettings((s) => resolveMode(normalizeTheme(s.theme)) === "dark");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(onSave);
  useEffect(() => {
    saveRef.current = onSave;
  }, [onSave]);

  // flush a pending save when the panel closes or switches node
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        saveRef.current(editor.document);
      }
    },
    [editor],
  );

  return (
    <div className="note-editor -mx-2">
      <BlockNoteView
        editor={editor}
        theme={dark ? "dark" : "light"}
        onChange={() => {
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            timer.current = null;
            saveRef.current(editor.document);
          }, 500);
        }}
      />
    </div>
  );
}
