# TODO UNIVERSE

A manga-styled todo app. Each **universe** is a topic. Its tasks can be planned as a tree, a list or a calendar.

- **Tree**: tasks branch out from the Main node. A link means "do this first". With *Lock tasks* on (Settings → Tasks), a linked task waits until the one before it is done.
- **List**: Overdue, Today, Upcoming, No date and Done, with a quick-add box.
- **Calendar**: a week view (3 days on phones). Click a slot to add a task. Drag a task to move it, or drag its bottom edge to change its length. Your working hours are the unshaded part.
- **Task page**: status (To do, Doing, Done), date and start/end time, icon, color, card shape, attachments (Canva previews) and block notes (type `/`).

## Run it

```powershell
npm install
npm run dev
```

Then open http://localhost:3000.

## Customize

Open the gear icon to get Settings.

| Tab | What you can change |
| --- | --- |
| Look | Theme (Manga, Night, Sakura, Matcha), accent color (any color), card shape (rounded, sharp, pill, bubble), canvas background, animations (Lively, Subtle, Off) |
| Tasks | Lock order, working hours, default task length, week start, 12/24-hour clock |
| Connections | Google Calendar, Notion |
| Data | Download a backup, or restore one |

Each task can also override its color, shape and icon. Icons are [Lucide](https://lucide.dev), stored by name.

## Google Calendar (two-way)

1. In [Google Cloud Console](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com), create a project and enable the **Google Calendar API**.
2. In **OAuth consent screen**, choose External, then add your Google account under **Test users**.
3. In **Credentials**, create an **OAuth client ID** of type **Web application**. Add `http://localhost:3000` under **Authorized JavaScript origins**.
4. Paste the Client ID in Settings → Connections, or put it in `.env.local`:

   ```
   NEXT_PUBLIC_GOOGLE_CLIENT_ID=1234-abc.apps.googleusercontent.com
   ```

5. Press **Connect Google Calendar**.

What syncs:
- With **Sync automatically** on, adding, rescheduling, finishing or deleting a dated task updates its event. Finished tasks get a ✓ in the event title.
- **Sync now** sends dated tasks that aren't in your calendar yet.
- **Sync now** also pulls in edits made in Google Calendar.
- **Sync now** lists calendar events that aren't tasks, so you can import the ones you pick.

The sign-in lasts about an hour, after which you press Connect again. No secret or server is involved: the browser talks to Google directly.

## Notion import

1. Go to [notion.so/profile/integrations](https://www.notion.so/profile/integrations). Create an **internal** integration with "Read content".
2. Copy its **Internal Integration Secret** and paste it in Settings → Connections. You can also put it in `.env.local` as `NOTION_TOKEN=ntn_...`.
3. In Notion, open the database you want, then click **•••** → **Connections** and add your integration.
4. In the app, pick the database. Then choose which columns are the task name, status and date, and map each status value to To do, Doing or Done.

How imported tasks are organized:
- Imported tasks go under one tidy group node per database. The group is collapsed when there are many tasks.
- Importing again updates existing tasks instead of duplicating them.
- Page content (text, headings, lists, to-dos) can come along into the task notes.

The secret is only sent to this app's own server route (`/api/notion/*`), which calls Notion.

## Canva

Paste a Canva design link into a task's **Attachments** to get a live preview. If the preview is blank, open the design in Canva and set Share → Access to "Anyone with the link".

## Data

Data is saved in your browser (IndexedDB). Older data from the first version, with skill statuses and emoji icons, is migrated automatically.

The app only talks to the `Repository` interface in `src/lib/data/repository.ts`. To move to Supabase:

1. Apply `supabase/schema.sql` to your project.
2. Add `src/lib/data/supabase-repository.ts` that implements `Repository` with `@supabase/supabase-js`.
3. Return it from `getRepository()` in `src/lib/data/index.ts` when `NEXT_PUBLIC_DATA_BACKEND=supabase`.
4. Back up from the local app, then restore into the Supabase version.

## Stack

Next.js 16 (App Router), React 19, Tailwind CSS 4, React Flow, BlockNote, Dexie, Zustand, Motion, Lucide.
