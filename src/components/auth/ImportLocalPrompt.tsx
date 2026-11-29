"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { copyIntoAccount, countLocal, describeLocal, localOnlyData } from "@/lib/data/import-local";
import type { BackupFile } from "@/lib/types";
import { useAuth } from "@/store/useAuth";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

const dismissKey = (uid: string) => `studyflow:import-dismissed:${uid}`;

/** After the first sign-in on a device, offer to bring that browser's projects into the account. */
export function ImportLocalPrompt() {
  const t = useT();
  const { status, userId } = useAuth();
  const ready = useUniverseStore((s) => s.ready);
  const universes = useUniverseStore((s) => s.universes);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status !== "signed-in" || !userId || !ready) return;
    if (sessionStorage.getItem(dismissKey(userId))) return;
    let cancelled = false;
    const { nodes } = useUniverseStore.getState();
    void localOnlyData(new Set(Object.keys(universes)), new Set(Object.keys(nodes))).then((data) => {
      const c = countLocal(data);
      if (!cancelled && (c.projects || c.inbox)) setPending(data);
    });
    return () => {
      cancelled = true;
    };
    // only check once per sign-in, not on every edit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, userId, ready]);

  if (!pending || !userId) return null;
  const close = () => {
    sessionStorage.setItem(dismissKey(userId), "1");
    setPending(null);
  };

  return (
    <Dialog
      open
      onClose={close}
      title={t("Bring your tasks into your account?")}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>
            {t("Not now")}
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await copyIntoAccount(pending);
                toast(t("Copied {items} to your account", { items: describeLocal(pending) }), "success");
                close();
              } catch (e) {
                console.error(e);
                toast(t("Couldn’t copy your projects. Nothing was lost; try again from Account."), "error");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? t("Copying…") : t("Copy to my account")}
          </Button>
        </>
      }
    >
      <p className="text-[15px] leading-relaxed">
        {t("This browser has {items} saved from before you signed in. Copy them into your account to see them on your other devices.", {
          items: describeLocal(pending),
        })}
      </p>
      <p className="mt-2 text-sm text-muted">{t("The copy in this browser stays as a backup.")}</p>
    </Dialog>
  );
}
