"use client";

import { create } from "zustand";
import { addDays, fromMinutes, toDateStr, toMinutes } from "@/lib/time";
import type { TaskNode } from "@/lib/types";

/**
 * Google Calendar, straight from the browser:
 * Google Identity Services gives a short-lived access token (no server, no secret),
 * then we call the Calendar REST API with it. Only the Client ID is needed.
 */

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const API = "https://www.googleapis.com/calendar/v3";
const TOKEN_KEY = "todo-universe:gtoken";

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}
interface TokenClient {
  requestAccessToken: (o?: { prompt?: string }) => void;
}
interface GoogleOAuth {
  initTokenClient: (cfg: {
    client_id: string;
    scope: string;
    callback: (r: TokenResponse) => void;
    error_callback?: (e: { type: string; message?: string }) => void;
  }) => TokenClient;
  revoke: (token: string, done?: () => void) => void;
}
declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth } };
  }
}

interface GoogleState {
  token: string | null;
  expiresAt: number;
  busy: boolean;
  lastSync: string | null;
  error: string | null;
}

export const useGoogle = create<GoogleState>(() => {
  if (typeof window !== "undefined") {
    try {
      const saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? "null");
      if (saved && saved.expiresAt > Date.now() + 60_000)
        return { token: saved.token, expiresAt: saved.expiresAt, busy: false, lastSync: null, error: null };
    } catch {}
  }
  return { token: null, expiresAt: 0, busy: false, lastSync: null, error: null };
});

export const isConnected = () => {
  const { token, expiresAt } = useGoogle.getState();
  return !!token && expiresAt > Date.now() + 30_000;
};

let gisPromise: Promise<GoogleOAuth> | null = null;
function loadGis(): Promise<GoogleOAuth> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google.accounts.oauth2);
  gisPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () =>
      window.google?.accounts?.oauth2 ? resolve(window.google.accounts.oauth2) : reject(new Error("Google sign-in failed to load"));
    s.onerror = () => {
      gisPromise = null;
      reject(new Error("Couldn’t reach Google. Check your connection."));
    };
    document.head.appendChild(s);
  });
  return gisPromise;
}

/** Opens Google's consent popup. Must be called from a click. */
export async function connectGoogle(clientId: string): Promise<void> {
  if (!clientId.trim()) throw new Error("Add your Google OAuth Client ID first.");
  const oauth = await loadGis();
  await new Promise<void>((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: clientId.trim(),
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error_description || r.error || "Google sign-in was cancelled."));
        const expiresAt = Date.now() + (r.expires_in ?? 3600) * 1000;
        useGoogle.setState({ token: r.access_token, expiresAt, error: null });
        sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: r.access_token, expiresAt }));
        resolve();
      },
      error_callback: (e) => reject(new Error(e.type === "popup_closed" ? "Google sign-in was closed." : e.message || e.type)),
    });
    client.requestAccessToken({ prompt: useGoogle.getState().token ? "" : "consent" });
  });
}

export async function disconnectGoogle() {
  const { token } = useGoogle.getState();
  if (token) {
    try {
      (await loadGis()).revoke(token);
    } catch {}
  }
  sessionStorage.removeItem(TOKEN_KEY);
  useGoogle.setState({ token: null, expiresAt: 0 });
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { token } = useGoogle.getState();
  if (!token || !isConnected()) throw new GoogleAuthError();
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers },
  });
  if (res.status === 401) {
    sessionStorage.removeItem(TOKEN_KEY);
    useGoogle.setState({ token: null, expiresAt: 0 });
    throw new GoogleAuthError();
  }
  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(body?.error?.message || `Google Calendar error ${res.status}`) as Error & { status: number };
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export class GoogleAuthError extends Error {
  constructor() {
    super("Google Calendar is disconnected. Connect again in Settings.");
  }
}

/* ---------- mapping ---------- */

export interface GEvent {
  id: string;
  summary?: string;
  description?: string;
  status?: string;
  updated: string;
  htmlLink?: string;
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
  extendedProperties?: { private?: Record<string, string> };
}

const DONE_MARK = "✓ ";
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function taskToEvent(node: TaskNode, universeName: string, defaultDuration: number) {
  const date = node.date!;
  const base = {
    summary: (node.status === "done" ? DONE_MARK : "") + node.title,
    description: `From TODO UNIVERSE: ${universeName}`,
    extendedProperties: { private: { todoUniverseId: node.id } },
  };
  if (!node.startTime) {
    return { ...base, start: { date }, end: { date: toDateStr(addDays(new Date(date + "T00:00:00"), 1)) } };
  }
  const end = node.endTime ?? fromMinutes(toMinutes(node.startTime) + defaultDuration);
  return {
    ...base,
    start: { dateTime: `${date}T${node.startTime}:00`, timeZone: tz() },
    end: { dateTime: `${date}T${end}:00`, timeZone: tz() },
  };
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** Calendar event -> task fields (local time). */
export function eventToFields(ev: GEvent) {
  const raw = ev.summary?.trim() || "(No title)";
  const done = raw.startsWith(DONE_MARK.trim());
  const title = done ? raw.slice(DONE_MARK.trim().length).trim() : raw;
  if (ev.start.dateTime) {
    const s = new Date(ev.start.dateTime);
    const e = ev.end.dateTime ? new Date(ev.end.dateTime) : null;
    return {
      title,
      status: done ? ("done" as const) : ("todo" as const),
      date: toDateStr(s),
      startTime: hhmm(s),
      endTime: e && toDateStr(e) === toDateStr(s) ? hhmm(e) : null,
    };
  }
  return { title, status: done ? ("done" as const) : ("todo" as const), date: ev.start.date ?? null, startTime: null, endTime: null };
}

/* ---------- calls ---------- */

const cal = (calendarId: string) => `/calendars/${encodeURIComponent(calendarId || "primary")}`;

export async function upsertEvent(calendarId: string, node: TaskNode, universeName: string, defaultDuration: number) {
  const body = JSON.stringify(taskToEvent(node, universeName, defaultDuration));
  if (node.gcalEventId) {
    try {
      return await api<GEvent>(`${cal(calendarId)}/events/${encodeURIComponent(node.gcalEventId)}`, { method: "PATCH", body });
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status !== 404 && status !== 410) throw e;
    }
  }
  return api<GEvent>(`${cal(calendarId)}/events`, { method: "POST", body });
}

export async function deleteEvent(calendarId: string, eventId: string) {
  try {
    await api(`${cal(calendarId)}/events/${encodeURIComponent(eventId)}`, { method: "DELETE" });
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status !== 404 && status !== 410) throw e;
  }
}

export async function listEvents(calendarId: string, from: Date, to: Date): Promise<GEvent[]> {
  const out: GEvent[] = [];
  let pageToken = "";
  do {
    const q = new URLSearchParams({
      singleEvents: "true",
      orderBy: "startTime",
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      maxResults: "250",
      ...(pageToken ? { pageToken } : {}),
    });
    const page = await api<{ items: GEvent[]; nextPageToken?: string }>(`${cal(calendarId)}/events?${q}`);
    out.push(...(page.items ?? []).filter((e) => e.status !== "cancelled"));
    pageToken = page.nextPageToken ?? "";
  } while (pageToken && out.length < 1000);
  return out;
}

/** "Add to Google Calendar" link that works with no setup at all. */
export function addToCalendarUrl(node: TaskNode, universeName: string, defaultDuration: number) {
  if (!node.date) return null;
  const ev = taskToEvent(node, universeName, defaultDuration);
  const fmt = (v: { date?: string; dateTime?: string }) =>
    v.dateTime ? v.dateTime.replace(/[-:]/g, "").slice(0, 15) : (v.date ?? "").replace(/-/g, "");
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.summary,
    dates: `${fmt(ev.start)}/${fmt(ev.end)}`,
    details: ev.description,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}
