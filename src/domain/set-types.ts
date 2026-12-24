import type { SetEntry, SetType } from "../types";

/** The set types a set can be, in the order its picker shows them. */
export const SET_TYPE_OPTIONS: {
  value: SetType;
  label: string;
  description: string;
}[] = [
  {
    value: "working",
    label: "Working set",
    description: "Standard working set",
  },
  {
    value: "warmup",
    label: "Warmup",
    description: "Excluded from volume and progression",
  },
  {
    value: "dropset",
    label: "Drop set",
    description: "Lighter set right after a working set",
  },
  { value: "amrap", label: "AMRAP", description: "As many reps as possible" },
  {
    value: "failure",
    label: "Failure",
    description: "Taken to muscular failure",
  },
  {
    value: "backoff",
    label: "Back off set",
    description: "Lighter working set after the top set",
  },
];

/** A warmup is excluded from volume, progression, records and the working set count. */
export function isWarmupSet(set: Pick<SetEntry, "type">): boolean {
  return set.type === "warmup";
}

/**
 * Sets that may feed a 1RM estimate: a working, AMRAP or failure set. Drop
 * sets and back-off sets run on fatigue, so they would overstate it.
 */
export function countsTowardOneRepMax(type: SetType | undefined): boolean {
  const resolved = type ?? "working";
  return (
    resolved === "working" || resolved === "amrap" || resolved === "failure"
  );
}

export interface SetTypeStyle {
  /** Letter shown in place of the set number; null for working sets. */
  badge: string | null;
  text: string;
  badgeBg: string;
}

/** Badge and colours for each set type, the one place their look is defined. */
export function setTypeStyle(type: SetType): SetTypeStyle {
  switch (type) {
    case "warmup":
      return { badge: "W", text: "text-sky-400", badgeBg: "bg-sky-400/15" };
    case "dropset":
      return {
        badge: "D",
        text: "text-orange-400",
        badgeBg: "bg-orange-400/15",
      };
    case "amrap":
      return { badge: "A", text: "text-teal-400", badgeBg: "bg-teal-400/15" };
    case "failure":
      return { badge: "F", text: "text-red-400", badgeBg: "bg-red-400/15" };
    case "backoff":
      return { badge: "B", text: "text-pink-400", badgeBg: "bg-pink-400/15" };
    default:
      return { badge: null, text: "text-zinc-600", badgeBg: "" };
  }
}
