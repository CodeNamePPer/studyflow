"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

/** Google / GitHub send people back here; Clerk finishes the sign-in (or creates the account). */
export default function SSOCallbackPage() {
  const router = useRouter();
  const go = (path: string) => {
    if (path.startsWith("http")) window.location.href = path;
    else router.replace(path);
  };
  return (
    <div className="grid min-h-dvh place-items-center bg-desk text-sm text-muted">
      <p>Signing you in…</p>
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => go(decorateUrl("/"))}
        navigateToSignIn={() => go("/login?error=sso")}
        navigateToSignUp={() => go("/login?error=sso")}
      />
    </div>
  );
}
