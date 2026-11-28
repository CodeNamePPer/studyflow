"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { CalendarClock, Lock, Paperclip, Plus } from "lucide-react";
import { memo, useState } from "react";
import { describeWhen } from "@/lib/time";
import type { CardShape, TaskNode } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useCanvasActions } from "./canvas-context";
import { Icon } from "@/lib/icons";

export interface TaskNodeData extends Record<string, unknown> {
  node: TaskNode;
  hiddenCount: number;
  dimmed: boolean;
  blocked: boolean;
  shape: CardShape;
  /** added while the canvas was open: plays the pop-in once */
  fresh?: boolean;
  progress?: { done: number; total: number };
}

export type TaskFlowNode = Node<TaskNodeData, "task" | "main">;
export const TASK_W = 224;
export const MAIN_W = 256;

function AddChildButton({ id, className = "" }: { id: string; className?: string }) {
  const { addChild } = useCanvasActions();
  return (
    <button
      type="button"
      aria-label="Add the next task after this one"
      title="Add next task"
      onClick={(e) => {
        e.stopPropagation();
        addChild(id);
      }}
      className={`nodrag grid h-8 w-8 place-items-center rounded-full border-[2.5px] border-ink bg-paper text-ink shadow-ink-sm transition hover:scale-110 hover:bg-accent hover:text-on-accent ${className}`}
    >
      <Plus size={16} strokeWidth={3.5} />
    </button>
  );
}

function HiddenBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="absolute -bottom-4 left-1/2 -translate-x-1/2 translate-y-full whitespace-nowrap rounded-full border-2 border-ink bg-ink px-2.5 py-0.5 text-xs font-extrabold text-paper">
      +{count} hidden
    </span>
  );
}

/** Round check button: the quickest way to finish a task. */
export function CheckButton({
  done,
  disabled,
  onToggle,
  size = 26,
}: {
  done: boolean;
  disabled?: boolean;
  onToggle: () => void;
  size?: number;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? "Mark as not done" : "Mark as done"}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      style={{ width: size, height: size }}
      className={`nodrag grid shrink-0 place-items-center rounded-full border-[2.5px] border-ink transition hover:scale-110 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100 ${
        done ? "bg-accent text-on-accent" : "bg-paper text-ink"
      }`}
    >
      {disabled ? (
        <Lock size={size * 0.48} strokeWidth={3} />
      ) : done ? (
        <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
          <path className="check-draw" d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      ) : null}
    </button>
  );
}

export const TaskCard = memo(function TaskCard({ id, data, selected }: NodeProps<TaskFlowNode>) {
  const { node, hiddenCount, dimmed, blocked, shape, fresh } = data;
  const use24h = useSettings((s) => s.use24h);
  const isReady = useUniverseStore((s) => s.burst?.kind === "ready" && s.burst.nodeIds.includes(id));
  const updateNode = useUniverseStore((s) => s.updateNode);
  // only animate the stamp when the task gets done while on screen, not on page load
  const [wasDoneAtMount] = useState(node.status === "done");
  const s = node.status;
  const when = describeWhen(node, use24h);

  const surface = blocked ? "bg-tone tone-hatch text-ink/60" : s === "done" ? "bg-done" : "bg-paper";

  return (
    <div className={`group relative w-56 text-ink transition-opacity duration-300 ${dimmed ? "opacity-25" : ""} ${fresh ? "anim-pop" : ""}`}>
      <Handle type="target" position={Position.Top} />
      <div
        className={`relative overflow-hidden border-[3px] border-ink shadow-ink transition-colors duration-300 shape-${shape} ${surface} ${
          isReady ? "anim-ready" : ""
        } ${selected ? "outline-[3px] outline-offset-4 outline-accent outline-dashed" : ""}`}
      >
        {node.color && <div className="h-2.5 border-b-2 border-ink" style={{ background: node.color }} />}
        {s === "doing" && !blocked && <div className="marching h-2 border-b-2 border-ink" />}
        <div className={`flex items-start gap-2.5 p-3 ${shape === "pill" ? "px-5" : ""}`}>
          <CheckButton
            done={s === "done"}
            disabled={blocked}
            onToggle={() => updateNode(id, { status: s === "done" ? "todo" : "done" })}
          />
          <h3
            className={`line-clamp-3 flex-1 pt-0.5 text-[15px] font-extrabold leading-snug ${
              s === "done" ? "line-through decoration-[2.5px]" : ""
            }`}
          >
            <Icon name={node.icon} size={15} className="mr-1 inline -translate-y-px" />
            {node.title || "Untitled"}
          </h3>
        </div>
        {(when || node.links.length > 0 || s === "doing") && (
          <div
            className={`flex items-center gap-2 border-t-2 border-ink/80 px-3 py-1.5 text-xs font-bold ${
              when?.overdue ? "bg-accent text-on-accent" : ""
            } ${shape === "pill" ? "px-5" : ""}`}
          >
            {when ? (
              <span className="flex min-w-0 items-center gap-1">
                <CalendarClock size={13} strokeWidth={2.5} className="shrink-0" />
                <span className="truncate">{when.overdue ? `Overdue: ${when.label}` : when.label}</span>
              </span>
            ) : (
              <span>Doing</span>
            )}
            {node.links.length > 0 && (
              <span className="ml-auto flex items-center gap-0.5" title={`${node.links.length} attachment(s)`}>
                <Paperclip size={12} strokeWidth={2.5} />
                {node.links.length}
              </span>
            )}
          </div>
        )}
      </div>
      {shape === "bubble" && (
        <span
          aria-hidden
          className={`absolute -bottom-[9px] left-5 h-4 w-4 rotate-45 border-b-[3px] border-r-[3px] border-ink ${
            blocked ? "bg-tone" : s === "done" ? "bg-done" : "bg-paper"
          }`}
        />
      )}
      {s === "done" && (
        <span
          aria-hidden
          className={`pointer-events-none absolute -right-3 -top-3 rotate-[-12deg] rounded-md border-[2.5px] border-accent bg-paper px-1.5 font-sfx text-lg leading-tight tracking-wider text-accent ${
            wasDoneAtMount ? "" : "anim-stamp"
          }`}
        >
          Done
        </span>
      )}
      <Handle type="source" position={Position.Bottom} />
      <AddChildButton id={id} className="absolute -bottom-3 -right-3 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100" />
      <HiddenBadge count={hiddenCount} />
    </div>
  );
});

export const MainNodeCard = memo(function MainNodeCard({ id, data, selected }: NodeProps<TaskFlowNode>) {
  const { node, hiddenCount, progress } = data;
  const ratio = progress && progress.total ? progress.done / progress.total : 0;
  const R = 15;
  const C = 2 * Math.PI * R;
  return (
    <div className="group relative h-64 w-64 text-ink">
      <Handle type="target" position={Position.Top} isConnectable={false} className="!opacity-0" />
      <div className={`burst-shape absolute inset-0 bg-ink transition-transform duration-300 ${selected ? "scale-105" : ""}`} />
      <div className="burst-shape absolute inset-[7px] bg-accent transition-colors duration-300" />
      <div className="tone-dots burst-shape absolute inset-[7px] opacity-40" />
      <div className="absolute inset-[52px] flex flex-col items-center justify-center rounded-full border-[3px] border-ink bg-paper px-3 text-center shadow-ink">
        <Icon name={node.icon} size={30} />
        <h3 className="mt-1 line-clamp-2 font-sfx text-2xl leading-[0.95] tracking-wide">{node.title}</h3>
        {progress && progress.total > 0 && (
          <span className="mt-1 flex items-center gap-1.5 text-[11px] font-extrabold">
            <svg width="18" height="18" viewBox="0 0 36 36" className="-rotate-90">
              <circle cx="18" cy="18" r={R} fill="none" stroke="currentColor" strokeOpacity={0.2} strokeWidth={6} />
              <circle
                cx="18"
                cy="18"
                r={R}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={6}
                strokeDasharray={C}
                strokeDashoffset={C * (1 - ratio)}
                style={{ transition: "stroke-dashoffset 0.6s ease" }}
              />
            </svg>
            {progress.done} of {progress.total} done
          </span>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} style={{ bottom: 18 }} />
      <AddChildButton id={id} className="absolute bottom-6 right-6 h-10 w-10" />
      <HiddenBadge count={hiddenCount} />
    </div>
  );
});

export const nodeTypes = { task: TaskCard, main: MainNodeCard };
