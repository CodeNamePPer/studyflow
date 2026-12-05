// Row level security tests: user A's rows must be invisible and untouchable for user B and for
// anonymous visitors, on every table. Runs the real migrations in PGlite (Postgres in WASM) on top
// of a small stand-in for what Supabase provides (roles, auth.jwt(), storage, realtime publication).
// Run with: npm run test:rls
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = new URL("../migrations/", import.meta.url);
const A = "user_alice";
const B = "user_bob";

// What a Supabase project already has before our migrations run.
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;

  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
  $$;
  -- Supabase casts sub to uuid; a Clerk id ("user_...") would make this throw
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
  -- Supabase gives the API roles full table privileges by default; RLS is what protects rows
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
`;

let pg: PGlite;

type Who = string | "anon";

/** Run one statement as a signed-in user (Clerk id) or as an anonymous visitor. */
async function as(who: Who, sql: string, params: unknown[] = []) {
  return pg.transaction(async (tx) => {
    if (who === "anon") {
      await tx.query("set local role anon");
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "anon" })]);
    } else {
      await tx.query("set local role authenticated");
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: who, role: "authenticated" }),
      ]);
    }
    return tx.query<Record<string, unknown>>(sql, params);
  });
}

async function rows(who: Who, sql: string, params: unknown[] = []) {
  return (await as(who, sql, params)).rows;
}

async function affected(who: Who, sql: string, params: unknown[] = []) {
  return (await as(who, sql, params)).affectedRows ?? 0;
}

/** The statement must be refused (RLS check, missing privilege, ...). */
async function refused(who: Who, sql: string, params: unknown[] = []) {
  await assert.rejects(as(who, sql, params), /row-level security|permission denied/i, sql);
}

// Each user's own data, created through the API role so the "own" policies are exercised too.
async function seed(user: string, p: string) {
  const run = (sql: string, params: unknown[] = []) => as(user, sql, params);
  await run("insert into public.profiles (id) values ($1)", [user]);
  await run("insert into public.semesters (id, name, starts_on, ends_on) values ($1, 'Term', '2026-11-01', '2027-03-01')", [`${p}_sem`]);
  await run("insert into public.spaces (id, type, name, semester_id) values ($1, 'subject', 'Subject', $2)", [`${p}_space`, `${p}_sem`]);
  await run("insert into public.tasks (id, space_id, title) values ($1, $2, 'Task')", [`${p}_task`, `${p}_space`]);
  await run("insert into public.tasks (id, title) values ($1, 'Inbox task')", [`${p}_task2`]);
  await run("insert into public.task_links (id, space_id, source, target) values ($1, $2, $3, $4)", [
    `${p}_link`, `${p}_space`, `${p}_task`, `${p}_task2`,
  ]);
  await run("insert into public.events (id, space_id, kind, weekday, start_time) values ($1, $2, 'class', 1, '09:00')", [`${p}_event`, `${p}_space`]);
  await run("insert into public.notes (id, space_id, title) values ($1, $2, 'Note')", [`${p}_note`, `${p}_space`]);
  await run("insert into public.note_task_links (id, note_id, task_id) values ($1, $2, $3)", [
    `${p}_note_${p}_task`, `${p}_note`, `${p}_task`,
  ]);
  await run("insert into public.note_pages (id, note_id) values ($1, $2)", [`${p}_page`, `${p}_note`]);
  await run("insert into public.pdf_assets (id, note_id) values ($1, $2)", [`${p}_pdf`, `${p}_note`]);
  await run(
    "insert into public.history_entries (id, action, entity_type, entity_id, entity_title, after_snapshot) values ($1, 'create', 'task', $2, 'Task', '{\"id\":\"t\"}'::jsonb)",
    [`${p}_hist`, `${p}_task`],
  );
  await run("insert into storage.objects (bucket_id, name) values ('note-pdfs', $1)", [`${user}/${p}_pdf.pdf`]);
  await run("insert into storage.objects (bucket_id, name) values ('note-images', $1)", [`${user}/${p}_img`]);
}

// Every user table, with the id of A's row in it.
const TABLES: { table: string; key: string; aId: string }[] = [
  { table: "public.profiles", key: "id", aId: A },
  { table: "public.semesters", key: "id", aId: "a_sem" },
  { table: "public.spaces", key: "id", aId: "a_space" },
  { table: "public.tasks", key: "id", aId: "a_task" },
  { table: "public.task_links", key: "id", aId: "a_link" },
  { table: "public.events", key: "id", aId: "a_event" },
  { table: "public.notes", key: "id", aId: "a_note" },
  { table: "public.note_task_links", key: "id", aId: "a_note_a_task" },
  { table: "public.note_pages", key: "id", aId: "a_page" },
  { table: "public.pdf_assets", key: "id", aId: "a_pdf" },
  { table: "public.history_entries", key: "id", aId: "a_hist" },
];

before(async () => {
  pg = new PGlite();
  await pg.exec(SUPABASE_STUB);
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    try {
      await pg.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
    } catch (e) {
      throw new Error(`migration ${file} failed: ${(e as Error).message}`);
    }
  }
  await seed(A, "a");
  await seed(B, "b");
});

after(async () => {
  await pg?.close();
});

describe("schema", () => {
  it("has row level security on every table in public", async () => {
    const { rows: off } = await pg.query<{ relname: string }>(`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    assert.deepEqual(off.map((r) => r.relname), []);
  });

  it("covers every table in public with these tests", async () => {
    const { rows: all } = await pg.query<{ t: string }>(`
      select 'public.' || c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' order by 1`);
    assert.deepEqual(all.map((r) => r.t), TABLES.map((t) => t.table).sort());
  });

  it("has no policy for anon or public, and none still on auth.uid() (Clerk ids are not uuids)", async () => {
    const { rows: bad } = await pg.query<{ policyname: string }>(`
      select policyname from pg_policies
      where schemaname in ('public', 'storage')
        and (roles && array['anon', 'public']::name[]
          or coalesce(qual, '') ilike '%auth.uid()%' or coalesce(with_check, '') ilike '%auth.uid()%')`);
    assert.deepEqual(bad.map((r) => r.policyname), []);
  });
});

describe("a signed-in user sees and changes only their own rows", () => {
  for (const { table, key, aId } of TABLES) {
    describe(table, () => {
      it("A can read their own row", async () => {
        assert.equal((await rows(A, `select 1 from ${table} where ${key} = $1`, [aId])).length, 1);
      });

      it("B cannot read A's row", async () => {
        assert.equal((await rows(B, `select 1 from ${table} where ${key} = $1`, [aId])).length, 0);
      });

      it("B only ever sees rows owned by B", async () => {
        const owner = table === "public.profiles" ? "id" : "user_id";
        const seen = await rows(B, `select distinct ${owner} as owner from ${table}`);
        assert.deepEqual(seen.map((r) => r.owner), [B]);
      });

      it("B cannot update A's row", async () => {
        assert.equal(await affected(B, `update ${table} set ${key} = ${key} where ${key} = $1`, [aId]), 0);
      });

      it("B cannot delete A's row", async () => {
        assert.equal(await affected(B, `delete from ${table} where ${key} = $1`, [aId]), 0);
        assert.equal((await rows(A, `select 1 from ${table} where ${key} = $1`, [aId])).length, 1);
      });

      if (table !== "public.profiles") {
        it("B cannot hand their own row over to A", async () => {
          const bId = aId.replaceAll("a_", "b_");
          await refused(B, `update ${table} set user_id = $1 where ${key} = $2`, [A, bId]);
        });
      }
    });
  }

  it("B cannot create a profile for A", async () => {
    await refused(B, "insert into public.profiles (id) values ($1)", ["user_mallory"]);
    await refused(B, "update public.profiles set id = $1 where id = $2", [A, B]);
  });
});

describe("B cannot write rows that claim to be A's or point into A's data", () => {
  const attempts: [string, string, unknown[]][] = [
    ["semester owned by A", "insert into public.semesters (id, user_id, name, starts_on, ends_on) values ('x1', $1, 'T', '2026-01-01', '2026-02-01')", [A]],
    ["space owned by A", "insert into public.spaces (id, user_id, name) values ('x2', $1, 'S')", [A]],
    ["space in A's semester", "insert into public.spaces (id, name, semester_id) values ('x3', 'S', 'a_sem')", []],
    ["task owned by A", "insert into public.tasks (id, user_id, title) values ('x4', $1, 'T')", [A]],
    ["task in A's space", "insert into public.tasks (id, space_id, title) values ('x5', 'a_space', 'T')", []],
    ["link from A's task", "insert into public.task_links (id, space_id, source, target) values ('x6', 'b_space', 'a_task', 'b_task')", []],
    ["link to A's task", "insert into public.task_links (id, space_id, source, target) values ('x7', 'b_space', 'b_task', 'a_task')", []],
    ["link in A's space", "insert into public.task_links (id, space_id, source, target) values ('x8', 'a_space', 'b_task2', 'b_task')", []],
    ["event in A's space", "insert into public.events (id, space_id, kind, date) values ('x9', 'a_space', 'exam', '2026-12-01')", []],
    ["note in A's space", "insert into public.notes (id, space_id) values ('x10', 'a_space')", []],
    ["note owned by A", "insert into public.notes (id, user_id) values ('x11', $1)", [A]],
    ["link to A's note", "insert into public.note_task_links (id, note_id, task_id) values ('x12', 'a_note', 'b_task')", []],
    ["link to A's task from a note", "insert into public.note_task_links (id, note_id, task_id) values ('x13', 'b_note', 'a_task')", []],
    ["page in A's notebook", "insert into public.note_pages (id, note_id) values ('x14', 'a_note')", []],
    ["PDF in A's notebook", "insert into public.pdf_assets (id, note_id) values ('x15', 'a_note')", []],
    [
      "history entry owned by A",
      "insert into public.history_entries (id, user_id, action, entity_type, entity_id) values ('x16', $1, 'create', 'task', 'a_task')",
      [A],
    ],
    ["file in A's storage folder", "insert into storage.objects (bucket_id, name) values ('note-pdfs', $1)", [`${A}/evil.pdf`]],
  ];
  for (const [what, sql, params] of attempts) {
    it(`insert: ${what}`, async () => {
      await refused(B, sql, params);
    });
  }

  const moves: [string, string][] = [
    ["space into A's semester", "update public.spaces set semester_id = 'a_sem' where id = 'b_space'"],
    ["task into A's space", "update public.tasks set space_id = 'a_space' where id = 'b_task'"],
    ["link onto A's task (source)", "update public.task_links set source = 'a_task' where id = 'b_link'"],
    ["link onto A's task (target)", "update public.task_links set target = 'a_task2' where id = 'b_link'"],
    ["link into A's space", "update public.task_links set space_id = 'a_space' where id = 'b_link'"],
    ["event into A's space", "update public.events set space_id = 'a_space' where id = 'b_event'"],
    ["note into A's space", "update public.notes set space_id = 'a_space' where id = 'b_note'"],
    ["note link onto A's note", "update public.note_task_links set note_id = 'a_note' where id = 'b_note_b_task'"],
    ["page into A's notebook", "update public.note_pages set note_id = 'a_note' where id = 'b_page'"],
    ["PDF into A's notebook", "update public.pdf_assets set note_id = 'a_note' where id = 'b_pdf'"],
    ["file into A's storage folder", `update storage.objects set name = '${A}/moved.pdf' where name = '${B}/b_pdf.pdf'`],
  ];
  for (const [what, sql] of moves) {
    it(`update: ${what}`, async () => {
      await refused(B, sql);
    });
  }
});

describe("storage: note-pdfs", () => {
  it("each user sees only their own folder", async () => {
    const seen = await rows(B, "select name from storage.objects where bucket_id = 'note-pdfs'");
    assert.deepEqual(seen.map((r) => r.name), [`${B}/b_pdf.pdf`]);
  });

  it("B cannot rename or delete A's file", async () => {
    assert.equal(await affected(B, "update storage.objects set name = name where name = $1", [`${A}/a_pdf.pdf`]), 0);
    assert.equal(await affected(B, "delete from storage.objects where name = $1", [`${A}/a_pdf.pdf`]), 0);
  });

  it("files outside a user folder are refused", async () => {
    await refused(B, "insert into storage.objects (bucket_id, name) values ('note-pdfs', 'loose.pdf')");
  });
});

describe("storage: note-images", () => {
  it("each user sees only their own folder", async () => {
    const seen = await rows(B, "select name from storage.objects where bucket_id = 'note-images'");
    assert.deepEqual(seen.map((r) => r.name), [`${B}/b_img`]);
  });

  it("B cannot rename or delete A's image", async () => {
    assert.equal(await affected(B, "update storage.objects set name = name where name = $1", [`${A}/a_img`]), 0);
    assert.equal(await affected(B, "delete from storage.objects where name = $1", [`${A}/a_img`]), 0);
  });

  it("images outside a user folder are refused", async () => {
    await refused(B, "insert into storage.objects (bucket_id, name) values ('note-images', 'loose.jpg')");
  });
});

describe("anonymous visitors get nothing", () => {
  for (const { table, key, aId } of TABLES) {
    it(`${table}: no reads, no writes`, async () => {
      // either no privilege at all, or privilege but no policy: both must leave the data untouched
      try {
        assert.equal((await rows("anon", `select 1 from ${table}`)).length, 0);
      } catch (e) {
        assert.match((e as Error).message, /permission denied/);
      }
      try {
        assert.equal(await affected("anon", `delete from ${table} where ${key} = $1`, [aId]), 0);
      } catch (e) {
        assert.match((e as Error).message, /permission denied/);
      }
      assert.equal((await rows(A, `select 1 from ${table} where ${key} = $1`, [aId])).length, 1);
    });
  }

  it("storage: no reads", async () => {
    assert.equal((await rows("anon", "select 1 from storage.objects")).length, 0);
  });
});

describe("history_entries constraints and lifecycle", () => {
  it("enforces action, entity_type, and entity_title length checks", async () => {
    await assert.rejects(
      as(
        A,
        "insert into public.history_entries (id, action, entity_type, entity_id) values ('bad_act', 'purge', 'task', 'a_task')",
      ),
      /check constraint/i,
    );
    await assert.rejects(
      as(
        A,
        "insert into public.history_entries (id, action, entity_type, entity_id) values ('bad_ent', 'create', 'unknown', 'a_task')",
      ),
      /check constraint/i,
    );
    await assert.rejects(
      as(
        A,
        "insert into public.history_entries (id, action, entity_type, entity_id, entity_title) values ('bad_title', 'create', 'task', 'a_task', $1)",
        ["x".repeat(201)],
      ),
      /check constraint/i,
    );
  });

  it("allows own update/delete and survives when referenced entity is deleted", async () => {
    await as(
      A,
      "insert into public.tasks (id, space_id, title) values ('a_temp_task', 'a_space', 'Temp')",
    );
    await as(
      A,
      "insert into public.history_entries (id, action, entity_type, entity_id, entity_title) values ('a_temp_hist', 'create', 'task', 'a_temp_task', 'Temp')",
    );
    await as(A, "delete from public.tasks where id = 'a_temp_task'");
    // History survives entity deletion (no FK cascade)
    assert.equal((await rows(A, "select 1 from public.history_entries where id = 'a_temp_hist'")).length, 1);
    // Owner can update (coalescing) and delete (pruning) their own entry
    assert.equal(
      await affected(A, "update public.history_entries set entity_title = 'Temp 2' where id = 'a_temp_hist'"),
      1,
    );
    assert.equal(
      await affected(A, "delete from public.history_entries where id = 'a_temp_hist'"),
      1,
    );
  });
});
