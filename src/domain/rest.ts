export const DEFAULT_REST_SECONDS = 90;

/** Rest choices for the routine picker: 30s steps up to 5 minutes. */
export const REST_OPTIONS: number[] = Array.from(
  { length: 10 },
  (_, i) => (i + 1) * 30,
);

/** Seconds the +10 and -10 buttons move the rest end by. */
export const REST_ADJUST_SECONDS = 10;

/** Whole seconds left until `endsAt`, rounded up so 0 means the rest is over. */
export function restRemainingSeconds(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** End time after moving a running rest by `deltaSeconds`; null once it would be over. */
export function adjustedRestEnd(
  endsAt: number,
  deltaSeconds: number,
  now: number,
): number | null {
  const next = endsAt + deltaSeconds * 1000;
  return restRemainingSeconds(next, now) > 0 ? next : null;
}

export function formatRestDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** A rep range as shown to people: "8–12", "8+", "up to 12"; null when neither end is set. */
export function formatRepRange(min: number, max: number): string | null {
  if (min <= 0 && max <= 0) return null;
  if (min > 0 && max > 0) return min === max ? String(min) : `${min}–${max}`;
  return min > 0 ? `${min}+` : `up to ${max}`;
}

/** The one-line summary of an exercise's targets: "8–12 reps · 2:00 rest". */
export function formatTargets(min: number, max: number, restSeconds: number): string {
  const range = formatRepRange(min, max);
  return `${range ? `${range} reps` : "No rep range"} · ${formatRestDuration(restSeconds)} rest`;
}
