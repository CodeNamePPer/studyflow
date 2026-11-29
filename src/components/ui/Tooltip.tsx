"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

interface ActiveTip {
  text: string;
  rect: DOMRect;
  placement: "top" | "bottom" | "left" | "right";
}

function findTooltipTarget(target: EventTarget | null): { el: HTMLElement; text: string } | null {
  if (!(target instanceof Element)) return null;

  // 1. Check any element with an explicit title or stored data-tooltip
  const titled = target.closest<HTMLElement>("[title], [data-tooltip]");
  if (titled && !(titled instanceof HTMLIFrameElement)) {
    const rawTitle = titled.getAttribute("title");
    if (rawTitle && rawTitle.trim()) {
      titled.setAttribute("data-tooltip", rawTitle.trim());
      titled.removeAttribute("title");
    }
    const tip = titled.getAttribute("data-tooltip");
    if (tip) return { el: titled, text: tip };
  }

  // 2. Check interactive elements (buttons / links / role="button") that have aria-label
  const interactive = target.closest<HTMLElement>('button, a, [role="button"], [role="tab"], [role="radio"], [role="checkbox"]');
  if (interactive) {
    const rawTitle = interactive.getAttribute("title");
    if (rawTitle && rawTitle.trim()) {
      interactive.setAttribute("data-tooltip", rawTitle.trim());
      interactive.removeAttribute("title");
    }
    const stored = interactive.getAttribute("data-tooltip");
    if (stored) return { el: interactive, text: stored };

    const ariaLabel = interactive.getAttribute("aria-label")?.trim();
    if (ariaLabel) {
      // Show tooltip for icon-only controls, or when hovering directly over an icon inside a control
      const visibleText = (interactive.textContent ?? "").trim();
      const hoveringIcon = !!target.closest("svg");
      if (!visibleText || visibleText.length <= 2 || hoveringIcon) {
        return { el: interactive, text: ariaLabel };
      }
    }
  }

  return null;
}

function choosePlacement(el: HTMLElement, rect: DOMRect): "top" | "bottom" | "left" | "right" {
  const explicit = el.getAttribute("data-tooltip-side");
  if (explicit === "top" || explicit === "bottom" || explicit === "left" || explicit === "right") {
    return explicit;
  }
  // If inside the narrow icon-rail sidebar on the left edge, show tooltip to the right
  if (rect.left < 68 && rect.width <= 44 && rect.right <= 72) {
    const inAside = el.closest("aside");
    if (inAside && inAside.getBoundingClientRect().width <= 72) {
      return "right";
    }
  }
  if (rect.top < 44) return "bottom";
  return "top";
}

/**
 * Global custom tooltip that automatically enhances every icon button, `[title]`,
 * and `[aria-label]` icon control across the app on mouse hover.
 */
export function TooltipHost() {
  const [tip, setTip] = useState<ActiveTip | null>(null);

  useEffect(() => {
    let currentEl: HTMLElement | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const clear = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      currentEl = null;
      setTip(null);
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      const found = findTooltipTarget(e.target);
      if (!found) {
        if (currentEl) clear();
        return;
      }
      if (found.el === currentEl) return;

      if (timer) clearTimeout(timer);
      currentEl = found.el;

      const show = () => {
        if (!currentEl || !currentEl.isConnected) return;
        const rect = currentEl.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        setTip({
          text: found.text,
          rect,
          placement: choosePlacement(currentEl, rect),
        });
      };

      // Instant if switching between adjacent icons, slight delay from cold hover
      timer = setTimeout(show, 140);
    };

    const onPointerOut = (e: PointerEvent) => {
      if (!currentEl) return;
      const related = e.relatedTarget;
      if (related instanceof Node && currentEl.contains(related)) return;
      const next = findTooltipTarget(related);
      if (next && next.el === currentEl) return;
      clear();
    };

    const onDismiss = () => {
      if (currentEl) clear();
    };

    window.addEventListener("pointerover", onPointerOver, true);
    window.addEventListener("pointerout", onPointerOut, true);
    window.addEventListener("pointerdown", onDismiss, true);
    window.addEventListener("scroll", onDismiss, true);
    window.addEventListener("keydown", onDismiss, true);
    window.addEventListener("blur", onDismiss);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener("pointerover", onPointerOver, true);
      window.removeEventListener("pointerout", onPointerOut, true);
      window.removeEventListener("pointerdown", onDismiss, true);
      window.removeEventListener("scroll", onDismiss, true);
      window.removeEventListener("keydown", onDismiss, true);
      window.removeEventListener("blur", onDismiss);
    };
  }, []);

  if (typeof document === "undefined") return null;

  const getPositionStyle = (active: ActiveTip): React.CSSProperties => {
    const { rect, placement } = active;
    const gap = 7;
    const pad = 8;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1200;

    if (placement === "right") {
      return {
        left: Math.min(vw - pad, rect.right + gap),
        top: rect.top + rect.height / 2,
        transform: "translate(0, -50%)",
      };
    }
    if (placement === "left") {
      return {
        left: Math.max(pad, rect.left - gap),
        top: rect.top + rect.height / 2,
        transform: "translate(-100%, -50%)",
      };
    }

    const centerX = Math.max(pad + 24, Math.min(vw - pad - 24, rect.left + rect.width / 2));
    if (placement === "bottom") {
      return {
        left: centerX,
        top: rect.bottom + gap,
        transform: "translate(-50%, 0)",
      };
    }
    return {
      left: centerX,
      top: rect.top - gap,
      transform: "translate(-50%, -100%)",
    };
  };

  return createPortal(
    <AnimatePresence>
      {tip && (
        <div
          key={`${tip.text}-${tip.placement}`}
          role="tooltip"
          style={getPositionStyle(tip)}
          className="pointer-events-none fixed z-[100] max-w-[260px]"
        >
          <motion.div
            initial={{
              opacity: 0,
              scale: 0.94,
              y: tip.placement === "top" ? 3 : tip.placement === "bottom" ? -3 : 0,
              x: tip.placement === "left" ? 3 : tip.placement === "right" ? -3 : 0,
            }}
            animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="truncate rounded-md border border-line/20 bg-ink px-2.5 py-1 text-xs font-medium leading-snug text-paper shadow-ink"
          >
            {tip.text}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
