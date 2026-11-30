import { errorResponse, notion, requireUser, NotionError, pageContent, plain, tokenFrom } from "@/lib/integrations/notion-server";

interface PropValue {
  type: string;
  title?: { plain_text: string }[];
  rich_text?: { plain_text: string }[];
  status?: { name: string } | null;
  select?: { name: string } | null;
  checkbox?: boolean;
  date?: { start: string; end: string | null } | null;
}
interface Page {
  id: string;
  url: string;
  icon?: { type: string; emoji?: string } | null;
  properties: Record<string, PropValue>;
}

const MAX_ROWS = 500;
const MAX_WITH_CONTENT = 60;

/**
 * Reads rows of one Notion data source and returns them in a flat, app-friendly shape.
 * The browser decides how status values map to To do / Doing / Done.
 */
export async function POST(req: Request) {
  try {
    await requireUser();
    const token = tokenFrom(req);
    const body = (await req.json()) as {
      dataSourceId: string;
      titleProp: string;
      statusProp?: string | null;
      dateProp?: string | null;
      includeContent?: boolean;
    };
    if (!body.dataSourceId || !body.titleProp) throw new NotionError("Pick a database and its title column.");
    // the id goes into a Notion API path: only a Notion id (uuid, with or without dashes) is allowed
    if (!/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(body.dataSourceId))
      throw new NotionError("That isn’t a Notion database id.");

    const pages: Page[] = [];
    let cursor = "";
    do {
      const res = await notion<{ results: Page[]; has_more: boolean; next_cursor: string | null }>(
        token,
        `/data_sources/${body.dataSourceId}/query`,
        { method: "POST", body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }) },
      );
      pages.push(...res.results.filter((r) => (r as { object?: string }).object !== "data_source"));
      cursor = res.has_more ? (res.next_cursor ?? "") : "";
    } while (cursor && pages.length < MAX_ROWS);

    const rows = [];
    for (const [i, p] of pages.slice(0, MAX_ROWS).entries()) {
      const t = p.properties[body.titleProp];
      const s = body.statusProp ? p.properties[body.statusProp] : undefined;
      const d = body.dateProp ? p.properties[body.dateProp] : undefined;
      const status =
        s?.type === "checkbox" ? (s.checkbox ? "__checked" : "__unchecked") : (s?.status?.name ?? s?.select?.name ?? null);
      rows.push({
        id: p.id,
        url: p.url,
        icon: p.icon?.type === "emoji" ? p.icon.emoji : null,
        title: plain(t?.title ?? t?.rich_text) || "Untitled",
        status,
        date: d?.date ? { start: d.date.start, end: d.date.end } : null,
        content: body.includeContent && i < MAX_WITH_CONTENT ? await pageContent(token, p.id) : null,
      });
    }
    return Response.json({ rows, truncated: pages.length >= MAX_ROWS });
  } catch (e) {
    return errorResponse(e);
  }
}
