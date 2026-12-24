export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "17:05" under an hour, "1:02:03" from an hour on. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const ss = String(seconds).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${ss}`
    : `${minutes}:${ss}`;
}

/** "HH:MM" on a 24-hour clock, or null when the text is not a valid time. */
export function parseClockTime(
  text: string,
): { hours: number; minutes: number } | null {
  const match = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? { hours, minutes } : null;
}

export function formatClockTime(timestamp: number): string {
  const d = new Date(timestamp);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * New start and end for a finished workout from two typed clock times. Both
 * land on the start's day; an end earlier than the start means it ran past
 * midnight. Returns null when either text is not a time.
 */
export function resolveWorkoutTimes(
  startedAt: number,
  startText: string,
  endText: string,
): { startedAt: number; endedAt: number } | null {
  const start = parseClockTime(startText);
  const end = parseClockTime(endText);
  if (!start || !end) return null;
  const day = new Date(startedAt);
  const at = (hours: number, minutes: number, dayOffset = 0) =>
    new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate() + dayOffset,
      hours,
      minutes,
    ).getTime();
  const nextStart = at(start.hours, start.minutes);
  let nextEnd = at(end.hours, end.minutes);
  if (nextEnd < nextStart) nextEnd = at(end.hours, end.minutes, 1);
  return { startedAt: nextStart, endedAt: nextEnd };
}
