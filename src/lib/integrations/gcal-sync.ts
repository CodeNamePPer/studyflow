"use client";

import type { TaskNode } from "@/lib/types";
import { getSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { deleteEvent, eventToFields, listEvents, upsertEvent, useGoogle, type GEvent } from "./google";
import { addDays } from "@/lib/time";

/** Node ids whose next change came from Google; auto-sync skips echoing them back once. */
export const fromGoogle = new Set<string>();

const universeName = (n: TaskNode) => (n.universeId ? useUniverseStore.getState().universes[n.universeId]?.name : "Inbox") ?? "";

export async function pushNodes(nodes: TaskNode[]) {
  const { google, defaultDuration } = getSettings();
  const store = useUniverseStore.getState();
  for (const n of nodes) {
    if (n.kind !== "task") continue;
    if (n.date) {
      const ev = await upsertEvent(google.calendarId, n, universeName(n), defaultDuration);
      if (ev.id !== n.gcalEventId) await store.patchNodes([{ id: n.id, patch: { gcalEventId: ev.id } }]);
    } else if (n.gcalEventId) {
      await deleteEvent(google.calendarId, n.gcalEventId);
      await store.patchNodes([{ id: n.id, patch: { gcalEventId: null } }]);
    }
  }
}

export async function deleteEvents(eventIds: string[]) {
  const { google } = getSettings();
  for (const id of eventIds) await deleteEvent(google.calendarId, id);
}

/**
 * Two-way sync:
 * 1. every dated task without an event gets one;
 * 2. events edited in Google after the task changed here update the task;
 * 3. events that aren't tasks yet are returned so the user can choose to import them.
 */
export async function syncNow() {
  const { google } = getSettings();
  useGoogle.setState({ busy: true, error: null });
  try {
    const store = useUniverseStore.getState();
    const all = Object.values(store.nodes);
    const missing = all.filter((n) => n.kind === "task" && n.date && !n.gcalEventId);
    await pushNodes(missing);

    const events = await listEvents(google.calendarId, addDays(new Date(), -14), addDays(new Date(), 90));
    const nodes = Object.values(useUniverseStore.getState().nodes);
    const byEvent = new Map(nodes.filter((n) => n.gcalEventId).map((n) => [n.gcalEventId!, n]));
    const byOwnId = new Map(nodes.map((n) => [n.id, n]));

    const patches: { id: string; patch: Partial<TaskNode> }[] = [];
    const external: GEvent[] = [];
    for (const ev of events) {
      const node = byEvent.get(ev.id) ?? byOwnId.get(ev.extendedProperties?.private?.todoUniverseId ?? "");
      if (!node) {
        if (!ev.extendedProperties?.private?.todoUniverseId) external.push(ev);
        continue;
      }
      if (new Date(ev.updated).getTime() <= new Date(node.updatedAt).getTime() + 2000) continue;
      const f = eventToFields(ev);
      const changed = (["title", "status", "date", "startTime", "endTime"] as const).some((k) => node[k] !== f[k]);
      if (changed) {
        fromGoogle.add(node.id);
        patches.push({ id: node.id, patch: { ...f, gcalEventId: ev.id } });
      }
    }
    if (patches.length) await store.patchNodes(patches, true);
    useGoogle.setState({ lastSync: new Date().toISOString() });
    return { pushed: missing.length, pulled: patches.length, external };
  } catch (e) {
    useGoogle.setState({ error: (e as Error).message });
    throw e;
  } finally {
    useGoogle.setState({ busy: false });
  }
}

export async function importEvents(universeId: string, events: GEvent[]) {
  const { google } = getSettings();
  return useUniverseStore.getState().importTasks(
    universeId,
    { key: `calendar:${google.calendarId}`, title: "Google Calendar", icon: "calendar", type: "gcal" },
    events.map((ev) => ({ ...eventToFields(ev), icon: "calendar", gcalEventId: ev.id, source: { type: "gcal", id: ev.id, url: ev.htmlLink } })),
  );
}
