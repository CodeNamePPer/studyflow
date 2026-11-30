import { Icon, ICON_SET } from "@/lib/icons";
import type { Universe } from "@/lib/types";

/**
 * Subjects created before icons could be picked all got "book-open", so that value
 * (and "") means "no icon chosen": the badge shows a short label from the code instead.
 */
export const SUBJECT_AUTO_ICONS = new Set(["", "book-open"]);

/** "CSI203" -> "203", "MATH" -> "MAT", no code -> first letters of the name. */
export function spaceInitials(space: Pick<Universe, "code" | "name">): string {
  const code = space.code.trim().toUpperCase();
  if (code) {
    const digits = code.match(/\d+/g)?.join("");
    if (digits && digits.length >= 2) return digits.slice(-3);
    return code.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 3);
  }
  const words = space.name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (Array.from(words[0])[0] + Array.from(words[1])[0]).toUpperCase();
  return Array.from(space.name.trim()).slice(0, 2).join("").toUpperCase() || "?";
}

export function showsInitials(space: Pick<Universe, "type" | "icon">) {
  return space.type === "subject" ? SUBJECT_AUTO_ICONS.has(space.icon) || !ICON_SET[space.icon] : false;
}

const SIZES = {
  xs: { box: "h-5 w-5 rounded-[5px]", icon: 12, text: "text-[8.5px]" },
  sm: { box: "h-6 w-6 rounded-md", icon: 14, text: "text-[9.5px]" },
  lg: { box: "h-10 w-10 rounded-lg", icon: 20, text: "text-[13px]" },
} as const;

/** A tinted square in the space's color holding its icon, or a short label from the subject code. */
export function SpaceBadge({ space, size = "sm", className = "" }: { space: Universe; size?: keyof typeof SIZES; className?: string }) {
  const s = SIZES[size];
  const color = space.color || "var(--muted)";
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center ${s.box} ${className}`}
      style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
    >
      {showsInitials(space) ? (
        <span className={`tabular font-bold leading-none tracking-tight ${s.text}`}>{spaceInitials(space)}</span>
      ) : (
        <Icon name={space.icon} size={s.icon} />
      )}
    </span>
  );
}

/** Background tint in the space's color, for selected rows. */
export function tint(color: string, pct = 10) {
  return `color-mix(in srgb, ${color || "var(--muted)"} ${pct}%, transparent)`;
}
