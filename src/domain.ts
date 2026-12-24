import { MUSCLE_GROUPS } from "./types";
import { formatDistance, formatSeconds, hasSetValues, isTimedKind } from "./set-kinds";
import type { SetKind } from "./set-kinds";
import type {
  Exercise,
  MuscleGroup,
  ReadinessCheckIn,
  SetEntry,
  Session,
  SessionExercise,
  Unit,
} from "./types";

/** Brands compare case-insensitively, ignoring extra whitespace. */
export function normalizeBrand(brand?: string): string {
  return (brand ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Sessions by start time, newest first, whatever order the array holds them
 * in (an import or a sync can deliver any order). An array already in order
 * is returned as is, so the common case costs one pass.
 */
export function newestFirst<T extends { startedAt: number }>(sessions: T[]): T[] {
  for (let i = 1; i < sessions.length; i += 1) {
    if (sessions[i].startedAt > sessions[i - 1].startedAt) {
      return sessions.slice().sort((a, b) => b.startedAt - a.startedAt);
    }
  }
  return sessions;
}

/** The finished workout that started most recently. */
export function latestFinishedSession(sessions: Session[]): Session | undefined {
  return newestFirst(sessions).find((s) => s.endedAt !== null);
}

/**
 * Returns the most recent session exercise (with at least one done set;
 * an exercise that was only planned or skipped is not last time)
 * for `exerciseId` and `machineBrand`, optionally ignoring sessions
 * started at or after `beforeStartedAt` (used to exclude the session
 * currently being logged). Different brands progress separately;
 * brandless only matches brandless.
 */
export function lastPerformanceFor(
  exerciseId: string,
  sessions: Session[],
  beforeStartedAt?: number,
  machineBrand?: string,
): SessionExercise | null {
  const wanted = normalizeBrand(machineBrand);
  for (const session of newestFirst(sessions)) {
    if (beforeStartedAt !== undefined && session.startedAt >= beforeStartedAt) {
      continue;
    }
    const entry = session.exercises.find(
      (e) =>
        e.exerciseId === exerciseId && normalizeBrand(e.machineBrand) === wanted,
    );
    if (entry && entry.sets.some((set) => set.done)) {
      return entry;
    }
  }
  return null;
}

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
    current.type === "warmup" ||
    previous.type === "warmup" ||
    current.weight <= 0 ||
    current.reps <= 0 ||
    previous.weight <= 0 ||
    previous.reps <= 0
  ) {
    return { weight: null, reps: null };
  }
  const currentWeight = convertWeight(current.weight, current.unit, previous.unit);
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
    current.type === "warmup" ||
    previous.type === "warmup" ||
    current.reps <= 0 ||
    previous.reps <= 0
  ) {
    return { weight: null, reps: null };
  }
  const gained = current.reps - previous.reps;
  const weightChanged =
    Math.abs(convertWeight(current.weight, current.unit, previous.unit) - previous.weight) >
    1e-6;
  const tier: SetProgress =
    gained >= 2 ? "purple" : gained === 1 ? "green" : "yellow";
  if (tier !== "yellow") {
    return { weight: weightChanged ? "yellow" : null, reps: tier };
  }
  if (!weightChanged && gained === 0) return { weight: "yellow", reps: "yellow" };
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
  if (current >= previous * (1 + BIG_GAIN) - 1e-9 && current > previous) return "purple";
  return current > previous ? "green" : "yellow";
}

function lessIsBetter(current: number, previous: number): SetProgress {
  if (current <= previous * (1 - BIG_GAIN) + 1e-9 && current < previous) return "purple";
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
  if (current.type === "warmup" || previous.type === "warmup") return none;
  if (kind === "assisted_bodyweight") {
    if (current.reps <= 0 || previous.reps <= 0) return none;
    const assist = convertWeight(current.assistance ?? 0, current.unit, previous.unit);
    const before = previous.assistance ?? 0;
    const assistChanged = Math.abs(assist - before) > 1e-6;
    const gained = current.reps - previous.reps;
    const repsTier: SetProgress =
      gained >= 2 ? "purple" : gained === 1 ? "green" : "yellow";
    if (!assistChanged && gained === 0) return { weight: "yellow", reps: "yellow" };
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
      metres > 0 && beforeMetres > 0 ? moreIsBetter(metres, beforeMetres) : null;
    let time: SetProgress | null = null;
    if (seconds > 0 && beforeSeconds > 0 && metres > 0 && beforeMetres > 0) {
      // A longer time over a longer distance is no regression, so only the
      // same or a shorter distance is compared on time.
      if (metres <= beforeMetres + 1e-6) time = lessIsBetter(seconds, beforeSeconds);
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
  const isWarmup = (s: SetEntry) => s.type === "warmup";
  const kind = isWarmup(current);
  const order =
    currentSets.slice(0, index + 1).filter((s) => isWarmup(s) === kind)
      .length - 1;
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
  return sets.map((s) => (s.type === "warmup" ? null : next++));
}

/** True when removing the exercise would lose a done set or a typed rep, time or distance. */
export function hasLoggedSets(entry: Pick<SessionExercise, "sets">): boolean {
  return entry.sets.some((s) => s.done || hasSetValues(s));
}

export type RoutineDayAction = "continue" | "start" | "blocked";

/**
 * What a routine day's button does: Continue only for the day the open
 * workout started from, Start when nothing is open, and blocked when a
 * different (or free-form) workout is open and must be finished first.
 */
export function routineDayAction(
  activeSession: Pick<Session, "templateId"> | null | undefined,
  templateId: string,
): RoutineDayAction {
  if (!activeSession) return "start";
  return activeSession.templateId === templateId ? "continue" : "blocked";
}

/** Total volume (weight x reps) over completed working sets, converted to `unit`. */
export function sessionVolume(session: Session, unit: Unit): number {
  let volume = 0;
  for (const entry of session.exercises) {
    for (const set of entry.sets) {
      if (set.done && set.type !== "warmup") {
        volume += convertWeight(set.weight, set.unit, unit) * set.reps;
      }
    }
  }
  return volume;
}

export const LB_PER_KG = 2.2046226218;

export function convertWeight(weight: number, from: Unit, to: Unit): number {
  if (from === to) return weight;
  return from === "kg" ? weight * LB_PER_KG : weight / LB_PER_KG;
}

/** A set's load: the weight, or for bodyweight sets "+10 lb" and "+0 lb", never "0 lb". */
export function formatSetLoad(
  weight: number,
  unit: Unit,
  bodyweight: boolean,
): string {
  const text = formatWeight(Math.max(weight, 0), unit);
  return bodyweight ? `+${text}` : text;
}

/** One set as text for lists: "135 lb × 8", "+10 lb × 6", "20 lb assist × 8", "1:30", "5 km in 28:30". */
export function formatSetSummary(
  set: KindedSet,
  kind: SetKind,
): string {
  switch (kind) {
    case "bodyweight_reps":
      return `${formatSetLoad(set.weight, set.unit, true)} × ${set.reps}`;
    case "assisted_bodyweight":
      return `${(set.assistance ?? 0) > 0 ? `${formatWeight(set.assistance ?? 0, set.unit)} assist` : "Unassisted"} × ${set.reps}`;
    case "duration":
      return formatSeconds(set.seconds ?? 0);
    case "distance_duration": {
      const parts: string[] = [];
      if ((set.distanceM ?? 0) > 0) parts.push(formatDistance(set.distanceM ?? 0));
      if ((set.seconds ?? 0) > 0) parts.push(formatSeconds(set.seconds ?? 0));
      return parts.join(" in ") || "—";
    }
    default:
      return `${formatWeight(set.weight, set.unit)} × ${set.reps}`;
  }
}

export function formatWeight(weight: number, unit: Unit): string {
  const rounded = Math.round(weight * 10) / 10;
  const display = rounded % 1 === 0 ? String(rounded) : rounded.toFixed(1);
  const [whole, fraction] = display.split(".");
  // Manual grouping: Intl output varies by device locale and by Hermes build.
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${fraction ? `${grouped}.${fraction}` : grouped} ${unit}`;
}

/** Number of workouts that logged this exercise, for the delete warning. */
export function countSessionsUsing(
  sessions: Session[],
  exerciseId: string,
): number {
  return sessions.filter((s) =>
    s.exercises.some((e) => e.exerciseId === exerciseId),
  ).length;
}

/** When the routine day was last finished, or null if it never was. */
export function lastDoneAt(
  sessions: Session[],
  templateId: string,
): number | null {
  let latest: number | null = null;
  for (const s of sessions) {
    if (s.templateId !== templateId || s.endedAt === null || !hasDoneSet(s)) continue;
    if (latest === null || s.endedAt > latest) latest = s.endedAt;
  }
  return latest;
}

/** Short relative day label for a routine day's last-done line. */
export function formatDaysAgo(timestamp: number, now: number = Date.now()): string {
  const startOfDay = (t: number) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const days = Math.round((startOfDay(now) - startOfDay(timestamp)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

export const DEFAULT_REST_SECONDS = 90;

export interface WarmupStep {
  percent: number;
  reps: string;
}

export const DEFAULT_WARMUP_SCHEME: WarmupStep[] = [
  { percent: 50, reps: "6-10" },
  { percent: 80, reps: "2-6" },
];

export function roundWarmupWeight(weight: number, unit: Unit): number {
  const step = unit === "lb" ? 5 : 2.5;
  return Math.max(step, Math.round(weight / step) * step);
}

export interface GeneratedWarmup {
  weight: number;
  unit: Unit;
  targetReps?: string;
}

/** Generate warmup sets from a working weight and scheme, rounded to plates. */
export function generateWarmups(
  workingWeight: number,
  unit: Unit,
  scheme: WarmupStep[],
): GeneratedWarmup[] {
  if (workingWeight <= 0) return [];
  return scheme
    .filter((s) => Number.isFinite(s.percent) && s.percent > 0)
    .map((s) => ({
      weight: roundWarmupWeight((workingWeight * s.percent) / 100, unit),
      unit,
      targetReps: s.reps.trim() || undefined,
    }));
}

/** Heaviest non-warmup set with a positive weight. */
export function heaviestWorkingSet<
  T extends Pick<SetEntry, "weight" | "unit" | "type">,
>(sets: T[]): T | null {
  let best: T | null = null;
  for (const set of sets) {
    if (set.type === "warmup" || set.weight <= 0) continue;
    if (
      !best ||
      convertWeight(set.weight, set.unit, best.unit) > best.weight
    ) {
      best = set;
    }
  }
  return best;
}

export function readinessScore(
  readiness: ReadinessCheckIn | null | undefined,
): number | null {
  if (!readiness) return null;
  let score = 0;
  score += readiness.sleep === "poor" ? -2 : readiness.sleep === "good" ? 1 : 0;
  score +=
    readiness.soreness === "severe" ? -2 : readiness.soreness === "mild" ? -1 : 0;
  score +=
    readiness.nutrition === "missed"
      ? -2
      : readiness.nutrition === "partial"
        ? -1
        : 0;
  score += readiness.preWorkoutMeal ? 0 : -1;
  score += readiness.stress === "high" ? -1 : 0;
  return score;
}

export type ReadinessStatus = "ready" | "reduced" | "low" | "unknown";

export function readinessStatus(
  readiness: ReadinessCheckIn | null | undefined,
): ReadinessStatus {
  const score = readinessScore(readiness);
  if (score === null) return "unknown";
  if (score >= 0) return "ready";
  if (score >= -2) return "reduced";
  return "low";
}

export function progressionIncrement(
  muscleGroup: MuscleGroup | undefined,
  unit: Unit,
): number {
  const lower = muscleGroup === "legs";
  return unit === "lb" ? (lower ? 10 : 5) : lower ? 5 : 2.5;
}

export type RecommendationAction = "progress" | "maintain" | "reduce";

export interface ExerciseRecommendation {
  action: RecommendationAction | null;
  title: string;
  detail: string;
}

function hitProgressionTarget(
  previousEntry: SessionExercise,
  beforePreviousEntry: SessionExercise | null,
  targetRepMin: number,
  targetRepMax: number,
  kind: SetKind,
): boolean {
  // Bodyweight and assisted sets log reps with no load to reach.
  const bodyweight = kind !== "weight_reps";
  const working = previousEntry.sets.filter((s) => s.type !== "warmup");
  if (
    working.length === 0 ||
    working.some(
      (s) => !s.done || s.reps <= 0 || (!bodyweight && s.weight <= 0),
    )
  ) {
    return false;
  }
  // Double progression: with a range, weight goes up only once every working
  // set reaches the top of it; with only a minimum, reaching that is enough.
  const goal = targetRepMax > 0 ? Math.max(targetRepMax, targetRepMin) : targetRepMin;
  if (goal > 0) {
    return working.every((s) => s.reps >= goal);
  }
  if (!beforePreviousEntry) return false;
  const before = beforePreviousEntry.sets.filter((s) => s.type !== "warmup");
  if (before.length === 0) return false;
  return working.every((set, i) => {
    const prev = before[i];
    if (!prev || prev.reps <= 0 || (!bodyweight && prev.weight <= 0)) {
      return false;
    }
    const highlights =
      kind === "assisted_bodyweight"
        ? kindHighlights(set, prev, kind)
        : setHighlights(set, prev, bodyweight);
    return (
      highlights.weight === "green" ||
      highlights.weight === "purple" ||
      highlights.reps === "green" ||
      highlights.reps === "purple"
    );
  });
}

function timedRecommendation(
  previousEntry: SessionExercise,
  kind: SetKind,
): ExerciseRecommendation {
  const working = previousEntry.sets.filter((s) => s.type !== "warmup");
  const finished =
    working.length > 0 &&
    working.every((s) => s.done && ((s.seconds ?? 0) > 0 || (s.distanceM ?? 0) > 0));
  if (!finished) {
    return {
      action: "maintain",
      title: "Repeat last session",
      detail: "Not every set was finished last time. Match it first.",
    };
  }
  const longest = Math.max(...working.map((s) => s.seconds ?? 0));
  const farthest = Math.max(...working.map((s) => s.distanceM ?? 0));
  return {
    action: "progress",
    title: "Ready to progress",
    detail:
      kind === "duration"
        ? `Every set was finished; your longest was ${formatSeconds(longest)}. Aim for a little longer.`
        : farthest > 0
          ? `Every set was finished; your farthest was ${formatDistance(farthest)}. Go further or faster.`
          : `Every set was finished; your longest was ${formatSeconds(longest)}. Aim for a little longer.`,
  };
}

/** Simple progression/adjustment advice for one exercise in the current session. */
export function exerciseRecommendation({
  currentEntry,
  previousEntry,
  beforePreviousEntry,
  muscleGroup,
  readiness,
  unit,
  bodyweight = false,
  kind: kindOverride,
}: {
  currentEntry: SessionExercise;
  previousEntry: SessionExercise | null;
  beforePreviousEntry: SessionExercise | null;
  muscleGroup: MuscleGroup | undefined;
  readiness: ReadinessCheckIn | null;
  unit: Unit;
  bodyweight?: boolean;
  /** What the sets log; wins over `bodyweight` when given. */
  kind?: SetKind;
}): ExerciseRecommendation {
  const kind: SetKind =
    kindOverride ?? (bodyweight ? "bodyweight_reps" : "weight_reps");

  if (currentEntry.sets.some((s) => s.jointPain)) {
    return {
      action: "reduce",
      title: "Ease off",
      detail: "Joint discomfort flagged. Reduce load about 10% and drop a set.",
    };
  }
  if (!previousEntry) {
    return {
      action: null,
      title: "No history yet",
      detail: "Log this session to unlock progression suggestions.",
    };
  }
  const soreMuscle =
    readiness !== null &&
    readiness.soreness !== "none" &&
    readiness.soreMuscles.includes(muscleGroup as MuscleGroup);
  if (readiness?.soreness === "severe" && soreMuscle) {
    return {
      action: "reduce",
      title: "Sore muscle group",
      detail: "This muscle group is very sore. Reduce load about 10% and drop a set.",
    };
  }
  const status = readinessStatus(readiness);
  if (status === "low") {
    return {
      action: "reduce",
      title: "Low readiness",
      detail: "Sleep, soreness, nutrition, or stress is off. Take an easier session.",
    };
  }
  if (soreMuscle || status === "reduced") {
    return {
      action: "maintain",
      title: "Hold steady",
      detail: "Readiness is slightly reduced. Repeat last session's weights.",
    };
  }
  if (isTimedKind(kind)) return timedRecommendation(previousEntry, kind);
  const targetRepMin =
    currentEntry.targetRepMin ?? previousEntry.targetRepMin ?? 0;
  const targetRepMax =
    currentEntry.targetRepMax ?? previousEntry.targetRepMax ?? 0;
  const goalReps =
    targetRepMax > 0 ? Math.max(targetRepMax, targetRepMin) : targetRepMin;
  if (
    hitProgressionTarget(
      previousEntry,
      beforePreviousEntry,
      targetRepMin,
      targetRepMax,
      kind,
    )
  ) {
    if (kind === "assisted_bodyweight") {
      const lessAssistance = formatWeight(
        progressionIncrement(muscleGroup, unit),
        unit,
      );
      return {
        action: "progress",
        title: "Ready to progress",
        detail: `${
          goalReps > 0
            ? "All working sets hit the target."
            : "All working sets improved over the session before."
        } Use ${lessAssistance} less assistance today.`,
      };
    }
    if (bodyweight || kind === "bodyweight_reps") {
      return {
        action: "progress",
        title: "Ready to progress",
        detail: `${
          goalReps > 0
            ? "All working sets hit the target."
            : "All working sets improved over the session before."
        } Aim for more reps today.`,
      };
    }
    return {
      action: "progress",
      title: "Ready to progress",
      detail: `${
        goalReps > 0
          ? "All working sets hit the target."
          : "All working sets improved over the session before."
      } Add ${formatWeight(
        progressionIncrement(muscleGroup, unit),
        unit,
      )} today.`,
    };
  }
  return {
    action: "maintain",
    title: "Repeat last session",
    detail:
      goalReps > 0
        ? `Not every set reached ${goalReps} reps. Repeat last session's weights.`
        : "Not every set improved over the session before. Repeat last session's weights.",
  };
}

/** Rest choices for the routine picker: 30s steps up to 5 minutes. */
export const REST_OPTIONS: number[] = Array.from({ length: 10 }, (_, i) => (i + 1) * 30);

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

export interface ExerciseGroup {
  muscleGroup: MuscleGroup;
  equipmentGroups: {
    equipment: string;
    exercises: Exercise[];
  }[];
}

const EQUIPMENT_PRIORITY = ["Dumbbell", "Machine", "Bodyweight"];

/** Exercises grouped by muscle group, then equipment, names sorted. */
/** Equipment label shown for an exercise; custom ones fall back to their machine flag. */
export function exerciseEquipment(exercise: Exercise): string {
  return exercise.equipment ?? (exercise.isMachine ? "Machine" : "Free weight");
}

export function groupExercises(
  exercises: Exercise[],
  query: string,
): ExerciseGroup[] {
  const q = query.trim().toLowerCase();
  const filtered = exercises.filter((e) =>
    q ? e.name.toLowerCase().includes(q) : true,
  );
  return MUSCLE_GROUPS.map((muscleGroup) => {
    const byEquipment = new Map<string, Exercise[]>();
    for (const exercise of filtered) {
      if (exercise.muscleGroup !== muscleGroup) continue;
      const equipment = exerciseEquipment(exercise);
      byEquipment.set(equipment, [
        ...(byEquipment.get(equipment) ?? []),
        exercise,
      ]);
    }
    const equipmentGroups = [...byEquipment.entries()]
      .sort(([a], [b]) => {
        const rank = (name: string) => {
          const i = EQUIPMENT_PRIORITY.indexOf(name);
          return i === -1 ? EQUIPMENT_PRIORITY.length : i;
        };
        return rank(a) - rank(b) || a.localeCompare(b);
      })
      .map(([equipment, list]) => ({
        equipment,
        exercises: [...list].sort((a, b) => a.name.localeCompare(b.name)),
      }));
    return { muscleGroup, equipmentGroups };
  }).filter((group) => group.equipmentGroups.length > 0);
}

export interface ChartPoint {
  x: number;
  y: number;
}

/** Evenly spaced points scaled to the values' min/max range (with padding). */
export function chartPoints(
  values: number[],
  width: number,
  height: number,
): ChartPoint[] {
  if (values.length === 0 || width <= 12 || height <= 16) return [];
  const padX = 6;
  const padY = 8;
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  } else {
    const pad = (max - min) * 0.15;
    min -= pad;
    max += pad;
  }
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  return values.map((value, i) => ({
    x: values.length === 1 ? width / 2 : padX + (i / (values.length - 1)) * plotW,
    y: padY + (1 - (value - min) / (max - min)) * plotH,
  }));
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export type ReadinessTone = "ready" | "reduced" | "low" | "none";

export function readinessLabel(status: ReadinessStatus): string {
  switch (status) {
    case "ready":
      return "Ready";
    case "reduced":
      return "Reduced readiness";
    case "low":
      return "Low readiness";
    default:
      return "Not checked in";
  }
}

/** One-line recap of a check-in's answers for the workout screen. */
export function readinessSummary(readiness: ReadinessCheckIn): string {
  return [
    `Sleep ${readiness.sleep}`,
    readiness.soreness === "none"
      ? "No soreness"
      : `${readiness.soreness} soreness${
          readiness.soreMuscles.length
            ? ` (${readiness.soreMuscles.join(", ")})`
            : ""
        }`,
    `Nutrition ${readiness.nutrition}`,
    `Pre-workout ${readiness.preWorkoutMeal ? "yes" : "no"}`,
    `Stress ${readiness.stress}`,
  ].join(" · ");
}

export interface SetPatch {
  setId: string;
  patch: Partial<Pick<SetEntry, "weight" | "unit" | "assistance">>;
}

export interface RecommendationChanges {
  updates: SetPatch[];
  /** Set to delete after the updates, when the advice drops a set. */
  removeSetId: string | null;
}

/**
 * The set edits that applying a recommendation makes to a workout card.
 * Warmups are never touched; sets with no weight borrow last time's
 * matching set, converted to the set's own unit. Assisted sets move their
 * assistance instead, and progress means less of it. Timed and distance
 * sets have no load to change, so only dropping a set applies.
 */
export function recommendationChanges(
  entry: Pick<SessionExercise, "sets">,
  action: RecommendationAction,
  previousEntry: Pick<SessionExercise, "sets"> | null,
  muscleGroup: MuscleGroup | undefined,
  bodyweight = false,
  kind: SetKind = bodyweight ? "bodyweight_reps" : "weight_reps",
): RecommendationChanges {
  const none: RecommendationChanges = { updates: [], removeSetId: null };
  const working = entry.sets
    .map((set, index) => ({ set, index }))
    .filter(({ set }) => set.type !== "warmup");
  const dropLast = working.length > 1 ? working[working.length - 1].set.id : null;
  if (isTimedKind(kind)) {
    return action === "reduce" ? { updates: [], removeSetId: dropLast } : none;
  }
  const assisted = kind === "assisted_bodyweight";
  const loadOf = (set: SetEntry) => (assisted ? (set.assistance ?? 0) : set.weight);
  const patchFor = (value: number, unit?: Unit): SetPatch["patch"] =>
    assisted
      ? { assistance: Math.max(0, value), ...(unit ? { unit } : {}) }
      : { weight: value, ...(unit ? { unit } : {}) };
  // Advice is built on what was lifted last time; the set's own weight is
  // only the fallback when last time has no matching set.
  const baseLoad = (set: SetEntry, index: number) => {
    const prevSet = previousEntry
      ? matchingPrevSet(entry.sets, index, previousEntry.sets as SetEntry[])
      : null;
    if (prevSet && loadOf(prevSet) > 0) {
      return convertWeight(loadOf(prevSet), prevSet.unit, set.unit);
    }
    return loadOf(set);
  };

  if (action === "progress") {
    // Bodyweight progress is more reps, which only the person can log.
    if (!previousEntry || kind === "bodyweight_reps" || bodyweight) return none;
    const updates: SetPatch[] = [];
    for (const { set, index } of working) {
      const base = baseLoad(set, index);
      if (base > 0) {
        const step = progressionIncrement(muscleGroup, set.unit);
        updates.push({
          setId: set.id,
          patch: patchFor(assisted ? base - step : base + step),
        });
      }
    }
    return { updates, removeSetId: null };
  }

  if (action === "maintain") {
    if (!previousEntry) return none;
    const updates: SetPatch[] = [];
    for (const { set, index } of working) {
      const prevSet = matchingPrevSet(
        entry.sets,
        index,
        previousEntry.sets as SetEntry[],
      );
      if (prevSet) {
        updates.push({ setId: set.id, patch: patchFor(loadOf(prevSet), prevSet.unit) });
      }
    }
    return { updates, removeSetId: null };
  }

  const updates: SetPatch[] = [];
  for (const { set, index } of working) {
    const base = baseLoad(set, index);
    if (base > 0) {
      // Easing off an assisted lift means more help, not less.
      updates.push({
        setId: set.id,
        patch: patchFor(roundWarmupWeight(base * (assisted ? 1.1 : 0.9), set.unit)),
      });
    }
  }
  return { updates, removeSetId: dropLast };
}

/** Whether a recommendation can be applied: it needs last time's sets, except easing off. */
export function canApplyRecommendation(
  recommendation: ExerciseRecommendation,
  previousEntry: SessionExercise | null,
  bodyweight = false,
  kind: SetKind = bodyweight ? "bodyweight_reps" : "weight_reps",
): boolean {
  if (bodyweight && recommendation.action === "progress") return false;
  if (isTimedKind(kind) && recommendation.action !== "reduce") return false;
  if (kind === "assisted_bodyweight" && recommendation.action === "progress") {
    // Graduated off assistance: only more reps are left to aim for.
    return (
      previousEntry !== null &&
      previousEntry.sets.some((s) => s.type !== "warmup" && (s.assistance ?? 0) > 0)
    );
  }
  return (
    recommendation.action !== null &&
    (previousEntry !== null || recommendation.action === "reduce")
  );
}

/** Move the item with `id` one place up (-1) or down (1); other moves return the same array. */
export function moveItem<T extends { id: string }>(
  items: T[],
  id: string,
  direction: -1 | 1,
): T[] {
  const from = items.findIndex((item) => item.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= items.length) return items;
  const next = items.slice();
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** Exercise ids in order of most recent use, newest first, each once. */
export function recentExerciseIds(
  sessions: Pick<Session, "startedAt" | "exercises">[],
  limit = 8,
): string[] {
  const seen = new Set<string>();
  const ordered = sessions.slice().sort((a, b) => b.startedAt - a.startedAt);
  for (const session of ordered) {
    for (const entry of session.exercises) seen.add(entry.exerciseId);
    if (seen.size >= limit) break;
  }
  return [...seen].slice(0, limit);
}

/** Working sets done out of all working sets; warmups count toward neither. */
export function sessionSetCounts(
  session: Pick<Session, "exercises">,
): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const entry of session.exercises) {
    for (const set of entry.sets) {
      if (set.type === "warmup") continue;
      total += 1;
      if (set.done) done += 1;
    }
  }
  return { done, total };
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

/** A weight shown in another unit, to one decimal, so a blank box never hides a saved value. */
export function weightInUnit(weight: number, from: Unit, to: Unit): number {
  return Math.round(convertWeight(weight, from, to) * 10) / 10;
}

/** True when the workout has at least one done set; only those count as training. */
export function hasDoneSet(session: Pick<Session, "exercises">): boolean {
  return session.exercises.some((e) => e.sets.some((s) => s.done));
}

/** "HH:MM" on a 24-hour clock, or null when the text is not a valid time. */
export function parseClockTime(text: string): { hours: number; minutes: number } | null {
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

/** The set list with `set` back at `index`, clamped to the end. */
export function insertSetAt(sets: SetEntry[], set: SetEntry, index: number): SetEntry[] {
  const at = Math.min(Math.max(index, 0), sets.length);
  return [...sets.slice(0, at), set, ...sets.slice(at)];
}
