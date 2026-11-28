"use client";

import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { ImportLocalPrompt } from "@/components/auth/ImportLocalPrompt";
import { BottomNav } from "./BottomNav";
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
  const init = useUniverseStore((s) => s.init);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  const inProject = pathname.startsWith("/projects/");

  useEffect(() => {
    init();
  }, [init]);

  // Q opens Quick Add from anywhere (Todoist-style single key, ignored while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // autofill and IME can fire keydown events without a key name
      if (typeof e.key !== "string" || e.key.toLowerCase() !== "q" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target) || document.querySelector("[role=dialog]")) return;
      e.preventDefault();
      setQuickAdd(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setQuickAdd]);

  return (
    <div className="flex min-h-dvh bg-desk text-ink">
      <Sidebar />
      <main className={`min-w-0 flex-1 ${inProject ? "" : "pb-24 lg:pb-0"}`}>{children}</main>
      {!inProject && <BottomNav />}
      <QuickAdd />
      <ImportLocalPrompt />
    </div>
  );
}
