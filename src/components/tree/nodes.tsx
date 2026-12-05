"use client";

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { CalendarClock, Lock, Paperclip, Plus } from "lucide-react";
import { memo } from "react";
import { describeWhen } from "@/lib/time";
import type { CardShape, NodeKind, TaskNode } from "@/lib/types";
import { useSettings } from "@/store/useSettings";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useCanvasActions } from "./canvas-context";
import { GroupNode } from "./diagram/GroupNode";
import { ShapeNode } from "./diagram/ShapeNode";
import { TextNode } from "./diagram/TextNode";
import { Icon } from "@/lib/icons";
import { useT } from "@/lib/i18n/useT";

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

export type CanvasFlowNode = Node<TaskNodeData, NodeKind>;
export type TaskFlowNode = CanvasFlowNode;
export const TASK_W = 224;
export const MAIN_W = 256;

function AddChildButton({ id, className = "" }: { id: string; className?: string }) {
  const t = useT();
  const { addChild } = useCanvasActions();
  return (
    <button
      type="button"
      aria-label={t("Add the next task after this one")}
      title={t("Add next task")}
      onClick={(e) => {
        e.stopPropagation();
        addChild(id);
      }}
      className={`nodrag grid h-7 w-7 place-items-center rounded-full border border-line bg-paper text-ink shadow-ink-sm transition-colors hover:bg-ink hover:text-paper ${className}`}
    >
      <Plus size={16} strokeWidth={2} />
    </button>
  );
}

function HiddenBadge({ count }: { count: number }) {
  const t = useT();
  if (!count) return null;
  return (
    <span className="absolute -bottom-3 left-3 translate-y-full whitespace-nowrap rounded-full border border-line bg-ink px-2 py-0.5 text-[11px] font-semibold text-paper shadow-ink-sm">
      {t("+{count} hidden", { count })}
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
  const t = useT();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? t("Mark as not done") : t("Mark as done")}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      style={{ width: size, height: size }}
      className={`nodrag grid shrink-0 place-items-center rounded-full border-[1.5px] transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        done ? "border-success bg-success text-white" : "border-muted/60 bg-paper text-muted hover:border-ink"
      }`}
    >
      {disabled ? (
        <Lock size={size * 0.48} strokeWidth={2} />
      ) : done ? (
        <svg viewBox="0 0 24 24" width={size * 0.6} height={size * 0.6} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path className="check-draw" d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      ) : null}
    </button>
  );
}

export const TaskCard = memo(function TaskCard({ id, data, selected }: NodeProps<TaskFlowNode>) {
  const t = useT();
  const { node, hiddenCount, dimmed, blocked, shape, fresh } = data;
  const use24h = useSettings((s) => s.use24h);
  const isReady = useUniverseStore((s) => s.burst?.kind === "ready" && s.burst.nodeIds.includes(id));
  const updateNode = useUniverseStore((s) => s.updateNode);
  const s = node.status;
  const when = describeWhen(node, use24h);

  const surface = blocked ? "bg-sunken tone-hatch text-muted" : s === "done" ? "bg-paper text-muted" : "bg-paper";

  return (
    <div className={`group relative w-56 text-ink transition-opacity duration-300 ${dimmed ? "opacity-25" : ""} ${fresh ? "anim-pop" : ""}`}>
      <Handle type="target" position={Position.Top} id="top" />
      <div
        className={`relative overflow-hidden border border-line shadow-ink transition-colors duration-300 shape-${shape} ${surface} ${
          isReady ? "anim-ready" : ""
        } ${selected ? "outline-2 outline-offset-2 outline-focus" : ""}`}
      >
        {node.color && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: node.color }} />}
        {s === "doing" && !blocked && <div className="marching h-1" />}
        <div className={`flex items-start gap-2.5 p-3 ${shape === "pill" ? "px-5" : ""}`}>
          <CheckButton
            done={s === "done"}
            disabled={blocked}
            onToggle={() => updateNode(id, { status: s === "done" ? "todo" : "done" })}
          />
          <h3
            className={`line-clamp-3 flex-1 pt-0.5 text-[15px] font-semibold leading-snug ${
              s === "done" ? "line-through decoration-1" : ""
            }`}
          >
            <Icon name={node.icon} size={15} className="mr-1 inline -translate-y-px" />
            {node.title || t("Untitled")}
          </h3>
        </div>
        {(when || node.links.length > 0 || s === "doing") && (
          <div
            className={`flex items-center gap-2 border-t border-line px-3 py-1.5 text-xs font-medium ${
              when?.overdue ? "text-danger" : "text-muted"
            } ${shape === "pill" ? "px-5" : ""}`}
          >
            {when ? (
              <span className="flex min-w-0 items-center gap-1">
                <CalendarClock size={13} strokeWidth={2} className="shrink-0" />
                <span className="truncate">{when.overdue ? t("Overdue: {when}", { when: when.label }) : when.label}</span>
              </span>
            ) : (
              <span>{t("Doing")}</span>
            )}
            {node.links.length > 0 && (
              <span className="ml-auto flex items-center gap-0.5" title={t("{n} attachment(s)", { n: node.links.length })}>
                <Paperclip size={12} strokeWidth={2} />
                {node.links.length}
              </span>
            )}
          </div>
        )}
      </div>
      {shape === "bubble" && (
        <span
          aria-hidden
          className={`absolute -bottom-[9px] left-5 h-4 w-4 rotate-45 border-b border-r border-line ${
            blocked ? "bg-sunken" : "bg-paper"
          }`}
        />
      )}
      <Handle type="source" position={Position.Bottom} id="bottom" />
      <Handle type="source" position={Position.Left} id="left" className="diagram-handle" />
      <Handle type="source" position={Position.Right} id="right" className="diagram-handle" />
      <AddChildButton id={id} className="absolute -bottom-3 -right-3 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100" />
      <HiddenBadge count={hiddenCount} />
    </div>
  );
});

export const MainNodeCard = memo(function MainNodeCard({ id, data, selected }: NodeProps<TaskFlowNode>) {
  const t = useT();
  const { node, hiddenCount, progress } = data;
  const ratio = progress && progress.total ? progress.done / progress.total : 0;
  return (
    <div className="group relative w-64 text-ink">
      <Handle type="target" position={Position.Top} id="top" isConnectable={false} className="!opacity-0" />
      <div
        className={`rounded-[10px] border bg-paper px-4 pb-4 pt-3.5 shadow-ink transition-shadow ${
          selected ? "border-ink" : "border-line"
        }`}
      >
        <div className="flex items-center gap-2 text-muted">
          <Icon name={node.icon} size={16} />
          <span className="text-xs">{t("Project")}</span>
        </div>
        <h3 className="mt-1 line-clamp-2 text-lg font-semibold leading-snug">{node.title}</h3>
        {progress && progress.total > 0 ? (
          <div className="mt-3">
            <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
              <div className="h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${ratio * 100}%` }} />
            </div>
            <p className="tabular mt-1.5 text-xs text-muted">
              {t("{done} of {total} tasks done", { done: progress.done, total: progress.total })}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-xs text-muted">{t("No tasks yet")}</p>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} id="bottom" />
      <Handle type="source" position={Position.Left} id="left" className="diagram-handle" />
      <Handle type="source" position={Position.Right} id="right" className="diagram-handle" />
      <AddChildButton id={id} className="absolute -bottom-3 -right-3" />
      <HiddenBadge count={hiddenCount} />
    </div>
  );
});

export const nodeTypes = {
  task: TaskCard,
  main: MainNodeCard,
  shape: ShapeNode,
  group: GroupNode,
  text: TextNode,
};
