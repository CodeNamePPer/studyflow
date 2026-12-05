"use client";

import { useClerk, useSignIn } from "@clerk/nextjs";
import { CloudOff, CloudUpload, History, LogOut, RefreshCw, Settings2, Upload } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { copyIntoAccount, countLocal, describeLocal, localOnlyData } from "@/lib/data/import-local";
import { syncConfigured } from "@/lib/supabase/config";
import type { BackupFile } from "@/lib/types";
import { useAuth } from "@/store/useAuth";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";
import { plural, useT } from "@/lib/i18n/useT";

export function AccountView() {
  const t = useT();
  const status = useAuth((s) => s.status);
  const openHistory = useUI((s) => s.openHistory);
  const openSettings = useUI((s) => s.openSettings);
  return (
    <div className="mx-auto w-full max-w-[560px] px-5 pb-16 pt-12 sm:px-8 lg:pt-14">
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{t("Account")}</h1>
      {!syncConfigured ? (
        <p className="mt-3 text-[15px] text-muted">
          {t("Sync isn’t set up for this copy of StudyFlow. Your tasks are saved in this browser. To turn sync on, add the Clerk and Supabase settings to")}{" "}
          <code className="rounded bg-sunken px-1">.env.local</code>.
        </p>
      ) : status === "loading" ? (
        <p className="mt-3 text-sm text-muted">{t("Checking your sign-in…")}</p>
      ) : status === "signed-in" ? (
        <SignedIn />
      ) : (
        <SignIn />
      )}
      <div className="mt-6 flex flex-col items-start gap-2 lg:hidden">
        <Button variant="ghost" onClick={() => openHistory()}>
          <History size={16} strokeWidth={2} aria-hidden /> {t("History")}
        </Button>
        <Button variant="ghost" onClick={() => openSettings()}>
          <Settings2 size={16} strokeWidth={2} aria-hidden /> {t("Settings")}
        </Button>
      </div>
    </div>
  );
}

type Provider = "oauth_google" | "oauth_github";

function SignIn() {
  const t = useT();
  const params = useSearchParams();
  const { signIn, fetchStatus } = useSignIn();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState(
    params.get("error") === "sso" ? t("Sign-in didn’t finish. Try again, or pick the other account type.") : "",
  );

  const start = async (strategy: Provider) => {
    setBusy(strategy);
    setError("");
    const { error } = await signIn.sso({
      strategy,
      redirectUrl: `${window.location.origin}/`,
      redirectCallbackUrl: `${window.location.origin}/sso-callback`,
    });
    // On success the browser is already leaving for Google or GitHub.
    if (error) {
      setBusy(null);
      setError(t("Couldn’t start sign-in: {msg}", { msg: error.longMessage ?? error.message }));
    }
  };

  const disabled = busy !== null || fetchStatus === "fetching";

  return (
    <>
      <p className="mt-3 text-[15px] text-muted">
        {t("Sign in to keep your tasks in sync between your phone and computer. Right now they’re saved only in this browser.")}
      </p>
      <div className="mt-6 space-y-2.5">
        <Button className="h-11 w-full justify-center text-[15px]" disabled={disabled} onClick={() => void start("oauth_google")}>
          <GoogleMark /> {busy === "oauth_google" ? t("Opening Google…") : t("Continue with Google")}
        </Button>
        <Button className="h-11 w-full justify-center text-[15px]" disabled={disabled} onClick={() => void start("oauth_github")}>
          <GitHubMark /> {busy === "oauth_github" ? t("Opening GitHub…") : t("Continue with GitHub")}
        </Button>
        {error && <p className="pt-1 text-sm text-danger">{error}</p>}
        <p className="pt-1 text-xs text-muted">
          {t("No new password. Use your Gmail or GitHub account; a new account is created the first time you sign in.")}
        </p>
      </div>
    </>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z" />
    </svg>
  );
}

function SignedIn() {
  const t = useT();
  const { email, sync, pending } = useAuth();
  const { signOut } = useClerk();
  const universes = useUniverseStore((s) => s.universes);
  const ready = useUniverseStore((s) => s.ready);
  const [local, setLocal] = useState<BackupFile | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const { nodes } = useUniverseStore.getState();
    void localOnlyData(new Set(Object.keys(universes)), new Set(Object.keys(nodes))).then((d) => {
      const c = countLocal(d);
      if (!cancelled) setLocal(c.projects || c.inbox ? d : null);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, universes]);

  const syncLabel =
    sync === "offline"
      ? pending === 0
        ? t("You’re offline. No changes will sync when you’re back online.")
        : plural(t, pending, "You’re offline. {n} change will sync when you’re back online.", "You’re offline. {n} changes will sync when you’re back online.")
      : sync === "error"
        ? t("Some changes couldn’t sync. StudyFlow keeps retrying.")
        : pending || sync === "syncing"
          ? t("Saving your latest changes…")
          : t("Everything is saved to your account.");
  const SyncIcon = sync === "offline" || sync === "error" ? CloudOff : pending || sync === "syncing" ? RefreshCw : CloudUpload;

  return (
    <div className="mt-6 space-y-4">
      <section className="rounded-[10px] border border-line bg-paper p-5">
        <p className="text-sm text-muted">{t("Signed in as")}</p>
        <p className="mt-0.5 text-[15px] font-medium">{email}</p>
        <p className="mt-4 flex items-start gap-2 text-sm">
          <SyncIcon size={16} strokeWidth={2} className={`mt-0.5 shrink-0 ${sync === "error" ? "text-danger" : "text-muted"}`} />
          {syncLabel}
        </p>
        <div className="mt-4 border-t border-line pt-4">
          <button
            type="button"
            onClick={async () => {
              await signOut({ redirectUrl: "/login" });
              toast(t("Signed out. Tasks from this browser are shown again."));
            }}
            className="inline-flex h-9 shrink-0 select-none items-center gap-1.5 rounded-[6px] border border-danger/25 bg-danger/10 px-3.5 text-sm font-medium text-danger transition-colors duration-150 hover:bg-danger/15 active:opacity-85"
          >
            <LogOut size={16} strokeWidth={2} aria-hidden /> {t("Sign out")}
          </button>
        </div>
      </section>

      {local && (
        <section className="rounded-[10px] border border-line bg-paper p-5">
          <p className="text-[15px] font-medium">{t("Tasks saved in this browser")}</p>
          <p className="mt-1 text-sm text-muted">
            {countLocal(local).projects + countLocal(local).inbox === 1
              ? t("{items} from before you signed in isn’t in your account yet.", { items: describeLocal(local) })
              : t("{items} from before you signed in aren’t in your account yet.", { items: describeLocal(local) })}
          </p>
          <Button
            className="mt-4"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await copyIntoAccount(local);
                toast(t("Copied to your account"), "success");
              } catch (e) {
                console.error(e);
                toast(t("Couldn’t copy your projects. Nothing was lost; try again."), "error");
              } finally {
                setBusy(false);
              }
            }}
          >
            <Upload size={16} strokeWidth={2} /> {busy ? t("Copying…") : t("Copy to my account")}
          </Button>
        </section>
      )}
    </div>
  );
}
