"use client";

import { ReactFlowProvider } from "@xyflow/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { useUniverseStore } from "@/store/useUniverseStore";
import { Workspace } from "./Workspace";

export function UniverseScreen() {
  const { id } = useParams<{ id: string }>();
  const ready = useUniverseStore((s) => s.ready);
  const universe = useUniverseStore((s) => s.universes[id]);
  const init = useUniverseStore((s) => s.init);

  useEffect(() => {
    init();
  }, [init]);

  if (!ready) return <CanvasFallback />;

  if (!universe)
    return (
      <main className="canvas-bg grid min-h-dvh place-items-center p-6">
        <div className="max-w-sm rounded-xl border-[3px] border-ink bg-paper p-6 text-center shadow-ink-lg">
          <p className="font-sfx text-4xl tracking-wide">Universe not found</p>
          <p className="mt-2 text-sm leading-relaxed">It may have been deleted, or the link is wrong.</p>
          <Link
            href="/"
            className="mt-5 inline-flex h-11 items-center rounded-md border-[2.5px] border-ink bg-accent px-4 font-bold text-on-accent shadow-ink-sm"
          >
            Back to all universes
          </Link>
        </div>
      </main>
    );

  return (
    <ReactFlowProvider>
      <Workspace key={universe.id} universe={universe} />
    </ReactFlowProvider>
  );
}

export function CanvasFallback() {
  return (
    <main className="canvas-bg grid min-h-dvh place-items-center">
      <p className="sfx text-5xl text-paper">Loading…</p>
    </main>
  );
}
