"use client";

import { AnimatePresence } from "motion/react";
import { useMemo, useState } from "react";
import { NodePanel } from "@/components/panel/NodePanel";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useT } from "@/lib/i18n/useT";
import { blockedSet } from "@/lib/task-logic";
import { useSettings } from "@/store/useSettings";
import { toast } from "@/store/useToast";
import { useUI } from "@/store/useUI";
import { useUniverseStore } from "@/store/useUniverseStore";

/** A task opened from search, in its usual side panel, over whatever page is open. */
export function TaskPeek() {
  const t = useT();
  const id = useUI((s) => s.peekTaskId);
  const peekTask = useUI((s) => s.peekTask);
  const node = useUniverseStore((s) => (id ? s.nodes[id] : undefined));
  const universe = useUniverseStore((s) => (node?.universeId ? s.universes[node.universeId] : undefined));
  const allNodes = useUniverseStore((s) => s.nodes);
  const allEdges = useUniverseStore((s) => s.edges);
  const createNode = useUniverseStore((s) => s.createNode);
  const deleteNodes = useUniverseStore((s) => s.deleteNodes);
  const lockFlow = useSettings((s) => s.lockFlow);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const blocked = useMemo(() => {
    if (!node?.universeId || !lockFlow) return false;
    const uid = node.universeId;
    const nodes = Object.values(allNodes).filter((n) => n.universeId === uid);
    const edges = Object.values(allEdges).filter((e) => e.universeId === uid);
    return blockedSet(nodes, edges).has(node.id);
  }, [node, allNodes, allEdges, lockFlow]);

  return (
    <>
      <div className="pointer-events-none fixed inset-y-0 right-0 z-[45] flex">
        <AnimatePresence>
          {node && (
            <NodePanel
              key="peek"
              node={node}
              universe={universe}
              blocked={blocked}
              autoFocusTitle={false}
              onClose={() => peekTask(null)}
              onOpen={peekTask}
              onDelete={() => setConfirmDelete(node.id)}
              onAddChild={node.universeId ? async () => peekTask(await createNode(node.universeId, { parentId: node.id })) : undefined}
            />
          )}
        </AnimatePresence>
      </div>
      <ConfirmDialog
        open={!!confirmDelete}
        title={t("Delete task?")}
        message={t("“{title}” and its notes will be deleted.", { title: confirmDelete ? (allNodes[confirmDelete]?.title ?? "") : "" })}
        confirmLabel={t("Delete")}
        onClose={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (!confirmDelete) return;
          peekTask(null);
          await deleteNodes([confirmDelete]);
          toast(t("Task deleted"));
        }}
      />
    </>
  );
}
