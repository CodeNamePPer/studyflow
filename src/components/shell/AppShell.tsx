"use client";

import { MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useSettings } from "@/store/useSettings";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { ImportLocalPrompt } from "@/components/auth/ImportLocalPrompt";
import { HistoryDrawer } from "@/components/history/HistoryDrawer";
import { CommandPalette } from "@/components/search/CommandPalette";
import { TaskPeek } from "@/components/search/TaskPeek";
import { BottomNav } from "./BottomNav";
import { NavigationPendingProvider, TopProgressBar } from "./NavigationProgress";
import { PageTransition } from "./PageTransition";
import { QuickAdd } from "./QuickAdd";
import { Sidebar } from "./Sidebar";

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/**
 * Desktop (≥1024): sidebar + content.
 * Phone/tablet: content + bottom nav with a center "+" for capture.
 * Inside a project the project's own bottom tools replace the nav.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const motion = useSettings((s) => s.motion);
  const init = useUniverseStore((s) => s.init);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const sidebarMode = useUI((s) => s.sidebarMode);
  const cycleSidebar = useUI((s) => s.cycleSidebar);
  const setSearchOpen = useUI((s) => s.setSearchOpen);
  const openHistory = useUI((s) => s.openHistory);
  const peekTask = useUI((s) => s.peekTask);
  const inProject = pathname.startsWith("/projects/");
  const isCalendar = pathname === "/calendar";

  useEffect(() => {
    init();
  }, [init]);

  // a task opened from search belongs to the page it was opened on
  useEffect(() => {
    peekTask(null);
  }, [pathname, peekTask]);

  // Q opens Quick Add from anywhere; Ctrl+\ (or Cmd+\) cycles the sidebar (open → rail → closed);
  // Ctrl/Cmd+K (or /) opens search, by key position too so it works on a Thai keyboard layout.
  // Inside the note editor Ctrl+K stays the editor's "add link".
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typeof e.key !== "string") return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
        e.preventDefault();
        cycleSidebar();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (key === "k" || e.code === "KeyK")) {
        if (e.target instanceof HTMLElement && e.target.isContentEditable) return;
        e.preventDefault();
        const { searchOpen } = useUI.getState();
        if (!searchOpen && document.querySelector("[role=dialog]")) return;
        setSearchOpen(!searchOpen);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target) || document.querySelector("[role=dialog]")) return;
      if (key === "q") {
        e.preventDefault();
        setQuickAdd(true);
      } else if (key === "h" || (e.code === "KeyH" && !e.shiftKey)) {
        e.preventDefault();
        openHistory();
      } else if (e.key === "/" || (e.code === "Slash" && !e.shiftKey)) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setQuickAdd, cycleSidebar, setSearchOpen, openHistory]);

  const sidebarW = sidebarMode === "open" ? "16rem" : sidebarMode === "rail" ? "4rem" : "0rem";

  return (
    <MotionConfig reducedMotion={motion === "off" ? "always" : "user"}>
      <NavigationPendingProvider>
        <div className="flex min-h-dvh bg-desk text-ink" style={{ "--sidebar-w": sidebarW } as React.CSSProperties}>
          <Sidebar />
          <main
            className={`relative min-w-0 flex-1 ${
              inProject
                ? ""
                : isCalendar
                  ? "pt-safe"
                  : "pt-safe pb-[calc(var(--bottom-nav-h)+1.5rem)] lg:pb-0"
            }`}
          >
            <TopProgressBar />
            <PageTransition>{children}</PageTransition>
          </main>
          {!inProject && <BottomNav />}
          <QuickAdd />
          <TaskPeek />
          <HistoryDrawer />
          <CommandPalette />
          <ImportLocalPrompt />
        </div>
      </NavigationPendingProvider>
    </MotionConfig>
  );
}
