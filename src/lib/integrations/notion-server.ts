/** Only imported by route handlers in src/app/api/notion. Thin server-side Notion client. The token never reaches Notion from the browser (Notion blocks CORS anyway). */

import { auth } from "@clerk/nextjs/server";
import { clerkConfigured } from "@/lib/supabase/config";

const NOTION = "https://api.notion.com/v1";
export const NOTION_VERSION = "2025-09-03";

export class NotionError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

/**
 * Only signed-in users may use these routes, so the deployed site can't be used as an open relay to Notion
 * (or to spend a server-side NOTION_TOKEN). Without Clerk configured (local-only dev) there is no one to check.
 */
export async function requireUser() {
  if (!clerkConfigured) return;
  const { userId } = await auth();
  if (!userId) throw new NotionError("Sign in to import from Notion.", 401);
}

export function tokenFrom(req: Request) {
  // the server's own NOTION_TOKEN is spent only for signed-in users (requireUser); a deployment
  // without Clerk has no one to check, so there it is used in local development only
  const serverToken =
    clerkConfigured || process.env.NODE_ENV !== "production" ? process.env.NOTION_TOKEN?.trim() : undefined;
  const token = req.headers.get("x-notion-token")?.trim() || serverToken;
  if (!token) throw new NotionError("Add your Notion integration secret in Settings → Connections.", 400);
  return token;
}

export async function notion<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${NOTION}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg =
      res.status === 401
        ? "Notion rejected the secret. Copy it again from your integration’s settings."
        : res.status === 404
          ? "Notion can’t see that database. Share it with your integration (••• → Connections)."
          : res.status === 429
            ? "Notion is rate-limiting. Wait a moment and try again."
            : body?.message || `Notion error ${res.status}`;
    throw new NotionError(msg, res.status === 401 || res.status === 404 ? res.status : 502);
  }
  return res.json();
}

export const errorResponse = (e: unknown) =>
  e instanceof NotionError
    ? Response.json({ error: e.message }, { status: e.status })
    : Response.json({ error: "Couldn’t reach Notion. Check your connection and try again." }, { status: 502 });

type RichText = { plain_text: string }[];
export const plain = (rt?: RichText) => (rt ?? []).map((t) => t.plain_text).join("");

/* ---------- blocks -> BlockNote ---------- */

interface NBlock {
  type: string;
  [k: string]: unknown;
}

const BLOCK_MAP: Record<string, (b: { rich_text: RichText; checked?: boolean }) => object> = {
  paragraph: (b) => ({ type: "paragraph", content: plain(b.rich_text) }),
  heading_1: (b) => ({ type: "heading", props: { level: 1 }, content: plain(b.rich_text) }),
  heading_2: (b) => ({ type: "heading", props: { level: 2 }, content: plain(b.rich_text) }),
  heading_3: (b) => ({ type: "heading", props: { level: 3 }, content: plain(b.rich_text) }),
  to_do: (b) => ({ type: "checkListItem", props: { checked: !!b.checked }, content: plain(b.rich_text) }),
  bulleted_list_item: (b) => ({ type: "bulletListItem", content: plain(b.rich_text) }),
  numbered_list_item: (b) => ({ type: "numberedListItem", content: plain(b.rich_text) }),
  quote: (b) => ({ type: "paragraph", content: plain(b.rich_text) }),
  callout: (b) => ({ type: "paragraph", content: plain(b.rich_text) }),
  toggle: (b) => ({ type: "paragraph", content: plain(b.rich_text) }),
};

/** First-level blocks of a page as BlockNote blocks (unsupported types are skipped). */
export async function pageContent(token: string, pageId: string) {
  const out: object[] = [];
  let cursor = "";
  do {
    const q = new URLSearchParams({ page_size: "100", ...(cursor ? { start_cursor: cursor } : {}) });
    const page = await notion<{ results: NBlock[]; has_more: boolean; next_cursor: string | null }>(
      token,
      `/blocks/${pageId}/children?${q}`,
    );
    for (const b of page.results) {
      const conv = BLOCK_MAP[b.type];
      if (conv) out.push(conv(b[b.type] as { rich_text: RichText; checked?: boolean }));
    }
    cursor = page.has_more ? (page.next_cursor ?? "") : "";
  } while (cursor && out.length < 300);
  return out;
}
