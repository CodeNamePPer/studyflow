import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "paper" | "done" | "ghost" | "danger";

const styles: Record<Variant, string> = {
  primary: "bg-accent text-on-accent",
  paper: "bg-paper text-ink",
  done: "bg-done text-ink",
  danger: "bg-ink text-paper",
  ghost: "bg-transparent text-current border-transparent shadow-none hover:bg-ink/5",
};

export function MangaButton({
  variant = "paper",
  size = "md",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "icon" }) {
  const sizing =
    size === "sm" ? "h-9 px-3 text-sm" : size === "icon" ? "h-10 w-10 justify-center" : "h-11 px-4 text-[15px]";
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex shrink-0 select-none items-center gap-2 rounded-md border-[2.5px] border-ink font-bold shadow-ink-sm transition-[transform,box-shadow] duration-100 hover:-translate-x-px hover:-translate-y-px hover:shadow-ink active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:pointer-events-none disabled:opacity-40 ${sizing} ${styles[variant]} ${className}`}
    />
  );
}
