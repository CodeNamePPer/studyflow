# Settings Content Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the inner layout, tab bar, controls, and integration cards of StudyFlow's Settings modal (Option B: single-column dialog + pinned underline tabs + grouped paper cards) so it matches the app's **Highlighter on Paper** design system and the visual craft of `Sidebar`, `TodayView`, and `HistoryDrawer`.

**Architecture:** Extend `Dialog` with optional `subheader` and `bodyClassName` slots so Settings can pin Underline Tabs directly below the header over a recessed `bg-desk` scroll body. Upgrade shared primitives (`Switch`, `Toggle`, `Segmented`, `ShapePicker`, `inputClass`) in `Pickers.tsx`, extract cohesive Settings layout helpers (`SettingGroup`, `SettingRow`, `AppearancePreview`, `SettingsTabs`) into `SettingsPrimitives.tsx`, rebuild the 4 tabs in `SettingsDialog.tsx`, and unify `GoogleCalendarSection` and `NotionSection` on semantic design tokens.

**Tech Stack:** Next.js 16.4.6 (App Router), React 19, TypeScript 5, Tailwind CSS 4 (`@theme inline` CSS variables in `src/app/globals.css`), `motion/react` 14, `lucide-react`, Zustand (`useSettings`, `useUI`, `useAuth`, `useUniverseStore`), Node built-in test runner (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-05-settings-redesign-design.md`

## Global Constraints

- Follow StudyFlow's **Highlighter on Paper** tokens (`bg-desk`, `bg-paper`, `bg-sunken`, `text-ink`, `text-muted`, `border-line`, `bg-accent`, `text-success`, `text-danger`, `ring-focus`) — zero hardcoded light-only hex colors for UI chrome or status dots.
- No ALL CAPS section labels (Thai has no case; `docs/product/06-design-system.md` prohibits ALL CAPS).
- No new npm dependencies, no store schema/persistence key changes (`useSettings`, `useUI`), no OAuth/Google Calendar/Notion API logic changes, no Clerk form changes in `/login`.
- Every `t(...)` key in `src/` must have a matching Thai translation with identical `{placeholder}` tokens in `src/lib/i18n/th.ts` (enforced by `src/lib/i18n/i18n.test.mts`).
- Maintain WCAG AA contrast in both Light and Dark themes, coarse-pointer 44×44px hit targets (via `globals.css`), full keyboard accessibility, and zero horizontal overflow at `360 / 375 / 768 / 1024 / 1440px`.
- Respect `html[data-motion="off"]` and `prefers-reduced-motion: reduce`.
- Remember Next.js 16 rule in `AGENTS.md`: check `node_modules/next/dist/docs/` before touching any Next.js routing API (`useRouter` from `next/navigation`).

## Review Focus

1. **Thai dictionary coverage & placeholder parity (`i18n.test.mts`)** — any dynamic `t(cond ? "A" : "B")` or new `t("...")` key without an entry in `src/lib/i18n/th.ts` fails `npm test`. Pinned by running `node --test src/lib/i18n/i18n.test.mts` in Tasks 2, 3, and 4.
2. **`ShapePicker` with `allowDefault={true}` (5 items) in `NodePanel.tsx`** — a hard `grid-cols-4` would strand the 5th item awkwardly; `ShapePicker` must wrap/adapt cleanly for both 4 items (Settings) and 5 items (`NodePanel`). Pinned in Task 1 and visually checked in Task 5.
3. **Backwards compatibility of `Dialog` without `subheader`** — every other modal (`UniverseDialog`, `SubjectDialog`, `ExamDialog`, `SemesterDialog`, `ExportDialog`) omits `subheader` and `bodyClassName` and must keep its exact header bottom border and `bg-paper` body. Pinned in Task 1.
4. **Dark-mode track contrast on unchecked `Switch` / `Toggle`** — `bg-sunken` (`#0e0f11`) on `bg-paper` (`#1a1b1f`) is subtle; unchecked switch track must use `bg-ink/20` (with subtle inset border) so off-state switches stay immediately legible in both themes. Pinned in Task 1 and checked in Task 5.
5. **All `useAuth` / `syncConfigured` combinations in `Data → Account & sync`** — `!syncConfigured`, `status === "loading"`, `status === "local"`, and `status === "signed-in"` across `sync: "idle" | "syncing" | "offline" | "error"` with `pending === 0` vs `pending > 0` must render coherent copy and never crash when Clerk is unconfigured. Pinned by unit helper test in Task 3.

---

## File Structure

| File | Action | Responsibility |
|---|---|---|
| `src/components/ui/Dialog.tsx` | Modify | Add optional `subheader?: ReactNode` and `bodyClassName?: string` slots cleanly without affecting existing callers. |
| `src/components/ui/Pickers.tsx` | Modify | Export `Switch` primitive; rebuild `Toggle` on `Switch`; upgrade `Segmented`, `ShapePicker`, and `inputClass` to StudyFlow's tactile tokens. |
| `src/components/settings/SettingsPrimitives.tsx` | Create | Reusable Settings UI building blocks: `SettingGroup`, `SettingRow`, `SettingsTabs` (pinned underline tabs + arrow-key navigation), and `AppearancePreview` (live mini canvas + card preview). |
| `src/components/settings/account-summary.ts` | Create | Pure helper mapping `(syncConfigured, authState)` → structured status label/action descriptor so all auth/sync combinations are unit-tested cleanly. |
| `src/components/settings/account-summary.test.mts` | Create | Node unit tests covering every `syncConfigured` × `AuthStatus` × `SyncState` × `pending` branch. |
| `src/components/settings/SettingsDialog.tsx` | Modify | Rebuild `SettingsHost`, `LookTab`, `TasksTab`, `ConnectionsTab` wrapper, and `DataTab` using `SettingsPrimitives`, `Switch`/`Segmented`/`ShapePicker`, `account-summary`, and `ConfirmDialog` for Reset. |
| `src/components/integrations/GoogleCalendarSection.tsx` | Modify | Align card chrome, icon tile, status pill, collapsible guide, and connected/import views with semantic tokens and `SettingGroup` card grammar. |
| `src/components/integrations/NotionSection.tsx` | Modify | Align card chrome, status pill, secret/help step, database search list, and column/status mapping views with semantic tokens. |
| `src/lib/i18n/th.ts` | Modify | Add Thai translations for all newly introduced Settings and integration labels/hints. |

---

### Task 1: Extend `Dialog` and Upgrade Shared `Pickers` Primitives

**Files:**
- Modify: `src/components/ui/Dialog.tsx:8-77`
- Modify: `src/components/ui/Pickers.tsx:96-201`

**Interfaces:**
- Consumes: CSS tokens in `src/app/globals.css` (`bg-paper`, `bg-sunken`, `bg-ink`, `border-line`, `ring-focus`, `shape-*`).
- Produces:
  - `Dialog({ open, onClose, title, children, footer, subheader, bodyClassName, size, fixedHeight, zIndex })` in `src/components/ui/Dialog.tsx`
  - `Switch({ checked, onChange, ariaLabel, id, disabled }: { checked: boolean; onChange: (v: boolean) => void; ariaLabel?: string; id?: string; disabled?: boolean })` in `src/components/ui/Pickers.tsx`
  - Upgraded `Toggle({ checked, onChange, label, hint })` (same signature, backed by `Switch`)
  - Upgraded `Segmented<T extends string>({ value, onChange, options, label, size }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; label: string; size?: "sm" | "md" })`
  - Upgraded `ShapePicker({ value, onChange, allowDefault })` (same signature, responsive for 4 or 5 options)
  - Refined `inputClass`

- [ ] **Step 1: Add `subheader` and `bodyClassName` props to `Dialog`**

In `src/components/ui/Dialog.tsx`, extend `Dialog`'s props with:
- `subheader?: ReactNode;`
- `bodyClassName?: string;` (default `"px-5 py-4"`)

Adjust the header and subheader structure:
- Header bar: use `border-b border-line` ONLY when `!subheader`; when `subheader` is present, omit `border-b` and use `px-5 pb-2 pt-3.5` so header + subheader form one continuous `bg-paper` top chrome.
- Render `{subheader && <div className="shrink-0 border-b border-line bg-paper">{subheader}</div>}` right after the header bar and before the scrollable body.
- Scrollable body: `className={\`min-h-0 flex-1 overflow-y-auto ${bodyClassName}\`}`.

- [ ] **Step 2: Export `Switch` and rebuild `Toggle`, `Segmented`, `ShapePicker`, and `inputClass` in `src/components/ui/Pickers.tsx`**

Implement the exact visual specs:
- **`Switch`**:
  - Render `<button type="button" role="switch" aria-checked={checked} aria-label={ariaLabel} id={id} disabled={disabled} onClick={() => onChange(!checked)} ...>`
  - Track: `relative inline-flex h-[22px] w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:pointer-events-none disabled:opacity-45` with `${checked ? "bg-ink" : "bg-ink/20 hover:bg-ink/28"}`.
  - Thumb: `pointer-events-none block h-[18px] w-[18px] rounded-full bg-paper shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-150` with `${checked ? "translate-x-[20px]" : "translate-x-[2px]"}`.
- **`Toggle`**:
  - Render a clean horizontal row (`flex cursor-pointer items-center justify-between gap-4 py-1`) with label (`text-sm font-medium text-ink`) + optional hint (`mt-0.5 text-xs leading-snug text-muted`) on the left and `<Switch>` on the right (clicking the row label or switch toggles `checked`; avoid nested interactive elements inside `<label>` by using `useId()` to pair `<label htmlFor={id}>` with `<Switch id={id} />`).
- **`Segmented`**:
  - Container: `inline-flex items-center rounded-[8px] border border-line/80 bg-sunken p-0.5`.
  - Each option button (`role="radio"`, `aria-checked={value === o.id}`): `rounded-[6px] font-medium transition-colors duration-150` + sizing (`size === "sm" ? "px-2 py-1 text-xs" : "px-2.5 py-1 text-[13px]"`).
  - Active option: `bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.06]`.
  - Inactive option: `text-muted hover:text-ink`.
- **`ShapePicker`**:
  - Container: `grid gap-2` with `allowDefault ? "grid-cols-3 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-4"` so both 4-item (Settings) and 5-item (`NodePanel`) usages stay balanced without orphan wrapping.
  - Each option card: `flex flex-col items-center gap-1.5 rounded-[8px] border px-2 py-2.5 text-[11.5px] font-medium transition-colors` with active `border-ink bg-sunken/70 text-ink` and inactive `border-line/80 bg-paper text-muted hover:border-ink/30 hover:text-ink`.
  - Mini card silhouette inside: `flex h-7 w-11 items-center gap-1.5 border border-line bg-paper px-1.5` + `${o.id ? \`shape-${o.id}\` : "tone-hatch rounded-[6px] border-dashed"}`, containing a tiny `h-3.5 w-0.5 shrink-0 rounded-full bg-accent` bar + two subtle ink placeholder bars (`h-1 w-4 rounded-full bg-ink/35` and `h-1 w-2.5 rounded-full bg-ink/15`) when `o.id` is set.
- **`inputClass`**:
  - `"w-full rounded-[6px] border border-line bg-paper px-3 py-2 text-[14px] font-medium text-ink outline-none transition-colors focus:border-ink/40 focus:ring-2 focus:ring-focus/20"`.

- [ ] **Step 3: Verify TypeScript, lint, and tests**

Run: `npx tsc --noEmit && npm run lint && npm test`
Expected: Zero TypeScript errors, zero ESLint errors, all tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/components/ui/Dialog.tsx src/components/ui/Pickers.tsx
git commit -m "feat(ui): add Dialog subheader slot and refine Pickers controls"
```

---

### Task 2: Build Settings Primitives, Pinned Underline Tabs, and Live Preview

**Files:**
- Create: `src/components/settings/SettingsPrimitives.tsx`
- Modify: `src/lib/i18n/th.ts`

**Interfaces:**
- Consumes: `CardShape` (`@/lib/types`), `CanvasBg` (`@/store/useSettings`), `SettingsTab` (`@/store/useUI`), `useT` (`@/lib/i18n/useT`), `motion` (`motion/react`), Lucide icons (`Palette`, `SlidersHorizontal`, `Plug`, `Database`).
- Produces:
  - `SETTINGS_TABS`: ordered tab metadata array (`{ id: SettingsTab; label: string; Icon: LucideIcon }[]`)
  - `SettingsTabs({ activeTab, onSelect, hasActiveConnection }: { activeTab: SettingsTab; onSelect: (tab: SettingsTab) => void; hasActiveConnection?: boolean })`
  - `SettingGroup({ title, tone, children }: { title?: string; tone?: "default" | "danger"; children: ReactNode })`
  - `SettingRow({ title, hint, layout, controlId, children }: { title: string; hint?: string; layout?: "inline" | "switch" | "stack"; controlId?: string; children: ReactNode })`
  - `AppearancePreview({ canvasBg, shape }: { canvasBg: CanvasBg; shape: CardShape })`

- [ ] **Step 1: Create `src/components/settings/SettingsPrimitives.tsx`**

Implement each component per spec Section 4.1–4.3:
- **`SETTINGS_TABS`**: `look` (`Palette`, `"Appearance"`), `tasks` (`SlidersHorizontal`, `"Tasks"`), `connections` (`Plug`, `"Connections"`), `data` (`Database`, `"Data"`).
- **`SettingsTabs`**:
  - `role="tablist"`, `aria-label={t("Settings sections")}`, `className="flex items-center gap-1 overflow-x-auto px-5"`.
  - ArrowLeft / ArrowRight / Home / End keyboard navigation across tabs (`onKeyDown` calls `onSelect(nextTab)` and focuses the target tab button via ref array).
  - Each tab button: `id={`settings-tab-${tab.id}`}`, `role="tab"`, `aria-selected={active}`, `aria-controls={`settings-panel-${tab.id}`}`, `tabIndex={active ? 0 : -1}`, `className="relative flex shrink-0 items-center gap-1.5 px-2.5 py-2.5 text-[13.5px] transition-colors ..."`.
  - On `connections`, when `hasActiveConnection` is true, render a subtle `h-1.5 w-1.5 rounded-full bg-success` dot next to the label (`aria-hidden="true"`).
  - Active bottom indicator: `<motion.span layoutId="settings-tab-line" className="absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-ink" transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }} />`.
- **`SettingGroup`**:
  - Optional heading (`h3` with `mb-1.5 px-1 text-[12.5px] font-medium` and `tone === "danger" ? "text-danger" : "text-muted"` — no ALL CAPS).
  - Card wrapper: `overflow-hidden rounded-[10px] border bg-paper divide-y divide-line` (`tone === "danger" ? "border-danger/30" : "border-line"`).
- **`SettingRow`**:
  - `layout === "switch"`: `flex items-center justify-between gap-4 px-4 py-3.5`.
  - `layout === "stack"`: `space-y-3 px-4 py-3.5`.
  - `layout === "inline"` (default): `flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4`.
  - When `controlId` is provided, render title inside `<label htmlFor={controlId} className="block cursor-pointer text-[14px] font-medium leading-snug text-ink">` so clicking the title toggles its switch/input; otherwise `<p className="text-[14px] font-medium leading-snug text-ink">`.
  - Hint: `<p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{hint}</p>`.
- **`AppearancePreview`**:
  - `aria-hidden="true"` miniature live canvas (`rounded-[10px] border border-line overflow-hidden`):
  - Inner stage uses `canvas-bg` with `data-bg={canvasBg}`, `flex items-center justify-center px-4 py-4`.
  - Sample task card inside uses `shape-${shape}`, `flex w-full max-w-[340px] items-center gap-3 border border-line bg-paper px-3.5 py-2.5 shadow-ink-sm transition-[border-radius] duration-150`:
    - Left `h-8 w-1 shrink-0 rounded-full bg-accent` indicator strip (mirrors `TodayView` Do First card).
    - Middle: title `t("Review lecture notes")` (`text-[13.5px] font-medium text-ink truncate`) + meta line showing `<span className="highlight px-0.5 font-medium text-ink">{t("Today")}</span>` and `09:30` (`tabular text-xs text-muted`).
    - Right: small quiet checkbox circle (`h-4 w-4 rounded-full border border-line`).

- [ ] **Step 2: Add Thai translation for preview sample text to `src/lib/i18n/th.ts`**

Add `"Review lecture notes": "ทบทวนโน้ตเลกเชอร์"` (alphabetical order in `TH`).

- [ ] **Step 3: Verify TypeScript and i18n test**

Run: `npx tsc --noEmit && node --test src/lib/i18n/i18n.test.mts`
Expected: PASS (0 TS errors, 0 missing Thai keys).

- [ ] **Step 4: Commit**

```bash
git add src/components/settings/SettingsPrimitives.tsx src/lib/i18n/th.ts
git commit -m "feat(settings): add SettingsPrimitives, underline tabs, and live preview"
```

---

### Task 3: Account Summary Helper & Complete Redesign of `SettingsDialog`

**Files:**
- Create: `src/components/settings/account-summary.ts`
- Create: `src/components/settings/account-summary.test.mts`
- Modify: `src/components/settings/SettingsDialog.tsx`
- Modify: `src/lib/i18n/th.ts`

**Interfaces:**
- Consumes:
  - `Dialog` (`@/components/ui/Dialog`)
  - `Switch`, `Segmented`, `ShapePicker`, `inputClass` (`@/components/ui/Pickers`)
  - `SettingsTabs`, `SettingGroup`, `SettingRow`, `AppearancePreview` (`./SettingsPrimitives`)
  - `AuthStatus`, `SyncState`, `useAuth` (`@/store/useAuth`)
  - `syncConfigured` (`@/lib/supabase/config`)
  - `useGoogle` (`@/lib/integrations/google`)
  - `useRouter` (`next/navigation`)
- Produces:
  - `describeAccountSummary(input: { syncConfigured: boolean; status: AuthStatus; email: string | null; sync: SyncState; pending: number }): AccountSummary`
  - `SettingsHost()` (exact existing export consumed by `src/app/layout.tsx`)

- [ ] **Step 1: Write failing unit tests for `describeAccountSummary` in `src/components/settings/account-summary.test.mts`**

```ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeAccountSummary } from "./account-summary.ts";

describe("describeAccountSummary", () => {
  it("reports local-only storage without action when sync is not configured", () => {
    const r = describeAccountSummary({ syncConfigured: false, status: "local", email: null, sync: "idle", pending: 0 });
    assert.equal(r.titleKey, "Saved on this device");
    assert.equal(r.hintKey, "Sync isn’t set up for this copy of StudyFlow.");
    assert.equal(r.actionKey, null);
    assert.equal(r.tone, "muted");
  });

  it("reports loading state while checking sign-in", () => {
    const r = describeAccountSummary({ syncConfigured: true, status: "loading", email: null, sync: "idle", pending: 0 });
    assert.equal(r.titleKey, "Account");
    assert.equal(r.hintKey, "Checking your sign-in…");
    assert.equal(r.actionKey, null);
  });

  it("prompts sign-in when signed out with sync configured", () => {
    const r = describeAccountSummary({ syncConfigured: true, status: "local", email: null, sync: "idle", pending: 0 });
    assert.equal(r.titleKey, "Not signed in");
    assert.equal(r.hintKey, "Sign in to sync your tasks and notes across devices.");
    assert.equal(r.actionKey, "Sign in");
  });

  it("shows signed-in email and synced status when idle", () => {
    const r = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "idle", pending: 0 });
    assert.equal(r.titleText, "a@b.com");
    assert.equal(r.hintKey, "Everything is saved to your account.");
    assert.equal(r.actionKey, "Account");
    assert.equal(r.tone, "success");
  });

  it("handles syncing, offline with/without pending, and error states", () => {
    const syncing = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "syncing", pending: 1 });
    assert.equal(syncing.hintKey, "Saving your latest changes…");

    const offline0 = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "offline", pending: 0 });
    assert.equal(offline0.hintKey, "You’re offline.");

    const offline3 = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "offline", pending: 3 });
    assert.equal(offline3.hintKey, "offline-pending");
    assert.equal(offline3.pendingCount, 3);

    const err = describeAccountSummary({ syncConfigured: true, status: "signed-in", email: "a@b.com", sync: "error", pending: 2 });
    assert.equal(err.hintKey, "Some changes couldn’t sync. StudyFlow keeps retrying.");
    assert.equal(err.tone, "danger");
  });
});
```

- [ ] **Step 2: Run unit test to confirm it fails**

Run: `node --test src/components/settings/account-summary.test.mts`
Expected: FAIL (cannot find `./account-summary.ts`).

- [ ] **Step 3: Implement `src/components/settings/account-summary.ts`**

Export `AccountSummary` and `describeAccountSummary(...)` covering every branch asserted in Step 1 (`syncConfigured === false`, `loading`, `local`, `signed-in` + `idle`/`syncing`/`offline`/`error`, fallback to `titleKey: "Account"` if `email` is empty).

- [ ] **Step 4: Run unit test to confirm it passes**

Run: `node --test src/components/settings/account-summary.test.mts`
Expected: PASS (5/5 tests pass).

- [ ] **Step 5: Rebuild `src/components/settings/SettingsDialog.tsx`**

Check `node_modules/next/dist/docs/` for `useRouter` usage if needed, then rewrite `SettingsDialog.tsx` cleanly using `SettingsPrimitives`:
- **`SettingsHost`**:
  - Reads `settingsOpen`, `settingsTab`, `closeSettings`, `openSettings` from `useUI`, plus `googleToken = useGoogle((s) => s.token)` and `notionToken = useSettings((s) => s.notionToken)` to pass `hasActiveConnection={Boolean(googleToken || notionToken)}` into `<SettingsTabs>`.
  - Renders `<Dialog open={settingsOpen} onClose={closeSettings} title={t("Settings")} size="lg" fixedHeight subheader={<SettingsTabs ... />} bodyClassName="bg-desk px-4 py-4 sm:px-5 sm:py-5">`.
  - Wraps active tab content in `<motion.div key={settingsTab} role="tabpanel" id={\`settings-panel-${settingsTab}\`} aria-labelledby={\`settings-tab-${settingsTab}\`} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.14, ease: [0.32, 0.72, 0, 1] }}>`.
- **`LookTab`** (`space-y-5`):
  1. `<AppearancePreview canvasBg={s.canvasBg} shape={s.defaultShape} />`
  2. `<SettingGroup title={t("Theme & accent")}>`
     - **Mode (`layout="stack"`)**: 3 visual mini-card buttons (`grid-cols-3 gap-2.5`, `role="radiogroup"`) for `THEMES` (`light`, `dark`, `system`), each rendering a tiny paper/card schematic (`light` colors `#f6f6f4`/`#ffffff`/`#1d1e22`, `dark` colors `#121316`/`#1a1b1f`/`#ececee`, `system` 50/50 split) with a tiny `bg-accent` highlight dash, icon (`Sun`, `Moon`, `Monitor`), label, and crisp active border (`border-ink bg-sunken/60`).
     - **Highlighter (`layout="stack"`)**: 5 marker chips (`flex flex-wrap gap-2`, `role="radiogroup"`) showing an angled marker stroke `<span className="h-3 w-5 -skew-x-6 rounded-[2px]" style={{ background: isDark ? h.dark : h.light }} />` + localized name, active `border-ink bg-sunken/70 text-ink`, inactive `border-line bg-paper text-muted hover:border-ink/30 hover:text-ink`.
  3. `<SettingGroup title={t("Plan view")}>`
     - **Card shape (`layout="stack"`)**: `<ShapePicker value={s.defaultShape} onChange={(v) => v && s.set({ defaultShape: v })} />`.
     - **Plan background (`layout="stack"`)**: 3 visual tiles (`grid-cols-3 gap-2.5`, `role="radiogroup"`) for `dots` / `grid` / `plain`, each showing a real `<span className="canvas-bg block h-11 w-full rounded-[6px] border border-line" data-bg={id} />` thumbnail + label.
  4. `<SettingGroup title={t("General")}>`
     - **Language (`layout="inline"`)**: `<Segmented<Lang> ... />`.
     - **Animations (`layout="switch"`, `controlId="setting-animations"`)**: `<Switch id="setting-animations" checked={s.motion !== "off"} onChange={(on) => s.set({ motion: on ? "subtle" : "off" })} />` with hint `t("Turn off to remove all animations. Your device’s reduce-motion setting is always respected.")`.
- **`TasksTab`** (`space-y-5`):
  1. `<SettingGroup title={t("Workspace")}>`
     - **Student mode (`layout="switch"`)** → `s.studentMode`
     - **Task order (`layout="switch"`)** → `s.lockFlow`
     - **Draw with finger (`layout="switch"`)** → `s.inkFingerDraws` with hint `t("Allow finger touch to draw in notebooks. When off, fingers only scroll and zoom.")`
  2. `<SettingGroup title={t("Schedule & calendar")}>`
     - **Working hours (`layout="inline"`)** → two compact `<input type="time">` controls (`tabular`, `w-[106px]`) separated by `–`
     - **Default task length (`layout="inline"`)** → `<Segmented size="sm">` (`15m`, `30m`, `1h`, `1.5h`, `2h`)
     - **Week starts on (`layout="inline"`)** → `<Segmented size="sm">` (`Monday`, `Sunday`)
     - **Clock (`layout="inline"`)** → `<Segmented size="sm">` (`24-hour`, `12-hour`)
- **`ConnectionsTab`**: `<div className="space-y-4"><GoogleCalendarSection /><NotionSection /></div>`.
- **`DataTab`** (`space-y-5`):
  1. `<SettingGroup title={t("Account & sync")}>`: renders `describeAccountSummary(...)` with a subtle status dot (`bg-success` / `bg-danger` / `bg-muted/40`) and optional right action `<Button size="sm" variant="paper">` that calls `closeSettings()` and `router.push("/login")`.
  2. `<SettingGroup title={t("History & backup")}>`:
     - **History (`layout="inline"`)** → `Open history` button (`closeSettings()` → `openHistory()`).
     - **Back up (`layout="inline"`)** → `Download backup` + `Restore from file` buttons (preserving existing export/import + `ConfirmDialog`).
  3. `<SettingGroup title={t("Reset")} tone="danger">`:
     - **Reset preferences (`layout="inline"`)** → hint `t("Restore appearance, task, and calendar preferences to defaults. Your tasks, notes, and connections stay safe.")` + danger-tinted button (`border-danger/25 bg-danger/10 text-danger hover:bg-danger/15`) labeled `t("Reset")` opening a `ConfirmDialog` (`resetConfirmOpen`) that runs `s.reset()` and `toast(t("Settings reset to defaults"), "success")`.

- [ ] **Step 6: Add all new Thai translations in `src/lib/i18n/th.ts`**

Add Thai translations for every new key used in `SettingsDialog.tsx` and `account-summary.ts` (including `"Theme & accent"`, `"Plan view"`, `"General"`, `"Animations"`, `"Turn off to remove all animations. Your device’s reduce-motion setting is always respected."`, `"Workspace"`, `"Draw with finger"`, `"Allow finger touch to draw in notebooks. When off, fingers only scroll and zoom."`, `"Schedule & calendar"`, `"Account & sync"`, `"Saved on this device"`, `"Sync isn’t set up for this copy of StudyFlow."`, `"Not signed in"`, `"Sign in to sync your tasks and notes across devices."`, `"You’re offline."`, `"You’re offline · {n} pending"`, `"History & backup"`, `"Reset"`, `"Reset preferences"`, `"Restore appearance, task, and calendar preferences to defaults. Your tasks, notes, and connections stay safe."`, `"Reset preferences?"`, `"This restores appearance, task, and calendar settings to defaults. Your tasks and connections won’t be touched."`, `"Settings reset to defaults"`).

- [ ] **Step 7: Verify TypeScript, i18n test, account-summary test, and lint**

Run: `npx tsc --noEmit && node --test src/components/settings/account-summary.test.mts src/lib/i18n/i18n.test.mts && npm run lint`
Expected: PASS with zero errors and zero missing/mismatched Thai keys.

- [ ] **Step 8: Commit**

```bash
git add src/components/settings/account-summary.ts src/components/settings/account-summary.test.mts src/components/settings/SettingsDialog.tsx src/lib/i18n/th.ts
git commit -m "feat(settings): redesign Appearance, Tasks, and Data tabs with grouped cards"
```

---

### Task 4: Unify `GoogleCalendarSection` and `NotionSection` with Highlighter on Paper Tokens

**Files:**
- Modify: `src/components/integrations/GoogleCalendarSection.tsx`
- Modify: `src/components/integrations/NotionSection.tsx`
- Modify: `src/lib/i18n/th.ts`

**Interfaces:**
- Consumes: `Button` (`@/components/ui/Button`), `Toggle`, `Segmented`, `inputClass` (`@/components/ui/Pickers`), `UniversePicker` (`./UniversePicker`), existing Google/Notion integration hooks & functions unchanged.
- Produces: `GoogleCalendarSection()`, `NotionSection()` (exact existing exports).

- [ ] **Step 1: Refactor `src/components/integrations/GoogleCalendarSection.tsx` styling**

Preserve 100% of state, OAuth, sync, disconnect, and event import logic. Update presentation:
- Outer `<section className="overflow-hidden rounded-[10px] border border-line bg-paper">`.
- Header (`flex items-center gap-3 px-4 py-3.5`):
  - Replace hardcoded `bg-[#e8f0fe] text-[#1a73e8]` icon box with `grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border border-line bg-sunken text-ink`.
  - Replace hardcoded `bg-[#22b573]` status dot with a semantic status pill:
    - Connected: `inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success/12 px-2.5 py-0.5 text-[11.5px] font-medium text-success` + `<span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />` + `{t("Connected")}`.
    - Disconnected: `inline-flex shrink-0 items-center gap-1.5 rounded-full bg-sunken px-2.5 py-0.5 text-[11.5px] font-medium text-muted` + `{t("Not connected")}`.
- Body container (`border-t border-line px-4 py-3.5 space-y-3.5`):
  - Help disclosure button: quiet `inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink`.
  - Help `<ol>`: `list-decimal space-y-1.5 rounded-[8px] border border-line/80 bg-desk/80 py-3 pl-7 pr-3 text-xs leading-relaxed text-ink/85`.
  - External events import box: `rounded-[8px] border border-line bg-desk/60 p-3` (with `tabular` timestamp alignment).
  - Disconnect button: `Button size="sm" variant="ghost" className="text-muted hover:text-danger"`.

- [ ] **Step 2: Refactor `src/components/integrations/NotionSection.tsx` styling**

Preserve 100% of token, database search, mapping, and import logic. Update presentation:
- Outer `<section className="overflow-hidden rounded-[10px] border border-line bg-paper">`.
- Header (`flex items-center gap-3 px-4 py-3.5`):
  - `NotionMark`: `grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border border-line bg-sunken text-ink`.
  - Replace hardcoded `bg-[#22b573]` dot with the same semantic status pill (`Connected` / `Not connected` based on `Boolean(token)`).
- Body container (`border-t border-line px-4 py-3.5 space-y-3.5`):
  - Help disclosure and `<ol>` match `GoogleCalendarSection` (`border-line/80 bg-desk/80`).
  - Step 2 search input: `flex h-9 flex-1 items-center gap-2 rounded-[6px] border border-line bg-paper px-2.5 focus-within:border-ink/40 focus-within:ring-2 focus-within:ring-focus/20`.
  - Database list container: `max-h-64 divide-y divide-line overflow-y-auto rounded-[8px] border border-line bg-desk/40` with clean interactive rows (`hover:bg-paper`).
  - Step 3 (`NotionMapping`): clean back header, 3-column field mapping grid, status mapping inside a `divide-y divide-line rounded-[8px] border border-line bg-desk/40` list using `<Segmented size="sm" ... />`.

- [ ] **Step 3: Add any new Thai keys (`Not connected`) to `src/lib/i18n/th.ts`**

Ensure `"Not connected": "ยังไม่เชื่อมต่อ"` (and verify `"Connected"` already exists in `th.ts`).

- [ ] **Step 4: Verify TypeScript, full test suite, and lint**

Run: `npx tsc --noEmit && npm test && npm run lint`
Expected: PASS across all tests including `i18n.test.mts`, zero lint errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/integrations/GoogleCalendarSection.tsx src/components/integrations/NotionSection.tsx src/lib/i18n/th.ts
git commit -m "feat(integrations): align Google Calendar and Notion cards with Highlighter on Paper"
```

---

### Task 5: End-to-End Build, Design Detector, and Live Visual Verification

**Files:**
- Verify only (fix any visual or layout issues discovered during inspection in the affected files above).

- [ ] **Step 1: Run full automated checks**

Run: `npx tsc --noEmit && npm run lint && npm test && npm run build`
Expected: Clean TypeScript check, ESLint pass, all Node tests pass, production Next.js build succeeds.

- [ ] **Step 2: Run Impeccable mechanical design detector on changed UI files**

Run: `C:\Users\paper\.agents\skills\impeccable\scripts\impeccable.cmd detect --json --changed`
Expected: Zero blocking design-token/craft violations; resolve any legitimate findings.

- [ ] **Step 3: Visual verification in browser (Light & Dark, Desktop 1280px & Mobile 375px)**

Start local dev server (`npm run dev`) and inspect in the built-in browser:
- Open Settings from Sidebar (`Settings` button):
  - **Appearance tab**: verify Live Mini-Preview updates live when clicking Mode (`Light`/`Dark`/`Match device`), Highlighter swatches, Card shape (`Rounded`/`Sharp`/`Pill`/`Bubble`), and Plan background (`Dots`/`Grid`/`Plain`); verify Language (`ไทย` ↔ `English`) and Animations switch work cleanly.
  - **Tasks tab**: verify Student mode, Task order, Draw with finger switches stay right-aligned on both desktop and mobile (`375px`), and Schedule & calendar controls have zero horizontal overflow.
  - **Connections tab**: verify Google Calendar and Notion cards look crisp in both Light and Dark mode with no hardcoded color clashes or double borders.
  - **Data tab**: verify `Account & sync` row, `Open history`, Backup/Restore buttons, and `Reset` → `ConfirmDialog` flow.
- Open a task's `NodePanel` to verify `ShapePicker` with `allowDefault={true}` (5 items) renders cleanly without crowding or overflow.
- Check mobile viewport (`375×812`) for zero horizontal scroll and comfortable touch ergonomics.

- [ ] **Step 4: Commit any polish fixes (if needed)**

```bash
git status
```
If visual verification required small spacing/contrast tweaks, commit them cleanly (`fix(settings): polish spacing and dark-mode contrast`).
