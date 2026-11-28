"use client";

import { CloudOff, CloudUpload, LogOut, Mail, RefreshCw, Settings2, Upload } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Pickers";
import { copyIntoAccount, countLocal, describeLocal, localOnlyData } from "@/lib/data/import-local";
import { getSupabase } from "@/lib/supabase/client";
import { supabaseConfigured } from "@/lib/supabase/config";
import type { BackupFile } from "@/lib/types";
import { useAuth } from "@/store/useAuth";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";

export function AccountView() {
  const status = useAuth((s) => s.status);
  const openSettings = useUI((s) => s.openSettings);
  return (
    <div className="mx-auto w-full max-w-[560px] px-5 pb-16 pt-10 sm:px-8 lg:pt-14">
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">Account</h1>
      {!supabaseConfigured ? (
        <p className="mt-3 text-[15px] text-muted">
          Sync isn’t set up for this copy of StudyFlow. Your tasks are saved in this browser. To turn sync on, add the
          Supabase settings to <code className="rounded bg-sunken px-1">.env.local</code>.
        </p>
      ) : status === "loading" ? (
        <p className="mt-3 text-sm text-muted">Checking your sign-in…</p>
      ) : status === "signed-in" ? (
        <SignedIn />
      ) : (
        <SignIn />
      )}
      <Button variant="ghost" className="mt-8 lg:hidden" onClick={() => openSettings()}>
        <Settings2 size={16} strokeWidth={2} /> Settings
      </Button>
    </div>
  );
}

function SignIn() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState(params.get("error") === "link" ? "That sign-in link expired or was already used. Send a new one." : "");

  const send = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setState("sending");
    setError("");
    const { error } = await sb.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setState("idle");
      setError(
        /rate|limit|seconds/i.test(error.message)
          ? "Too many emails sent. Wait a minute, then try again."
          : `Couldn’t send the email: ${error.message}`,
      );
      return;
    }
    setState("sent");
  };

  if (state === "sent")
    return (
      <div className="mt-6 rounded-[10px] border border-line bg-paper p-5">
        <Mail size={20} strokeWidth={2} className="text-muted" />
        <p className="mt-3 text-[15px] font-medium">Check your inbox</p>
        <p className="mt-1 text-sm text-muted">
          We sent a sign-in link to <span className="text-ink">{email.trim()}</span>. Open it on this device to finish
          signing in.
        </p>
        <button type="button" onClick={() => setState("idle")} className="mt-4 text-sm underline underline-offset-2">
          Use a different email
        </button>
      </div>
    );

  return (
    <>
      <p className="mt-3 text-[15px] text-muted">
        Sign in to keep your tasks in sync between your phone and computer. Right now they’re saved only in this browser.
      </p>
      <form
        className="mt-6 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@university.ac.th"
            className={inputClass}
          />
        </label>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" variant="primary" disabled={state === "sending" || !email.trim()}>
          {state === "sending" ? "Sending…" : "Email me a sign-in link"}
        </Button>
        <p className="text-xs text-muted">No password needed. The link signs you in on the device where you open it.</p>
      </form>
    </>
  );
}

function SignedIn() {
  const { email, sync, pending } = useAuth();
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
      ? `You’re offline. ${pending || "No"} change${pending === 1 ? "" : "s"} will sync when you’re back online.`
      : sync === "error"
        ? "Some changes couldn’t sync. StudyFlow keeps retrying."
        : pending || sync === "syncing"
          ? "Saving your latest changes…"
          : "Everything is saved to your account.";
  const SyncIcon = sync === "offline" || sync === "error" ? CloudOff : pending || sync === "syncing" ? RefreshCw : CloudUpload;

  return (
    <div className="mt-6 space-y-4">
      <section className="rounded-[10px] border border-line bg-paper p-5">
        <p className="text-sm text-muted">Signed in as</p>
        <p className="mt-0.5 text-[15px] font-medium">{email}</p>
        <p className="mt-4 flex items-start gap-2 text-sm">
          <SyncIcon size={16} strokeWidth={2} className={`mt-0.5 shrink-0 ${sync === "error" ? "text-danger" : "text-muted"}`} />
          {syncLabel}
        </p>
      </section>

      {local && (
        <section className="rounded-[10px] border border-line bg-paper p-5">
          <p className="text-[15px] font-medium">Tasks saved in this browser</p>
          <p className="mt-1 text-sm text-muted">
            {describeLocal(local)} from before you signed in {countLocal(local).projects + countLocal(local).inbox === 1 ? "isn’t" : "aren’t"} in
            your account yet.
          </p>
          <Button
            className="mt-4"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await copyIntoAccount(local);
                toast("Copied to your account", "success");
              } catch (e) {
                console.error(e);
                toast("Couldn’t copy your projects. Nothing was lost; try again.", "error");
              } finally {
                setBusy(false);
              }
            }}
          >
            <Upload size={16} strokeWidth={2} /> {busy ? "Copying…" : "Copy to my account"}
          </Button>
        </section>
      )}

      <Button
        variant="ghost"
        onClick={async () => {
          await getSupabase()?.auth.signOut();
          toast("Signed out. Tasks from this browser are shown again.");
        }}
      >
        <LogOut size={16} strokeWidth={2} /> Sign out
      </Button>
    </div>
  );
}
