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

## Data, accounts and sync

- **Signed out:** everything is saved in this browser (IndexedDB). Data from the first version (skill statuses, emoji icons) is migrated automatically.
- **Signed in** (Account page, email link, no password):
  - Data lives in Supabase and syncs between devices in real time.
  - A per-user browser cache keeps the app fast and lets you keep working offline.
  - Changes made offline wait in a queue and are sent when you're back online.
  - If the same task is edited on two devices, the newer edit wins.
- **First sign-in on a device** that already has tasks: StudyFlow offers to copy them into your account. The browser copy stays as a backup.

Setup: copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Without them the app runs local-only.

Database:
- `supabase/migrations/` holds the schema.
- Every table has Row Level Security, so each user can only read and change their own rows.
- A task can only belong to one of your own projects.
- `supabase/schema.sql` is the longer-term draft for the MVP (subjects, notes, events).

Code map:
- `src/lib/data/repository.ts`: the storage interface.
- `dexie-repository.ts`: local-only storage.
- `synced-repository.ts`: cache, outbox and realtime.
- `src/components/auth/AuthProvider.tsx`: picks local or synced storage based on sign-in.

## Stack

Next.js 16 (App Router), React 19, Tailwind CSS 4, React Flow, BlockNote, Dexie, Zustand, Motion, Lucide.
