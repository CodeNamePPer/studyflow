"use client";

import { useEffect, useRef, type ReactNode } from "react";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  onSelect: () => void;
}

export function ContextMenu({
  x,
  y,
  items,
  onClose,
}: {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    ref.current?.querySelector("button")?.focus();
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  // keep the menu on screen
  const left = typeof window !== "undefined" ? Math.min(x, window.innerWidth - 200) : x;
  const top = typeof window !== "undefined" ? Math.min(y, window.innerHeight - items.length * 44 - 16) : y;

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left, top }}
      className="fixed z-50 w-48 overflow-hidden rounded-md border-[2.5px] border-ink bg-paper shadow-ink"
    >
      {items.map((item, i) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          onClick={() => {
            item.onSelect();
            onClose();
          }}
          className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-bold outline-none ${
            i ? "border-t-2 border-ink/15" : ""
          } ${item.danger ? "text-accent hover:bg-accent hover:text-on-accent focus:bg-accent focus:text-on-accent" : "hover:bg-done focus:bg-done"}`}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  );
}
