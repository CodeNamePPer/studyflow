interface BoneProps {
  className: string;
}

function Bone({ className }: BoneProps) {
  return <span aria-hidden="true" className={`skeleton-shimmer block ${className}`} />;
}

const LIST_ROWS = [
  { title: "w-3/5", sub: "w-24", pill: "w-14" },
  { title: "w-1/2", sub: "w-28", pill: "w-12" },
  { title: "w-2/3", sub: "w-20", pill: "w-16" },
  { title: "w-5/12", sub: "w-32", pill: "w-12" },
  { title: "w-7/12", sub: "w-24", pill: "w-14" },
] as const;

/** Quiet skeleton matching Today, Inbox, and Subject detail list layouts. */
export function ListPageSkeleton() {
  return (
    <div aria-busy="true" className="min-h-dvh">
      <div className="mx-auto w-full max-w-[760px] px-5 pb-16 pt-12 sm:px-8 lg:pt-14">
        <header className="mb-8">
          <Bone className="h-3.5 w-24 rounded bg-ink/[0.045]" />
          <Bone className="mt-2 h-9 w-48 max-w-[70%] rounded-md bg-ink/[0.06] sm:w-56" />
          <Bone className="mt-3 h-4 w-72 max-w-[85%] rounded bg-ink/[0.04]" />
        </header>

        <section aria-hidden="true">
          <Bone className="mb-2 ml-1 h-3.5 w-20 rounded bg-ink/[0.045]" />
          <ul className="divide-y divide-line rounded-[10px] border border-line bg-paper">
            {LIST_ROWS.map((row, idx) => (
              <li key={idx} className="flex min-h-[46px] items-center gap-3 px-3 py-2.5">
                <span className="h-[20px] w-[20px] shrink-0 rounded-full border border-line bg-ink/[0.04]" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Bone className={`h-3.5 max-w-full rounded bg-ink/[0.055] ${row.title}`} />
                  <Bone className={`h-2.5 max-w-[50%] rounded bg-ink/[0.04] ${row.sub}`} />
                </div>
                <Bone className={`ml-auto h-5 shrink-0 rounded-full bg-ink/[0.04] ${row.pill}`} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

const CARD_ITEMS = [
  { title: "w-3/4", line1: "w-full", line2: "w-5/6", meta: "w-20" },
  { title: "w-2/3", line1: "w-[92%]", line2: "w-3/4", meta: "w-24" },
  { title: "w-4/5", line1: "w-[96%]", line2: "w-2/3", meta: "w-16" },
  { title: "w-3/5", line1: "w-full", line2: "w-4/5", meta: "w-24" },
  { title: "w-2/3", line1: "w-[90%]", line2: "w-3/5", meta: "w-20" },
  { title: "w-3/4", line1: "w-[95%]", line2: "w-2/3", meta: "w-22" },
] as const;

/** Quiet 6-card responsive grid skeleton (reused by CardGridSkeleton and NotesView). */
export function CardGridItems() {
  return (
    <ul aria-busy="true" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {CARD_ITEMS.map((card, idx) => (
        <li
          key={idx}
          aria-hidden="true"
          className="flex min-h-[164px] flex-col rounded-[10px] border border-line bg-paper p-4"
        >
          <Bone className={`h-4 rounded bg-ink/[0.06] ${card.title}`} />
          <div className="mt-3 space-y-2">
            <Bone className={`h-3 rounded bg-ink/[0.04] ${card.line1}`} />
            <Bone className={`h-3 rounded bg-ink/[0.04] ${card.line2}`} />
          </div>
          <div className="mt-auto flex items-center justify-between gap-2 pt-5">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full bg-ink/[0.08]" />
              <Bone className={`h-2.5 rounded bg-ink/[0.04] ${card.meta}`} />
            </div>
            <Bone className="h-2.5 w-10 rounded bg-ink/[0.04]" />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Quiet skeleton matching Notes, Projects, and Subjects overview pages. */
export function CardGridSkeleton() {
  return (
    <div aria-busy="true" className="mx-auto w-full max-w-[980px] px-5 pb-16 pt-12 sm:px-8 lg:pt-14">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Bone className="h-8 w-36 rounded-md bg-ink/[0.06]" />
          <Bone className="mt-2 h-4 w-72 max-w-[85%] rounded bg-ink/[0.04]" />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Bone className="h-9 w-28 rounded-md bg-ink/[0.055]" />
        </div>
      </header>

      <div aria-hidden="true" className="mb-5 flex flex-wrap items-center gap-2">
        <div className="flex h-9 min-w-0 flex-1 basis-56 items-center rounded-md border border-line bg-paper px-3">
          <Bone className="h-3.5 w-28 rounded bg-ink/[0.04]" />
        </div>
        <div className="flex h-9 w-36 items-center rounded-md border border-line bg-paper px-3">
          <Bone className="h-3.5 w-20 rounded bg-ink/[0.04]" />
        </div>
        <div className="flex h-9 w-28 items-center rounded-md border border-line bg-paper px-3">
          <Bone className="h-3.5 w-16 rounded bg-ink/[0.04]" />
        </div>
      </div>

      <CardGridItems />
    </div>
  );
}

const CALENDAR_EVENTS = [
  { col: 0, top: "top-[56px]", height: "h-[72px]", title: "w-3/4" },
  { col: 1, top: "top-[160px]", height: "h-[52px]", title: "w-2/3" },
  { col: 2, top: "top-[108px]", height: "h-[96px]", title: "w-4/5" },
  { col: 3, top: "top-[212px]", height: "h-[64px]", title: "w-3/5" },
  { col: 4, top: "top-[56px]", height: "h-[56px]", title: "w-2/3" },
  { col: 4, top: "top-[264px]", height: "h-[72px]", title: "w-3/4" },
  { col: 5, top: "top-[160px]", height: "h-[56px]", title: "w-1/2" },
] as const;

const AGENDA_GROUPS = [
  { day: "w-28", rows: ["w-3/5", "w-1/2"] },
  { day: "w-32", rows: ["w-2/3"] },
  { day: "w-24", rows: ["w-1/2", "w-3/4"] },
] as const;

/** Quiet skeleton matching CalendarPage (top toolbar + responsive agenda / 7-column time grid). */
export function CalendarSkeleton() {
  return (
    <div aria-busy="true" className="flex h-[calc(100dvh-6rem-var(--mobile-top))] flex-col bg-paper text-ink lg:h-dvh">
      <header className="flex flex-wrap items-center gap-2 border-b border-line py-2 pl-14 pr-3 sm:pr-4 lg:pl-4">
        <Bone className="mr-1 h-6 w-24 rounded-md bg-ink/[0.06]" />
        <div className="flex h-9 w-16 items-center justify-center rounded-md border border-line px-2">
          <Bone className="h-3.5 w-10 rounded bg-ink/[0.045]" />
        </div>
        <div className="grid h-9 w-9 place-items-center rounded-md">
          <Bone className="h-4 w-4 rounded bg-ink/[0.045]" />
        </div>
        <div className="grid h-9 w-9 place-items-center rounded-md">
          <Bone className="h-4 w-4 rounded bg-ink/[0.045]" />
        </div>
        <Bone className="order-last h-4 w-44 rounded bg-ink/[0.045] sm:order-none sm:w-40" />
        <div className="ml-auto flex items-center gap-2">
          <div className="flex h-9 items-center gap-1 rounded-md border border-line p-1">
            <Bone className="h-7 w-12 rounded bg-ink/[0.055]" />
            <Bone className="h-7 w-12 rounded bg-ink/[0.035]" />
            <Bone className="h-7 w-14 rounded bg-ink/[0.035]" />
          </div>
          <div className="hidden h-9 w-20 items-center justify-center rounded-md border border-line sm:flex">
            <Bone className="h-3.5 w-12 rounded bg-ink/[0.045]" />
          </div>
        </div>
      </header>

      {/* Mobile agenda layout */}
      <div aria-hidden="true" className="min-h-0 flex-1 space-y-6 overflow-hidden px-4 py-5 sm:hidden">
        {AGENDA_GROUPS.map((group, gi) => (
          <div key={gi} className="space-y-2">
            <Bone className={`h-3.5 rounded bg-ink/[0.055] ${group.day}`} />
            <div className="space-y-2">
              {group.rows.map((width, ri) => (
                <div key={ri} className="flex items-center gap-3 rounded-[10px] border border-line bg-paper px-3 py-3">
                  <span className="h-7 w-1 shrink-0 rounded-full bg-ink/[0.1]" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Bone className={`h-3.5 rounded bg-ink/[0.055] ${width}`} />
                    <Bone className="h-2.5 w-20 rounded bg-ink/[0.04]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Tablet & desktop 7-column grid */}
      <div aria-hidden="true" className="hidden min-h-0 flex-1 flex-col overflow-hidden sm:flex">
        <div className="flex border-b border-line">
          <div className="w-[52px] shrink-0 border-r border-line" />
          <div className="grid flex-1 grid-cols-7 divide-x divide-line">
            {Array.from({ length: 7 }).map((_, day) => (
              <div key={day} className="flex flex-col items-center gap-1.5 py-2.5">
                <Bone className="h-2.5 w-7 rounded bg-ink/[0.04]" />
                <Bone className={`h-6 w-6 rounded-full ${day === 2 ? "bg-ink/[0.08]" : "bg-ink/[0.045]"}`} />
              </div>
            ))}
          </div>
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="w-[52px] shrink-0 border-r border-line">
            {Array.from({ length: 10 }).map((_, hour) => (
              <div key={hour} className="flex h-[52px] items-start justify-end pr-2 pt-1.5">
                <Bone className="h-2.5 w-7 rounded bg-ink/[0.04]" />
              </div>
            ))}
          </div>

          <div className="grid flex-1 grid-cols-7 divide-x divide-line">
            {Array.from({ length: 7 }).map((_, col) => {
              const colEvents = CALENDAR_EVENTS.filter((e) => e.col === col);
              return (
                <div key={col} className="relative">
                  {Array.from({ length: 10 }).map((_, hour) => (
                    <div key={hour} className="h-[52px] border-b border-line/60" />
                  ))}
                  {colEvents.map((ev, idx) => (
                    <div
                      key={idx}
                      className={`absolute inset-x-1.5 overflow-hidden rounded-md border border-line/80 bg-ink/[0.04] p-2 ${ev.top} ${ev.height}`}
                    >
                      <span className="absolute inset-y-0 left-0 w-[3px] bg-ink/[0.12]" />
                      <Bone className={`ml-1 h-2.5 rounded bg-ink/[0.06] ${ev.title}`} />
                      <Bone className="ml-1 mt-1.5 h-2 w-10 rounded bg-ink/[0.04]" />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

const PROSE_LINES = [
  { width: "w-full", gap: false },
  { width: "w-[92%]", gap: false },
  { width: "w-[86%]", gap: false },
  { width: "w-[64%]", gap: true },
  { width: "w-[96%]", gap: false },
  { width: "w-[89%]", gap: false },
  { width: "w-[78%]", gap: false },
  { width: "w-[52%]", gap: false },
] as const;

/** Quiet skeleton matching Note detail (narrow editorial reading width + aside). */
export function NoteEditorSkeleton() {
  return (
    <div aria-busy="true" className="mx-auto w-full max-w-[1080px] px-5 pb-24 pt-12 sm:px-8 lg:pt-10">
      <div aria-hidden="true" className="mb-4 flex items-center gap-4">
        <Bone className="h-4 w-16 rounded bg-ink/[0.045]" />
        <Bone className="h-4 w-28 rounded bg-ink/[0.04]" />
        <Bone className="ml-auto h-3.5 w-14 rounded bg-ink/[0.04]" />
      </div>

      <div aria-hidden="true" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article className="min-w-0 max-w-[720px]">
          <Bone className="mb-4 h-2.5 w-24 rounded-full bg-ink/[0.04]" />
          <Bone className="mb-3 h-9 w-3/4 rounded-md bg-ink/[0.06]" />
          <div className="mb-6 flex flex-wrap items-center gap-2 border-b border-line pb-4">
            <Bone className="h-9 w-24 rounded-md bg-ink/[0.045]" />
            <Bone className="h-9 w-36 rounded-md bg-ink/[0.045]" />
            <Bone className="h-8 w-24 rounded-md bg-ink/[0.04]" />
          </div>

          <div className="space-y-3 pt-1">
            {PROSE_LINES.map((line, idx) => (
              <Bone
                key={idx}
                className={`h-3.5 rounded bg-ink/[0.045] ${line.width} ${line.gap ? "mb-5" : ""}`}
              />
            ))}
          </div>
        </article>

        <aside className="hidden space-y-4 lg:block lg:border-l lg:border-line lg:pl-6">
          <Bone className="h-4 w-28 rounded bg-ink/[0.055]" />
          <div className="space-y-2">
            <div className="rounded-md border border-line bg-paper p-3">
              <Bone className="h-3.5 w-3/4 rounded bg-ink/[0.05]" />
              <Bone className="mt-2 h-2.5 w-16 rounded bg-ink/[0.04]" />
            </div>
            <div className="rounded-md border border-line bg-paper p-3">
              <Bone className="h-3.5 w-2/3 rounded bg-ink/[0.05]" />
              <Bone className="mt-2 h-2.5 w-20 rounded bg-ink/[0.04]" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** Quiet skeleton matching Project canvas (dotted canvas + floating top bar pill + 3 faint node cards). */
export function CanvasSkeleton() {
  return (
    <div aria-busy="true" data-bg="dots" className="canvas-bg relative min-h-dvh w-full overflow-hidden">
      <div aria-hidden="true" className="pt-safe px-3 pt-3 sm:px-4">
        <div className="mx-auto flex h-12 max-w-[960px] items-center justify-between gap-3 rounded-xl border border-line bg-paper/90 px-3.5 shadow-ink-sm backdrop-blur-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-ink/[0.1]" />
            <Bone className="h-4 w-4 shrink-0 rounded bg-ink/[0.055]" />
            <Bone className="h-4 w-32 rounded bg-ink/[0.06] sm:w-44" />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Bone className="h-8 w-24 rounded-lg bg-ink/[0.045] sm:w-40" />
            <Bone className="hidden h-8 w-24 rounded-md bg-ink/[0.065] sm:block" />
          </div>
        </div>
      </div>

      <div aria-hidden="true" className="mx-auto mt-16 flex max-w-[680px] flex-col items-center px-5 sm:mt-24">
        {/* Root node card */}
        <div className="flex w-60 items-start gap-3 rounded-[10px] border border-line/80 bg-paper/85 p-3.5 shadow-ink-sm">
          <span className="mt-0.5 h-8 w-1 shrink-0 rounded-full bg-ink/[0.1]" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bone className="h-3.5 w-3/4 rounded bg-ink/[0.06]" />
            <Bone className="h-2.5 w-1/2 rounded bg-ink/[0.04]" />
          </div>
        </div>

        {/* Quiet branch connectors */}
        <div className="h-8 w-px bg-line/80" />
        <div className="hidden h-px w-[320px] bg-line/80 sm:block" />

        {/* Two child node cards softly positioned */}
        <div className="grid w-full max-w-[540px] justify-items-center gap-4 sm:grid-cols-2 sm:gap-10">
          <div className="flex flex-col items-center">
            <div className="hidden h-6 w-px bg-line/80 sm:block" />
            <div className="flex w-56 items-center gap-2.5 rounded-[10px] border border-line/75 bg-paper/80 p-3.5 shadow-ink-sm">
              <span className="h-[18px] w-[18px] shrink-0 rounded-full border border-line bg-ink/[0.04]" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Bone className="h-3.5 w-4/5 rounded bg-ink/[0.055]" />
                <Bone className="h-2.5 w-1/2 rounded bg-ink/[0.04]" />
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center sm:mt-4">
            <div className="hidden h-6 w-px bg-line/80 sm:block" />
            <div className="flex w-56 items-center gap-2.5 rounded-[10px] border border-line/75 bg-paper/80 p-3.5 shadow-ink-sm">
              <span className="h-[18px] w-[18px] shrink-0 rounded-full border border-line bg-ink/[0.04]" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Bone className="h-3.5 w-3/4 rounded bg-ink/[0.055]" />
                <Bone className="h-2.5 w-2/5 rounded bg-ink/[0.04]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
