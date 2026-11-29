"use client";

import { ExternalLink, Link2, Palette, Paperclip, X } from "lucide-react";
import { useState } from "react";
import { inputClass } from "@/components/ui/Pickers";
import { canvaEmbedUrl, parseLink } from "@/lib/links";
import type { TaskNode } from "@/lib/types";
import { toast } from "@/store/useToast";
import { useUniverseStore } from "@/store/useUniverseStore";
import { useT } from "@/lib/i18n/useT";

/** Canva designs show as a live preview; any other link is a simple chip. */
export function Attachments({ node }: { node: TaskNode }) {
  const t = useT();
  const updateNode = useUniverseStore((s) => s.updateNode);
  const [draft, setDraft] = useState("");

  const add = () => {
    const link = parseLink(draft);
    if (!link) return toast(t("That doesn’t look like a link. Paste the full address, e.g. a Canva share link."));
    if (node.links.some((l) => l.url === link.url)) return toast(t("That link is already attached."));
    updateNode(node.id, { links: [...node.links, link] });
    setDraft("");
  };
  const remove = (id: string) => updateNode(node.id, { links: node.links.filter((l) => l.id !== id) });

  return (
    <section className="mb-5">
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold">
        <Paperclip size={14} /> {t("Attachments")}
      </p>

      <div className="space-y-2">
        {node.links.map((l) => {
          const embed = l.kind === "canva" ? canvaEmbedUrl(l.url) : null;
          return embed ? (
            <figure key={l.id} className="overflow-hidden rounded-lg border border-line shadow-ink-sm">
              <div className="relative aspect-video bg-tone">
                <iframe
                  src={embed}
                  title={l.title}
                  loading="lazy"
                  allow="fullscreen"
                  className="absolute inset-0 h-full w-full"
                />
              </div>
              <figcaption className="flex items-center gap-2 border-t border-line bg-paper px-2.5 py-1.5 text-xs font-medium">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-[#7d2ae8] text-white">
                  <Palette size={11} strokeWidth={2} />
                </span>
                <span className="truncate">{l.title}</span>
                <a href={l.url} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 underline underline-offset-2">
                  {t("Open")} <ExternalLink size={12} />
                </a>
                <button type="button" aria-label={t("Remove attachment")} onClick={() => remove(l.id)} className="grid h-6 w-6 place-items-center rounded hover:bg-ink/10">
                  <X size={14} strokeWidth={2} />
                </button>
              </figcaption>
            </figure>
          ) : (
            <div key={l.id} className="flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-xs font-medium">
              <Link2 size={14} className="shrink-0" />
              <a href={l.url} target="_blank" rel="noreferrer" className="truncate underline underline-offset-2">
                {l.title}
              </a>
              <button type="button" aria-label={t("Remove attachment")} onClick={() => remove(l.id)} className="ml-auto grid h-6 w-6 shrink-0 place-items-center rounded hover:bg-ink/10">
                <X size={14} strokeWidth={2} />
              </button>
            </div>
          );
        })}
      </div>

      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("Paste a Canva or web link")}
          aria-label={t("Link to attach")}
          className={`${inputClass} py-1.5 text-sm`}
        />
        <button type="submit" disabled={!draft.trim()} className="shrink-0 rounded-md border border-line px-3 text-sm font-medium disabled:opacity-40 hover:bg-ink/5">
          {t("Attach")}
        </button>
      </form>
      {node.links.some((l) => l.kind === "canva") && (
        <p className="mt-1.5 text-[11px] leading-snug text-ink/55">
          {t("Preview blank? In Canva, set Share → Access to “Anyone with the link”.")}
        </p>
      )}
    </section>
  );
}
