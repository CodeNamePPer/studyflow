"use client";

import "@blocknote/mantine/style.css";
import type { PartialBlock } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { useCreateBlockNote } from "@blocknote/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { normalizeTheme, resolveMode } from "@/lib/themes";
import { useSettings } from "@/store/useSettings";
import { useT } from "@/lib/i18n/useT";

export type SaveStatus = "saving" | "saved";

/** Keep only well-formed blocks, so one broken block can't take the whole editor down. */
const safeBlocks = (doc: unknown[] | null | undefined) =>
  (doc ?? []).filter((b): b is PartialBlock => !!b && typeof b === "object" && typeof (b as { type?: unknown }).type === "string");

interface Props {
  initial: unknown[] | null | undefined;
  onSave: (doc: unknown[]) => void | Promise<void>;
  /** "saving" while a change waits or is being written, "saved" once it's stored */
  onStatus?: (status: SaveStatus) => void;
  placeholder?: string;
}

/**
 * Notion-style block page. Autosaves 600 ms after typing stops, and right away when the
 * page closes, switches, or the tab is hidden or closed.
 *
 * Next.js keeps visited pages alive but hidden (React Activity). A hidden editor comes back
 * blank, so it's rebuilt from `initial` every time it's shown again; callers pass fresh content.
 */
export default function NoteEditor(props: Props) {
  const [shown, setShown] = useState(0);
  useLayoutEffect(() => () => setShown((n) => n + 1), []);
  return <Editor key={shown} {...props} />;
}

function Editor({
  initial,
  onSave,
  onStatus,
  placeholder,
}: Props) {
  const t = useT();
  const blocks = safeBlocks(initial);
  const editor = useCreateBlockNote({
    initialContent: blocks.length ? blocks : undefined,
    placeholders: { emptyDocument: placeholder ?? t("Write notes, steps, links… type / for blocks"), default: t("Type / for blocks") },
  });
  const dark = useSettings((s) => resolveMode(normalizeTheme(s.theme)) === "dark");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(onSave);
  const statusRef = useRef(onStatus);
  useEffect(() => {
    saveRef.current = onSave;
    statusRef.current = onStatus;
  }, [onSave, onStatus]);

  // write now if a save is waiting
  const flushRef = useRef(() => {});
  useEffect(() => {
    flushRef.current = () => {
      if (!timer.current) return;
      clearTimeout(timer.current);
      timer.current = null;
      void Promise.resolve(saveRef.current(editor.document)).then(() => statusRef.current?.("saved"));
    };
  }, [editor]);

  // flush when the page closes or switches, and when the tab is hidden or closed
  useEffect(() => {
    const flush = () => flushRef.current();
    const onVisibility = () => document.visibilityState === "hidden" && flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      flush();
    };
  }, [editor]);

  return (
    <div className="note-editor -mx-2">
      <BlockNoteView
        editor={editor}
        theme={dark ? "dark" : "light"}
        onChange={() => {
          statusRef.current?.("saving");
          if (timer.current) clearTimeout(timer.current);
          // flushRef only saves while timer.current is set, so it stays set until the timeout fires
          timer.current = setTimeout(() => flushRef.current(), 600);
        }}
      />
    </div>
  );
}
