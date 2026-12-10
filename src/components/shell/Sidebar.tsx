"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronRight,
  FolderKanban,
  GraduationCap,
  History,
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
import { LinkPendingDot, LinkPendingReporter } from "./NavigationProgress";
import { StudyFlowLogo } from "./StudyFlowLogo";
import { useT } from "@/lib/i18n/useT";

/** Native macOS / iOS spring curve */
const IOS_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];
const IOS_TRANSITION = { duration: 0.34, ease: IOS_EASE };
const PILL_SPRING = { type: "spring" as const, stiffness: 520, damping: 38, mass: 0.8 };

function NavLink({
  href,
  active,
  pillId,
  count,
  onClick,
  icon,
  label,
}: {
  href: string;
  active: boolean;
  pillId: string;
  count?: number;
  onClick?: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`group relative flex h-[34px] items-center gap-2.5 rounded-[8px] px-2.5 text-[13.5px] transition-colors duration-150 ${
        active
          ? "font-medium text-ink"
          : "text-ink/72 hover:bg-ink/[0.045] hover:text-ink"
      }`}
    >
      {active && (
        <motion.span
          layoutId={pillId}
          aria-hidden="true"
          transition={PILL_SPRING}
          className="pointer-events-none absolute inset-0 rounded-[8px] bg-paper ring-1 ring-inset ring-ink/[0.06] shadow-[0_1px_2px_rgb(0_0_0/0.05)]"
        />
      )}
      <span className={`relative z-10 shrink-0 transition-colors duration-150 ${active ? "text-ink" : "text-muted group-hover:text-ink/85"}`}>
        {icon}
      </span>
      <span className="relative z-10 truncate">{label}</span>
      <span className="relative z-10 ml-auto flex shrink-0 items-center gap-1.5">
        {count && count > 0 ? (
          <>
            <LinkPendingDot />
            <span
              className={`tabular rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none ${
                active ? "bg-ink/[0.08] text-ink" : "bg-ink/[0.06] text-muted"
              }`}
            >
              {count}
            </span>
          </>
        ) : (
          <span className="relative grid h-1.5 w-1.5 shrink-0 place-items-center">
            {active ? <LinkPendingReporter /> : <LinkPendingDot />}
            <AnimatePresence initial={false}>
              {active && (
                <motion.span
                  key="active-dot"
                  aria-hidden="true"
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.4, opacity: 0 }}
                  transition={PILL_SPRING}
                  className="absolute inset-0 rounded-full bg-accent"
                />
              )}
            </AnimatePresence>
          </span>
        )}
      </span>
    </Link>
  );
}

function SpaceLink({
  space,
  href,
  pathname,
  pillId,
  due,
  onClick,
}: {
  space: Universe;
  href: string;
  pathname: string;
  pillId: string;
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
        className={`group relative flex h-[34px] items-center gap-2 rounded-[8px] px-2 text-[13.5px] transition-colors duration-150 ${
          active ? "font-medium text-ink" : "text-ink/75 hover:bg-ink/[0.045] hover:text-ink"
        }`}
      >
        {active && (
          <motion.span
            layoutId={pillId}
            aria-hidden="true"
            transition={PILL_SPRING}
            style={{
              background: tint(space.color, 13),
              boxShadow: `inset 0 0 0 1px ${tint(space.color, 28)}`,
            }}
            className="pointer-events-none absolute inset-0 rounded-[8px]"
          />
        )}
        <SpaceBadge space={space} size="xs" className="relative z-10" />
        {space.type === "subject" && space.code && (
          <span className="tabular relative z-10 shrink-0 text-[12px] font-semibold tracking-tight" style={{ color: space.color || undefined }}>
            {space.code}
          </span>
        )}
        <span className="relative z-10 truncate">{space.name}</span>
        <span className="relative z-10 ml-auto flex shrink-0 items-center gap-1.5">
          <LinkPendingDot />
          {due > 0 && (
            <span
              className={`tabular rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none ${
                active ? "bg-paper/80 text-ink" : "text-muted"
              }`}
            >
              {due}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

function SectionGroup({
  title,
  count,
  open,
  onToggle,
  addLabel,
  onAdd,
  emptyActionLabel,
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  addLabel: string;
  onAdd: () => void;
  emptyActionLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-4 last:mb-0">
      <div className="mb-1.5 flex items-center justify-between gap-1 px-1">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="group flex min-w-0 items-center gap-1 rounded-[6px] px-1 py-0.5 text-[12px] font-medium text-muted transition-colors duration-150 hover:text-ink"
        >
          <ChevronRight
            size={12}
            strokeWidth={2.2}
            className={`shrink-0 text-muted/75 transition-transform duration-150 group-hover:text-ink ${open ? "rotate-90" : ""}`}
          />
          <span className="truncate">{title}</span>
          {count > 0 && <span className="tabular ml-0.5 text-[11px] font-normal text-muted/70">{count}</span>}
        </button>
        {(count > 0 || !open) && (
          <button
            type="button"
            aria-label={addLabel}
            title={addLabel}
            onClick={onAdd}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] text-muted transition-colors duration-150 hover:bg-ink/[0.06] hover:text-ink"
          >
            <Plus size={14} strokeWidth={2} />
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="section-content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: IOS_EASE }}
            className="overflow-hidden"
          >
            {count > 0 ? (
              <ul className="space-y-0.5">{children}</ul>
            ) : (
              <button
                type="button"
                onClick={onAdd}
                className="flex h-8 w-full items-center gap-2 rounded-[8px] border border-dashed border-line px-2.5 text-[12.5px] text-muted transition-colors duration-150 hover:border-ink/25 hover:bg-paper/65 hover:text-ink"
              >
                <Plus size={13} strokeWidth={2} className="shrink-0" />
                <span className="truncate">{emptyActionLabel}</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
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
      className={`relative grid h-9 w-9 place-items-center rounded-[9px] transition-colors duration-150 ${
        active ? "text-ink" : "text-muted hover:bg-ink/[0.05] hover:text-ink"
      }`}
    >
      <LinkPendingReporter />
      {active && (
        <motion.span
          layoutId="sidebar-rail-pill"
          aria-hidden="true"
          transition={PILL_SPRING}
          className="pointer-events-none absolute inset-0 rounded-[9px] bg-paper ring-1 ring-inset ring-ink/[0.07] shadow-[0_1px_2px_rgb(0_0_0/0.06)]"
        />
      )}
      <span className="relative z-10 grid place-items-center">{children}</span>
      {badge && badge > 0 ? (
        <span className="tabular absolute -right-1 -top-1 z-10 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] font-medium leading-4 text-paper ring-2 ring-sunken">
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
  const openHistory = useUI((s) => s.openHistory);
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
  const [subjectsOpen, setSubjectsOpen] = useState(true);
  const [projectsOpen, setProjectsOpen] = useState(true);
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

  const fullContent = (isDrawer: boolean) => {
    const pillId = isDrawer ? "sidebar-drawer-pill" : "sidebar-desktop-pill";
    return (
      <div className={`flex h-full shrink-0 flex-col px-3 pb-3 pt-3.5 ${isDrawer ? "w-full" : "w-64"}`}>
        {/* Brand header with Apple-style Notepen app icon */}
        <div className="mb-3.5 flex items-center justify-between gap-2 px-1">
          <Link
            href="/"
            onClick={() => isDrawer && setMobileSidebar(false)}
            className="group flex min-w-0 items-center gap-2.5 rounded-[8px] py-0.5 pr-1.5 transition-opacity hover:opacity-90"
          >
            <LinkPendingReporter />
            <StudyFlowLogo size={30} />
            <span className="truncate text-[15px] font-semibold tracking-[-0.02em] text-ink">StudyFlow</span>
          </Link>

        {isDrawer ? (
          <button
            type="button"
            onClick={() => setMobileSidebar(false)}
            aria-label={t("Hide sidebar")}
            title={t("Hide sidebar")}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] text-muted transition-colors duration-150 hover:bg-ink/[0.06] hover:text-ink"
          >
            <PanelLeftClose size={16} strokeWidth={1.9} />
          </button>
        ) : (
          <button
            type="button"
            onClick={openModeMenu}
            aria-label={t("Sidebar view")}
            title={`${t("Sidebar view")} (${modKey} \\)`}
            aria-haspopup="menu"
            aria-expanded={!!menuAnchor}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] text-muted transition-colors duration-150 hover:bg-ink/[0.06] hover:text-ink"
          >
            <PanelLeft size={16} strokeWidth={1.9} />
          </button>
        )}
      </div>

      {/* Unified primary capture + search action row */}
      <div className="mb-4 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (isDrawer) setMobileSidebar(false);
            setQuickAdd(true);
          }}
          className="flex h-9 flex-1 items-center gap-2 rounded-[9px] bg-ink px-3 text-[13.5px] font-medium text-paper shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(0_0_0/0.1)] transition-all duration-150 hover:bg-ink/88 active:scale-[0.985]"
        >
          <Plus size={15} strokeWidth={2.25} className="shrink-0" />
          <span className="truncate">{t("Add task")}</span>
          <span aria-hidden="true" className="ml-auto text-[11px] font-normal text-paper/55">
            Q
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (isDrawer) setMobileSidebar(false);
            setSearchOpen(true);
          }}
          aria-label={t("Search")}
          title={`${t("Search")} (${modKey} K)`}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] bg-paper/85 text-muted ring-1 ring-inset ring-ink/[0.07] shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-all duration-150 hover:bg-paper hover:text-ink active:scale-[0.97]"
        >
          <Search size={15} strokeWidth={2} />
        </button>
      </div>

      {/* Core workspace navigation */}
      <nav aria-label={t("Main")} className="space-y-0.5">
        <NavLink
          href="/"
          active={pathname === "/"}
          pillId={pillId}
          onClick={() => isDrawer && setMobileSidebar(false)}
          icon={<CalendarCheck2 size={16} strokeWidth={pathname === "/" ? 2.1 : 1.8} />}
          label={t("Today")}
        />
        <NavLink
          href="/inbox"
          active={pathname === "/inbox"}
          pillId={pillId}
          count={inboxCount}
          onClick={() => isDrawer && setMobileSidebar(false)}
          icon={<Inbox size={16} strokeWidth={pathname === "/inbox" ? 2.1 : 1.8} />}
          label={t("Inbox")}
        />
        <NavLink
          href="/calendar"
          active={pathname === "/calendar"}
          pillId={pillId}
          onClick={() => isDrawer && setMobileSidebar(false)}
          icon={<CalendarDays size={16} strokeWidth={pathname === "/calendar" ? 2.1 : 1.8} />}
          label={t("Calendar")}
        />
        <NavLink
          href="/notes"
          active={pathname.startsWith("/notes")}
          pillId={pillId}
          onClick={() => isDrawer && setMobileSidebar(false)}
          icon={<NotebookPen size={16} strokeWidth={pathname.startsWith("/notes") ? 2.1 : 1.8} />}
          label={t("Notes")}
        />
        {studentMode && (
          <NavLink
            href="/subjects"
            active={pathname === "/subjects"}
            pillId={pillId}
            onClick={() => isDrawer && setMobileSidebar(false)}
            icon={<GraduationCap size={16} strokeWidth={pathname === "/subjects" ? 2.1 : 1.8} />}
            label={t("Subjects")}
          />
        )}
        <NavLink
          href="/projects"
          active={pathname === "/projects"}
          pillId={pillId}
          onClick={() => isDrawer && setMobileSidebar(false)}
          icon={<FolderKanban size={16} strokeWidth={pathname === "/projects" ? 2.1 : 1.8} />}
          label={t("Projects")}
        />
      </nav>

      {/* Collapsible Spaces (Subjects & Projects) */}
      <div className="sidebar-scroll mt-4 flex min-h-0 flex-1 flex-col overflow-y-auto border-t border-line/70 pt-4">
        {studentMode && (
          <SectionGroup
            title={current ? current.name : t("Your subjects")}
            count={subjects.length}
            open={subjectsOpen}
            onToggle={() => setSubjectsOpen((v) => !v)}
            addLabel={t("New subject")}
            emptyActionLabel={t("New subject")}
            onAdd={() => {
              if (isDrawer) setMobileSidebar(false);
              setCreatingSubject(true);
            }}
          >
            {subjects.map((s) => (
              <SpaceLink
                key={s.id}
                space={s}
                href={`/subjects/${s.id}`}
                pathname={pathname}
                pillId={pillId}
                due={dueCount.get(s.id) ?? 0}
                onClick={() => isDrawer && setMobileSidebar(false)}
              />
            ))}
          </SectionGroup>
        )}

        <SectionGroup
          title={t("Your projects")}
          count={projects.length}
          open={projectsOpen}
          onToggle={() => setProjectsOpen((v) => !v)}
          addLabel={t("New project")}
          emptyActionLabel={t("New project")}
          onAdd={() => {
            if (isDrawer) setMobileSidebar(false);
            setCreating(true);
          }}
        >
          {projects.map((p) => (
            <SpaceLink
              key={p.id}
              space={p}
              href={`/projects/${p.id}`}
              pathname={pathname}
              pillId={pillId}
              due={dueCount.get(p.id) ?? 0}
              onClick={() => isDrawer && setMobileSidebar(false)}
            />
          ))}
        </SectionGroup>
      </div>

      {/* Structured Utility & Account Dock */}
      <div className="mt-2 border-t border-line/75 pt-2">
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              if (isDrawer) setMobileSidebar(false);
              openHistory();
            }}
            className="group flex h-8 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-[13px] text-ink/70 transition-colors duration-150 hover:bg-ink/[0.045] hover:text-ink"
          >
            <History size={15} strokeWidth={1.85} className="shrink-0 text-muted transition-colors group-hover:text-ink/85" />
            <span className="truncate">{t("History")}</span>
            <span aria-hidden="true" className="ml-auto hidden text-[11px] font-normal text-muted/70 lg:inline">
              H
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (isDrawer) setMobileSidebar(false);
              openSettings();
            }}
            className="group flex h-8 w-full items-center gap-2.5 rounded-[8px] px-2.5 text-[13px] text-ink/70 transition-colors duration-150 hover:bg-ink/[0.045] hover:text-ink"
          >
            <Settings2 size={15} strokeWidth={1.85} className="shrink-0 text-muted transition-colors group-hover:text-ink/85" />
            <span className="truncate">{t("Settings")}</span>
          </button>
        </div>

        <div className="mt-1.5 border-t border-line/55 pt-1.5">
          <AccountStatus onNavigate={() => isDrawer && setMobileSidebar(false)} />
        </div>
      </div>
      </div>
    );
  };

  const railContent = (
    <div className="flex h-full w-16 shrink-0 flex-col items-center px-2 pb-3 pt-3.5">
      {/* Brand icon anchor */}
      <Link
        href="/"
        title="StudyFlow"
        aria-label="StudyFlow"
        className="mb-2.5 grid h-9 w-9 place-items-center rounded-[10px] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.97]"
      >
        <LinkPendingReporter />
        <StudyFlowLogo size={30} />
      </Link>

      {/* Mode toggle */}
      <button
        type="button"
        onClick={openModeMenu}
        aria-label={t("Sidebar view")}
        title={`${t("Sidebar view")} (${modKey} \\)`}
        aria-haspopup="menu"
        aria-expanded={!!menuAnchor}
        className="mb-2 grid h-8 w-8 place-items-center rounded-[8px] text-muted transition-colors duration-150 hover:bg-ink/[0.06] hover:text-ink"
      >
        <PanelLeft size={16} strokeWidth={1.9} />
      </button>

      {/* Quick actions */}
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => setQuickAdd(true)}
          aria-label={t("Add task")}
          title={`${t("Add task")} (Q)`}
          className="grid h-9 w-9 place-items-center rounded-[9px] bg-ink text-paper shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(0_0_0/0.1)] transition-all duration-150 hover:bg-ink/88 active:scale-[0.96]"
        >
          <Plus size={16} strokeWidth={2.25} />
        </button>

        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label={t("Search")}
          title={`${t("Search")} (${modKey} K)`}
          className="grid h-9 w-9 place-items-center rounded-[9px] text-muted transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink"
        >
          <Search size={16} strokeWidth={1.95} />
        </button>
      </div>

      <span aria-hidden="true" className="my-2.5 h-px w-6 bg-line/85" />

      {/* Main navigation icons */}
      <nav aria-label={t("Main")} className="flex flex-col items-center gap-1">
        <RailIconLink href="/" label={t("Today")} active={pathname === "/"}>
          <CalendarCheck2 size={17} strokeWidth={pathname === "/" ? 2.1 : 1.8} />
        </RailIconLink>
        <RailIconLink href="/inbox" label={t("Inbox")} active={pathname === "/inbox"} badge={inboxCount}>
          <Inbox size={17} strokeWidth={pathname === "/inbox" ? 2.1 : 1.8} />
        </RailIconLink>
        <RailIconLink href="/calendar" label={t("Calendar")} active={pathname === "/calendar"}>
          <CalendarDays size={17} strokeWidth={pathname === "/calendar" ? 2.1 : 1.8} />
        </RailIconLink>
        <RailIconLink href="/notes" label={t("Notes")} active={pathname.startsWith("/notes")}>
          <NotebookPen size={17} strokeWidth={pathname.startsWith("/notes") ? 2.1 : 1.8} />
        </RailIconLink>
        {studentMode && (
          <RailIconLink href="/subjects" label={t("Subjects")} active={pathname === "/subjects"}>
            <GraduationCap size={17} strokeWidth={pathname === "/subjects" ? 2.1 : 1.8} />
          </RailIconLink>
        )}
        <RailIconLink href="/projects" label={t("Projects")} active={pathname === "/projects"}>
          <FolderKanban size={17} strokeWidth={pathname === "/projects" ? 2.1 : 1.8} />
        </RailIconLink>
      </nav>

      {/* Spaces rail */}
      <div className="sidebar-scroll mt-2.5 flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto border-t border-line/75 pt-2.5">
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
              className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-[9px] transition-colors duration-150 ${
                active ? "" : "hover:bg-ink/[0.05]"
              }`}
            >
              <LinkPendingReporter />
              {active && (
                <motion.span
                  layoutId="sidebar-rail-pill"
                  aria-hidden="true"
                  transition={PILL_SPRING}
                  style={{
                    background: tint(space.color, 14),
                    boxShadow: `inset 0 0 0 1px ${tint(space.color, 35)}`,
                  }}
                  className="pointer-events-none absolute inset-0 rounded-[9px]"
                />
              )}
              <SpaceBadge space={space} size="sm" className="relative z-10" />
            </Link>
          );
        })}
      </div>

      {/* Footer rail */}
      <div className="mt-2.5 flex flex-col items-center gap-1 border-t border-line/75 pt-2.5">
        <button
          type="button"
          onClick={() => openHistory()}
          aria-label={t("History")}
          title={`${t("History")} (H)`}
          className="grid h-9 w-9 place-items-center rounded-[9px] text-muted transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink"
        >
          <History size={16.5} strokeWidth={1.85} />
        </button>
        <button
          type="button"
          onClick={() => openSettings()}
          aria-label={t("Settings")}
          title={t("Settings")}
          className="grid h-9 w-9 place-items-center rounded-[9px] text-muted transition-colors duration-150 hover:bg-ink/[0.05] hover:text-ink"
        >
          <Settings2 size={16.5} strokeWidth={1.85} />
        </button>
        <RailIconLink href="/login" label={authStatus === "signed-in" ? t("Account") : t("Sign in")} active={pathname === "/login"}>
          {authStatus === "signed-in" ? <UserRound size={16.5} strokeWidth={1.85} /> : <LogIn size={16.5} strokeWidth={1.85} />}
        </RailIconLink>
      </div>
    </div>
  );

  const desktopWidth = sidebarMode === "open" ? 256 : sidebarMode === "rail" ? 64 : 0;

  return (
    <>
      {/* Desktop sidebar: smooth spring transition between Full (256px), Icons only (64px) and Hidden (0px) */}
      <motion.aside
        initial={false}
        animate={{ width: desktopWidth }}
        transition={IOS_TRANSITION}
        className={`sticky top-0 hidden h-dvh shrink-0 overflow-hidden bg-sunken lg:flex ${
          sidebarMode === "closed" ? "pointer-events-none border-r-0" : "border-r border-line/85"
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {sidebarMode === "rail" ? (
            <motion.div
              key="rail"
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -6 }}
              transition={{ duration: 0.2, ease: IOS_EASE }}
              className="h-full"
            >
              {railContent}
            </motion.div>
          ) : (
            <motion.div
              key="full"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: sidebarMode === "closed" ? 0 : 1, x: sidebarMode === "closed" ? -20 : 0 }}
              exit={{ opacity: 0, x: -12 }}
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
            transition={{ duration: 0.15, ease: IOS_EASE }}
            style={{ left: menuAnchor.x, top: menuAnchor.y }}
            className="fixed z-50 w-48 overflow-hidden rounded-[11px] border border-line bg-paper p-1 shadow-ink-lg"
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
                  className={`flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] transition-colors duration-150 ${
                    active ? "bg-sunken/85 font-medium text-ink" : "text-ink/80 hover:bg-sunken/55 hover:text-ink"
                  }`}
                >
                  <ItemIcon size={15} strokeWidth={1.9} className={`shrink-0 ${active ? "text-ink" : "text-muted"}`} />
                  <span className="flex-1">{label}</span>
                  {active && <Check size={14} strokeWidth={2.4} className="shrink-0 text-ink" />}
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
            initial={{ opacity: 0, x: -10, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -10, scale: 0.94 }}
            transition={IOS_TRANSITION}
            onClick={openModeMenu}
            aria-label={t("Sidebar view")}
            title={`${t("Sidebar view")} (${modKey} \\)`}
            aria-haspopup="menu"
            aria-expanded={!!menuAnchor}
            className="fixed left-3 top-3 z-30 hidden h-9 w-9 place-items-center rounded-[9px] border border-line bg-paper text-muted shadow-ink-sm transition-colors duration-150 hover:text-ink lg:grid"
          >
            <PanelLeftOpen size={17} strokeWidth={1.9} />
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
          style={{ top: "calc(var(--mobile-top) + 0.375rem)" }}
          className="fixed left-3 z-30 grid h-9 w-9 place-items-center rounded-[9px] border border-line bg-paper/95 text-muted shadow-ink-sm backdrop-blur transition-colors duration-150 hover:text-ink lg:hidden"
        >
          <PanelLeft size={17} strokeWidth={1.9} />
        </button>
      )}
      {!inProject && pathname !== "/search" && (
        <Link
          href="/search"
          aria-label={t("Search")}
          title={t("Search")}
          style={{ top: "calc(var(--mobile-top) + 0.375rem)" }}
          className="fixed left-[3.5rem] z-30 grid h-9 w-9 place-items-center rounded-[9px] border border-line bg-paper/95 text-muted shadow-ink-sm backdrop-blur transition-colors duration-150 hover:text-ink lg:hidden"
        >
          <LinkPendingReporter />
          <Search size={16} strokeWidth={1.9} />
        </Link>
      )}

      {/* Mobile / tablet slide-over drawer */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <>
            <motion.div
              key="mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: IOS_EASE }}
              onClick={() => setMobileSidebar(false)}
              className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1.5px] lg:hidden"
            />
            <motion.aside
              key="mobile-drawer"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={IOS_TRANSITION}
              className="pt-safe pb-safe fixed inset-y-0 left-0 z-50 flex w-64 max-w-[84vw] flex-col border-r border-line bg-sunken shadow-ink-lg lg:hidden"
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
