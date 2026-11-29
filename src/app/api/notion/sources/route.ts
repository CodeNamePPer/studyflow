import { errorResponse, notion, requireUser, plain, tokenFrom } from "@/lib/integrations/notion-server";

interface DataSource {
  id: string;
  title?: { plain_text: string }[];
  icon?: { type: string; emoji?: string } | null;
  url?: string;
  properties?: Record<
    string,
    { name: string; type: string; status?: { options: { name: string }[] }; select?: { options: { name: string }[] } }
  >;
}

/** Lists the Notion databases (data sources) the integration can see, with their columns. */
export async function POST(req: Request) {
  try {
    await requireUser();
    const token = tokenFrom(req);
    const { query = "" } = (await req.json().catch(() => ({}))) as { query?: string };
    const res = await notion<{ results: DataSource[] }>(token, "/search", {
      method: "POST",
      body: JSON.stringify({
        query,
        filter: { property: "object", value: "data_source" },
        sort: { timestamp: "last_edited_time", direction: "descending" },
        page_size: 50,
      }),
    });
    const sources = res.results.map((ds) => ({
      id: ds.id,
      title: plain(ds.title) || "Untitled database",
      icon: ds.icon?.type === "emoji" ? ds.icon.emoji : null,
      url: ds.url ?? null,
      properties: Object.values(ds.properties ?? {}).map((p) => ({
        name: p.name,
        type: p.type,
        options: (p.status?.options ?? p.select?.options ?? []).map((o) => o.name),
      })),
    }));
    return Response.json({ sources });
  } catch (e) {
    return errorResponse(e);
  }
}
