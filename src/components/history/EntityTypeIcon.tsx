"use client";

import {
  CalendarClock,
  CalendarRange,
  CheckSquare,
  FolderKanban,
  GraduationCap,
  NotebookPen,
} from "lucide-react";
import type { HistoryEntityType } from "@/lib/history";

export function EntityTypeIcon({
  entityType,
  subtype,
  size = 14,
  className = "shrink-0 text-muted",
}: {
  entityType: HistoryEntityType;
  subtype?: string;
  size?: number;
  className?: string;
}) {
  switch (entityType) {
    case "task":
      return <CheckSquare size={size} strokeWidth={2} className={className} aria-hidden />;
    case "universe":
      return subtype === "subject" ? (
        <GraduationCap size={size} strokeWidth={2} className={className} aria-hidden />
      ) : (
        <FolderKanban size={size} strokeWidth={2} className={className} aria-hidden />
      );
    case "note":
      return <NotebookPen size={size} strokeWidth={2} className={className} aria-hidden />;
    case "semester":
      return <CalendarRange size={size} strokeWidth={2} className={className} aria-hidden />;
    case "event":
      return <CalendarClock size={size} strokeWidth={2} className={className} aria-hidden />;
  }
}
