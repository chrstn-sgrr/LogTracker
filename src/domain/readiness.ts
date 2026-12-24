import type { ReadinessCheckIn } from "../types";

export function readinessScore(
  readiness: ReadinessCheckIn | null | undefined,
): number | null {
  if (!readiness) return null;
  let score = 0;
  score += readiness.sleep === "poor" ? -2 : readiness.sleep === "good" ? 1 : 0;
  score +=
    readiness.soreness === "severe"
      ? -2
      : readiness.soreness === "mild"
        ? -1
        : 0;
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
