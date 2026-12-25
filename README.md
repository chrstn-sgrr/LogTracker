# LogTracker

A workout logger built with Expo and React Native. It runs on iOS, Android and
the web from one codebase.

- Log workouts set by set, with auto warmups and a readiness check-in.
- Plan routines as folders of days and start a workout from a day.
- Browse a bundled library of 288 exercises, each with a pose picture, and add your own. Timed, distance and assisted exercises log seconds, metres or assistance. Swap an exercise for one workout, keep a note on an exercise across routines, and start from full-body, upper/lower or push/pull/legs routines.
- Track bodyweight and see progress in volume and history.

All data is saved on the device (Expo's SQLite key-value store on iOS and
Android, local storage on the web), with workouts kept in one entry per year.
Signing in is optional. With the Clerk and Supabase keys set (see `.env.example`), a signed-in person's finished workouts, routines, custom exercises, notes, weigh-ins and settings sync through Supabase; without keys, or signed out, everything stays on the device.

## Run it

```bash
npm install
npm start          # Expo dev server; press i, a or w for iOS, Android or web
npm run web        # web only
```

The app uses `expo-document-picker`, `expo-file-system` and `expo-sharing`,
which Expo Go includes.

## Web app on Vercel

The web build runs on Vercel Hobby at its free `vercel.app` address. Every push
to `main` deploys production, and every pull request gets a preview. The build
command is `npm run build:web`, which exports the static web app and generates
its Workbox service worker; `vercel.json` rewrites the dynamic routes to their
static shells.

The project's environment variables are set for Production, Preview and
Development:

- `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` – the Clerk development instance's `pk_test` key
- `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` – the hosted Supabase project's URL and publishable key

Expo inlines `EXPO_PUBLIC_` values at build time, so after changing one, redeploy.
The Clerk development instance is set to restricted sign-up, because the
`vercel.app` address is public. Invite an account before it can sign in.

## Check it

```bash
npm run lint
npm run typecheck
npm test           # vitest
npm run build:web && npm run e2e   # Playwright journeys on the web build
```

CI runs the same three on every pull request and on pushes to `main`, and the
journeys on the web build in a separate job.

## Export and import your data

Settings, Your data:

- **Export data** saves a versioned JSON backup (`logtracker-backup-YYYY-MM-DD.json`).
  On the web it downloads; on iOS and Android it opens the share sheet.
- **Export history (CSV)** saves one row per done set (`logtracker-history-YYYY-MM-DD.csv`:
  date, day, exercise, set type, weight, unit, reps, seconds). It is for
  spreadsheets; only the JSON backup can be imported.
- Settings shows the date of the last export. The Log tab reminds you after 14
  days without one, counted from the oldest workout before a first export.
- **Share as text** on a finished workout opens the share sheet on phones and
  copies to the clipboard on the web.
- **Import data** reads a backup, validates it, shows what it holds and asks
  before replacing the data on the device. Backups from older app versions are
  migrated on import. A backup from a newer version is refused.

Record ids are UUIDs. Saved data from before that change is rewritten once, on
first launch of the new version, with every link kept.

## Layout

- `src/app/` – Expo Router screens
- `src/store/` – Zustand store: `index.ts` wires persistence, and `slices/` holds the session, routine, library and settings actions; `src/persistence.ts` – sanitizing, migrations and debounced saves
- `src/backup.ts` – export and import format; `src/export-csv.ts` – history CSV
- `src/domain/` – workout math by topic: history, sets and set types, warmups, readiness, recommendations, rest, exercise groups and workout times
- `e2e/` – Playwright journeys (start, log, finish, history) run by `npm run e2e`
- `scripts/import-workout-guide.mjs` – regenerates the exercise library
- `docs/` – design notes
