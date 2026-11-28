"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarCheck2, FolderKanban, Inbox, Plus, Settings2 } from "lucide-react";
import { useMemo, useState } from "react";
import { UniverseDialog } from "@/components/gallery/UniverseDialog";
import { useNow } from "@/lib/hooks";
import { isOverdue, toDateStr } from "@/lib/time";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { AccountStatus } from "./AccountStatus";

function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors ${
        active ? "bg-paper font-medium text-ink shadow-ink-sm" : "text-muted hover:bg-paper/60 hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const universes = useUniverseStore((s) => s.universes);
  const nodes = useUniverseStore((s) => s.nodes);
  const createUniverse = useUniverseStore((s) => s.createUniverse);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const openSettings = useUI((s) => s.openSettings);
  const [creating, setCreating] = useState(false);
  const now = useNow();

  const projects = useMemo(() => Object.values(universes).sort((a, b) => a.name.localeCompare(b.name)), [universes]);

  const inboxCount = useMemo(
    () => Object.values(nodes).filter((n) => n.kind === "task" && n.universeId === null && n.status !== "done").length,
    [nodes],
  );

  // open tasks due today or earlier, per project
  const dueCount = useMemo(() => {
    const m = new Map<string, number>();
    if (!now) return m;
    const today = toDateStr(new Date(now));
    for (const n of Object.values(nodes)) {
      if (n.kind !== "task" || n.status === "done" || !n.date || !n.universeId) continue;
      if (n.date < today || n.date === today || isOverdue(n)) m.set(n.universeId, (m.get(n.universeId) ?? 0) + 1);
    }
    return m;
  }, [nodes, now]);

  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-sunken px-3 py-4 lg:flex">
      <div className="mb-5 flex items-center justify-between px-2.5">
        <span className="text-[15px] font-semibold">StudyFlow</span>
      </div>

      <button
        type="button"
        onClick={() => setQuickAdd(true)}
        className="mb-4 flex h-9 items-center gap-2 rounded-md bg-ink px-3 text-sm font-medium text-paper transition-colors hover:bg-ink/85"
      >
        <Plus size={16} strokeWidth={2} />
        Add task
        <kbd className="ml-auto rounded border border-paper/25 px-1.5 text-[11px] font-normal text-paper/70">Q</kbd>
      </button>

      <nav aria-label="Main" className="space-y-0.5">
        <NavLink href="/" active={pathname === "/"}>
          <CalendarCheck2 size={16} strokeWidth={2} />
          Today
        </NavLink>
        <NavLink href="/inbox" active={pathname === "/inbox"}>
          <Inbox size={16} strokeWidth={2} />
          Inbox
          {inboxCount > 0 && <span className="tabular ml-auto text-xs text-muted">{inboxCount}</span>}
        </NavLink>
        <NavLink href="/projects" active={pathname === "/projects"}>
          <FolderKanban size={16} strokeWidth={2} />
          Projects
        </NavLink>
      </nav>

      <div className="mt-6 flex min-h-0 flex-1 flex-col">
        <div className="mb-1 flex items-center justify-between px-2.5">
          <span className="text-xs text-muted">Your projects</span>
          <button
            type="button"
            aria-label="New project"
            title="New project"
            onClick={() => setCreating(true)}
            className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-paper hover:text-ink"
          >
            <Plus size={14} strokeWidth={2} />
          </button>
        </div>
        <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
          {projects.map((p) => {
            const href = `/projects/${p.id}`;
            const active = pathname === href;
            const due = dueCount.get(p.id) ?? 0;
            return (
              <li key={p.id}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors ${
                    active ? "bg-paper font-medium shadow-ink-sm" : "text-ink/80 hover:bg-paper/60"
                  }`}
                >
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
                  <span className="truncate">{p.name}</span>
                  {due > 0 && <span className="tabular ml-auto text-xs text-muted">{due}</span>}
                </Link>
              </li>
            );
          })}
          {projects.length === 0 && <li className="px-2.5 text-xs text-muted">No projects yet.</li>}
        </ul>
      </div>

      <div className="mt-3 space-y-1 border-t border-line pt-3">
        <AccountStatus />
        <button
          type="button"
          onClick={() => openSettings()}
          className="flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-sm text-muted hover:bg-paper/60 hover:text-ink"
        >
          <Settings2 size={16} strokeWidth={2} />
          Settings
        </button>
      </div>

      <UniverseDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSave={async (draft) => {
          const id = await createUniverse(draft);
          router.push(`/projects/${id}`);
        }}
      />
    </aside>
  );
}
