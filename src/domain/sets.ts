import { isWarmupSet } from "./set-types";
import { formatDistance, formatSeconds, hasSetValues } from "../set-kinds";
import type { SetKind } from "../set-kinds";
import type { Exercise, SessionExercise, SetEntry, Unit } from "../types";

/** Bodyweight exercises log reps; the set's weight is only the added load. */
export function isBodyweightExercise(
  exercise: Pick<Exercise, "exerciseType"> | undefined,
): boolean {
  return exercise?.exerciseType === "bodyweight_reps";
}

/** A target rep range; 0 means unset. */
export interface RepRange {
  min: number;
  max: number;
}

/** Ids of the exercises that log reps with an added load only. */
export function bodyweightExerciseIds(
  exercises: Pick<Exercise, "id" | "exerciseType">[],
): Set<string> {
  return new Set(
    exercises.filter((e) => isBodyweightExercise(e)).map((e) => e.id),
  );
}

export type SetProgress = "yellow" | "green" | "purple";

export interface SetHighlights {
  weight: SetProgress | null;
  reps: SetProgress | null;
}

/**
 * F1-style highlight tiers for the weight and reps boxes.
 * The tier compares volume (weight x reps) as extra reps at the previous
 * weight: +1 equivalent rep = green, +2 or more = purple, otherwise yellow.
 * Progressing sets highlight changed weight and increased reps; non-progressing
 * sets highlight whichever boxes changed (both when identical).
 * When last time reached the top of `range`, a heavier weight that stays in
 * the range is green. Bodyweight sets are judged by reps alone: +1 rep = green, +2 or more =
 * purple, and a changed added weight is only marked yellow.
 */
export function setHighlights(
  current: Pick<SetEntry, "weight" | "unit" | "reps" | "type">,
  previous: Pick<SetEntry, "weight" | "unit" | "reps" | "type">,
  bodyweight = false,
  range?: RepRange,
): SetHighlights {
  if (bodyweight) return bodyweightHighlights(current, previous);
  if (
    isWarmupSet(current) ||
    isWarmupSet(previous) ||
    current.weight <= 0 ||
    current.reps <= 0 ||
    previous.weight <= 0 ||
    previous.reps <= 0
  ) {
    return { weight: null, reps: null };
  }
  const currentWeight = convertWeight(
    current.weight,
    current.unit,
    previous.unit,
  );
  const gained =
    (currentWeight * current.reps - previous.weight * previous.reps) /
    previous.weight;
  const eps = 1e-9;
  const weightRaised = currentWeight > previous.weight * (1 + 1e-6);
  if (
    weightRaised &&
    range &&
    range.max > 0 &&
    previous.reps >= range.max &&
    current.reps >= Math.max(range.min, 1)
  ) {
    // The planned jump: last time reached the top of the range, so a heavier
    // weight that stays in the range is progress even though volume per rep drops.
    return {
      weight: "green",
      reps: current.reps !== previous.reps ? "green" : null,
    };
  }
  const tier: SetProgress =
    gained >= 2 - eps ? "purple" : gained >= 1 - eps ? "green" : "yellow";
  const weightChanged =
    Math.abs(currentWeight - previous.weight) > previous.weight * 1e-6;
  const repsChanged = current.reps !== previous.reps;
  if (tier !== "yellow") {
    return {
      weight: weightChanged ? tier : null,
      reps: current.reps > previous.reps ? tier : null,
    };
  }
  if (!weightChanged && !repsChanged) {
    return { weight: "yellow", reps: "yellow" };
  }
  return {
    weight: weightChanged ? "yellow" : null,
    reps: repsChanged ? "yellow" : null,
  };
}

function bodyweightHighlights(
  current: Pick<SetEntry, "weight" | "unit" | "reps" | "type">,
  previous: Pick<SetEntry, "weight" | "unit" | "reps" | "type">,
): SetHighlights {
  if (
    isWarmupSet(current) ||
    isWarmupSet(previous) ||
    current.reps <= 0 ||
    previous.reps <= 0
  ) {
    return { weight: null, reps: null };
  }
  const gained = current.reps - previous.reps;
  const weightChanged =
    Math.abs(
      convertWeight(current.weight, current.unit, previous.unit) -
        previous.weight,
    ) > 1e-6;
  const tier: SetProgress =
    gained >= 2 ? "purple" : gained === 1 ? "green" : "yellow";
  if (tier !== "yellow") {
    return { weight: weightChanged ? "yellow" : null, reps: tier };
  }
  if (!weightChanged && gained === 0)
    return { weight: "yellow", reps: "yellow" };
  return {
    weight: weightChanged ? "yellow" : null,
    reps: gained !== 0 ? "yellow" : null,
  };
}

type KindedSet = Pick<
  SetEntry,
  "weight" | "unit" | "reps" | "type" | "seconds" | "distanceM" | "assistance"
>;

/** Gain of at least this share over last time is the strongest tier. */
const BIG_GAIN = 0.1;

function moreIsBetter(current: number, previous: number): SetProgress {
  if (current >= previous * (1 + BIG_GAIN) - 1e-9 && current > previous)
    return "purple";
  return current > previous ? "green" : "yellow";
}

function lessIsBetter(current: number, previous: number): SetProgress {
  if (current <= previous * (1 - BIG_GAIN) + 1e-9 && current < previous)
    return "purple";
  return current < previous ? "green" : "yellow";
}

/**
 * Highlights for kinds that are not weight x reps. The two slots are the
 * set's first and second box: assistance and reps for assisted sets, seconds
 * alone (first box) for timed sets, distance and seconds for distance sets.
 * Progress is less assistance, more reps, longer holds, further, or the same
 * distance in less time.
 */
export function kindHighlights(
  current: KindedSet,
  previous: KindedSet,
  kind: SetKind,
): SetHighlights {
  const none: SetHighlights = { weight: null, reps: null };
  if (isWarmupSet(current) || isWarmupSet(previous)) return none;
  if (kind === "assisted_bodyweight") {
    if (current.reps <= 0 || previous.reps <= 0) return none;
    const assist = convertWeight(
      current.assistance ?? 0,
      current.unit,
      previous.unit,
    );
    const before = previous.assistance ?? 0;
    const assistChanged = Math.abs(assist - before) > 1e-6;
    const gained = current.reps - previous.reps;
    const repsTier: SetProgress =
      gained >= 2 ? "purple" : gained === 1 ? "green" : "yellow";
    if (!assistChanged && gained === 0)
      return { weight: "yellow", reps: "yellow" };
    return {
      weight: assistChanged ? (assist < before ? "green" : "yellow") : null,
      reps: gained !== 0 ? repsTier : null,
    };
  }
  if (kind === "duration") {
    const seconds = current.seconds ?? 0;
    const before = previous.seconds ?? 0;
    if (seconds <= 0 || before <= 0) return none;
    return { weight: moreIsBetter(seconds, before), reps: null };
  }
  if (kind === "distance_duration") {
    const metres = current.distanceM ?? 0;
    const beforeMetres = previous.distanceM ?? 0;
    const seconds = current.seconds ?? 0;
    const beforeSeconds = previous.seconds ?? 0;
    const distance =
      metres > 0 && beforeMetres > 0
        ? moreIsBetter(metres, beforeMetres)
        : null;
    let time: SetProgress | null = null;
    if (seconds > 0 && beforeSeconds > 0 && metres > 0 && beforeMetres > 0) {
      // A longer time over a longer distance is no regression, so only the
      // same or a shorter distance is compared on time.
      if (metres <= beforeMetres + 1e-6)
        time = lessIsBetter(seconds, beforeSeconds);
    }
    return { weight: distance, reps: time };
  }
  return none;
}

/**
 * Pairs the set at `index` with the previous session's set of the same kind
 * (warmup vs working) and order, so warmups don't shift working comparisons.
 */
export function matchingPrevSet(
  currentSets: SetEntry[],
  index: number,
  previousSets: SetEntry[] | undefined,
): SetEntry | null {
  const current = currentSets[index];
  if (!current || !previousSets) return null;
  const isWarmup = (s: SetEntry) => isWarmupSet(s);
  const kind = isWarmup(current);
  const order =
    currentSets.slice(0, index + 1).filter((s) => isWarmup(s) === kind).length -
    1;
  const matches = previousSets.filter((s) => isWarmup(s) === kind);
  return matches[order] ?? null;
}

/**
 * Display numbers for a card's sets: non-warmup sets count 1..n in order,
 * so warmups before them never shift the numbering. Warmups get null.
 */
export function workingSetNumbers(
  sets: Pick<SetEntry, "type">[],
): (number | null)[] {
  let next = 1;
  return sets.map((s) => (isWarmupSet(s) ? null : next++));
}

/** True when removing the exercise would lose a done set or a typed rep, time or distance. */
export function hasLoggedSets(entry: Pick<SessionExercise, "sets">): boolean {
  return entry.sets.some((s) => s.done || hasSetValues(s));
}

export const LB_PER_KG = 2.2046226218;

export function convertWeight(weight: number, from: Unit, to: Unit): number {
  if (from === to) return weight;
  return from === "kg" ? weight * LB_PER_KG : weight / LB_PER_KG;
}

/**
 * A set's load: the weight, or for bodyweight sets "+10 lb" and "+0 lb", never "0 lb".
 * Keeps two decimals because plates like 26.25 kg are typed that way.
 */
export function formatSetLoad(
  weight: number,
  unit: Unit,
  bodyweight: boolean,
): string {
  const text = formatWeight(Math.max(weight, 0), unit, 2);
  return bodyweight ? `+${text}` : text;
}

/** One set as text for lists: "135 lb × 8", "+10 lb × 6", "20 lb assist × 8", "1:30", "5 km in 28:30". */
export function formatSetSummary(set: KindedSet, kind: SetKind): string {
  switch (kind) {
    case "bodyweight_reps":
      return `${formatSetLoad(set.weight, set.unit, true)} × ${set.reps}`;
    case "assisted_bodyweight":
      return `${(set.assistance ?? 0) > 0 ? `${formatWeight(set.assistance ?? 0, set.unit)} assist` : "Unassisted"} × ${set.reps}`;
    case "duration":
      return formatSeconds(set.seconds ?? 0);
    case "distance_duration": {
      const parts: string[] = [];
      if ((set.distanceM ?? 0) > 0)
        parts.push(formatDistance(set.distanceM ?? 0));
      if ((set.seconds ?? 0) > 0) parts.push(formatSeconds(set.seconds ?? 0));
      return parts.join(" in ") || "—";
    }
    default:
      return `${formatWeight(set.weight, set.unit, 2)} × ${set.reps}`;
  }
}

/** Group digits by hand: Intl output varies by device locale and by Hermes build. */
function groupDigits(display: string): string {
  const [whole, fraction] = display.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction ? `${grouped}.${fraction}` : grouped;
}

/** A weight with up to `decimals` decimals and no trailing zeros, such as "26.25 kg" or "100 lb". */
export function formatWeight(weight: number, unit: Unit, decimals = 1): string {
  const scale = 10 ** decimals;
  const rounded = Math.round(weight * scale) / scale;
  return `${groupDigits(String(Number(rounded.toFixed(decimals))))} ${unit}`;
}

/** A total, such as a workout's volume or an estimated 1RM, in whole units: "3,549 lb". */
export function formatWholeWeight(weight: number, unit: Unit): string {
  return `${groupDigits(String(Math.round(weight)))} ${unit}`;
}

/** "legs" becomes "Legs"; only the first letter changes, so "Rear delts, upper back" keeps its own casing. */
export function sentenceCase(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The text shown in a weight box: up to two decimals, no trailing zeros, empty for 0. */
export function weightInputText(weight: number): string {
  return weight > 0 ? String(Math.round(weight * 100) / 100) : "";
}

/** A weight shown in another unit, to one decimal, so a blank box never hides a saved value. */
export function weightInUnit(weight: number, from: Unit, to: Unit): number {
  return Math.round(convertWeight(weight, from, to) * 10) / 10;
}

/** The set list with `set` back at `index`, clamped to the end. */
export function insertSetAt(
  sets: SetEntry[],
  set: SetEntry,
  index: number,
): SetEntry[] {
  const at = Math.min(Math.max(index, 0), sets.length);
  return [...sets.slice(0, at), set, ...sets.slice(at)];
}
