import { formatSetLoad, bodyweightExerciseIds } from "./domain";
import { formatDuration } from "./progress";
import type { Exercise, Session, SetType } from "./types";

const TYPE_LABELS: Record<SetType, string> = {
  working: "",
  warmup: "warmup",
  dropset: "drop set",
  amrap: "AMRAP",
  failure: "to failure",
  backoff: "back-off",
};

function dateLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** A finished workout as plain text for a message: title, length, then one line per exercise. */
export function workoutShareText(session: Session, exercises: Exercise[]): string {
  const bodyweight = bodyweightExerciseIds(exercises);
  const when = session.endedAt ?? session.startedAt;
  const head = [session.dayName ?? "Workout", dateLabel(when)];
  if (session.endedAt !== null) {
    head.push(formatDuration(session.endedAt - session.startedAt));
  }
  const lines = [head.join(" · ")];
  for (const entry of [...session.exercises].sort((a, b) => a.position - b.position)) {
    const done = entry.sets.filter((set) => set.done);
    if (done.length === 0) continue;
    const name =
      exercises.find((e) => e.id === entry.exerciseId)?.name ??
      entry.exerciseName ??
      "Exercise";
    lines.push("", name);
    for (const set of done) {
      const label = TYPE_LABELS[set.type ?? "working"];
      lines.push(
        `${formatSetLoad(set.weight, set.unit, bodyweight.has(entry.exerciseId))} × ${set.reps}${
          label ? ` (${label})` : ""
        }`,
      );
    }
  }
  return lines.join("\n");
}
