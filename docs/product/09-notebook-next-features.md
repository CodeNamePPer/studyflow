# Notebook (handwriting) — next features

Task spec for the handwritten notebook (`format = 'notebook'` notes). Implement in the order below; each item should be its own commit.

**Not in scope:** handwriting search / OCR.

## Before you start

- Read `AGENTS.md`: this Next.js version differs from what you know — check `node_modules/next/dist/docs/` before touching routing or config.
- Main code:
  - `src/components/notebook/engine/InkEngine.ts` — pointer input, camera, live drawing, lasso, eraser, gestures
  - `src/components/notebook/engine/NotebookDoc.ts` — pages, strokes, undo/redo (`History`), saving
  - `src/components/notebook/{NotebookView,NotebookCanvas,InkPage,Toolbar,ToolWheel,PageSorter}.tsx`
  - `src/lib/ink/*` — pure ink logic (model, stroke outline via perfect-freehand, hit testing, encode, history, order) + `ink.test.mts`
  - `src/store/useSettings.ts` — tool settings (`InkSettings`)
  - `src/lib/i18n/th.ts` — Thai strings: every new `t("...")` string needs a Thai entry
  - `supabase/migrations/20261201090000_notebooks.sql` — `notebook_pages` (strokes are one encoded text column, max 8,000,000 chars)
- Keep `src/lib/ink/*` pure (no `@/` imports) so `npm test` (`node --test`) can load it. Put new pure logic there and add tests.
- Every edit must go through `NotebookDoc` so it is undoable and saved; local (Dexie) and synced (Supabase) repositories must both keep working.
- Target devices: iPad Safari + Apple Pencil first, then Windows/Android pen, mouse, finger.

---

## 1. Export / share (PDF + image)

- "Export" button in the notebook header: **whole notebook as PDF**, **current page as PNG**.
- PDF: one PDF page per notebook page at the page's point size. Paper template + colour drawn underneath; ink drawn as **vector paths** (the perfect-freehand outline polygons), highlighter translucent and under pen.
- Pages imported from a PDF: embed the **original PDF page** (vector, not a screenshot) and draw ink on top. Suggested library: `pdf-lib` (`copyPages`/`embedPage`); `pdfjs-dist` is already used for reading only.
- Include text boxes and images (items 2 and 3) once they exist.
- Use `navigator.share({ files })` when available (iPad), otherwise download. File name = note title.
- Show progress for long notebooks; don't block the UI.

**Done when:** a 20-page notebook with an imported PDF exports in a few seconds, the PDF text stays selectable, and the ink looks the same as on screen.

## 2. Text box

- New tool "Text" (toolbar + tool wheel). Tap on a page → text box → type. Font size (S/M/L) and colour from the pen palette; Thai text must render correctly.
- Move, resize width, edit, delete. Selectable together with strokes by the lasso (see 4–5).
- Data: strokes are an encoded string, so add page **items** separately, e.g. an `items` jsonb column on `notebook_pages` (new migration + RLS same as the row) or a child table — your choice, explain it in the commit. Must sync and undo like strokes.

## 3. Insert image

- "Insert image" (file picker, paste from clipboard, drag-drop on desktop). Place on the current page, then move / resize (keep aspect ratio) / delete.
- Downscale large images (e.g. long side ≤ 2000 px, JPEG/WebP) before saving. Store binaries like PDFs (IndexedDB locally / Supabase Storage synced) — follow `PdfAsset` / `pdfStore.ts`, don't put base64 in the page row.

## 4. Copy / paste and duplicate

- Lasso selection: **Copy**, **Cut**, **Paste**, **Duplicate** (paste offset slightly). Paste works onto another page and another notebook (in-app clipboard is fine; Ctrl/⌘+C/X/V on keyboard).
- Page sorter: **Duplicate page** (with its strokes and items).
- All undoable.

## 5. Resize / rotate selection

- Selection box gets corner handles (scale, keep aspect ratio by default) and a rotate handle.
- Scale stroke points; scale stroke `size` too so lines keep their look. Text boxes/images inside the selection transform as well.
- Pure transform math in `src/lib/ink/` with tests.

## 6. Shape recognition ("draw and hold")

Like Apple Notes "draw and hold" / Procreate QuickShape.

- Pen or highlighter: draw a stroke and **hold still at the end** (~500 ms, movement under a few px, pen still down) → the stroke snaps to a clean shape and the user sees it change immediately.
- Shapes to recognise: **straight line**, **rectangle/square**, **circle/ellipse**, **triangle**, **arrow** (line + arrowhead), polyline/polygon if easy. If nothing matches well, leave the stroke as drawn.
- After snapping, **keep holding and move** the pen to adjust: line end follows the pen; rectangle/ellipse resizes. Holding Shift (keyboard) or a second finger on screen constrains: line to 15° steps, rectangle → square, ellipse → circle.
- Straight highlighter lines are the most important case (highlighting PDF text) — snap close-to-horizontal lines to exactly horizontal.
- Store the result as normal strokes (points sampled along the shape, constant pressure, square-ish corners) so nothing else in the data model changes. One undo step = back to the hand-drawn stroke, second undo = no stroke.
- Setting toggle "Shape recognition" (default on) in the tool options.
- Recognition logic pure in `src/lib/ink/shape.ts` with tests (lines, wobbly rectangles, circles, scribbles that must **not** match).

## 7. Ruler

Like the GoodNotes / Apple Notes ruler.

- Toolbar toggle shows a ruler over the canvas. Move it with one finger, rotate with two fingers; show the angle (snaps to 0/45/90°); cm (or mm) marks.
- Pen/highlighter strokes that start near the ruler's edge are **locked to that edge** (a straight line along the ruler); strokes elsewhere are normal.
- The ruler is a tool overlay, not saved into the page and not exported. It must not break palm rejection or the finger-draws setting.

## 8. Fix: the "tilt" claim

The Details panel says Apple Pencil tilt is supported, but `InkPoint` only stores x, y and pressure. Either remove "tilt" from that text (and its Thai entry), or actually use `tiltX/tiltY`/`altitudeAngle` (e.g. wider strokes when the pencil is tilted). Removing the claim is fine.

---

## For each item

- Thai strings in `th.ts`; buttons have `aria-label`/`title`; touch targets ≥ 36 px like the existing toolbar.
- Works with undo/redo, autosave, sync, and doesn't drop below 60 fps while drawing.
- `npm test`, `npm run lint` and `npm run build` pass.
