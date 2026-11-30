import type { NotebookPage } from "@/lib/types";

/*
  Notebook pages changed on another device (realtime). The open notebook listens here;
  pages aren't kept in the app store, so they don't go through RemoteChange.
*/

export interface NotebookRemoteChange {
  pages?: NotebookPage[];
  deletedPages?: string[];
  /** whole notes deleted (their pages go too) */
  deletedNotes?: string[];
}

type Listener = (change: NotebookRemoteChange) => void;
const listeners = new Set<Listener>();

export function onNotebookRemote(listener: Listener) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function emitNotebookRemote(change: NotebookRemoteChange) {
  for (const l of listeners) l(change);
}

/** Storage bucket for imported PDFs; files live at `<user id>/<pdf id>.pdf`. */
export const PDF_BUCKET = "note-pdfs";
export const pdfPath = (userId: string, pdfId: string) => `${userId}/${pdfId}.pdf`;

/** Storage bucket for notebook images; files live at `<user id>/<image id>`. */
export const IMAGE_BUCKET = "note-images";
export const imagePath = (userId: string, imageId: string) => `${userId}/${imageId}`;
