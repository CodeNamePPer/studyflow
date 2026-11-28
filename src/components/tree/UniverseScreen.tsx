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
      <div className="grid min-h-dvh place-items-center bg-desk p-6">
        <div className="max-w-sm rounded-xl border border-line bg-paper p-6 text-center shadow-ink-lg">
          <p className="text-lg font-semibold">Project not found</p>
          <p className="mt-2 text-sm leading-relaxed">It may have been deleted, or the link is wrong.</p>
          <Link
            href="/projects"
            className="mt-5 inline-flex h-11 items-center rounded-md bg-ink px-4 font-medium text-paper"
          >
            Back to projects
          </Link>
        </div>
      </div>
    );

  return (
    <ReactFlowProvider>
      <Workspace key={universe.id} universe={universe} />
    </ReactFlowProvider>
  );
}

export function CanvasFallback() {
  return (
    <div className="grid min-h-dvh place-items-center bg-desk">
      <p className="text-sm text-muted">Loading…</p>
    </div>
  );
}
