"use client";

import { BaseEdge, getBezierPath, type Edge, type EdgeProps } from "@xyflow/react";
import { memo } from "react";

export type EdgeState = "blocked" | "open" | "doing" | "done" | "group";
export type InkFlowEdge = Edge<{ state: EdgeState; dimmed: boolean }, "ink">;

const stroke: Record<EdgeState, string> = {
  blocked: "var(--muted)",
  open: "var(--muted)",
  doing: "var(--ink)",
  done: "var(--success)",
  group: "var(--line)",
};

/** A single hairline. Dashed means "waiting on the task before". */
export const InkEdge = memo(function InkEdge(props: EdgeProps<InkFlowEdge>) {
  const [path] = getBezierPath(props);
  const state = props.data?.state ?? "open";
  return (
    <g style={{ opacity: props.data?.dimmed ? 0.25 : 1, transition: "opacity 0.2s" }}>
      <BaseEdge
        id={props.id}
        path={path}
        className="ink-edge-path"
        interactionWidth={20}
        style={{
          stroke: stroke[state],
          strokeWidth: state === "group" ? 1.25 : 1.5,
          strokeDasharray: state === "blocked" ? "5 5" : state === "group" ? "2 4" : undefined,
          strokeLinecap: "round",
          transition: "stroke 0.2s",
        }}
      />
    </g>
  );
});

export const edgeTypes = { ink: InkEdge };
