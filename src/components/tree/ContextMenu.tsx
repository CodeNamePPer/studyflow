"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";

export interface MenuActionItem {
  kind?: "item";
  id?: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export interface MenuSeparator {
  kind: "separator";
  id?: string;
}

export interface MenuHeader {
  kind: "header";
  id?: string;
  label: string;
  badge?: string;
}

export interface MenuIconButton {
  id: string;
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}

export interface MenuIconRow {
  kind: "icon-row";
  id?: string;
  label: string;
  buttons: MenuIconButton[];
}

export type MenuEntry = MenuActionItem | MenuSeparator | MenuHeader | MenuIconRow;

/** Backwards-compatible alias for standard action entries. */
export type MenuItem = MenuActionItem;

export interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuEntry[];
  onClose: () => void;
  ariaLabel?: string;
}

const VIEWPORT_MARGIN = 8;

function isSeparator(entry: MenuEntry): entry is MenuSeparator {
  return entry.kind === "separator";
}

function normalizeEntries(entries: MenuEntry[]): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const entry of entries) {
    if (isSeparator(entry)) {
      if (out.length === 0 || isSeparator(out[out.length - 1])) continue;
    }
    out.push(entry);
  }
  while (out.length > 0 && isSeparator(out[out.length - 1])) {
    out.pop();
  }
  return out;
}

function getEnabledMenuItems(root: HTMLElement | null): HTMLButtonElement[] {
  if (!root) return [];
  return Array.from(
    root.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)'),
  );
}

export function ContextMenu({ x, y, items, onClose, ariaLabel }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const entries = useMemo(() => normalizeEntries(items), [items]);

  const [pos, setPos] = useState<{ left: number; top: number }>(() => ({
    left: Math.max(VIEWPORT_MARGIN, x),
    top: Math.max(VIEWPORT_MARGIN, y),
  }));

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const clamp = () => {
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const maxLeft = Math.max(VIEWPORT_MARGIN, vw - rect.width - VIEWPORT_MARGIN);
      const maxTop = Math.max(VIEWPORT_MARGIN, vh - rect.height - VIEWPORT_MARGIN);

      let nextLeft = x;
      if (nextLeft + rect.width > vw - VIEWPORT_MARGIN) {
        nextLeft = x - rect.width >= VIEWPORT_MARGIN ? x - rect.width : maxLeft;
      }
      nextLeft = Math.max(VIEWPORT_MARGIN, Math.min(nextLeft, maxLeft));

      let nextTop = y;
      if (nextTop + rect.height > vh - VIEWPORT_MARGIN) {
        nextTop = y - rect.height >= VIEWPORT_MARGIN ? y - rect.height : maxTop;
      }
      nextTop = Math.max(VIEWPORT_MARGIN, Math.min(nextTop, maxTop));

      setPos((prev) =>
        prev.left === nextLeft && prev.top === nextTop ? prev : { left: nextLeft, top: nextTop },
      );
    };

    clamp();
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, [x, y, entries]);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, [x, y]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        onCloseRef.current();
      }
    };

    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (ref.current?.contains(document.activeElement)) return;

      const enabled = getEnabledMenuItems(ref.current);
      if (enabled.length === 0) return;

      if (e.key === "ArrowDown" || e.key === "Home") {
        e.preventDefault();
        enabled[0].focus();
      } else if (e.key === "ArrowUp" || e.key === "End") {
        e.preventDefault();
        enabled[enabled.length - 1].focus();
      }
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onWindowKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onWindowKeyDown);
    };
  }, []);

  const handleMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const root = ref.current;
    if (!root) return;

    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current();
      return;
    }

    if (e.key === " " || e.key === "Enter") {
      // Keep canvas shortcuts (e.g. Space-pan) from firing while activating a menu button
      e.stopPropagation();
      return;
    }

    const enabled = getEnabledMenuItems(root);
    if (enabled.length === 0) return;

    const active = document.activeElement as HTMLButtonElement | null;
    const activeIndex = active ? enabled.indexOf(active) : -1;

    if (e.key === "Home") {
      e.preventDefault();
      e.stopPropagation();
      enabled[0].focus();
      return;
    }

    if (e.key === "End") {
      e.preventDefault();
      e.stopPropagation();
      enabled[enabled.length - 1].focus();
      return;
    }

    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (active && active.dataset.menuIconRow === "true") {
        const rowId = active.dataset.menuRow;
        const rowButtons = enabled.filter((btn) => btn.dataset.menuRow === rowId);
        if (rowButtons.length > 1) {
          e.preventDefault();
          e.stopPropagation();
          const idx = rowButtons.indexOf(active);
          const delta = e.key === "ArrowRight" ? 1 : -1;
          const next = rowButtons[(idx + delta + rowButtons.length) % rowButtons.length];
          next.focus();
        }
      }
      return;
    }

    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();

      if (activeIndex === -1) {
        (e.key === "ArrowDown" ? enabled[0] : enabled[enabled.length - 1]).focus();
        return;
      }

      const rowOrder: string[] = [];
      const rowFirst = new Map<string, HTMLButtonElement>();
      for (const btn of enabled) {
        const rowId = btn.dataset.menuRow ?? "";
        if (!rowFirst.has(rowId)) {
          rowOrder.push(rowId);
          rowFirst.set(rowId, btn);
        }
      }

      const currentRow = active?.dataset.menuRow ?? "";
      const currentRowIdx = rowOrder.indexOf(currentRow);
      if (currentRowIdx === -1) {
        enabled[0].focus();
        return;
      }

      const delta = e.key === "ArrowDown" ? 1 : -1;
      const nextRowId = rowOrder[(currentRowIdx + delta + rowOrder.length) % rowOrder.length];
      rowFirst.get(nextRowId)?.focus();
    }
  };

  if (entries.length === 0) return null;

  let rowCounter = 0;

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={ariaLabel ?? "Context menu"}
      tabIndex={-1}
      style={{ left: pos.left, top: pos.top }}
      onKeyDown={handleMenuKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      className="anim-pop motion-reduce:animate-none fixed z-50 min-w-[232px] max-w-[276px] max-h-[calc(100vh-16px)] overflow-y-auto rounded-[10px] border border-line bg-paper p-1 text-ink shadow-ink-lg outline-none"
    >
      {entries.map((entry, index) => {
        if (entry.kind === "separator") {
          return (
            <div
              key={entry.id ?? `sep-${index}`}
              role="separator"
              className="mx-1.5 my-1 h-px bg-line/85"
            />
          );
        }

        if (entry.kind === "header") {
          return (
            <div
              key={entry.id ?? `header-${index}`}
              role="presentation"
              className="flex select-none items-center justify-between gap-2 px-2.5 pb-1.5 pt-1"
            >
              <span className="truncate text-[11.5px] font-semibold tracking-[-0.005em] text-muted">
                {entry.label}
              </span>
              {entry.badge && (
                <span className="tabular shrink-0 rounded-full border border-line/70 bg-sunken px-1.5 py-0.5 text-[10.5px] font-semibold leading-none text-ink/80">
                  {entry.badge}
                </span>
              )}
            </div>
          );
        }

        if (entry.kind === "icon-row") {
          const rowId = `row-${rowCounter++}`;
          const allDisabled = entry.buttons.length > 0 && entry.buttons.every((b) => b.disabled);
          const inlineLayout = entry.buttons.length <= 3;

          if (inlineLayout) {
            return (
              <div
                key={entry.id ?? `icon-row-${index}`}
                role="group"
                aria-label={entry.label}
                className="flex items-center justify-between gap-2 py-1 pl-2.5 pr-1.5"
              >
                <span
                  className={`truncate text-[11.5px] font-medium select-none ${
                    allDisabled ? "text-muted/70" : "text-muted"
                  }`}
                >
                  {entry.label}
                </span>
                <div className="inline-flex shrink-0 items-center gap-0.5 rounded-[7px] border border-line/70 bg-sunken/75 p-0.5">
                  {entry.buttons.map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      role="menuitem"
                      disabled={btn.disabled}
                      data-menu-row={rowId}
                      data-menu-icon-row="true"
                      aria-label={btn.label}
                      title={btn.label}
                      onClick={() => {
                        if (btn.disabled) return;
                        btn.onSelect();
                        onClose();
                      }}
                      className={`grid h-7 w-8 place-items-center rounded-[5px] outline-none transition-colors duration-100 ${
                        btn.disabled
                          ? "cursor-not-allowed text-muted/55"
                          : "text-ink/80 hover:bg-paper hover:text-ink hover:shadow-[0_1px_2px_rgb(0_0_0/0.06)] focus-visible:bg-paper focus-visible:text-ink focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus active:scale-[0.96]"
                      }`}
                    >
                      {btn.icon}
                    </button>
                  ))}
                </div>
              </div>
            );
          }

          return (
            <div
              key={entry.id ?? `icon-row-${index}`}
              role="group"
              aria-label={entry.label}
              className="px-1.5 pb-1 pt-1.5"
            >
              <div
                className={`mb-1 px-1 text-[11.5px] font-medium select-none ${
                  allDisabled ? "text-muted/70" : "text-muted"
                }`}
              >
                {entry.label}
              </div>
              <div className="grid grid-flow-col auto-cols-fr gap-0.5 rounded-[7px] border border-line/70 bg-sunken/75 p-0.5">
                {entry.buttons.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    role="menuitem"
                    disabled={btn.disabled}
                    data-menu-row={rowId}
                    data-menu-icon-row="true"
                    aria-label={btn.label}
                    title={btn.label}
                    onClick={() => {
                      if (btn.disabled) return;
                      btn.onSelect();
                      onClose();
                    }}
                    className={`grid h-7 place-items-center rounded-[5px] outline-none transition-colors duration-100 ${
                      btn.disabled
                        ? "cursor-not-allowed text-muted/55"
                        : "text-ink/80 hover:bg-paper hover:text-ink hover:shadow-[0_1px_2px_rgb(0_0_0/0.06)] focus-visible:bg-paper focus-visible:text-ink focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus active:scale-[0.96]"
                    }`}
                  >
                    {btn.icon}
                  </button>
                ))}
              </div>
            </div>
          );
        }

        const rowId = `row-${rowCounter++}`;
        const isDanger = Boolean(entry.danger);
        const isDisabled = Boolean(entry.disabled);

        return (
          <button
            key={entry.id ?? `item-${index}-${entry.label}`}
            type="button"
            role="menuitem"
            disabled={isDisabled}
            data-menu-row={rowId}
            onClick={() => {
              if (isDisabled) return;
              entry.onSelect();
              onClose();
            }}
            className={`group flex w-full items-center gap-2.5 rounded-[7px] px-2.5 py-[7px] text-left text-[13px] font-medium leading-snug outline-none transition-colors duration-100 ${
              isDisabled
                ? "cursor-not-allowed text-muted/60"
                : isDanger
                  ? "text-danger hover:bg-danger/10 focus-visible:bg-danger/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-danger active:bg-danger/15"
                  : "text-ink hover:bg-sunken focus-visible:bg-sunken focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus active:bg-sunken"
            }`}
          >
            {entry.icon && (
              <span
                aria-hidden="true"
                className={`grid h-4 w-4 shrink-0 place-items-center transition-colors duration-100 ${
                  isDisabled
                    ? "text-muted/55"
                    : isDanger
                      ? "text-danger/85 group-hover:text-danger group-focus-visible:text-danger"
                      : "text-muted group-hover:text-ink group-focus-visible:text-ink"
                }`}
              >
                {entry.icon}
              </span>
            )}
            <span className="min-w-0 flex-1 truncate">{entry.label}</span>
            {entry.shortcut && (
              <kbd
                className={`font-sans tabular ml-2 shrink-0 text-[11px] font-normal tracking-tight ${
                  isDisabled
                    ? "text-muted/55"
                    : isDanger
                      ? "text-danger/70"
                      : "text-muted/85"
                }`}
              >
                {entry.shortcut}
              </kbd>
            )}
          </button>
        );
      })}
    </div>
  );
}
