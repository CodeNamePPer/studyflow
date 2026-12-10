"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { CalendarCheck2, FolderKanban, GraduationCap, Inbox, Plus, UserRound } from "lucide-react";
import { useAuth } from "@/store/useAuth";
import { useSettings } from "@/store/useSettings";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";
import { LinkPendingReporter } from "./NavigationProgress";

const PILL_SPRING = { type: "spring" as const, stiffness: 520, damping: 38, mass: 0.8 };

function BottomTab({
  href,
  active,
  ariaCurrent,
  label,
  icon,
  badge,
}: {
  href: string;
  active: boolean;
  ariaCurrent?: boolean;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}) {
  return (
    <Link
      href={href}
      aria-current={ariaCurrent ? "page" : undefined}
      className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] transition-colors duration-150 ${
        active ? "font-medium text-ink" : "text-muted"
      }`}
    >
      <LinkPendingReporter />
      <span className="relative grid h-7 w-12 place-items-center rounded-full">
        {active && (
          <motion.span
            layoutId="bottom-nav-pill"
            aria-hidden="true"
            transition={PILL_SPRING}
            className="pointer-events-none absolute inset-0 rounded-full bg-ink/[0.08] ring-1 ring-inset ring-ink/[0.06]"
          />
        )}
        <span className="relative z-10 grid place-items-center">{icon}</span>
      </span>
      <span className="truncate whitespace-nowrap leading-tight">{label}</span>
      {badge && badge > 0 ? (
        <span className="tabular absolute right-[calc(50%-20px)] top-1.5 z-20 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] leading-4 text-paper">
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

/** Phone & tablet navigation; the center button is the capture shortcut. */
export function BottomNav() {
  const t = useT();
  const pathname = usePathname();
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const authStatus = useAuth((s) => s.status);
  const studentMode = useSettings((s) => s.studentMode);
  // phones have room for one: Subjects in student mode (its page links to Projects), otherwise Projects
  const spaces = studentMode
    ? { href: "/subjects", label: t("Subjects"), Icon: GraduationCap, active: pathname.startsWith("/subjects") }
    : { href: "/projects", label: t("Projects"), Icon: FolderKanban, active: pathname.startsWith("/projects") };
  const inboxCount = useUniverseStore(
    (s) => Object.values(s.nodes).filter((n) => n.kind === "task" && n.universeId === null && n.status !== "done").length,
  );

  return (
    <nav
      aria-label={t("Main")}
      className="fixed inset-x-0 bottom-0 z-30 flex items-stretch border-t border-line bg-paper/95 px-2 pt-1.5 backdrop-blur lg:hidden"
      style={{
        height: "var(--bottom-nav-h)",
        paddingBottom: "max(0.5rem, env(safe-area-inset-bottom, 0px))",
      }}
    >
      <BottomTab
        href="/"
        active={pathname === "/"}
        ariaCurrent={pathname === "/"}
        label={t("Today")}
        icon={<CalendarCheck2 size={21} strokeWidth={pathname === "/" ? 2.15 : 1.85} />}
      />
      <BottomTab
        href="/inbox"
        active={pathname === "/inbox"}
        ariaCurrent={pathname === "/inbox"}
        label={t("Inbox")}
        badge={inboxCount}
        icon={<Inbox size={21} strokeWidth={pathname === "/inbox" ? 2.15 : 1.85} />}
      />
      <div className="flex flex-1 items-center justify-center">
        <button
          type="button"
          aria-label={t("Add task")}
          onClick={() => setQuickAdd(true)}
          className="grid h-11 w-11 place-items-center rounded-full bg-ink text-paper shadow-ink-lg transition-opacity active:opacity-85"
        >
          <Plus size={22} strokeWidth={2.2} />
        </button>
      </div>
      <BottomTab
        href={spaces.href}
        active={spaces.active}
        ariaCurrent={pathname === spaces.href}
        label={spaces.label}
        icon={<spaces.Icon size={21} strokeWidth={spaces.active ? 2.15 : 1.85} />}
      />
      <BottomTab
        href="/login"
        active={pathname === "/login"}
        ariaCurrent={pathname === "/login"}
        label={authStatus === "signed-in" ? t("Account") : t("Sign in")}
        icon={<UserRound size={21} strokeWidth={pathname === "/login" ? 2.15 : 1.85} />}
      />
    </nav>
  );
}
