import { nanoid } from "nanoid";
import type { TaskEdge, TaskNode, Universe } from "@/lib/types";
import { addDays, toDateStr } from "@/lib/time";

export const UNIVERSE_COLORS = ["#e63946", "#ffb703", "#3a86ff", "#8338ec", "#06d6a0", "#fb5607", "#ff006e", "#111111"];
export const TASK_COLORS = ["", "#ff2e4d", "#ff8a3d", "#ffd23f", "#4cd38a", "#38bdf8", "#7c6cff", "#f472b6"];
export { ICONS } from "@/lib/icons";

export const now = () => new Date().toISOString();

export function makeUniverse(input: Partial<Universe> & { name: string }): Universe {
  const t = now();
  return {
    id: nanoid(),
    type: "project",
    description: "",
    icon: "sparkles",
    color: UNIVERSE_COLORS[0],
    code: "",
    teacher: "",
    room: "",
    semesterId: null,
    createdAt: t,
    updatedAt: t,
    ...input,
  };
}

export function makeNode(input: Partial<TaskNode> & { universeId: string | null }): TaskNode {
  const t = now();
  return {
    id: nanoid(),
    kind: "task",
    taskType: "task",
    title: "New task",
    icon: "list-todo",
    color: "",
    shape: null,
    status: "todo",
    priority: 0,
    estimateMin: null,
    checklist: [],
    date: null,
    startTime: null,
    endTime: null,
    content: null,
    links: [],
    position: { x: 0, y: 0 },
    collapsed: false,
    diagram: null,
    gcalEventId: null,
    source: null,
    createdAt: t,
    updatedAt: t,
    ...input,
  };
}

export function makeEdge(
  universeId: string,
  source: string,
  target: string,
  kind: TaskEdge["kind"] = "flow",
  extra?: Partial<Omit<TaskEdge, "id" | "universeId" | "source" | "target" | "kind" | "createdAt">>,
): TaskEdge {
  return { id: nanoid(), universeId, source, target, kind, ...extra, createdAt: now() };
}

const p = (text: string) => ({ type: "paragraph", content: text });
const h = (text: string) => ({ type: "heading", props: { level: 2 }, content: text });
const check = (text: string, checked = false) => ({ type: "checkListItem", props: { checked }, content: text });

/** First-run demo universe that teaches the controls. */
export function makeSeed() {
  const today = toDateStr(new Date());
  const tomorrow = toDateStr(addDays(new Date(), 1));
  const u = makeUniverse({
    name: "Getting Started",
    description: "A quick tour. Finish a task to open up the ones after it.",
    icon: "rocket",
    color: "#e63946",
  });
  const main = makeNode({
    universeId: u.id,
    kind: "main",
    title: "Getting Started",
    icon: "rocket",
    position: { x: 0, y: 0 },
    content: [
      h("Welcome!"),
      p("This is the Main node: the topic of this universe. Tasks branch out from here."),
      check("Click a task to open its page"),
      check("Press + on a task to add the next one"),
      check("Switch to List or Calendar at the top"),
    ],
  });
  const a = makeNode({
    universeId: u.id,
    title: "Try the canvas",
    icon: "compass",
    status: "doing",
    date: today,
    startTime: "09:00",
    endTime: "09:30",
    position: { x: -260, y: 330 },
    content: [check("Drag a task to move it", true), check("Scroll or pinch to zoom"), check("Drag from a task's bottom dot to another task to link them")],
  });
  const b = makeNode({
    universeId: u.id,
    title: "Make it yours",
    icon: "palette",
    date: today,
    startTime: "14:00",
    endTime: "15:00",
    position: { x: 260, y: 330 },
    content: [p("Open Settings (gear icon) to change the theme, accent color, card shape and animations.")],
  });
  const c = makeNode({
    universeId: u.id,
    title: "Connect your calendar",
    icon: "calendar",
    date: tomorrow,
    position: { x: -260, y: 560 },
    content: [p("Settings → Connections → Google Calendar. Tasks with a date show up in your calendar.")],
  });
  const d = makeNode({
    universeId: u.id,
    title: "Start your own universe",
    icon: "flower-2",
    position: { x: 0, y: 790 },
    content: [p("Go back to all universes and create one for your own goals.")],
  });
  const nodes = [main, a, b, c, d];
  const edges = [
    makeEdge(u.id, main.id, a.id),
    makeEdge(u.id, main.id, b.id),
    makeEdge(u.id, a.id, c.id),
    makeEdge(u.id, c.id, d.id),
    makeEdge(u.id, b.id, d.id),
  ];
  return { universe: u, nodes, edges };
}
