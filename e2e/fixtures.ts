import type { Page } from "@playwright/test";

export const STORAGE_KEY = "logtracker.state";

/** Clears saved data by opening the app once with empty storage, then reloads it. */
export async function openFreshApp(page: Page) {
  await page.goto("/");
  await page.evaluate((key) => window.localStorage.removeItem(key), STORAGE_KEY);
  await page.reload();
}

const DAY = 86_400_000;

/**
 * Three finished workouts over two weeks, with fixed times so the History
 * list has real weeks, days and totals to show. Saved in the earlier layout,
 * which the app migrates on load.
 */
export function historySnapshot(now: number) {
  const workout = (id: string, daysAgo: number, dayName: string, weight: number) => {
    const startedAt = now - daysAgo * DAY;
    return {
      id,
      startedAt,
      endedAt: startedAt + 45 * 60_000,
      dayName,
      exercises: [
        {
          id: `${id}-bench`,
          exerciseId: "guide:bench-press",
          sets: [0, 1, 2].map((i) => ({
            id: `${id}-set-${i}`,
            weight,
            unit: "lb",
            reps: 8,
            done: true,
            type: "working",
          })),
        },
      ],
    };
  };
  return {
    version: 2,
    state: {
      exercises: [],
      sessions: [
        workout("w3", 1, "Upper A", 165),
        workout("w2", 4, "Lower A", 185),
        workout("w1", 9, "Upper A", 155),
      ],
      activeSessionId: null,
      restEndsAt: null,
      unit: "lb",
      accentId: "lime",
      roundedCorners: false,
      warmupScheme: [{ percent: 50, reps: "6-10" }],
      bodyweightEntries: [],
      folders: [],
      templateWorkouts: [],
    },
  };
}

/** Saves a snapshot and reloads, so the app opens with that history. */
export async function seedSnapshot(page: Page, snapshot: unknown) {
  await page.goto("/");
  await page.evaluate(
    ([key, json]) => window.localStorage.setItem(key, json),
    [STORAGE_KEY, JSON.stringify(snapshot)] as const,
  );
  await page.reload();
}
