"use client";

import { BaseEdge, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import { memo } from "react";

export type EdgeState = "blocked" | "open" | "doing" | "done" | "group";
export type InkFlowEdge = Edge<{ state: EdgeState; dimmed: boolean }, "ink">;

const stroke: Record<EdgeState, string> = {
  blocked: "var(--tone-dark)",
  open: "var(--paper)",
  doing: "var(--accent)",
  done: "var(--done)",
  group: "var(--tone-dark)",
};

/** Inked line: an outline under a colored core, like a manga panel border. */
export const InkEdge = memo(function InkEdge(props: EdgeProps<InkFlowEdge>) {
  const [path] = getBezierPath(props);
  const state = props.data?.state ?? "open";
  const thin = state === "group";
  return (
    <g style={{ opacity: props.data?.dimmed ? 0.2 : thin ? 0.6 : 1, transition: "opacity 0.3s" }}>
      <path d={path} fill="none" stroke="var(--ink)" strokeWidth={thin ? 5 : 8} strokeLinecap="round" />
      <BaseEdge
        id={props.id}
        path={path}
        className={`ink-edge-path ${state === "doing" ? "edge-flow" : ""}`}
        interactionWidth={24}
        style={{
          stroke: stroke[state],
          strokeWidth: thin ? 2 : 3.5,
          strokeDasharray: state === "blocked" ? "8 7" : state === "group" ? "2 6" : undefined,
          strokeLinecap: "round",
          transition: "stroke 0.3s",
        }}
      />
    </g>
  );
});

export const edgeTypes = { ink: InkEdge };
