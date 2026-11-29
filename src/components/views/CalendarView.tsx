"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { WorkspaceApi } from "@/components/tree/Workspace";
import { useIsMobile } from "@/lib/hooks";
import { addDays, formatDate, formatTime, fromMinutes, parseDate, startOfWeek, toDateStr, toMinutes, todayStr } from "@/lib/time";
import type { TaskNode } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { Icon } from "@/lib/icons";
import { plural, useT } from "@/lib/i18n/useT";

const HOUR_H = 52;
const SNAP = 15;
const GUTTER = 52;

interface Drag {
  id: string;
  mode: "move" | "resize";
  x0: number;
  y0: number;
  colW: number;
  dayIdx: number;
  start: number;
  end: number;
  dDays: number;
  dMin: number;
  moved: boolean;
}

export function CalendarView({ api }: { api: WorkspaceApi }) {
  const t = useT();
  const { nodes, blocked, open, addTask } = api;
  const isMobile = useIsMobile();
  const { weekStartsOn, dayStart, dayEnd, use24h, defaultDuration, set: setSettings } = useSettings();
  const updateNode = useUniverseStore((s) => s.updateNode);

  const days = isMobile ? 3 : 7;
  const [anchor, setAnchor] = useState(() => new Date());
  const start = days === 7 ? startOfWeek(anchor, weekStartsOn) : new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  const startKey = toDateStr(start);
  const dates = useMemo(() => Array.from({ length: days }, (_, i) => toDateStr(addDays(parseDate(startKey), i))), [startKey, days]);
  const today = todayStr();

  const scrollRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [nowMin, setNowMin] = useState(() => new Date().getHours() * 60 + new Date().getMinutes());

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = Math.max(0, (toMinutes(dayStart) / 60) * HOUR_H - 12);
  }, [dayStart]);
  useEffect(() => {
    const timer = setInterval(() => setNowMin(new Date().getHours() * 60 + new Date().getMinutes()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const tasks = useMemo(() => nodes.filter((n) => n.kind === "task" && n.date && dates.includes(n.date)), [nodes, dates]);
  const undated = nodes.filter((n) => n.kind === "task" && !n.date && n.status !== "done").length;

  const span = (n: TaskNode) => {
    const s = toMinutes(n.startTime!);
    const e = n.endTime ? Math.max(toMinutes(n.endTime), s + SNAP) : s + defaultDuration;
    return { s, e: Math.min(e, 24 * 60) };
  };

  /** timed tasks per day, with side-by-side lanes for overlaps */
  const timed = useMemo(() => {
    const out = new Map<string, { node: TaskNode; s: number; e: number; lane: number; lanes: number }[]>();
    for (const d of dates) {
      const list = tasks
        .filter((n) => n.date === d && n.startTime)
        .map((node) => ({ node, ...span(node), lane: 0, lanes: 1 }))
        .sort((a, b) => a.s - b.s || b.e - a.e);
      const laneEnds: number[] = [];
      let cluster: typeof list = [];
      let clusterEnd = -1;
      const closeCluster = () => {
        const n = Math.max(1, ...cluster.map((c) => c.lane + 1));
        cluster.forEach((c) => (c.lanes = n));
        cluster = [];
        laneEnds.length = 0;
      };
      for (const item of list) {
        if (item.s >= clusterEnd && cluster.length) closeCluster();
        let lane = laneEnds.findIndex((end) => end <= item.s);
        if (lane === -1) lane = laneEnds.length;
        laneEnds[lane] = item.e;
        item.lane = lane;
        cluster.push(item);
        clusterEnd = Math.max(clusterEnd, item.e);
      }
      closeCluster();
      out.set(d, list);
    }
    return out;
  }, [tasks, dates]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- drag to move / resize ---------- */

  const beginDrag = (e: RPointerEvent, n: TaskNode, mode: Drag["mode"], dayIdx: number) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const colW = ((gridRef.current?.clientWidth ?? 700) - GUTTER) / days;
    const { s, e: end } = span(n);
    setDrag({ id: n.id, mode, x0: e.clientX, y0: e.clientY, colW, dayIdx, start: s, end, dDays: 0, dMin: 0, moved: false });
  };

  const moveDrag = (e: RPointerEvent) => {
    if (!drag) return;
    const dMin = Math.round(((e.clientY - drag.y0) / HOUR_H) * 60 / SNAP) * SNAP;
    const dDays = drag.mode === "move" ? Math.max(-drag.dayIdx, Math.min(days - 1 - drag.dayIdx, Math.round((e.clientX - drag.x0) / drag.colW))) : 0;
    const moved = drag.moved || Math.abs(e.clientY - drag.y0) > 4 || Math.abs(e.clientX - drag.x0) > 4;
    if (dMin !== drag.dMin || dDays !== drag.dDays || moved !== drag.moved) setDrag({ ...drag, dMin, dDays, moved });
  };

  const preview = (d: Drag) => {
    if (d.mode === "resize") return { date: dates[d.dayIdx], s: d.start, e: Math.max(d.start + SNAP, Math.min(24 * 60, d.end + d.dMin)) };
    const dur = d.end - d.start;
    const s = Math.max(0, Math.min(24 * 60 - dur, d.start + d.dMin));
    return { date: dates[d.dayIdx + d.dDays], s, e: s + dur };
  };

  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) return open(d.id);
    const p = preview(d);
    updateNode(d.id, { date: p.date, startTime: fromMinutes(p.s), endTime: fromMinutes(p.e) });
  };

  /* ---------- create ---------- */

  const createAt = (date: string, clientY: number, colEl: HTMLElement) => {
    const y = clientY - colEl.getBoundingClientRect().top;
    const s = Math.max(0, Math.min(24 * 60 - 30, Math.floor(((y / HOUR_H) * 60) / 30) * 30));
    addTask({ patch: { date, startTime: fromMinutes(s), endTime: fromMinutes(Math.min(24 * 60 - 1, s + defaultDuration)) } });
  };

  const shift = (dir: 1 | -1) => setAnchor((a) => addDays(a, dir * days));
  const rangeLabel = `${formatDate(dates[0], { day: "numeric", month: "short" })} – ${formatDate(
    dates[dates.length - 1],
    { day: "numeric", month: "short", year: "numeric" },
  )}`;

  const workS = toMinutes(dayStart);
  const workE = toMinutes(dayEnd);
  const blockStyle = (n: TaskNode) =>
    n.status === "done"
      ? "bg-sunken text-muted line-through"
      : n.status === "doing"
        ? "bg-accent text-on-accent"
        : blocked.has(n.id)
          ? "tone-hatch bg-tone text-ink/70"
          : "bg-paper text-ink";

  return (
    <div className="absolute inset-0 flex flex-col bg-paper pb-[72px] text-ink lg:pb-0" ref={gridRef}>
      {/* header */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 sm:px-4">
        <button
          type="button"
          onClick={() => setAnchor(new Date())}
          className="rounded-md border border-line px-3 py-1 text-sm font-medium shadow-ink-sm hover:bg-ink/5"
        >
          {t("Today")}
        </button>
        <button type="button" aria-label={t("Previous")} onClick={() => shift(-1)} className="grid h-8 w-8 place-items-center rounded-md hover:bg-ink/5">
          <ChevronLeft size={20} strokeWidth={2} />
        </button>
        <button type="button" aria-label={t("Next")} onClick={() => shift(1)} className="grid h-8 w-8 place-items-center rounded-md hover:bg-ink/5">
          <ChevronRight size={20} strokeWidth={2} />
        </button>
        <h2 className="font-sfx text-xl  sm:text-2xl">{rangeLabel}</h2>
        {undated > 0 && (
          <button type="button" onClick={() => setSettings({ view: "list" })} className="ml-auto text-xs font-medium text-ink/60 underline underline-offset-2 hover:text-ink">
            {plural(t, undated, "{n} task without a date", "{n} tasks without a date")}
          </button>
        )}
      </div>

      {/* day headings + all-day row */}
      <div className="grid border-b border-line" style={{ gridTemplateColumns: `${GUTTER}px repeat(${days}, minmax(0, 1fr))` }}>
        <div className="flex items-end justify-end pb-1 pr-1.5 text-[10px] font-medium text-ink/50">{t("all day")}</div>
        {dates.map((d) => {
          const dt = parseDate(d);
          const allDay = tasks.filter((n) => n.date === d && !n.startTime);
          return (
            <div
              key={d}
              className="min-w-0 cursor-cell border-l border-line px-1 pb-1.5 pt-1"
              onClick={(e) => e.target === e.currentTarget && addTask({ patch: { date: d } })}
            >
              <div className="pointer-events-none mb-1 flex items-baseline gap-1.5 px-0.5">
                <span className="text-xs font-medium uppercase text-ink/55">{formatDate(d, { weekday: "short" })}</span>
                <span
                  className={`grid h-7 min-w-7 place-items-center rounded-full px-1 text-sm font-semibold ${
                    d === today ? "bg-accent text-on-accent" : ""
                  }`}
                >
                  {dt.getDate()}
                </span>
              </div>
              <div className="space-y-1">
                {allDay.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => open(n.id)}
                    className={`block w-full truncate rounded-md border border-line px-1.5 py-0.5 text-left text-xs font-medium ${blockStyle(n)}`}
                    style={n.color && n.status === "todo" ? { boxShadow: `inset 4px 0 0 ${n.color}` } : undefined}
                  >
                    <Icon name={n.icon} size={12} className="mr-0.5 inline -translate-y-px" />{n.title}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* time grid */}
      <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-y-auto" onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)}>
        <div className="relative grid" style={{ gridTemplateColumns: `${GUTTER}px repeat(${days}, minmax(0, 1fr))`, height: 24 * HOUR_H }}>
          {/* hour labels */}
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => (
              <span key={h} className="absolute right-1.5 -translate-y-1/2 text-[10px] font-medium text-ink/50" style={{ top: h * HOUR_H }}>
                {h ? formatTime(fromMinutes(h * 60), use24h) : ""}
              </span>
            ))}
          </div>

          {dates.map((d, dayIdx) => (
            <div
              key={d}
              className="relative cursor-cell border-l border-line"
              onClick={(e) => {
                if (e.target === e.currentTarget) createAt(d, e.clientY, e.currentTarget);
              }}
            >
              {/* off-hours shading + hour lines */}
              <div className="tone-hatch pointer-events-none absolute inset-x-0 top-0 opacity-50" style={{ height: (workS / 60) * HOUR_H }} />
              <div className="tone-hatch pointer-events-none absolute inset-x-0 bottom-0 opacity-50" style={{ top: (workE / 60) * HOUR_H }} />
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-line" style={{ top: h * HOUR_H }} />
              ))}

              {d === today && (
                <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: (nowMin / 60) * HOUR_H }}>
                  <span className="-ml-1 h-2.5 w-2.5 rounded-full bg-accent" />
                  <span className="h-[2.5px] flex-1 bg-accent" />
                </div>
              )}

              {(timed.get(d) ?? []).map(({ node: n, s, e, lane, lanes }) => {
                // keep the original mounted while dragging: it holds the pointer capture
                const ghost = drag?.id === n.id && drag.moved;
                return (
                  <TimedBlock
                    key={n.id}
                    n={n}
                    s={s}
                    e={e}
                    lane={lane}
                    lanes={lanes}
                    className={`${blockStyle(n)} ${ghost ? "opacity-30" : ""}`}
                    use24h={use24h}
                    onDown={(ev, mode) => beginDrag(ev, n, mode, dayIdx)}
                  />
                );
              })}
            </div>
          ))}

          {/* the block being dragged, drawn above everything */}
          {drag?.moved &&
            (() => {
              const n = nodes.find((x) => x.id === drag.id);
              if (!n) return null;
              const p = preview(drag);
              const col = dates.indexOf(p.date);
              return (
                <div
                  className="pointer-events-none absolute z-20"
                  style={{
                    left: `calc(${GUTTER}px + (100% - ${GUTTER}px) * ${col} / ${days})`,
                    width: `calc((100% - ${GUTTER}px) / ${days})`,
                    top: 0,
                    bottom: 0,
                  }}
                >
                  <TimedBlock n={n} s={p.s} e={p.e} lane={0} lanes={1} className={`${blockStyle(n)} rotate-1 shadow-ink`} use24h={use24h} lifted />
                </div>
              );
            })()}
        </div>
      </div>
    </div>
  );
}

function TimedBlock({
  n,
  s,
  e,
  lane,
  lanes,
  className,
  use24h,
  onDown,
  lifted,
}: {
  n: TaskNode;
  s: number;
  e: number;
  lane: number;
  lanes: number;
  className: string;
  use24h: boolean;
  onDown?: (ev: RPointerEvent, mode: "move" | "resize") => void;
  lifted?: boolean;
}) {
  const t = useT();
  const h = Math.max(((e - s) / 60) * HOUR_H, 22);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={t("{title}, {start} to {end}", { title: n.title, start: formatTime(fromMinutes(s), use24h), end: formatTime(fromMinutes(e), use24h) })}
      onPointerDown={(ev) => onDown?.(ev, "move")}
      className={`group absolute touch-none select-none overflow-hidden rounded-md border border-line px-1.5 py-0.5 text-xs leading-tight shadow-ink-sm ${
        lifted ? "" : "cursor-grab transition-shadow hover:shadow-ink active:cursor-grabbing"
      } ${className}`}
      style={{
        top: (s / 60) * HOUR_H,
        height: h,
        left: `calc(${(lane / lanes) * 100}% + 2px)`,
        width: `calc(${100 / lanes}% - 5px)`,
        ...(n.color && n.status === "todo" ? { boxShadow: `inset 4px 0 0 ${n.color}` } : {}),
      }}
    >
      <p className="truncate font-semibold">
        <Icon name={n.icon} size={12} className="mr-0.5 inline -translate-y-px" />{n.title}
      </p>
      {h > 34 && (
        <p className="truncate font-medium opacity-75">
          {formatTime(fromMinutes(s), use24h)}–{formatTime(fromMinutes(e), use24h)}
        </p>
      )}
      {onDown && (
        <span
          aria-hidden
          onPointerDown={(ev) => onDown(ev, "resize")}
          className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100"
          style={{ background: "repeating-linear-gradient(90deg, var(--ink) 0 3px, transparent 3px 6px)" }}
        />
      )}
    </div>
  );
}
