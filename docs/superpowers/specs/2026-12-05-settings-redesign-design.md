# Settings Content Redesign — Design Specification

**Date:** 2026-12-05  
**Status:** Approved by user  
**Scope:** Redesign the inner layout, tab chrome, controls, and section content of Settings (`SettingsDialog` + shared controls + integration cards) to match StudyFlow's **Highlighter on Paper** design system and the craft of `Sidebar`, `TodayView`, and `HistoryDrawer`.

---

## 1. Intent & Why

The current `SettingsDialog.tsx` feels visually disconnected from the rest of StudyFlow:
- Its heavy black-pill sticky tab bar (`bg-ink text-paper` with `-mx-5 -mt-4` negative-margin hacks) clashes with the quiet two-level paper surfaces (`bg-desk`, `bg-paper`, `bg-sunken`) used everywhere else.
- Every setting stacks vertically (heading above full-width control), reading like a raw HTML form instead of a calm, scannable productivity app.
- Shared controls (`Toggle`, `Segmented`) look thick and hard-bordered compared to the refined 34px nav pills and hairline dividers in `Sidebar.tsx` and `TodayView.tsx`.
- `GoogleCalendarSection` and `NotionSection` use hardcoded light-mode colors (`#e8f0fe`, `#1a73e8`, `#22b573`) and nested borders that break visual consistency, especially in Dark mode.
- Information hierarchy has rough edges: "Reset appearance and task settings" sits at the bottom of the Appearance tab without confirmation, and Account/Sync has no presence or link from Settings.

**Success looks like:** Opening Settings feels like it was designed by the same hand as `Sidebar.tsx`, `TodayView.tsx`, and `HistoryDrawer.tsx` — calm, scannable, tactile, immediately responsive to theme/accent changes, and clean at every viewport from 360px mobile to desktop.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Keep the existing single-column modal footprint (`Dialog size="lg" fixedHeight`, `sm:max-w-2xl`) while upgrading the tab bar to clean **Underline Tabs** pinned cleanly below the dialog header.
- Redesign all 4 tabs (`Appearance`, `Tasks`, `Connections`, `Data`) using StudyFlow's **Grouped Surface Cards** (`bg-desk` scroll body + `rounded-[10px] border border-line bg-paper divide-y divide-line` cards) and **horizontal label/control rows**.
- Add tactile visual previews for Appearance settings (compact live preview card, mini Theme cards, real Highlighter marker swatches, Plan canvas pattern tiles).
- Upgrade `Toggle`, `Segmented`, and `ShapePicker` in `src/components/ui/Pickers.tsx` so they match StudyFlow's modern tactile tokens across every screen that uses them.
- Align `GoogleCalendarSection` and `NotionSection` with semantic CSS variables (no hardcoded hex status/icon colors) and clean card structure.
- Move **Reset preferences** to the `Data` tab behind a `ConfirmDialog`, and add a quiet **Account & Sync** status shortcut row in `Data` linking to `/login`.

### Non-Goals
- Do **not** convert Settings into a full-page route (`/settings`) or a two-pane modal (user explicitly chose Option B: single-column dialog).
- Do **not** change any data schemas, Zustand store shapes (`useSettings`, `useUI`), persistence keys, OAuth/Google Calendar sync logic, Notion API routes, or backup file format.
- Do **not** move Clerk sign-in/sign-out forms out of `/login` (`AccountView.tsx`).
- Do **not** introduce new third-party UI libraries.

### Anti-Goals
- No loud colors, gradients, or decorative illustrations (violates *One Accent Rule* and *Highlighter on Paper*).
- No ALL CAPS micro-labels (Thai doesn't support uppercase; `docs/product/06-design-system.md` explicitly avoids ALL CAPS).
- No nested double-bordered cards inside cards.
- No regressions to touch targets (`44×44px` coarse pointer rule in `globals.css`), keyboard navigation, focus-visible rings, or `data-motion="off"` / `prefers-reduced-motion`.

---

## 3. Approaches Considered

| Approach | Summary | Trade-off | Decision |
|---|---|---|---|
| **A. Two-Pane Workspace Modal** | `max-w-3xl` dialog with `bg-sunken` left nav rail (matching `Sidebar`) + `bg-paper` right content pane | Needs a bespoke dialog shell separate from `Dialog.tsx`; larger footprint | Not picked |
| **B. Single-Column Dialog + Underline Tabs + Redesigned Content** | Keep `Dialog size="lg" fixedHeight`, pin Underline Tabs below header, redo inner content with `bg-desk` + grouped `bg-paper` cards, horizontal rows, visual pickers, and upgraded controls | Less horizontal room if tab count grows beyond 4–5, but minimal shell churn and identical mental model on mobile & desktop | **Selected by user** |
| **C. Slide-Over Settings Drawer** | Right-hand `500px` drawer matching `HistoryDrawer.tsx` | Tight width for Notion 3-column mapping and status mapping rows | Not picked |

---

## 4. Detailed Design (Option B)

### 4.1 Dialog Frame & Pinned Underline Tabs
- **`src/components/ui/Dialog.tsx`**:
  - Add two optional props (100% backwards-compatible for all other dialogs):
    - `subheader?: ReactNode` — rendered directly between the modal header (`border-b border-line`) and the scrollable body, so tab bars never scroll away or require negative-margin sticky hacks.
    - `bodyClassName?: string` — optional class override for the scrollable body (defaults to `"px-5 py-4"`), allowing Settings to use `bg-desk px-5 py-4` while keeping other dialogs unchanged on `bg-paper`.
  - When `subheader` is provided, omit the bottom border on the header (`border-b-0`) so the header + underline tab bar read as one unified `bg-paper` top chrome separated from `bg-desk` by a single `border-b border-line` at the bottom of the tab bar.
- **Underline Tabs in `SettingsHost`** (`src/components/settings/SettingsDialog.tsx`):
  - Keep `SettingsTab = "look" | "tasks" | "connections" | "data"` unchanged.
  - 4 tabs with Lucide icons (`size={15}`, `strokeWidth={1.85}` active `2.1`):
    1. `look` — `Palette` — `Appearance`
    2. `tasks` — `SlidersHorizontal` — `Tasks`
    3. `connections` — `Plug` — `Connections` (shows a subtle `h-1.5 w-1.5 rounded-full bg-success` indicator dot if Google Calendar is connected or Notion token is active)
    4. `data` — `Database` — `Data`
  - Visual style: horizontal `role="tablist"` inside `subheader`, `px-5`, `gap-1`, `overflow-x-auto`. Each tab button is `relative flex shrink-0 items-center gap-1.5 px-2.5 py-2.5 text-[13.5px] transition-colors`.
  - Active indicator: `motion.span layoutId="settings-tab-line"` positioned `absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-ink` with `transition={{ duration: 0.22, ease: [0.32, 0.72, 0, 1] }}`.
  - Keyboard accessibility: support Left/Right arrow keys on the `tablist` to switch tabs smoothly, plus `aria-controls` / `role="tabpanel"` wiring.
  - Tab panel transition: subtle crossfade (`opacity: 0 → 1`, `duration: 0.14`) keyed on `settingsTab`; disabled automatically when `data-motion="off"`.

### 4.2 Inner Layout Primitives (Scoped to Settings)
Create small, clean local primitives inside `SettingsDialog.tsx` (or `src/components/settings/SettingsPrimitives.tsx` if cleaner):
- **`SettingGroup`**:
  - Optional `title` (`text-[12.5px] font-medium text-muted px-1 mb-1.5`, sentence case — no ALL CAPS) and optional `tone="danger"` for the Reset section.
  - Card container: `overflow-hidden rounded-[10px] border border-line bg-paper divide-y divide-line`.
- **`SettingRow`** (for compact horizontal rows):
  - Default layout (`layout="inline"`): `flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4`.
  - Always-inline variant (`layout="switch"`): `flex items-center justify-between gap-4 px-4 py-3.5` (keeps toggles right-aligned even on mobile!).
  - Stacked variant (`layout="stack"`): `space-y-3 px-4 py-3.5` (for visual pickers like Theme cards, Highlighter swatches, ShapePicker, Plan background tiles).
  - Left text block: `title` (`text-[14px] font-medium leading-snug text-ink`) + optional `hint` (`mt-0.5 text-[12.5px] leading-relaxed text-muted`).

### 4.3 Tab Content Specifications

#### Tab 1: Appearance (`look`)
1. **Live Mini-Preview Banner** (top of tab, above first group):
   - A compact (`~88px` tall) `rounded-[10px] border border-line overflow-hidden` preview surface rendered with `.canvas-bg` + `data-bg={s.canvasBg}`.
   - Inside it sits a miniature interactive-free sample task card styled with `shape-${s.defaultShape}`, `border border-line bg-paper px-3.5 py-2.5 shadow-ink-sm`, showing:
     - A small date/status label highlighted with the real `.highlight` CSS class (so changing Highlighter color immediately updates the marker stroke).
     - Sample task title (e.g. localized `"Review lecture notes"` / `"ทบทวนโน้ตเลกเชอร์"`) and a subtle accent left-bar / active dot.
   - Purely visual (`aria-hidden="true"`), zero layout shift across shape/theme changes.
2. **Group: Theme & Accent**
   - **Mode (`layout="stack"`)**: 3 visual mini-cards (`grid-cols-3 gap-2.5`) for `Light`, `Dark`, `Match device`:
     - Each card shows a miniature UI wireframe (`h-12 rounded-[6px] border`) colored for light (`#f6f6f4` + `#ffffff` card + `#1d1e22` bars), dark (`#121316` + `#1a1b1f` card + `#ececee` bars), or a diagonal/vertical 50-50 light+dark split for `Match device`, each with a tiny live highlighter bar (`bg-accent`).
     - Below the thumbnail: label + crisp active indicator (`border-ink ring-1 ring-ink/15` + `Check` icon or `bg-accent` dot).
   - **Highlighter (`layout="stack"`)**: 5 tactile marker swatch pills (`Yellow`, `Green`, `Pink`, `Blue`, `Orange`) in a responsive flex-wrap / grid row. Each pill renders an angled marker bar (`-skew-x-6` colored with `isDark ? h.dark : h.light`) next to the color name, with `border-ink bg-sunken/70` when selected.
3. **Group: Plan view**
   - **Card shape (`layout="stack"`)**: Uses upgraded `ShapePicker` (`rounded`, `sharp`, `pill`, `bubble`), laid out evenly (`grid-cols-4 gap-2`).
   - **Plan background (`layout="stack"`)**: 3 visual pattern tiles (`grid-cols-3 gap-2.5`) for `Dots`, `Grid`, `Plain`. Each tile renders a real `.canvas-bg` preview box (`h-11 rounded-[6px] border border-line`) with `data-bg={id}` plus its label underneath.
4. **Group: General**
   - **Language (`layout="inline"`)**: Upgraded `Segmented` (`English` | `ไทย`).
   - **Animations (`layout="switch"`)**: Upgraded `Toggle` (`checked={s.motion !== "off"}`, `onChange={(on) => s.set({ motion: on ? "subtle" : "off" })}`), with hint noting OS reduced-motion is always respected.

*(Note: The Reset button is removed from the bottom of Appearance and moved cleanly to Data.)*

#### Tab 2: Tasks (`tasks`)
1. **Group: Workspace**
   - **Student mode (`layout="switch"`)**: `Toggle` — "Show subjects, classes and exams" + existing hint about subjects staying saved as projects.
   - **Lock task order (`layout="switch"`)**: `Toggle` — "Lock tasks until earlier ones are done" + existing hint about linked tasks showing a lock.
   - **Draw with finger (`layout="switch"`)**: `Toggle` bound to existing `s.inkFingerDraws` — "Let a finger draw in notebooks. When off, fingers scroll and zoom while stylus draws."
2. **Group: Schedule & calendar**
   - **Working hours (`layout="inline"`)**: Compact time range pair (`<input type="time">` for `dayStart` and `dayEnd`, `tabular` class, `w-[104px]`, separated by an en-dash `–` in `text-muted`).
   - **Default task length (`layout="inline"`)**: Upgraded `Segmented` (`15m`, `30m`, `1h`, `1.5h`, `2h`) with `tabular`.
   - **Week starts on (`layout="inline"`)**: Upgraded `Segmented` (`Monday`, `Sunday`).
   - **Clock (`layout="inline"`)**: Upgraded `Segmented` (`24-hour`, `12-hour`).

#### Tab 3: Connections (`connections`)
Both `GoogleCalendarSection.tsx` and `NotionSection.tsx` are refactored to use the exact same card grammar as `SettingGroup`:
- Outer card: `overflow-hidden rounded-[10px] border border-line bg-paper`.
- Header (`flex items-center gap-3 px-4 py-3.5`):
  - Icon container: `grid h-9 w-9 shrink-0 place-items-center rounded-[8px] border border-line bg-sunken text-ink` (removes hardcoded `#e8f0fe` / `#1a73e8`).
  - Title (`text-[14.5px] font-semibold text-ink`) + description (`text-[12.5px] text-muted`).
  - Semantic status pill on right:
    - Connected: `inline-flex items-center gap-1.5 rounded-full bg-success/12 px-2.5 py-0.5 text-[11.5px] font-medium text-success` with `h-1.5 w-1.5 rounded-full bg-success`.
    - Not connected: `inline-flex items-center gap-1.5 rounded-full bg-sunken px-2.5 py-0.5 text-[11.5px] font-medium text-muted`.
- Body (`border-t border-line px-4 py-3.5 space-y-3.5`):
  - Collapsible setup instructions rendered inside `rounded-[8px] border border-line/80 bg-desk/80 px-3.5 py-3 text-xs leading-relaxed text-ink/85` (replaces `bg-ink/5`).
  - When connected (Google Calendar): `Toggle` for `Sync automatically` sits cleanly in a subtle `rounded-[8px] bg-desk/60 px-3 py-2` row or separated by `border-line`; Calendar ID input uses upgraded `inputClass`; Sync/Disconnect buttons align cleanly (`Sync now` primary, `Disconnect` subtle ghost/danger hover).
  - External events import box & Notion database picker/mapping: use `rounded-[8px] border border-line bg-desk/50` instead of harsh nested full-weight `rounded-xl` cards, and use the upgraded `Segmented` in `NotionMapping`.
  - **Preserve 100% of existing behavior**: OAuth Client ID fallback to `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, sync, import external events, Notion session-only token, database search, column/status mapping, and content import toggle.

#### Tab 4: Data (`data`)
1. **Group: Account & sync**
   - Single `SettingRow` (`layout="inline"`):
     - Uses `useAuth()` and `syncConfigured`.
     - Shows signed-in email + live sync status (`Everything is saved to your account` / `Syncing…` / `Offline`), or `"Local only"` + `"Sign in to sync across devices"` when signed out, or `"Local storage"` when sync isn't configured.
     - Right action: when `syncConfigured`, a quiet `Button` (`size="sm" variant="paper"`) labeled `Account` or `Sign in` that calls `closeSettings()` and `router.push("/login")`.
2. **Group: History & backup**
   - **History (`layout="inline"`)**: Label + hint ("View recent changes and restore previous versions from the last 30 days.") + right button `Open history` (`closeSettings()` → `openHistory()`).
   - **Backup & restore (`layout="inline"`)**: Label + hint ("Everything is saved in this browser. Download a JSON copy or restore from a file.") + right action buttons `Download` and `Restore` (keeping hidden `<input type="file">` and existing `ConfirmDialog` for restore).
3. **Group: Reset** (`tone="danger"`)
   - **Reset preferences (`layout="inline"`)**: Label + hint ("Restore appearance, task, and calendar preferences to defaults. Your tasks, notes, and connections won’t be touched.") + right button (`border-danger/25 bg-danger/10 text-danger hover:bg-danger/15` matching `AccountView.tsx` Sign out button style) labeled `Reset`.
   - Clicking `Reset` opens a `ConfirmDialog` ("Reset preferences?") before calling `s.reset()` and firing `toast(t("Settings reset to defaults"), "success")`.

### 4.4 Shared Control Upgrades (`src/components/ui/Pickers.tsx`)
Because `Toggle` and `Segmented` are used only in Settings and Integrations, and `ShapePicker` is used in Settings and `NodePanel`:
- **`Toggle`**:
  - Keep exact prop signature (`checked`, `onChange`, `label`, `hint`) and add optional `compact?: boolean` (or allow empty label when embedded inside `SettingRow` — even cleaner: expose a standalone `Switch` primitive `Switch({ checked, onChange, ariaLabel, id })` and compose `Toggle` on top of `Switch` so `SettingRow` can render its own consistent typography while `GoogleCalendarSection` / `NotionSection` keep working seamlessly!).
  - Visual craft: track `h-[22px] w-10 rounded-full transition-colors duration-150` (`bg-ink/20` unchecked, `bg-ink` checked), thumb `h-[18px] w-[18px] rounded-full bg-paper shadow-[0_1px_2px_rgb(0_0_0/0.18)] transition-transform duration-150` (`translate-x-[2px]` → `translate-x-[20px]`), proper `role="switch"` + `aria-checked`, `focus-visible` ring.
- **`Segmented`**:
  - Keep exact prop signature (`value`, `onChange`, `options`, `label`) + optional `size?: "sm" | "md"`.
  - Visual craft: container `inline-flex items-center rounded-[8px] border border-line/80 bg-sunken p-0.5`, each button `relative rounded-[6px] px-2.5 py-1 text-[13px] font-medium transition-colors` (active: `bg-paper text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06)] ring-1 ring-inset ring-ink/[0.06]`, inactive: `text-muted hover:text-ink`).
- **`ShapePicker`**:
  - Keep exact prop signature (`value`, `onChange`, `allowDefault`).
  - Visual craft: each option is a crisp card button (`rounded-[8px] border px-2.5 py-2`) containing a clean mini task card silhouette (`h-7 w-11 border border-line bg-paper` with tiny inner horizontal ink bars and a 2px accent bar) + `11.5px` label. Active state: `border-ink bg-sunken/70 text-ink`; inactive: `border-line/70 bg-paper text-muted hover:border-ink/30 hover:text-ink`.
- **`inputClass`**:
  - Refine focus styling to `focus:border-ink/40 focus:ring-2 focus:ring-focus/20` (avoiding jarring border-less jump while keeping AA visibility).

### 4.5 Localization (`src/lib/i18n/th.ts`)
- Reuse existing Thai translation keys wherever copy is unchanged.
- Add Thai translations for every new label/hint introduced (section group titles like `Theme & accent`, `Plan view`, `General`, `Workspace`, `Schedule & calendar`, `Account & sync`, `History & backup`, `Reset`, `Connected`, `Not connected`, `Draw with finger`, `Reset preferences`, `Settings reset to defaults`, sample preview task title, etc.).
- Keep tone concise, friendly, and natural Thai matching existing `th.ts`.

---

## 5. Responsive, Accessibility & Motion Constraints
- **Viewports:** Must render cleanly without horizontal overflow at `360px`, `375px`, `768px`, `1024px`, and `1440px`.
- **Mobile (`< 640px`):** Dialog docks as a bottom sheet (`rounded-t-xl`, `h-[85dvh]`), underline tabs scroll smoothly horizontally if needed without clipping, `layout="switch"` rows stay side-by-side, `layout="inline"` rows stack cleanly if controls are wide.
- **Touch targets:** Existing coarse-pointer 44×44px CSS in `globals.css` applies automatically to `role="tab"`, `role="switch"`, `role="radio"`, and `button`.
- **Accessibility:** Proper `role="tablist"` / `role="tab"` / `role="tabpanel"` with arrow-key support, `role="switch"` on switches, `aria-label` on time inputs and radiogroups, AA contrast in both Light and Dark themes.
- **Motion:** Honor `html[data-motion="off"]` and `prefers-reduced-motion: reduce`; keep transitions crisp (`140–220ms`, `cubic-bezier(0.32, 0.72, 0, 1)`).

---

## 6. Approved Product Calls (Confirmed by User)
1. **Include `Draw with finger` (`inkFingerDraws`)** in `Tasks` → `Workspace`.
2. **Include `Account & sync` shortcut row** at the top of `Data` linking to `/login` (handling `!syncConfigured`, `loading`, `local`, and `signed-in` across `idle`/`syncing`/`offline`/`error` + `pending`).
3. **Move `Reset preferences` to `Data`** with a `ConfirmDialog` safety guard and success toast.
4. **Convert `Motion` to an `Animations` `Toggle` (`Switch`)** while preserving `motion: "subtle" | "off"` in `useSettings`.

---

## 7. Left to the Implementation Plan / Builder
- Exact file splitting (whether `SettingGroup` / `SettingRow` / `AppearancePreview` live in `SettingsDialog.tsx` or small helper files under `src/components/settings/`).
- Exact Tailwind spacing tweaks verified visually in both Light and Dark mode at desktop (`1280px`) and mobile (`375px`) viewports via browser inspection.
- Running existing test suite (`npm test` / typecheck / lint) and visual verification after implementation.
