"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck2, FolderKanban, GraduationCap, Inbox, Plus, UserRound } from "lucide-react";
import { useAuth } from "@/store/useAuth";
import { useSettings } from "@/store/useSettings";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

const item = "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px]";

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

  const tone = (active: boolean) => (active ? "text-ink font-medium" : "text-muted");

  return (
    <nav
      aria-label={t("Main")}
      className="pb-safe fixed inset-x-0 bottom-0 z-30 flex h-[64px] items-stretch border-t border-line bg-paper/95 px-2 backdrop-blur lg:hidden"
      style={{ height: "calc(64px + env(safe-area-inset-bottom))" }}
    >
      <Link href="/" className={`${item} ${tone(pathname === "/")}`} aria-current={pathname === "/" ? "page" : undefined}>
        <CalendarCheck2 size={22} strokeWidth={2} />
        {t("Today")}
      </Link>
      <Link href="/inbox" className={`${item} ${tone(pathname === "/inbox")} relative`} aria-current={pathname === "/inbox" ? "page" : undefined}>
        <Inbox size={22} strokeWidth={2} />
        {t("Inbox")}
        {inboxCount > 0 && (
          <span className="tabular absolute right-[calc(50%-20px)] top-1.5 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] leading-4 text-paper">
            {inboxCount}
          </span>
        )}
      </Link>
      <div className="flex flex-1 items-center justify-center">
        <button
          type="button"
          aria-label={t("Add task")}
          onClick={() => setQuickAdd(true)}
          className="grid h-12 w-12 place-items-center rounded-full bg-ink text-paper shadow-ink-lg transition-opacity active:opacity-85"
        >
          <Plus size={24} strokeWidth={2} />
        </button>
      </div>
      <Link href={spaces.href} className={`${item} ${tone(spaces.active)}`} aria-current={pathname === spaces.href ? "page" : undefined}>
        <spaces.Icon size={22} strokeWidth={2} />
        {spaces.label}
      </Link>
      <Link href="/login" className={`${item} ${tone(pathname === "/login")}`}>
        <UserRound size={22} strokeWidth={2} />
        {authStatus === "signed-in" ? t("Account") : t("Sign in")}
      </Link>
    </nav>
  );
}
