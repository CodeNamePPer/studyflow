"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck2, FolderKanban, Inbox, Plus, UserRound } from "lucide-react";
import { useAuth } from "@/store/useAuth";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";

const item = "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px]";

/** Phone & tablet navigation; the center button is the capture shortcut. */
export function BottomNav() {
  const pathname = usePathname();
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const authStatus = useAuth((s) => s.status);
  const inboxCount = useUniverseStore(
    (s) => Object.values(s.nodes).filter((n) => n.kind === "task" && n.universeId === null && n.status !== "done").length,
  );

  const tone = (active: boolean) => (active ? "text-ink font-medium" : "text-muted");

  return (
    <nav
      aria-label="Main"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 flex h-[64px] items-stretch border-t border-line bg-paper/95 px-2 backdrop-blur lg:hidden"
      style={{ height: "calc(64px + env(safe-area-inset-bottom))" }}
    >
      <Link href="/" className={`${item} ${tone(pathname === "/")}`} aria-current={pathname === "/" ? "page" : undefined}>
        <CalendarCheck2 size={22} strokeWidth={2} />
        Today
      </Link>
      <Link href="/inbox" className={`${item} ${tone(pathname === "/inbox")} relative`} aria-current={pathname === "/inbox" ? "page" : undefined}>
        <Inbox size={22} strokeWidth={2} />
        Inbox
        {inboxCount > 0 && (
          <span className="tabular absolute right-[calc(50%-20px)] top-1.5 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] leading-4 text-paper">
            {inboxCount}
          </span>
        )}
      </Link>
      <div className="flex flex-1 items-center justify-center">
        <button
          type="button"
          aria-label="Add task"
          onClick={() => setQuickAdd(true)}
          className="grid h-12 w-12 place-items-center rounded-full bg-ink text-paper shadow-ink-lg transition-transform active:scale-95"
        >
          <Plus size={24} strokeWidth={2} />
        </button>
      </div>
      <Link
        href="/projects"
        className={`${item} ${tone(pathname.startsWith("/projects"))}`}
        aria-current={pathname === "/projects" ? "page" : undefined}
      >
        <FolderKanban size={22} strokeWidth={2} />
        Projects
      </Link>
      <Link href="/login" className={`${item} ${tone(pathname === "/login")}`}>
        <UserRound size={22} strokeWidth={2} />
        {authStatus === "signed-in" ? "Account" : "Sign in"}
      </Link>
    </nav>
  );
}
