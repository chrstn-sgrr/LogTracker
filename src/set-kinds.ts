import type { Exercise, ExerciseType, SetEntry } from "./types";

/** What a set logs. Absent exercise types, and unknown exercises, log weight and reps. */
export type SetKind =
  | "weight_reps"
  | "bodyweight_reps"
  | "assisted_bodyweight"
  | "duration"
  | "distance_duration";

export function setKindOf(
  exercise: Pick<Exercise, "exerciseType"> | undefined,
): SetKind {
  const type: ExerciseType | undefined = exercise?.exerciseType;
  return type ?? "weight_reps";
}

/** Timed and distance exercises have no reps or load to progress on. */
export function isTimedKind(kind: SetKind): boolean {
  return kind === "duration" || kind === "distance_duration";
}

/** Whether a set holds anything worth keeping, which decides if removing it loses data. */
export function hasSetValues(set: SetEntry): boolean {
  return (
    set.reps > 0 || (set.seconds ?? 0) > 0 || (set.distanceM ?? 0) > 0
  );
}

/** Text typed as seconds ("90") or minutes and seconds ("1:30"); null when it is neither. */
export function parseSeconds(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  const clock = /^(\d{1,3}):([0-5]?\d)$/.exec(trimmed);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null;
}

/** "0:45", "1:30" and "1:05:00" from whole seconds. */
export function formatSeconds(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${minutes}:${rest}`;
}

/** Metres under a kilometre, otherwise kilometres to at most two decimals: "800 m", "5.25 km". */
export function formatDistance(metres: number): string {
  const m = Math.max(0, metres);
  if (m < 1000) return `${Math.round(m)} m`;
  const km = Math.round(m / 10) / 100;
  return `${km} km`;
}

/** Text typed as metres; null when it is not a number. */
export function parseMetres(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return 0;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
}
