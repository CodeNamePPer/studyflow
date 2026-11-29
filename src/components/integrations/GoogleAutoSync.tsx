"use client";

import { useEffect } from "react";
import { deleteEvents, fromGoogle, pushNodes } from "@/lib/integrations/gcal-sync";
import { GoogleAuthError, isConnected } from "@/lib/integrations/google";
import type { TaskNode } from "@/lib/types";
import { getSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { tr } from "@/lib/i18n/useT";

const FIELDS = ["title", "status", "date", "startTime", "endTime"] as const;

/** Watches task edits and pushes the ones that matter to Google Calendar, batched. */
export function GoogleAutoSync() {
  useEffect(() => {
    const dirty = new Map<string, TaskNode>();
    const removed = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let warned = false;

    const flush = async () => {
      timer = null;
      const latest = useUniverseStore.getState().nodes;
      const nodes = [...dirty.keys()].map((id) => latest[id]).filter((n): n is TaskNode => !!n);
      const events = [...removed];
      dirty.clear();
      removed.clear();
      try {
        if (events.length) await deleteEvents(events);
        if (nodes.length) await pushNodes(nodes);
      } catch (e) {
        if (e instanceof GoogleAuthError) {
          if (!warned) toast(tr("Google Calendar needs reconnecting. Open Settings → Connections."), "error");
          warned = true;
        } else {
          console.error(e);
          toast(tr("Calendar sync failed: {msg}", { msg: (e as Error).message }), "error");
        }
      }
    };

    return useUniverseStore.subscribe((state, prev) => {
      if (state.nodes === prev.nodes) return;
      const { google } = getSettings();
      if (!google.autoSync || !isConnected()) return;

      for (const [id, n] of Object.entries(state.nodes)) {
        const old = prev.nodes[id];
        if (n.kind !== "task") continue;
        if (fromGoogle.delete(id)) continue;
        if (!old) {
          if (n.date) dirty.set(id, n);
          continue;
        }
        if (FIELDS.some((f) => old[f] !== n[f]) && (n.date || n.gcalEventId)) dirty.set(id, n);
      }
      for (const [id, old] of Object.entries(prev.nodes)) {
        if (!state.nodes[id] && old.gcalEventId) removed.add(old.gcalEventId);
      }
      if ((dirty.size || removed.size) && !timer) timer = setTimeout(flush, 1500);
    });
  }, []);

  return null;
}
