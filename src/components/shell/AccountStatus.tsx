"use client";

import Link from "next/link";
import { LogIn, RefreshCw } from "lucide-react";
import { useAuth } from "@/store/useAuth";
import { useT } from "@/lib/i18n/useT";

function initialsFromEmail(email: string | null | undefined) {
  if (!email) return "U";
  const local = email.split("@")[0]?.trim() || email;
  const parts = local.split(/[._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return local.slice(0, 2).toUpperCase();
}

/** Who you are and whether your changes have reached the server. */
export function AccountStatus({ compact = false, onNavigate }: { compact?: boolean; onNavigate?: () => void }) {
  const t = useT();
  const { status, email, sync, pending } = useAuth();

  if (status === "loading") {
    return (
      <div aria-hidden="true" className="flex h-10 items-center gap-2.5 rounded-[9px] px-2">
        <span className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-ink/[0.07]" />
        <span className="h-3 w-24 animate-pulse rounded bg-ink/[0.07]" />
      </div>
    );
  }

  if (status === "local") {
    return (
      <Link
        href="/login"
        onClick={onNavigate}
        className="group flex h-10 items-center gap-2.5 rounded-[9px] px-2 text-[13px] font-medium text-ink/75 transition-colors duration-150 hover:bg-ink/[0.045] hover:text-ink"
        title={t("Your tasks are saved only in this browser")}
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-paper text-muted ring-1 ring-inset ring-ink/[0.08] transition-colors group-hover:text-ink">
          <LogIn size={13.5} strokeWidth={2} />
        </span>
        <span className="truncate">{compact ? t("Sign in") : t("Sign in to sync devices")}</span>
      </Link>
    );
  }

  const isError = sync === "error";
  const isOffline = sync === "offline";
  const isSyncing = sync === "syncing" || pending > 0;

  const label = isOffline
    ? pending
      ? t("Offline, {n} waiting", { n: pending })
      : t("Offline")
    : isError
      ? t("Sync problem, retrying")
      : isSyncing
        ? t("Saving…")
        : t("Synced");

  const dotTone = isError ? "bg-danger" : isOffline || isSyncing ? "bg-warning" : "bg-success";

  return (
    <Link
      href="/login"
      onClick={onNavigate}
      className="group flex min-h-10 items-center gap-2.5 rounded-[9px] px-2 py-1.5 transition-colors duration-150 hover:bg-ink/[0.045]"
      title={email ?? undefined}
    >
      <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full bg-paper text-[11px] font-semibold tracking-tight text-ink ring-1 ring-inset ring-ink/[0.08]">
        {initialsFromEmail(email)}
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-sunken ${dotTone}`}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium leading-tight text-ink/90">{email}</span>
        <span className={`mt-0.5 flex items-center gap-1 text-[11px] leading-tight ${isError ? "text-danger" : "text-muted"}`}>
          {isSyncing && !isOffline && !isError && <RefreshCw size={10} strokeWidth={2.2} className="shrink-0 animate-spin" />}
          <span className="truncate">{label}</span>
        </span>
      </span>
    </Link>
  );
}
