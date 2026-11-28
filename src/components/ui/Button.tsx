import type { ButtonHTMLAttributes } from "react";

/**
 * primary: ink fill (the one main action on a screen)
 * paper:   quiet outline (secondary)
 * done:    pressed/selected toggle
 * ghost:   text-only
 * danger:  destructive
 */
type Variant = "primary" | "paper" | "done" | "ghost" | "danger";

const styles: Record<Variant, string> = {
  primary: "bg-ink text-paper border-transparent hover:bg-ink/85",
  paper: "bg-paper text-ink border-line hover:bg-sunken",
  done: "bg-sunken text-ink border-line",
  ghost: "bg-transparent text-current border-transparent hover:bg-ink/5",
  danger: "bg-danger text-white border-transparent hover:bg-danger/90",
};

export function Button({
  variant = "paper",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "icon" }) {
  const sizing =
    size === "sm" ? "h-8 px-2.5 text-[13px]" : size === "icon" ? "h-9 w-9 justify-center" : "h-9 px-3.5 text-sm";
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex shrink-0 select-none items-center gap-1.5 rounded-[6px] border font-medium transition-colors duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 ${sizing} ${styles[variant]} ${className}`}
    />
  );
}
