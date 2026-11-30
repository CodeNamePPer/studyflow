"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarCheck2,
  CalendarDays,
  Check,
  FolderKanban,
  GraduationCap,
  Inbox,
  LogIn,
  NotebookPen,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings2,
  UserRound,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { UniverseDialog } from "@/components/gallery/UniverseDialog";
import { SubjectDialog } from "@/components/subjects/SubjectDialog";
import { SpaceBadge, tint } from "@/components/ui/SpaceBadge";
import { useModKey, useNow } from "@/lib/hooks";
import { currentSemester } from "@/lib/study";
import type { Universe } from "@/lib/types";
import { useAuth } from "@/store/useAuth";
import { useSettings } from "@/store/useSettings";
import { isOverdue, toDateStr } from "@/lib/time";
import { useUI, type SidebarMode } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { AccountStatus } from "./AccountStatus";
import { useT } from "@/lib/i18n/useT";

/** iOS UINavigationController / sheet spring curve */
const IOS_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];
const IOS_TRANSITION = { duration: 0.38, ease: IOS_EASE };

function NavLink({ href, active, onClick, children }: { href: string; active: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors ${
        active ? "bg-paper font-medium text-ink shadow-ink-sm" : "text-muted hover:bg-paper/60 hover:text-ink"
      }`}
    >
      {children}
    </Link>
  );
}

function SpaceLink({
  space,
  href,
  pathname,
  due,
  onClick,
}: {
  space: Universe;
  href: string;
  pathname: string;
  due: number;
  onClick?: () => void;
}) {
  const active = pathname === href;
  return (
    <li>
      <Link
        href={href}
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        style={active ? { background: tint(space.color, 12), boxShadow: `inset 3px 0 0 ${space.color || "var(--muted)"}` } : undefined}
        className={`flex h-8 items-center gap-2 rounded-md px-2 text-sm transition-colors ${
          active ? "font-medium" : "text-ink/80 hover:bg-paper/60"
        }`}
      >
        <SpaceBadge space={space} size="xs" />
        {space.type === "subject" && space.code && (
          <span className="tabular shrink-0 text-xs font-semibold" style={{ color: space.color || undefined }}>
            {space.code}
          </span>
        )}
        <span className="truncate">{space.name}</span>
        {due > 0 && <span className="tabular ml-auto text-xs text-muted">{due}</span>}
      </Link>
    </li>
  );
}

function RailIconLink({
  href,
  label,
  active,
  badge,
  children,
}: {
  href: string;
  label: string;
  active: boolean;
  badge?: number;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      title={label}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`relative grid h-9 w-9 place-items-center rounded-md transition-colors ${
        active ? "bg-paper text-ink shadow-ink-sm" : "text-muted hover:bg-paper/60 hover:text-ink"
      }`}
    >
      {children}
      {badge && badge > 0 ? (
        <span className="tabular absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] leading-4 text-paper">
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

export function Sidebar() {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  const universes = useUniverseStore((s) => s.universes);
  const nodes = useUniverseStore((s) => s.nodes);
  const createUniverse = useUniverseStore((s) => s.createUniverse);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const setSearchOpen = useUI((s) => s.setSearchOpen);
  const openSettings = useUI((s) => s.openSettings);
  const sidebarMode = useUI((s) => s.sidebarMode);
  const setSidebarMode = useUI((s) => s.setSidebarMode);
  const mobileSidebarOpen = useUI((s) => s.mobileSidebarOpen);
  const setMobileSidebar = useUI((s) => s.setMobileSidebar);
  const semesters = useUniverseStore((s) => s.semesters);
  const studentMode = useSettings((s) => s.studentMode);
  const authStatus = useAuth((s) => s.status);
  const [creating, setCreating] = useState(false);
  const [creatingSubject, setCreatingSubject] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const now = useNow();
  const modKey = useModKey();
  const inProject = pathname.startsWith("/projects/") && pathname !== "/projects";

  // Close the mobile slide-over drawer whenever the route changes
  useEffect(() => {
    setMobileSidebar(false);
  }, [pathname, setMobileSidebar]);

  // Close the sidebar mode context menu on outside click or Escape
  useEffect(() => {
    if (!menuAnchor) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuAnchor(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuAnchor(null);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuAnchor]);

  const openModeMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setMenuAnchor((prev) => (prev ? null : { x: Math.max(8, rect.left), y: rect.bottom + 6 }));
  };

  const sorted = useMemo(() => Object.values(universes).sort((a, b) => a.name.localeCompare(b.name)), [universes]);
  const projects = studentMode ? sorted.filter((u) => u.type !== "subject") : sorted;
  // this semester's subjects, plus any not in a semester
  const current = useMemo(() => (now ? currentSemester(Object.values(semesters), toDateStr(new Date(now))) : null), [semesters, now]);
  const subjects = studentMode
    ? sorted
        .filter((u) => u.type === "subject" && (!u.semesterId || !semesters[u.semesterId] || u.semesterId === current?.id))
        .sort((a, b) => (a.code || a.name).localeCompare(b.code || b.name))
    : [];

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

  const modeOptions: { id: SidebarMode; label: string; Icon: typeof PanelLeft }[] = [
    { id: "open", label: t("Full"), Icon: PanelLeftOpen },
    { id: "rail", label: t("Icons only"), Icon: PanelLeft },
    { id: "closed", label: t("Hide sidebar"), Icon: PanelLeftClose },
  ];

  const fullContent = (isDrawer: boolean) => (
    <div className="flex h-full w-60 shrink-0 flex-col px-3 py-4">
      <div className="mb-5 flex items-center justify-between px-2.5">
        <span className="text-[15px] font-semibold">StudyFlow</span>
        {isDrawer ? (
          <button
            type="button"
            onClick={() => setMobileSidebar(false)}
            aria-label={t("Hide sidebar")}
            title={t("Hide sidebar")}
            className="grid h-7 w-7 place-items-center rounded-md text-muted transition-colors hover:bg-paper hover:text-ink"
          >
            <PanelLeftClose size={16} strokeWidth={2} />
          </button>
        ) : (
          <button
            type="button"
            onClick={openModeMenu}
            aria-label={t("Sidebar view")}
            title={t("Sidebar view")}
            aria-haspopup="menu"
            aria-expanded={!!menuAnchor}
            className="grid h-7 w-7 place-items-center rounded-md text-muted transition-colors hover:bg-paper hover:text-ink"
          >
            <PanelLeft size={16} strokeWidth={2} />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          if (isDrawer) setMobileSidebar(false);
          setQuickAdd(true);
        }}
        className="mb-4 flex h-9 items-center gap-2 rounded-md bg-ink px-3 text-sm font-medium text-paper transition-colors hover:bg-ink/85"
      >
        <Plus size={16} strokeWidth={2} />
        {t("Add task")}
        <kbd className="ml-auto rounded border border-paper/25 px-1.5 text-[11px] font-normal text-paper/70">Q</kbd>
      </button>

      <button
        type="button"
        onClick={() => {
          if (isDrawer) setMobileSidebar(false);
          setSearchOpen(true);
        }}
        className="-mt-2 mb-4 flex h-9 items-center gap-2 rounded-md border border-line bg-paper/60 px-3 text-sm text-muted transition-colors hover:bg-paper hover:text-ink"
      >
        <Search size={16} strokeWidth={2} />
        {t("Search")}
        <kbd className="ml-auto hidden rounded border border-line px-1.5 text-[11px] lg:inline">{modKey} K</kbd>
      </button>

      <nav aria-label={t("Main")} className="space-y-0.5">
        <NavLink href="/" active={pathname === "/"}>
          <CalendarCheck2 size={16} strokeWidth={2} />
          {t("Today")}
        </NavLink>
        <NavLink href="/inbox" active={pathname === "/inbox"}>
          <Inbox size={16} strokeWidth={2} />
          {t("Inbox")}
          {inboxCount > 0 && <span className="tabular ml-auto text-xs text-muted">{inboxCount}</span>}
        </NavLink>
        <NavLink href="/calendar" active={pathname === "/calendar"}>
          <CalendarDays size={16} strokeWidth={2} />
          {t("Calendar")}
        </NavLink>
        <NavLink href="/notes" active={pathname.startsWith("/notes")}>
          <NotebookPen size={16} strokeWidth={2} />
          {t("Notes")}
        </NavLink>
        {studentMode && (
          <NavLink href="/subjects" active={pathname === "/subjects"}>
            <GraduationCap size={16} strokeWidth={2} />
            {t("Subjects")}
          </NavLink>
        )}
        <NavLink href="/projects" active={pathname === "/projects"}>
          <FolderKanban size={16} strokeWidth={2} />
          {t("Projects")}
        </NavLink>
      </nav>

      <div className="mt-6 flex min-h-0 flex-1 flex-col overflow-y-auto">
        {studentMode && (
          <>
            <div className="mb-1 flex items-center justify-between px-2.5">
              <span className="text-xs text-muted">{current ? current.name : t("Your subjects")}</span>
              <button
                type="button"
                aria-label={t("New subject")}
                title={t("New subject")}
                onClick={() => {
                  if (isDrawer) setMobileSidebar(false);
                  setCreatingSubject(true);
                }}
                className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-paper hover:text-ink"
              >
                <Plus size={14} strokeWidth={2} />
              </button>
            </div>
            <ul className="mb-5 space-y-0.5">
              {subjects.map((s) => (
                <SpaceLink key={s.id} space={s} href={`/subjects/${s.id}`} pathname={pathname} due={dueCount.get(s.id) ?? 0} />
              ))}
              {subjects.length === 0 && <li className="px-2.5 text-xs text-muted">{t("No subjects yet.")}</li>}
            </ul>
          </>
        )}
        <div className="mb-1 flex items-center justify-between px-2.5">
          <span className="text-xs text-muted">{t("Your projects")}</span>
          <button
            type="button"
            aria-label={t("New project")}
            title={t("New project")}
            onClick={() => {
              if (isDrawer) setMobileSidebar(false);
              setCreating(true);
            }}
            className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-paper hover:text-ink"
          >
            <Plus size={14} strokeWidth={2} />
          </button>
        </div>
        <ul className="space-y-0.5">
          {projects.map((p) => (
            <SpaceLink key={p.id} space={p} href={`/projects/${p.id}`} pathname={pathname} due={dueCount.get(p.id) ?? 0} />
          ))}
          {projects.length === 0 && <li className="px-2.5 text-xs text-muted">{t("No projects yet.")}</li>}
        </ul>
      </div>

      <div className="mt-3 space-y-1 border-t border-line pt-3">
        <AccountStatus />
        <button
          type="button"
          onClick={() => {
            if (isDrawer) setMobileSidebar(false);
            openSettings();
          }}
          className="flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-sm text-muted hover:bg-paper/60 hover:text-ink"
        >
          <Settings2 size={16} strokeWidth={2} />
          {t("Settings")}
        </button>
      </div>
    </div>
  );

  const railContent = (
    <div className="flex h-full w-16 shrink-0 flex-col items-center px-2 py-4">
      <button
        type="button"
        onClick={openModeMenu}
        aria-label={t("Sidebar view")}
        title={t("Sidebar view")}
        aria-haspopup="menu"
        aria-expanded={!!menuAnchor}
        className="mb-4 grid h-8 w-8 place-items-center rounded-md text-muted transition-colors hover:bg-paper hover:text-ink"
      >
        <PanelLeft size={17} strokeWidth={2} />
      </button>

      <button
        type="button"
        onClick={() => setQuickAdd(true)}
        aria-label={t("Add task")}
        title={t("Add task")}
        className="mb-4 grid h-9 w-9 place-items-center rounded-md bg-ink text-paper transition-colors hover:bg-ink/85"
      >
        <Plus size={17} strokeWidth={2} />
      </button>

      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        aria-label={t("Search")}
        title={`${t("Search")} (${modKey} K)`}
        className="-mt-2 mb-3 grid h-9 w-9 place-items-center rounded-md text-muted transition-colors hover:bg-paper/60 hover:text-ink"
      >
        <Search size={17} strokeWidth={2} />
      </button>

      <nav aria-label={t("Main")} className="flex flex-col items-center gap-1">
        <RailIconLink href="/" label={t("Today")} active={pathname === "/"}>
          <CalendarCheck2 size={17} strokeWidth={2} />
        </RailIconLink>
        <RailIconLink href="/inbox" label={t("Inbox")} active={pathname === "/inbox"} badge={inboxCount}>
          <Inbox size={17} strokeWidth={2} />
        </RailIconLink>
        <RailIconLink href="/calendar" label={t("Calendar")} active={pathname === "/calendar"}>
          <CalendarDays size={17} strokeWidth={2} />
        </RailIconLink>
        <RailIconLink href="/notes" label={t("Notes")} active={pathname.startsWith("/notes")}>
          <NotebookPen size={17} strokeWidth={2} />
        </RailIconLink>
        {studentMode && (
          <RailIconLink href="/subjects" label={t("Subjects")} active={pathname === "/subjects"}>
            <GraduationCap size={17} strokeWidth={2} />
          </RailIconLink>
        )}
        <RailIconLink href="/projects" label={t("Projects")} active={pathname === "/projects"}>
          <FolderKanban size={17} strokeWidth={2} />
        </RailIconLink>
      </nav>

      <div className="mt-4 flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto border-t border-line pt-3">
        {[...subjects, ...projects].map((space) => {
          const href = space.type === "subject" && studentMode ? `/subjects/${space.id}` : `/projects/${space.id}`;
          const active = pathname === href;
          return (
            <Link
              key={space.id}
              href={href}
              title={space.type === "subject" && space.code ? `${space.code} · ${space.name}` : space.name}
              aria-label={space.name}
              aria-current={active ? "page" : undefined}
              style={active ? { background: tint(space.color, 14), boxShadow: `inset 0 0 0 1.5px ${space.color || "var(--muted)"}` } : undefined}
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-md transition-colors ${active ? "" : "hover:bg-paper/60"}`}
            >
              <SpaceBadge space={space} size="sm" />
            </Link>
          );
        })}
      </div>

      <div className="mt-3 flex flex-col items-center gap-1 border-t border-line pt-3">
        <RailIconLink href="/login" label={authStatus === "signed-in" ? t("Account") : t("Sign in")} active={pathname === "/login"}>
          {authStatus === "signed-in" ? <UserRound size={17} strokeWidth={2} /> : <LogIn size={17} strokeWidth={2} />}
        </RailIconLink>
        <button
          type="button"
          onClick={() => openSettings()}
          aria-label={t("Settings")}
          title={t("Settings")}
          className="grid h-9 w-9 place-items-center rounded-md text-muted transition-colors hover:bg-paper/60 hover:text-ink"
        >
          <Settings2 size={17} strokeWidth={2} />
        </button>
      </div>
    </div>
  );

  const desktopWidth = sidebarMode === "open" ? 240 : sidebarMode === "rail" ? 64 : 0;

  return (
    <>
      {/* Desktop sidebar: smooth iOS spring transition between Full (240px), Icons only (64px) and Hidden (0px) */}
      <motion.aside
        initial={false}
        animate={{ width: desktopWidth }}
        transition={IOS_TRANSITION}
        className={`sticky top-0 hidden h-dvh shrink-0 overflow-hidden bg-sunken lg:flex ${
          sidebarMode === "closed" ? "pointer-events-none border-r-0" : "border-r border-line"
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {sidebarMode === "rail" ? (
            <motion.div
              key="rail"
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.22, ease: IOS_EASE }}
              className="h-full"
            >
              {railContent}
            </motion.div>
          ) : (
            <motion.div
              key="full"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: sidebarMode === "closed" ? 0 : 1, x: sidebarMode === "closed" ? -24 : 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={IOS_TRANSITION}
              className="h-full"
            >
              {fullContent(false)}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.aside>

      {/* Context menu for choosing sidebar mode (Full / Icons only / Hide sidebar) */}
      <AnimatePresence>
        {menuAnchor && (
          <motion.div
            ref={menuRef}
            role="menu"
            aria-label={t("Sidebar view")}
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.16, ease: IOS_EASE }}
            style={{ left: menuAnchor.x, top: menuAnchor.y }}
            className="fixed z-50 w-44 overflow-hidden rounded-lg border border-line bg-paper py-1 shadow-ink-lg"
          >
            {modeOptions.map(({ id, label, Icon: ItemIcon }) => {
              const active = sidebarMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    setSidebarMode(id);
                    setMenuAnchor(null);
                  }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors hover:bg-sunken ${
                    active ? "font-medium text-ink" : "text-ink/80"
                  }`}
                >
                  <ItemIcon size={15} strokeWidth={2} className="shrink-0 text-muted" />
                  <span className="flex-1">{label}</span>
                  {active && <Check size={14} strokeWidth={2.5} className="shrink-0 text-ink" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating reopen button on Desktop when the sidebar is completely hidden (outside project workspace) */}
      <AnimatePresence>
        {sidebarMode === "closed" && !inProject && (
          <motion.button
            key="desktop-reopen"
            type="button"
            initial={{ opacity: 0, x: -12, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -12, scale: 0.94 }}
            transition={IOS_TRANSITION}
            onClick={openModeMenu}
            aria-label={t("Sidebar view")}
            title={t("Sidebar view")}
            aria-haspopup="menu"
            aria-expanded={!!menuAnchor}
            className="fixed left-3 top-3 z-30 hidden h-9 w-9 place-items-center rounded-md border border-line bg-paper text-muted shadow-ink-sm transition-colors hover:text-ink lg:grid"
          >
            <PanelLeftOpen size={18} strokeWidth={2} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Mobile / tablet floating drawer button (outside project workspace, where TopBar has its own button) */}
      {!inProject && (
        <button
          type="button"
          onClick={() => setMobileSidebar(true)}
          aria-label={t("Open sidebar")}
          title={t("Open sidebar")}
          style={{ top: "calc(var(--mobile-top) + 0.5rem)" }}
          className="fixed left-3 z-30 grid h-8 w-8 place-items-center rounded-md border border-line bg-paper/90 text-muted shadow-ink-sm backdrop-blur transition-colors hover:text-ink lg:hidden"
        >
          <PanelLeft size={17} strokeWidth={2} />
        </button>
      )}
      {!inProject && pathname !== "/search" && (
        <Link
          href="/search"
          aria-label={t("Search")}
          title={t("Search")}
          style={{ top: "calc(var(--mobile-top) + 0.5rem)" }}
          className="fixed left-[3.25rem] z-30 grid h-8 w-8 place-items-center rounded-md border border-line bg-paper/90 text-muted shadow-ink-sm backdrop-blur transition-colors hover:text-ink lg:hidden"
        >
          <Search size={16} strokeWidth={2} />
        </Link>
      )}

      {/* Mobile / tablet slide-over drawer with iOS spring curve */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <>
            <motion.div
              key="mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.28, ease: IOS_EASE }}
              onClick={() => setMobileSidebar(false)}
              className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1.5px] lg:hidden"
            />
            <motion.aside
              key="mobile-drawer"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={IOS_TRANSITION}
              className="pt-safe pb-safe fixed inset-y-0 left-0 z-50 flex w-60 max-w-[84vw] flex-col border-r border-line bg-sunken shadow-ink-lg lg:hidden"
            >
              {fullContent(true)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <SubjectDialog
        open={creatingSubject}
        semesterId={current?.id ?? null}
        onClose={() => setCreatingSubject(false)}
        onSaved={(id) => router.push(`/subjects/${id}`)}
      />
      <UniverseDialog
        open={creating}
        onClose={() => setCreating(false)}
        onSave={async (draft) => {
          const id = await createUniverse(draft);
          router.push(`/projects/${id}`);
        }}
      />
    </>
  );
}
