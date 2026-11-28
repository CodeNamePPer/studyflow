import { nanoid } from "nanoid";
import type { TaskLink } from "@/lib/types";

const CANVA = /^https?:\/\/(?:www\.)?canva\.com\/design\/([A-Za-z0-9_-]+)(?:\/([A-Za-z0-9_-]+))?/i;

/** Turns pasted text into a link attachment, or null if it isn't a URL. */
export function parseLink(input: string): TaskLink | null {
  const text = input.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (!url.hostname.includes(".")) return null;
  const isCanva = CANVA.test(url.href);
  return {
    id: nanoid(),
    url: url.href,
    kind: isCanva ? "canva" : "link",
    title: isCanva ? "Canva design" : url.hostname.replace(/^www\./, ""),
  };
}

/**
 * Canva's embed URL for a design share link.
 * Works when the design is shared as "Anyone with the link" (Share → More → Embed in Canva).
 */
export function canvaEmbedUrl(link: string) {
  const m = CANVA.exec(link);
  if (!m) return null;
  const [, designId, second] = m;
  const shareKey = second && !["view", "edit", "watch"].includes(second.toLowerCase()) ? second : "";
  return `https://www.canva.com/design/${designId}/${shareKey ? `${shareKey}/` : ""}view?embed`;
}
