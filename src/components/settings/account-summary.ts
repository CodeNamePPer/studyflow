import type { AuthStatus, SyncState } from "@/store/useAuth";

export type AccountTone = "success" | "danger" | "muted";

export interface AccountSummary {
  /** Direct non-localized title (e.g. user email), or null when `titleKey` should be translated. */
  titleText: string | null;
  titleKey: string;
  hintKey: string;
  pendingCount: number;
  actionKey: "Account" | "Sign in" | null;
  tone: AccountTone;
}

export function describeAccountSummary({
  syncConfigured,
  status,
  email,
  sync,
  pending,
}: {
  syncConfigured: boolean;
  status: AuthStatus;
  email: string | null;
  sync: SyncState;
  pending: number;
}): AccountSummary {
  if (!syncConfigured) {
    return {
      titleText: null,
      titleKey: "Saved on this device",
      hintKey: "Sync isn’t set up for this copy of StudyFlow.",
      pendingCount: 0,
      actionKey: null,
      tone: "muted",
    };
  }

  if (status === "loading") {
    return {
      titleText: null,
      titleKey: "Account",
      hintKey: "Checking your sign-in…",
      pendingCount: 0,
      actionKey: null,
      tone: "muted",
    };
  }

  if (status !== "signed-in") {
    return {
      titleText: null,
      titleKey: "Not signed in",
      hintKey: "Sign in to sync your tasks and notes across devices.",
      pendingCount: 0,
      actionKey: "Sign in",
      tone: "muted",
    };
  }

  const base = {
    titleText: email?.trim() ? email.trim() : null,
    titleKey: "Account",
    actionKey: "Account" as const,
  };

  if (sync === "error") {
    return {
      ...base,
      hintKey: "Some changes couldn’t sync. StudyFlow keeps retrying.",
      pendingCount: pending,
      tone: "danger",
    };
  }

  if (sync === "offline") {
    return {
      ...base,
      hintKey: pending > 0 ? "offline-pending" : "You’re offline.",
      pendingCount: pending,
      tone: "muted",
    };
  }

  if (sync === "syncing" || pending > 0) {
    return {
      ...base,
      hintKey: "Saving your latest changes…",
      pendingCount: pending,
      tone: "muted",
    };
  }

  return {
    ...base,
    hintKey: "Everything is saved to your account.",
    pendingCount: 0,
    tone: "success",
  };
}
