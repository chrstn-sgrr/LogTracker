import { isWarmupSet } from "./set-types";
import { formatDistance, formatSeconds, isTimedKind } from "../set-kinds";
import type { SetKind } from "../set-kinds";
import type {
  MuscleGroup,
  ReadinessCheckIn,
  Session,
  SessionExercise,
  SetEntry,
  Unit,
} from "../types";
import {
  convertWeight,
  formatWeight,
  kindHighlights,
  matchingPrevSet,
  setHighlights,
} from "./sets";
import { roundWarmupWeight } from "./warmup-scheme";
import { readinessStatus } from "./readiness";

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
  const working = previousEntry.sets.filter((s) => !isWarmupSet(s));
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
  const goal =
    targetRepMax > 0 ? Math.max(targetRepMax, targetRepMin) : targetRepMin;
  if (goal > 0) {
    return working.every((s) => s.reps >= goal);
  }
  if (!beforePreviousEntry) return false;
  const before = beforePreviousEntry.sets.filter((s) => !isWarmupSet(s));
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
  const working = previousEntry.sets.filter((s) => !isWarmupSet(s));
  const finished =
    working.length > 0 &&
    working.every(
      (s) => s.done && ((s.seconds ?? 0) > 0 || (s.distanceM ?? 0) > 0),
    );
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
      detail:
        "This muscle group is very sore. Reduce load about 10% and drop a set.",
    };
  }
  const status = readinessStatus(readiness);
  if (status === "low") {
    return {
      action: "reduce",
      title: "Low readiness",
      detail:
        "Sleep, soreness, nutrition, or stress is off. Take an easier session.",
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
    .filter(({ set }) => !isWarmupSet(set));
  const dropLast =
    working.length > 1 ? working[working.length - 1].set.id : null;
  if (isTimedKind(kind)) {
    return action === "reduce" ? { updates: [], removeSetId: dropLast } : none;
  }
  const assisted = kind === "assisted_bodyweight";
  const loadOf = (set: SetEntry) =>
    assisted ? (set.assistance ?? 0) : set.weight;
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
        updates.push({
          setId: set.id,
          patch: patchFor(loadOf(prevSet), prevSet.unit),
        });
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
        patch: patchFor(
          roundWarmupWeight(base * (assisted ? 1.1 : 0.9), set.unit),
        ),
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
      previousEntry.sets.some((s) => !isWarmupSet(s) && (s.assistance ?? 0) > 0)
    );
  }
  return (
    recommendation.action !== null &&
    (previousEntry !== null || recommendation.action === "reduce")
  );
}
