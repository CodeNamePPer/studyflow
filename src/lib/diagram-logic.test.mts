// Run with: npm test
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { DiagramNodeMeta, EdgeFlowAnimation, TaskEdge, TaskNode } from "./types.ts";
import { blockedSet, computeHidden, isDiagramNode, progressOf } from "./task-logic.ts";
import { normalizeDiagramMeta, normalizeEdge, normalizeNode } from "./data/normalize.ts";
import { fromLinkRow, fromTaskRow, toLinkRow, toTaskRow } from "./data/mappers.ts";

const T = "2026-12-06T09:00:00.000Z";
let seq = 0;

function node(p: Partial<TaskNode> = {}): TaskNode {
  return {
    id: p.id ?? `n${++seq}`,
    universeId: "u1",
    kind: "task",
    taskType: "task",
    title: p.title ?? "Node",
    icon: "list-todo",
    color: "",
    shape: null,
    status: "todo",
    priority: 0,
    estimateMin: null,
    checklist: [],
    date: null,
    startTime: null,
    endTime: null,
    content: null,
    links: [],
    position: { x: 0, y: 0 },
    collapsed: false,
    diagram: null,
    gcalEventId: null,
    source: null,
    createdAt: T,
    updatedAt: T,
    ...p,
  };
}

function edge(source: string, target: string, extra: Partial<TaskEdge> = {}): TaskEdge {
  return {
    id: extra.id ?? `${source}->${target}`,
    universeId: "u1",
    source,
    target,
    kind: "flow",
    createdAt: T,
    ...extra,
  };
}

describe("isDiagramNode", () => {
  it("classifies shape, group, and text as diagram nodes, not main or task", () => {
    assert.equal(isDiagramNode({ kind: "main" }), false);
    assert.equal(isDiagramNode({ kind: "task" }), false);
    assert.equal(isDiagramNode({ kind: "shape" }), true);
    assert.equal(isDiagramNode({ kind: "group" }), true);
    assert.equal(isDiagramNode({ kind: "text" }), true);
  });
});

describe("blockedSet with diagram nodes and edges", () => {
  it("blocks task -> task over flow edges when source is unfinished", () => {
    const a = node({ id: "a", kind: "task", status: "todo" });
    const b = node({ id: "b", kind: "task", status: "todo" });
    const c = node({ id: "c", kind: "task", status: "done" });
    const d = node({ id: "d", kind: "task", status: "todo" });
    const blocked = blockedSet([a, b, c, d], [edge("a", "b", { kind: "flow" }), edge("c", "d", { kind: "flow" })]);
    assert.deepEqual([...blocked], ["b"]);
  });

  it("ignores diagram edges even between unfinished tasks", () => {
    const a = node({ id: "a", kind: "task", status: "todo" });
    const b = node({ id: "b", kind: "task", status: "todo" });
    const blocked = blockedSet([a, b], [edge("a", "b", { kind: "diagram" }), edge("b", "a", { kind: "group" })]);
    assert.equal(blocked.size, 0);
  });

  it("never lets diagram nodes block tasks or become blocked themselves", () => {
    const m = node({ id: "m", kind: "main", status: "todo" });
    const s = node({ id: "s", kind: "shape", status: "todo" });
    const g = node({ id: "g", kind: "group", status: "todo" });
    const tx = node({ id: "tx", kind: "text", status: "todo" });
    const t = node({ id: "t", kind: "task", status: "todo" });
    const blocked = blockedSet(
      [m, s, g, tx, t],
      [
        edge("m", "t", { kind: "flow" }),
        edge("s", "t", { kind: "flow" }),
        edge("g", "t", { kind: "flow" }),
        edge("tx", "t", { kind: "flow" }),
        edge("t", "s", { kind: "flow" }),
        edge("t", "g", { kind: "flow" }),
        edge("t", "tx", { kind: "flow" }),
      ],
    );
    assert.equal(blocked.size, 0);
  });
});

describe("progressOf", () => {
  it("ignores main, shape, group, and text nodes and only counts tasks", () => {
    const nodes = [
      node({ id: "m", kind: "main", status: "done" }),
      node({ id: "s", kind: "shape", status: "todo" }),
      node({ id: "g", kind: "group", status: "done" }),
      node({ id: "tx", kind: "text", status: "todo" }),
      node({ id: "t1", kind: "task", status: "done" }),
      node({ id: "t2", kind: "task", status: "doing" }),
    ];
    assert.deepEqual(progressOf(nodes), { total: 2, done: 1, ratio: 0.5 });
  });
});

describe("computeHidden with cycles and collapsed branches", () => {
  it("keeps pure cyclic diagram nodes (A -> B -> A) visible", () => {
    const a = node({ id: "a", kind: "shape" });
    const b = node({ id: "b", kind: "shape" });
    const { hidden, hiddenCount } = computeHidden(
      [a, b],
      [edge("a", "b", { kind: "diagram" }), edge("b", "a", { kind: "diagram" })],
    );
    assert.equal(hidden.size, 0);
    assert.equal(hiddenCount.size, 0);
  });

  it("keeps a cycle with downstream nodes and multiple disconnected cycles visible", () => {
    const nodes = ["a", "b", "c", "x", "y"].map((id) => node({ id, kind: "shape" }));
    const edges = [
      edge("a", "b", { kind: "diagram" }),
      edge("b", "a", { kind: "diagram" }),
      edge("b", "c", { kind: "diagram" }),
      edge("x", "y", { kind: "diagram" }),
      edge("y", "x", { kind: "diagram" }),
    ];
    const { hidden } = computeHidden(nodes, edges);
    assert.equal(hidden.size, 0);
  });

  it("still hides children of a collapsed parent in standard trees", () => {
    const r = node({ id: "r", kind: "main" });
    const p = node({ id: "p", kind: "task", collapsed: true });
    const c1 = node({ id: "c1", kind: "task" });
    const c2 = node({ id: "c2", kind: "task" });
    const { hidden, hiddenCount } = computeHidden([r, p, c1, c2], [edge("r", "p"), edge("p", "c1"), edge("c1", "c2")]);
    assert.deepEqual([...hidden].sort(), ["c1", "c2"]);
    assert.equal(hiddenCount.get("p"), 2);
  });

  it("hides a cycle that lives exclusively behind a collapsed parent", () => {
    const r = node({ id: "r", kind: "main" });
    const p = node({ id: "p", kind: "task", collapsed: true });
    const a = node({ id: "a", kind: "shape" });
    const b = node({ id: "b", kind: "shape" });
    const { hidden, hiddenCount } = computeHidden(
      [r, p, a, b],
      [edge("r", "p"), edge("p", "a", { kind: "diagram" }), edge("a", "b", { kind: "diagram" }), edge("b", "a", { kind: "diagram" })],
    );
    assert.deepEqual([...hidden].sort(), ["a", "b"]);
    assert.equal(hiddenCount.get("p"), 2);
  });

  it("keeps a node visible in a diamond DAG if another uncollapsed path reaches it", () => {
    const r = node({ id: "r", kind: "main" });
    const a = node({ id: "a", kind: "task", collapsed: true });
    const b = node({ id: "b", kind: "task" });
    const c = node({ id: "c", kind: "task" });
    const { hidden, hiddenCount } = computeHidden([r, a, b, c], [edge("r", "a"), edge("r", "b"), edge("a", "c"), edge("b", "c")]);
    assert.equal(hidden.size, 0);
    assert.equal(hiddenCount.get("a"), 0);
  });

  it("keeps a collapsed node inside a pure cycle visible so the user can expand it", () => {
    const a = node({ id: "a", kind: "shape" });
    const b = node({ id: "b", kind: "shape", collapsed: true });
    const c = node({ id: "c", kind: "shape" });
    const { hidden, hiddenCount } = computeHidden(
      [a, b, c],
      [edge("a", "b", { kind: "diagram" }), edge("b", "a", { kind: "diagram" }), edge("b", "c", { kind: "diagram" })],
    );
    assert.equal(hidden.has("b"), false);
    assert.deepEqual([...hidden].sort(), ["a", "c"]);
    assert.equal(hiddenCount.get("b"), 2);
  });
});

describe("normalizeNode, normalizeDiagramMeta, and normalizeEdge", () => {
  it("preserves all valid NodeKind values and defaults unknown kinds to task", () => {
    for (const kind of ["main", "task", "shape", "group", "text"] as const) {
      assert.equal(normalizeNode({ id: "1", universeId: "u1", kind }).kind, kind);
    }
    assert.equal(normalizeNode({ id: "2", universeId: "u1", kind: "alien" }).kind, "task");
  });

  it("round-trips full diagram metadata and sanitizes/clamps bad inputs", () => {
    const valid: DiagramNodeMeta = {
      shapeType: "diamond",
      width: 240,
      height: 120,
      fill: "sky",
      stroke: "#0284c7",
      strokeStyle: "dashed",
      textAlign: "center",
      fontSize: "lg",
      subtitle: "Auth check",
    };
    const out = normalizeNode({ id: "s1", universeId: "u1", kind: "shape", diagram: valid });
    assert.deepEqual(out.diagram, valid);

    const sanitized = normalizeDiagramMeta({
      shapeType: "not-a-shape",
      width: 99999,
      height: 5,
      fill: "  emerald  ",
      stroke: " ".repeat(5) + "x".repeat(60),
      strokeStyle: "wavy",
      textAlign: "justify",
      fontSize: "xxl",
      subtitle: "  " + "a".repeat(250) + "  ",
    });
    assert.deepEqual(sanitized, {
      width: 2400,
      height: 24,
      fill: "emerald",
      stroke: "x".repeat(40),
      subtitle: "a".repeat(200),
    });

    assert.equal(normalizeDiagramMeta(null), null);
    assert.equal(normalizeDiagramMeta([]), null);
    assert.equal(normalizeDiagramMeta({ shapeType: "bad", width: -10, height: NaN }), null);
  });

  it("round-trips full diagram edge fields and sanitizes invalid values", () => {
    const flowAnimation: EdgeFlowAnimation = {
      enabled: true,
      style: "pulse",
      direction: "both",
      speed: "fast",
    };
    const full = normalizeEdge({
      id: "e1",
      universeId: "u1",
      source: "n1",
      target: "n2",
      kind: "diagram",
      sourceHandle: "right",
      targetHandle: "left",
      label: "  HTTP POST  ",
      pathType: "smoothstep",
      strokeStyle: "dashed",
      color: "sky",
      markerStart: "arrow",
      markerEnd: "arrowclosed",
      flowAnimation,
      createdAt: T,
    });
    assert.deepEqual(full, {
      id: "e1",
      universeId: "u1",
      source: "n1",
      target: "n2",
      kind: "diagram",
      sourceHandle: "right",
      targetHandle: "left",
      label: "HTTP POST",
      pathType: "smoothstep",
      strokeStyle: "dashed",
      color: "sky",
      markerStart: "arrow",
      markerEnd: "arrowclosed",
      flowAnimation,
      createdAt: T,
    });

    const noisy = normalizeEdge({
      id: "e2",
      universeId: "u1",
      source: "n1",
      target: "n2",
      kind: "unknown",
      sourceHandle: "diagonal",
      targetHandle: 123,
      label: "  " + "L".repeat(120) + "  ",
      pathType: "curvy",
      strokeStyle: "zigzag",
      color: "   ",
      markerStart: "star",
      markerEnd: "circle",
      flowAnimation: { enabled: 1, style: "bad", direction: "up", speed: "warp" },
      createdAt: T,
    });
    assert.deepEqual(noisy, {
      id: "e2",
      universeId: "u1",
      source: "n1",
      target: "n2",
      kind: "flow",
      label: "L".repeat(80),
      flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
      createdAt: T,
    });
  });
});

describe("Supabase row mappers round-trip", () => {
  it("round-trips diagram TaskNode via toTaskRow / fromTaskRow with uniform keys for bulk upsert", () => {
    const legacy = node({ id: "t1", kind: "task", diagram: null });
    const legacyRow = toTaskRow(legacy);
    assert.equal("diagram" in legacyRow, true);
    assert.equal(legacyRow.diagram, null);
    assert.deepEqual(fromTaskRow(legacyRow), legacy);

    const shapeNode = node({
      id: "s1",
      kind: "shape",
      title: "API Gateway",
      diagram: {
        shapeType: "hexagon",
        width: 220,
        height: 96,
        fill: "violet",
        stroke: "#7c3aed",
        strokeStyle: "solid",
        textAlign: "center",
        fontSize: "md",
        subtitle: "REST + GraphQL",
      },
    });
    const row = toTaskRow(shapeNode);
    assert.deepEqual(Object.keys(row).sort(), Object.keys(legacyRow).sort());
    assert.equal(row.kind, "shape");
    assert.deepEqual(row.diagram, shapeNode.diagram);
    assert.deepEqual(fromTaskRow(row), shapeNode);
  });

  it("round-trips diagram TaskEdge via toLinkRow / fromLinkRow with uniform keys for bulk upsert", () => {
    const legacyEdge = edge("t1", "t2", { kind: "flow" });
    const legacyRow = toLinkRow(legacyEdge);
    assert.equal(legacyRow.source_handle, null);
    assert.equal(legacyRow.target_handle, null);
    assert.equal(legacyRow.label, "");
    assert.equal(legacyRow.style, null);
    assert.deepEqual(fromLinkRow(legacyRow), legacyEdge);

    const diagramEdge = edge("s1", "s2", {
      id: "d1",
      kind: "diagram",
      sourceHandle: "right",
      targetHandle: "left",
      label: "JSON / 200 OK",
      pathType: "bezier",
      strokeStyle: "dotted",
      color: "#38bdf8",
      markerStart: "none",
      markerEnd: "arrowclosed",
      flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
    });
    const row = toLinkRow(diagramEdge);
    assert.deepEqual(Object.keys(row).sort(), Object.keys(legacyRow).sort());
    assert.equal(row.kind, "diagram");
    assert.equal(row.source_handle, "right");
    assert.equal(row.target_handle, "left");
    assert.equal(row.label, "JSON / 200 OK");
    assert.deepEqual(row.style, {
      pathType: "bezier",
      strokeStyle: "dotted",
      color: "#38bdf8",
      markerStart: "none",
      markerEnd: "arrowclosed",
      flowAnimation: { enabled: true, style: "dots", direction: "forward", speed: "normal" },
    });
    assert.deepEqual(fromLinkRow(row), diagramEdge);
  });
});

describe("diagram_canvas SQL migration", () => {
  it("runs idempotently and enforces tasks.kind, task_links.kind, handles, and label checks", async () => {
    const pg = new PGlite();
    try {
      await pg.exec(`
        create role anon nologin;
        create role authenticated nologin;
        create role service_role nologin bypassrls;
        create schema auth;
        create table auth.users (id uuid primary key);
        create function auth.jwt() returns jsonb language sql stable as $$
          select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
        $$;
        create function auth.uid() returns uuid language sql stable as $$
          select nullif(auth.jwt() ->> 'sub', '')::uuid
        $$;
        create schema storage;
        create table storage.buckets (
          id text primary key, name text not null, public boolean default false,
          file_size_limit bigint, allowed_mime_types text[]
        );
        create table storage.objects (
          id uuid primary key default gen_random_uuid(),
          bucket_id text references storage.buckets (id),
          name text not null
        );
        alter table storage.objects enable row level security;
        create function storage.foldername(name text) returns text[] language sql immutable as $$
          select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1]
        $$;
        create publication supabase_realtime;
        grant usage on schema public, auth, storage to anon, authenticated, service_role;
        grant select, insert, update, delete on storage.objects to anon, authenticated;
        alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      `);

      const migrationsDir = new URL("../../supabase/migrations/", import.meta.url);
      const files = readdirSync(migrationsDir)
        .filter((f) => f.endsWith(".sql"))
        .sort();
      for (const f of files) {
        await pg.exec(readFileSync(new URL(f, migrationsDir), "utf8"));
      }
      // Run our diagram migration a second time to verify idempotency
      await pg.exec(readFileSync(new URL("20261206090000_diagram_canvas.sql", migrationsDir), "utf8"));

      await pg.query("insert into public.spaces (id, user_id, name) values ('sp1', 'u1', 'Diagram Space')");
      await pg.query(
        `insert into public.tasks (id, user_id, space_id, kind, title, diagram)
         values
           ('sh1', 'u1', 'sp1', 'shape', 'Gateway', '{"shapeType":"hexagon","width":220,"height":96}'::jsonb),
           ('gr1', 'u1', 'sp1', 'group', 'VPC', '{"width":480,"height":320}'::jsonb),
           ('tx1', 'u1', 'sp1', 'text', 'Note', '{"fontSize":"lg"}'::jsonb)`,
      );
      await pg.query(
        `insert into public.task_links (id, user_id, space_id, source, target, kind, source_handle, target_handle, label, style)
         values ('dl1', 'u1', 'sp1', 'sh1', 'gr1', 'diagram', 'right', 'left', 'HTTP POST', '{"pathType":"smoothstep","markerEnd":"arrowclosed"}'::jsonb)`,
      );

      await assert.rejects(
        pg.query("insert into public.tasks (id, user_id, space_id, kind, title) values ('bad1', 'u1', 'sp1', 'invalid', 'Bad')"),
        /tasks_kind_check/,
      );
      await assert.rejects(
        pg.query(
          "insert into public.task_links (id, user_id, space_id, source, target, kind) values ('bad2', 'u1', 'sp1', 'gr1', 'tx1', 'bogus')",
        ),
        /task_links_kind_check/,
      );
      await assert.rejects(
        pg.query(
          "insert into public.task_links (id, user_id, space_id, source, target, kind, source_handle) values ('bad3', 'u1', 'sp1', 'gr1', 'tx1', 'diagram', 'diagonal')",
        ),
        /task_links_source_handle_check/,
      );
      await assert.rejects(
        pg.query(
          "insert into public.task_links (id, user_id, space_id, source, target, kind, label) values ('bad4', 'u1', 'sp1', 'gr1', 'tx1', 'diagram', $1)",
          ["x".repeat(81)],
        ),
        /task_links_label_length_check/,
      );
    } finally {
      await pg.close();
    }
  });
});
