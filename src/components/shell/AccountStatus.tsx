"use client";

import Link from "next/link";
import { CloudOff, CloudUpload, LogIn, RefreshCw } from "lucide-react";
import { useAuth } from "@/store/useAuth";
import { useT } from "@/lib/i18n/useT";

/** Who you are and whether your changes have reached the server. */
export function AccountStatus({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const { status, email, sync, pending } = useAuth();

  if (status === "loading") return null;

  if (status === "local")
    return (
      <Link
        href="/login"
        className="flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm text-muted hover:bg-paper/60 hover:text-ink"
        title={t("Your tasks are saved only in this browser")}
      >
        <LogIn size={16} strokeWidth={2} />
        {compact ? t("Sign in") : t("Sign in to sync devices")}
      </Link>
    );

  const label =
    sync === "offline"
      ? pending
        ? t("Offline, {n} waiting", { n: pending })
        : t("Offline")
      : sync === "error"
        ? t("Sync problem, retrying")
        : sync === "syncing" || pending
          ? t("Saving…")
          : t("Synced");
  const Icon = sync === "offline" || sync === "error" ? CloudOff : sync === "syncing" || pending ? RefreshCw : CloudUpload;

  return (
    <Link
      href="/login"
      className="flex min-h-8 items-center gap-2.5 rounded-md px-2.5 py-1 text-sm hover:bg-paper/60"
      title={email ?? undefined}
    >
      <Icon size={16} strokeWidth={2} className={sync === "error" ? "text-danger" : "text-muted"} />
      <span className="min-w-0">
        <span className="block truncate text-ink/80">{email}</span>
        <span className="block text-xs text-muted">{label}</span>
      </span>
    </Link>
  );
}
