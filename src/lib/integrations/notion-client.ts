"use client";

import { toDateStr } from "@/lib/time";
import type { TaskStatus } from "@/lib/types";
import type { ImportedTask } from "@/store/useUniverseStore";
import { toIconName } from "@/lib/icons";

export interface NotionProperty {
  name: string;
  type: string;
  options: string[];
}
export interface NotionSource {
  id: string;
  title: string;
  icon: string | null;
  url: string | null;
  properties: NotionProperty[];
}
export interface NotionRow {
  id: string;
  url: string;
  icon: string | null;
  title: string;
  status: string | null;
  date: { start: string; end: string | null } | null;
  content: unknown[] | null;
}

async function post<T>(path: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { "x-notion-token": token } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

export const fetchSources = (token: string, query = "") =>
  post<{ sources: NotionSource[] }>("/api/notion/sources", token, { query }).then((r) => r.sources);

export const fetchRows = (
  token: string,
  opts: { dataSourceId: string; titleProp: string; statusProp: string | null; dateProp: string | null; includeContent: boolean },
) => post<{ rows: NotionRow[]; truncated: boolean }>("/api/notion/import", token, opts);

/** Best guess for a Notion status/select value. The user can change it before importing. */
export function guessStatus(value: string): TaskStatus {
  const v = value.toLowerCase();
  if (v === "__checked" || /done|complete|finish|closed|shipped|เสร็จ/.test(v)) return "done";
  if (/progress|doing|active|started|review|working|กำลัง/.test(v)) return "doing";
  return "todo";
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

function toSchedule(date: NotionRow["date"]) {
  if (!date) return { date: null, startTime: null, endTime: null };
  if (!date.start.includes("T")) return { date: date.start.slice(0, 10), startTime: null, endTime: null };
  const s = new Date(date.start);
  const e = date.end ? new Date(date.end) : null;
  return { date: toDateStr(s), startTime: hhmm(s), endTime: e && toDateStr(e) === toDateStr(s) ? hhmm(e) : null };
}

export function rowToTask(row: NotionRow, statusMap: Record<string, TaskStatus>): ImportedTask {
  return {
    title: row.title,
    icon: row.icon ? toIconName(row.icon) : undefined,
    status: row.status ? (statusMap[row.status] ?? guessStatus(row.status)) : "todo",
    ...toSchedule(row.date),
    content: row.content ?? undefined,
    source: { type: "notion", id: row.id, url: row.url },
  };
}
