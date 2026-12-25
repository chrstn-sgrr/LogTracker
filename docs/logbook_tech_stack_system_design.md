# LogTracker — Tech Stack and System Design

> **Project name:** LogTracker
> **Document type:** Combined Tech Stack and System Design
> **Status:** Draft 1.1 — workout-only scope
> **Purpose:** Define the technical direction for the LogTracker workout tracker and describe the implementation that currently exists so a developer or coding agent can work on it safely.

---

# 1. System Overview

LogTracker is a cross-platform mobile fitness application focused on fast, simple, and reliable workout logging.

The current product scope covers:

- Workout logging: sessions, exercises, sets, weight, repetitions, and completion
- Workout routines: folders of day templates that can start a workout session
- Exercise tracking with a seeded library of 288 exercises and user-created custom exercises
- Per-exercise configuration: machine brand, notes, rep-range target, rest time, and auto warmups
- Set types: working, warmup, drop set, AMRAP, failure, and back off
- Previous-performance comparison with yellow, green, and purple set highlights
- Readiness check-in with rule-based progression and reduction recommendations
- Bodyweight logging with a trend chart
- Basic progress history
- Settings: units (lb/kg), accent color, corner style, and the warmup scheme

Nutrition tracking — including food logging, calorie and macronutrient tracking, barcode scanning, and custom food creation — is **out of scope for LogTracker for now**.

The MVP does not include AI coaching; accounts (Clerk) are optional and signing in syncs workout data through Supabase. The architecture should remain able to add optional synchronization or more advanced intelligence without requiring a complete rewrite.

---

# 2. Architectural Goals

The system must prioritize:

1. **Offline-first logging**
   - Users must be able to log workouts without internet access.
   - Poor gym reception must not block normal app usage.
   - All current app state lives on the device.

2. **Fast interactions**
   - Common actions should update immediately.
   - Logging should never wait for a remote server response.

3. **Cross-platform support**
   - Android and iOS should share one primary codebase.
   - The app also exports as a static web build.
   - Platform-specific behavior should be used only where it improves usability.

4. **Simple maintenance**
   - The architecture should remain manageable for a solo developer.
   - Avoid unnecessary abstraction and enterprise-style complexity.

5. **Reliable local data**
   - Workout data, routines, custom exercises, bodyweight entries, and settings are persisted locally and survive reloads.
   - The 288 seeded exercises ship with the app and are rebuilt on load instead of being stored.

6. **Future extensibility**
   - The data model should continue to support workout feedback, subjective notes, and progression data.
   - Rule-based progression suggestions already exist and should be able to evolve without changing the core logging model.

---

# 3. Tech Stack

## 3.1 Current Application Stack

| Area | Technology | Purpose |
|---|---|---|
| Framework | React Native 0.86 | Build Android and iOS applications from one codebase |
| Tooling | Expo SDK 57 with npm | Native APIs, development server, and cloud build workflow |
| Language | TypeScript 6 (strict mode) | Type-safe application development |
| Navigation | Expo Router 57 with typed routes | File-based mobile navigation |
| UI | React Native components, NativeWind 4, Tailwind CSS 3, and a custom UI kit | Shared visual identity across platforms |
| Icons | `@expo/vector-icons` (Ionicons) | App and tab icons |
| Client state | Zustand 5 with `persist` middleware | Single application store hydrated from local storage |
| Persistence | `expo-sqlite/kv-store` on phones, `window.localStorage` on web | Versioned local snapshot split into entries (records, device values, one sessions entry per year) |
| Exercise library | `@bryllim/workout-guide` metadata, imported by script | Seeded exercise names and anatomy metadata |
| Testing | Vitest 5 | Unit tests for domain logic and store behavior |
| Lint and typecheck | Expo ESLint and `tsc --noEmit` | Code quality and type safety checks |
| Web output | Expo static web export with a Vercel rewrite config | Static web deployment |

## 3.2 Planned / Not Yet Installed

| Area | Candidate | Status |
|---|---|---|
| Record-level database | Expo SQLite tables | Not built; SQLite is used only as a key-value store for the versioned JSON snapshot |
| Accounts | Clerk (`@clerk/expo`, hosted authentication) | Built and optional: Settings has an Account section when `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` is set |
| Cloud sync | Supabase PostgreSQL with Row-Level Security | Client in `src/supabase.ts` when its keys are set; tables in `supabase/migrations`; signed-in sync in `src/sync/` (section 13.2) |
| Remote state | TanStack Query | Not installed; the sync reads the Zustand store and subscribes to it directly |
| Forms and validation | React Hook Form and Zod | Not installed; current forms use local component state |
| Secure storage | Expo SecureStore | Installed; holds Clerk's session token on phones |
| Component and end-to-end testing | React Native Testing Library, Maestro or Detox | Not configured |
| CI/CD and mobile builds | GitHub Actions and Expo Application Services | GitHub Actions runs lint, typecheck and tests; EAS not configured |

---

# 4. High-Level Architecture

```text
┌─────────────────────────────────────────────┐
│           Expo Router screens               │
│                                             │
│  Tabs: Log · History · Exercises · Settings │
│  Stack: workout, session, exercise, routine │
│         template, picker, new exercise      │
└──────────────────────┬──────────────────────┘
                       │ selects state and calls actions
                       ▼
┌─────────────────────────────────────────────┐
│         Zustand store (src/store/)          │
│                                             │
│  AppState hydrated from local storage       │
│  sessions · routines · exercises · settings │
│  bodyweight entries · active session        │
└────────┬──────────────────────────┬─────────┘
         │ pure helper calls        │ persist middleware
         ▼                          ▼
┌──────────────────────┐  ┌──────────────────────────────────┐
│ Domain logic         │  │ Persistence (src/persistence.ts) │
│ (src/domain/)        │  │ versioned snapshot · migration   │
│ volume · highlights  │  │ custom exercises only · sanitize │
│ warmups · readiness  │  └────────────────┬─────────────────┘
│ recommendations      │                   │ device adapter
└──────────────────────┘                   ▼
                            ┌──────────────────────────────────┐
                            │ Device storage (src/storage.ts)  │
                            │ expo-sqlite kv-store on phones   │
                            │ or window.localStorage on web    │
                            └──────────────────────────────────┘
```

The only network calls are Clerk's and, for a signed-in person with the Supabase keys set, the sync's (section 13.2). Signed out, or without keys, nothing leaves the device. A versioned JSON snapshot of sessions, the active session, routines, custom exercises, bodyweight entries, and settings is written through Zustand's `persist` middleware to the Expo SQLite key-value store on Android/iOS and `window.localStorage` on web, split into entries (see section 13.1). The 288 seeded exercises are not saved; they are rebuilt from the app bundle on load and merged ahead of restored custom exercises. A fresh install or cleared storage starts from defaults.

---

# 5. Project Structure

```text
src/
├── app/
│   ├── (tabs)/
│   │   ├── index.tsx          # Log: start/continue workout, last session, routines
│   │   ├── history.tsx        # Completed sessions
│   │   ├── exercises.tsx      # Exercise library and search
│   │   ├── settings.tsx       # Units, accent, corners, warmups, bodyweight
│   │   └── _layout.tsx        # Tab navigator
│   ├── workout/[id].tsx       # Active session logging, readiness, recommendations
│   ├── session/[id].tsx       # Completed session detail
│   ├── exercise/[id].tsx      # Exercise metadata
│   ├── folder/[id].tsx        # Routine detail: list and start day templates
│   ├── template/[id].tsx      # Day template editor
│   ├── routines.tsx           # Routine list and creation
│   ├── exercise-picker.tsx    # Modal exercise picker
│   ├── new-exercise.tsx       # Modal custom exercise creation
│   └── _layout.tsx            # Root stack and theme variables
├── components/
│   ├── readiness-sheet.tsx    # Readiness check-in modal
│   ├── live-exercise-card.tsx     # Exercise in the open workout: advice line, sets, More fold
│   ├── routine-day-exercise-card.tsx  # Exercise in a routine day editor
│   ├── finished-exercise-card.tsx # Read-only exercise in a finished workout
│   ├── set-row.tsx                # Re-exports the set rows in set-rows/, and the set box colour key
│   ├── exercise-sheets.tsx        # Set type picker
│   ├── exercise-targets.tsx       # Tappable rep range and rest line with its edit sheet, shared meta patch type
│   ├── exercise-card-header.tsx   # Name, move up/down, remove
│   ├── finish-summary-sheet.tsx   # Totals shown before a workout is saved
│   └── ui.tsx                 # Cards, sheets, buttons, inputs, segmented controls
├── domain/                    # Pure workout and recommendation logic, one module per topic; set-types.ts holds the set type rules
├── persistence.ts             # Versioned snapshot schema, migration, storage wrapper, debounced saves
├── backup.ts                  # Export and import file format
├── backup-files.ts            # Save and pick backup files (web download, native share sheet)
├── store-updates.ts           # Helpers for nested session and routine updates
├── use-flush-saves.ts         # Flushes pending saves when the app backgrounds
├── storage.ts                 # Web device adapter (local storage)
├── storage.native.ts          # Phone device adapter (SQLite kv-store, one-time copy from AsyncStorage)
├── record-stamps.ts           # updatedAt stamps and delete marks for every state change
├── storage-status.ts          # Newer-version write block, read by the banner and the sync
├── sync/                      # Signed-in sync: row mapping, merge, engine, Supabase client, runner
├── store/                     # Zustand store: index.ts wires persistence; slices/ holds the session, routine, library and settings actions
├── types.ts                   # Data types and constants
├── seed.ts                    # Builds seeded exercises from guide data
├── guide-exercises.ts         # Generated from @bryllim/workout-guide
├── theme.ts                   # Accent presets
├── constants.ts               # Base colors and text constants
├── uid.ts                     # UUID v4 id generator
├── test-support/              # Vitest stand-ins for native modules
├── domain.test.ts             # Domain unit tests
├── persistence.test.ts        # Migration, sanitizer and debounce tests
├── backup.test.ts             # Export and import tests
├── uid.test.ts                # Id generator tests
└── store.test.ts              # Store unit tests

scripts/
└── import-workout-guide.mjs   # Regenerates src/guide-exercises.ts
```

Conventions:

- Route files live only in `src/app/`; every file there maps to a screen or layout. The `[id]` files are dynamic routes.
- Components, pure logic, types, theme, and state live outside `src/app/`.
- The `@/*` path alias maps to `src/*`.
- The codebase is flat and practical. Do not create additional layers unless they solve a real problem.

---

# 6. Data Model and Domain Logic

## 6.1 Core Entities

The types are defined in `src/types.ts`.

```text
Routine (Folder)
  └── Day (TemplateWorkout)
        └── TemplateExercise
              └── TemplateSet (weight, unit, type)

Workout Session
  └── SessionExercise
        └── SetEntry (weight, unit, reps, done, type, jointPain, targetReps)
```

Supporting entities:

- `Exercise`: id, name, muscle group, custom flag, machine flag, equipment, primary and secondary muscles, creation time.
- `ReadinessCheckIn`: saved on a session and used by recommendation logic.
- `BodyweightEntry`: one entry per local day (`YYYY-MM-DD`), with weight and unit.
- `Folder`: a routine that groups day templates.
- `Session`: started/ended timestamps, exercises, and optional readiness check-in. The store tracks one active session id at a time.

A `SessionExercise` references its exercise by `exerciseId` and snapshots the per-exercise configuration from the routine day: machine brand, notes, rep-range target, rest seconds, and the auto-warmups flag. Starting a session from a template copies set weight, unit, and type, and resets reps and completion. Exercise names and muscle groups are looked up from the current exercise list.

Muscle groups are a fixed set: chest, back, legs, shoulders, arms, and core. Units are `lb` and `kg`.

## 6.2 Set Types

`SetType` supports six values:

| Type | Meaning |
|---|---|
| `working` | Standard working set |
| `warmup` | Excluded from volume and progression highlights |
| `dropset` | Lighter set right after a working set |
| `amrap` | As many reps as possible |
| `failure` | Taken to muscular failure |
| `backoff` | Lighter working set after the top set |

Warmup sets are excluded from volume calculations and from previous-performance highlights. All other set types count as working sets for volume and progression comparisons.

## 6.3 Warmups

The default warmup scheme is two steps: 50% of the working weight for 6–10 reps, then 80% for 2–6 reps. Users can edit the percent and target reps steps in Settings.

When an exercise has auto warmups enabled:

- Warmup sets are generated from the heaviest non-warmup working set.
- Weights are rounded to plates: 5 lb steps for pounds and 2.5 kg steps for kilograms.
- In a session, changing a working set's weight or type regenerates the warmup sets while preserving reps and completion by order.
- Starting a session from a template generates auto warmups for flagged exercises.

Manual warmups can also be added and typed like any other set, but they remain excluded from volume and highlights.

## 6.4 Previous Performance and Highlights

`lastPerformanceFor` finds the most recent earlier session containing the same exercise and normalized machine brand. Different brands progress separately, and an exercise without a brand only matches other brandless entries.

Set pairing (`matchingPrevSet`) matches sets of the same kind (warmup versus working) by order, so warmup sets do not shift working-set comparisons.

Highlights compare volume as equivalent repetitions gained at the previous weight, with weights converted to the same unit:

- Less than one equivalent rep gained: yellow.
- One or more equivalent reps gained: green.
- Two or more equivalent reps gained: purple.

Warmup sets, zero weights, and zero reps produce no highlights. Changing weight or reps without progressing highlights only the changed boxes in yellow; a set identical to the previous one highlights both boxes in yellow.

## 6.5 Readiness and Recommendations

A session can store a readiness check-in. The check-in answers are converted into a rule-based readiness status: ready, reduced, low, or unknown when no check-in exists.

`exerciseRecommendation` combines readiness, joint-pain flags, recent history, the exercise's muscle group, the rep-range target, and the current unit to produce an action and explanation:

- A joint-pain flag on any set produces a **reduce** suggestion: ease off about 10% and drop a set.
- No previous performance produces no action; the UI explains that history is needed to unlock suggestions.
- Severe soreness of the exercise's muscle group produces a **reduce** suggestion.
- Low readiness produces a **reduce** suggestion.
- Mild soreness or reduced readiness produces a **maintain** suggestion.
- If the previous session hit the rep target on every working set, or every working set improved over the session before when no target exists, the suggestion is to **progress**.
- Otherwise the suggestion is to repeat the previous session's weights.

Progression increments are 10 lb or 5 kg for legs, and 5 lb or 2.5 kg for all other muscle groups. Applying a suggestion updates working-set weights: progress adds the increment, maintain copies the matching previous weights, and reduce scales weights to 90% rounded to plates and removes the last working set when more than one exists.

## 6.6 Volume, Units, and Bodyweight

- Volume is the sum of `weight × reps` over completed working sets, converted to the display unit.
- Unit conversion uses 2.2046226218 pounds per kilogram.
- The selected unit applies to volume totals, the routine weight picker, and the bodyweight chart. Logged sets keep the unit they were entered in.
- Bodyweight is optional, one entry per day. Logging again on the same day replaces that day's entry; invalid or non-positive values are ignored.
- The bodyweight trend chart is drawn with React Native views from normalized chart points, not a charting library.

## 6.7 Rest Timer

The default rest time is 90 seconds. Per-exercise rest can be set in the routine day editor from 30 seconds to 5 minutes in 30-second steps. The timer starts when a set is marked done, uses the exercise's snapshotted rest time or the 90-second default, and counts down in a bar pinned above the bottom edge of the workout screen with -10 s, +10 s and Skip. The rest end time is stored as `restEndsAt`, so the countdown survives leaving the workout and a reload; finishing or discarding the workout clears it. A set marked done gives a light vibration; rest reaching zero vibrates and plays a short sound while the app is open (`expo-haptics`, `expo-audio`; the Vibration API on web). On iOS and Android a local notification is scheduled for the rest end under a fixed id and cancelled on Skip or a new rest; permission is asked when the first rest starts. The workout screen keeps the display awake (`expo-keep-awake`).

## 6.8 Exercise Library

- 288 seeded exercises are generated into `src/guide-exercises.ts` from the `@bryllim/workout-guide` manifest by `scripts/import-workout-guide.mjs`. The script also copies each exercise's 512 px pose picture to `assets/poses/` and generates `src/pose-images.ts`; the pictures are CC BY-SA 4.0, credited in Settings.
- Seeded IDs are `guide:<slug>`, stable across app versions.
- The import includes weight-and-rep and bodyweight-and-rep exercises, excludes stretches, and maps guide muscles to the six LogTracker muscle groups.
- Users can create custom exercises with a name, muscle group, and free-weight or machine equipment. Custom exercises appear alongside the seeded list.
- The picker groups exercises by muscle group, then by equipment (Dumbbell, Machine, Bodyweight, then other equipment alphabetically), with names sorted within each group. Search filters by exercise name.

---

# 7. State Management

`src/store/index.ts` exports one Zustand store, `useAppStore` (created by `createAppStore`), used directly by screens and components.

State held in the store:

- Exercise list (seeded plus custom exercises)
- Workout sessions, newest first
- Active session id (at most one active session)
- Settings: unit, accent id, rounded-corners flag, warmup scheme
- Bodyweight entries
- Routine folders and day templates

Store actions cover creating and editing exercises, starting and finishing or discarding sessions, adding and updating sets and session exercises, storing readiness, logging bodyweight, and managing folders, templates, template exercises, and template sets.

Persistence is wired into the store with Zustand's `persist` middleware. `src/persistence.ts` defines the storage key (`logtracker.state`), schema version 3 (version 2: record ids are UUIDs; version 3: updatedAt, deletedAt and positions), and the persisted snapshot: custom exercises, exercise notes (one per exercise, kept in every routine and workout) plus sessions, active session id, settings, bodyweight entries, folders, and templates. Seeded exercises are omitted by `selectPersistedState` and rebuilt by `mergePersistedState` on hydration, so the 288-entry seed library is never written to storage and cannot duplicate on load.

Version 3 saves the snapshot as separate entries: `logtracker.state` (records, plus the list of session years), `logtracker.state.device` (open workout, rest end, accent, corners) and `logtracker.state.sessions.<year>` (one per start year, rewritten only when one of its workouts changed; the main entry is written last). Writes stay off until the first read has finished and whenever a read failed; the banner says why, and Replace data lifts either block. Sessions, folders, routine days, custom exercises and weigh-ins carry `updatedAt` and `deletedAt`; a delete moves the record to the store's `trash`, so no view reads it, and the saved snapshot keeps it as a mark. Last and latest reads sort by start time, and days and exercises carry `position`. On phones an entry missing from SQLite is copied once from AsyncStorage.

`createVersionedStorage` wraps the device adapter from `src/storage.ts`. It validates the stored envelope: corrupt JSON or invalid shapes clear the bad key and fall back to defaults; snapshots older than the current version (including unversioned snapshots treated as version 0) run through `migratePersistedState` and are rewritten in the current format; snapshots from a newer schema version are ignored, a banner says changes are not saved, and further writes are skipped so that newer data is left untouched, until the person explicitly confirms Replace data on an import, which lifts the guard and saves the imported snapshot. Persisted fields are sanitized on load, so a malformed field resets to its default while valid records in the same snapshot remain. The Settings screen explains that data is saved locally.

---

# 8. Screens and Workout Flow

- **Log tab**: start an empty workout, create or open routines, continue the active workout, see the last completed session's volume, and view routine folders.
- **Routines**: create a routine folder; open a routine to create, rename, delete, or start day templates. Only one session can be active at a time; if a session is active, starting a day routes to the active session instead.
- **Day template editor**: edit the day name live, add exercises and sets, set weights and set types, edit rep-range targets, rest time, auto warmups, notes, and machine brand, and open the exercise picker.
- **Exercise picker**: reuse the same grouped exercise list in session or template mode; selecting an exercise adds it and returns.
- **Workout screen**: shows session volume, an optional "How are you feeling today?" check-in prompt that becomes the readiness summary once answered, today's recommendations with Apply actions, pinned rest bar, per-exercise cards with set rows, previous performance, and finish or discard controls. Finishing with no completed sets asks for confirmation. Discarding asks for confirmation and deletes the session.
- **Exercise detail**: read-only metadata for seeded and custom exercises.
- **History tab and session detail**: list completed sessions and open a read-only detail view. Completed sessions keep their ended timestamp and snapshot configuration; they are not editable after finishing.
- **Settings tab**: accent color, corner style, warmup generator, set box color key, units, bodyweight log and chart, storage notice, and library credits.
- **Exercises tab**: search exercises, open exercise detail, or create a custom exercise.

---

# 9. Design System Direction

LogTracker uses a dark-first interface built with NativeWind classes and components in `src/components/ui.tsx`.

- Base palette: zinc backgrounds, with `#09090b` as the app background, `#18181b` as surface, and a low-contrast line color.
- Accent color is a runtime CSS variable (`--accent-rgb`) with six presets: Lime (default), Amber, Orange, Rose, Violet, and Sky.
- Corner style is switchable between Sharp (default) and Rounded, implemented with radius CSS variables applied at the root layout.
- Shared components include cards, sheets, buttons, inputs, segmented controls, empty states, labels, titles, and confirm dialogs.

The design should prioritize:

- Readability during workouts
- Large tap targets
- Fast numeric entry
- Clear distinction between previous and current performance
- Minimal visual clutter
- Useful dark mode
- One-handed interaction where practical

The target remains roughly 90% shared interface and 10% platform-specific adaptation for gestures, haptics, safe areas, keyboard behavior, and navigation transitions.

---

# 10. Error Handling

Current client-side behavior:

- Invalid or missing route records show a plain "not found" message and leave the user on the screen.
- Bodyweight input rejects non-positive or non-numeric values.
- Rep input strips non-digits; empty values become zero.
- Finishing a workout with no completed sets and discarding a workout both require confirmation.
- Changing settings or sets updates the store synchronously and schedules a local snapshot write; a failed sync never touches that path.

Local persistence behavior:

- Corrupt, unreadable, or invalid stored data is cleared or reset field by field on load while valid records in the same snapshot are preserved. The next state change writes a clean snapshot.
- Outdated snapshots are migrated to the current schema version and written back. Snapshots written by a newer schema version are ignored and left untouched rather than overwritten blindly.
- A failed write keeps typed values in the store, and the next state change retries it. A failed read, a missing year entry or a newer-version snapshot turns saving off so stored data is never overwritten; the "Changes are not saved" banner says which, and Replace data lifts it. A banner for a failed write is not implemented yet.

Cloud sync (section 13.2) follows these rules:

- Local records stay on a sync failure; the sync retries later at growing intervals and never blocks logging.
- Unsynchronized local data is kept if the authentication session expires, and syncing resumes after sign-in.

---

# 11. Testing Strategy

The current automated test suite uses Vitest 5 and covers these files:

- `src/domain.test.ts`: previous-performance lookup and brand separation, unit conversion and volume, rest options and formatting, chart point layout, set highlights, previous-set matching, warmup generation, readiness scoring and recommendations, exercise grouping, and weight formatting.
- `src/persistence.test.ts`: version 2 id migration, malformed-record tolerance, and debounced saves.
- `src/storage-v3.test.ts`: version 3 migration from a real version 2 snapshot, entry sizes, the load gate, the newer-version block, delete marks, ordering and positions.
- `src/backup.test.ts`: export and import round trip, version 1 backup migration, and rejection of invalid files.
- `src/uid.test.ts`: UUID formatting.
- `src/sync/sync.test.ts`: row mapping round trips from the migrated version 2 fixture, the merge rules (newer wins, delete marks, one weigh-in per day), and the engine against a stand-in server: first sign-in, open workouts, offline retries, refused rows, account switch, sign-out and import.
- `src/store.test.ts`: building routines and templates, starting sessions from templates, warmup generation and sync, readiness and joint-pain storage, template snapshot behavior, accent presets, corner toggle, bodyweight logging rules, and versioned persistence (reload round-trip with seed-exercise exclusion, version 0 and unversioned migration, corrupt-data reset, malformed-field fallback, and newer-version handling).

There are no component, screen, or end-to-end tests yet. Keep unit tests focused on pure domain logic and store transitions; add component or end-to-end coverage when a change needs behavior that unit tests cannot see.

Required local checks from `AGENTS.md`:

```bash
npm run lint
npm run typecheck
npm test
```

---

# 12. Development and Deployment Workflow

Local development uses npm and the Expo development server:

```bash
npm install
npm start              # Expo dev server
npm run web            # web
npm run android        # Android device or emulator
npm run ios            # iOS simulator (macOS)
npm run lint
npm run typecheck
npm test
npm run build:web      # static web build and Workbox service worker in dist/
npm run e2e            # Playwright journeys on that build
```

- No environment variable is required to build locally. `.env.example` lists the optional names (`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_KEY`); real values live in the git-ignored `.env.local`. Without them the app runs signed out and without a Supabase client, which is how CI runs.
- The Vercel web build reads the same three names from the Vercel project's environment variables, set for Production, Preview and Development. Production and previews use the Clerk development instance's `pk_test` key and the hosted Supabase project's URL and publishable key. Expo inlines `EXPO_PUBLIC_` values at build time, so changing one needs a redeploy.
- Vercel Hobby hosts the web app at its free `vercel.app` address. Every push to `main` deploys production and every pull request gets a preview. The Clerk development instance is set to restricted sign-up, so only invited accounts can create one; the `vercel.app` address is public and the Clerk CLI does not allow a production instance on it.
- The web build is a static export (`npm run build:web` runs `expo export -p web` then `workbox generateSW workbox-config.js`). `public/manifest.json` and generated icons make it installable from `src/app/+html.tsx`, which registers `/sw.js`. The service worker precaches the HTML shells, JavaScript, CSS, `Ionicons` font, non-pose PNGs (including React Navigation header icons) and the rest sound; pose pictures (9.4 MB) cache on first view without a time limit. `vercel.json` rewrites each dynamic route (`/workout/:id`, `/session/:id`, `/exercise/:id`, `/folder/:id`, `/template/:id`) to its generated static shell, serves `/sw.js` and `/sw-extra.js` with `no-cache` headers, and rewrites other unmatched paths to `/`. New service workers wait and `UpdateBanner` offers **Reload** only when no workout is open. On web, `requestPersistentStorageOnce()` calls `navigator.storage.persist()` once per browser after a finished workout. Local data persists across a refresh on the same origin.
- EAS build config, the iOS bundle identifier, and the Android package name are not configured yet.
- Original native folders are generated by Expo Continuous Native Generation and should not be edited by hand; configure native behavior in `app.json` and config plugins.

---

# 13. Future Direction

## 13.1 Local Persistence

Local persistence is built: a versioned JSON snapshot (schema version 3, key `logtracker.state` plus device and per-year session entries) is written through Zustand's `persist` middleware to the Expo SQLite key-value store on phones and local storage on the web, debounced about 500 ms after the last state change and flushed when the app goes to the background or the page hides. It covers sessions, the active session id, routines (folders and day templates), custom exercises, bodyweight entries, and settings. The 288 seeded exercises are excluded from the saved state and rebuilt from the app bundle on hydration, so seed IDs stay stable without duplicating or storing seed records.

The persistence layer lives in `src/persistence.ts` with the device adapters in `src/storage.ts` (web) and `src/storage.native.ts` (phones). It includes schema versioning, a migration entry point for older snapshots, validation and safe reset for corrupt or invalid fields, and a guard that ignores and does not overwrite snapshots from newer schema versions, or data that could not be read, unless an explicit Replace data import lifts it. The running rest's end time (`restEndsAt`) is persisted with an open workout; other temporary UI state remains in screen components.

Expo SQLite is used today only as a key-value store; SQL tables remain a candidate if records need relational queries, per-record updates, or cloud-sync operation logs. That change can keep the same store actions and data types.

## 13.2 Optional Cloud Sync and Accounts

Accounts use Clerk. Sign-in is optional, lives in Settings, and logging works signed out. The app uses Clerk's hosted authentication, which works in Expo Go; Clerk's native components need a development build and are not used. On the web build, Clerk's sign-in and sign-up modals replace the hosted browser session.

A Supabase client exists in `src/supabase.ts`, created only when the Supabase URL, the Supabase publishable key and the Clerk key are all set. It sends Clerk's session token with every request (supabase-js `accessToken`), so `supabase.auth` is unavailable by design. Supabase trusts the Clerk development instance as a third-party provider, and Clerk's session claims carry `role=authenticated`. The sync below reads and writes the tables. The original technical direction still guides it:

- Clerk sessions as the identity for Supabase requests (connected; Supabase's own sign-ups and anonymous sign-ins are off)
- Supabase PostgreSQL with Row-Level Security for user-owned records (see below)
- Client-generated UUIDs, local-first writes, pending operation queues, controlled retry/backoff, and `updated_at`-based conflict resolution
- Soft deletion and append-only treatment of completed sessions where practical
- TanStack Query for remote state and sync status
- Expo SecureStore for authentication tokens (already used by Clerk's token cache)
- HTTPS-only traffic, server-side validation, and no service-role keys in the app

### Sync

Signing in is what turns sync on; it runs only with the Clerk and Supabase keys set and a person signed in. `src/sync/` holds it: `rows.ts` maps records to table rows and back, `merge.ts` applies downloaded records, `engine.ts` decides what to download and upload, `supabase-client.ts` talks to Supabase, and `sync-runner.tsx` starts it from Clerk's sign-in, returning to the app and regaining the network.

What syncs: finished workouts, routines and their days, custom exercises, exercise notes, weigh-ins, the unit and the warmup steps. What never uploads: built-in exercises (they ship with the app), the open workout and its rest timer, the accent and the corners. A workout uploads once finished. The version 3 snapshot format is unchanged.

- **Rules.** The newer `updatedAt` wins per record, without restamping a downloaded copy; the database also refuses an older copy. A delete mark travels like any edit and moves the record to the trash on the other device, and a later edit can bring a deleted record back. Two weigh-ins on one day keep the newer and mark the other deleted. The unit and warmup steps carry no timestamp in the snapshot, so the sync stamps them when it sees them change; a device that never customized them does not overwrite the account's.
- **When.** A sync downloads, then uploads. It runs on launch, when the app returns to the front or the network returns, on sign-in, three seconds after a change that has something to upload, and on Sync now. It waits for the snapshot to be read and stays off while the not-saved banner shows. Logging never waits for it: a failure keeps local data and retries after 5 s, 10 s, 20 s and so on, up to five minutes.
- **What this device knows.** Per account, a separate storage key (`logtracker.sync.account.<user id>`) keeps, for each table, the newest `server_updated_at` read (the next download starts two minutes before it, so a late commit is not missed), the `updatedAt` last uploaded or downloaded for each record (a record uploads when its own differs), and the last sync time. `logtracker.sync.device` names the account that last synced on this device. Losing either only costs a re-read.
- **Accounts.** The first sign-in on a device that never synced merges both ways. A device last synced with another account asks: add its workouts to the new account, or replace them with the account's (the open workout stays). Signing out keeps the data on the device and warns when changes have not uploaded. Replace data while signed in (an import) restamps the imported records, so the import becomes the account's data.
- **Account card.** Settings shows the last sync time, Syncing, an offline or error line with Try again, and Sync now. Signed out, it says signing in backs up and syncs.
- **Limits.** A row the database refuses for its data (a check or type error) is skipped and counted on the card, and the rest still upload. Older app versions may drop fields they do not know when they edit a record.

### Database

`supabase/` holds the migrations and pgTAP tests (`supabase/tests/database`). Seven tables hold one record type each, with sets nested inside the workout's JSON: `sessions`, `routine_folders`, `routine_days`, `custom_exercises`, `exercise_notes`, `bodyweight_entries` and `user_settings`. Every row has `user_id` (default: the token's `sub`, the Clerk user id), `updated_at`, `deleted_at` (a delete is a mark; `user_settings` has none, it is never deleted) and `server_updated_at`, and the primary key starts with `user_id`.

- Row Level Security is on for every table. A signed-in user reads, adds and changes only rows whose `user_id` equals their token's `sub`; there is no delete policy and no grant to `anon`.
- `private.guard_sync_row` runs before every write: it skips a copy older than the stored one, refuses `updated_at` more than five minutes ahead and stamps `server_updated_at`.
- Run `npm run db:test` (needs the Supabase CLI's local database, `supabase db start`, and Docker or Podman) to run the policy tests; `npm run db:types` regenerates `src/sync/database.types.ts` from a full local stack (`supabase start`).

Tailscale remains only a private development and staging aid, never a production user dependency.

## 13.3 Workout Intelligence

Rule-based readiness scoring and progression recommendations already exist. Future optional enhancements may include:

- Conservative, moderate, and aggressive progression styles
- Per-set feedback such as perceived difficulty or repetitions in reserve
- Recovery suggestions and exercise substitution recommendations
- Natural-language workout notes and historical performance analysis
- Optional premium subscription features

If natural-language processing is added, a hybrid approach should keep the rule-based engine and app-controlled wording in charge:

```text
Structured workout data
          ↓
Rule-based progression engine
          ↓
Optional LLM interpretation for free-text notes
          ↓
Structured recommendation
          ↓
Application-controlled wording
```

The LLM should not directly control the workout. Premium intelligence must remain optional and must not reduce the free logging experience.

---

# 14. Initial Technical Decisions

| Decision | Choice |
|---|---|
| Mobile framework | React Native with Expo |
| Language | TypeScript in strict mode |
| Navigation | Expo Router with typed routes |
| UI styling | NativeWind 4 and Tailwind CSS 3 with a custom UI kit |
| Client state | Zustand 5 with `persist` middleware |
| Local persistence | Expo SQLite key-value store on phones, local storage on web; versioned JSON snapshot (schema version 3) split into entries; seeded exercises excluded |
| Accounts and backend | Optional Clerk sign-in; signed-in workout data syncs through Supabase tables with RLS |
| Exercise library | Generated from `@bryllim/workout-guide` plus custom exercises |
| Set types | Working, warmup, dropset, AMRAP, failure, backoff |
| Progression advice | Rule-based from readiness, joint pain, rep target, and history |
| Testing | Vitest unit tests for domain, store, and versioned persistence |
| Web output | Expo static export with Vercel rewrite |
| Architecture | Flat Expo Router screens with pure domain helpers |
| MVP AI support | None |
| Nutrition scope | Out of scope for now |

---

# 15. Open Technical Decisions

The following should be finalized as the app grows:

- Whether and when durable records move from the versioned JSON snapshot to SQLite tables or another record-level store
- Whether to keep the custom bodyweight chart or adopt a charting library
- Background sync on Android and iOS: sync runs only while the app is open
- Live updates between devices (Supabase Realtime) and deleting cloud data from the app
- Analytics and crash-reporting providers
- Subscription platform for any future premium tier
- Minimum supported Android and iOS versions
- Whether full workout history is always stored locally or loaded on demand
- EAS build profiles, and Apple/Android app identifiers
- Component and end-to-end testing tooling

---

# 16. Final System Principle

> LogTracker must remain fast and useful during a workout, regardless of connectivity. The user should interact with the local app first; any persistence or synchronization happens quietly in the background.

The architecture should support the product philosophy:

> **Log quickly, track accurately, and get out of the user's way.**
