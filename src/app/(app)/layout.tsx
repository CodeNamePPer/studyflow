import { Suspense } from "react";
import { AppShell } from "@/components/shell/AppShell";

// The shell reads the current path (for nav highlighting), which isn't known while prerendering
// dynamic routes like /projects/[id] — so it streams in under Suspense.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-desk" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
