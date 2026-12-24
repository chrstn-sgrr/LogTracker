/**
 * Ready-made routines a new person can add from an empty Log tab. Each
 * exercise is a guide slug, so ids match the bundled library ("guide:<slug>").
 */
export interface StarterExercise {
  slug: string;
  sets: number;
  repMin?: number;
  repMax?: number;
  /** Planned seconds per set, for timed exercises. */
  seconds?: number;
}

export interface StarterDay {
  name: string;
  exercises: StarterExercise[];
}

export interface StarterRoutine {
  id: string;
  name: string;
  /** One line for the picker: how often, and what a week looks like. */
  summary: string;
  days: StarterDay[];
}

export const STARTER_ROUTINES: StarterRoutine[] = [
  {
    id: "full-body",
    name: "Full body",
    summary: "2 days, alternated 3 times a week",
    days: [
      {
        name: "Full body A",
        exercises: [
          { slug: "squat", sets: 3, repMin: 5, repMax: 8 },
          { slug: "bench-press", sets: 3, repMin: 5, repMax: 8 },
          { slug: "barbell-row", sets: 3, repMin: 8, repMax: 10 },
          { slug: "overhead-press", sets: 2, repMin: 8, repMax: 10 },
          { slug: "plank", sets: 3, seconds: 45 },
        ],
      },
      {
        name: "Full body B",
        exercises: [
          { slug: "romanian-deadlift", sets: 3, repMin: 6, repMax: 10 },
          { slug: "incline-dumbbell-press", sets: 3, repMin: 8, repMax: 12 },
          { slug: "lat-pulldown", sets: 3, repMin: 8, repMax: 12 },
          { slug: "leg-press", sets: 2, repMin: 10, repMax: 12 },
          { slug: "bicep-curl", sets: 2, repMin: 10, repMax: 12 },
        ],
      },
    ],
  },
  {
    id: "upper-lower",
    name: "Upper / lower",
    summary: "4 days a week, upper and lower in turn",
    days: [
      {
        name: "Upper A",
        exercises: [
          { slug: "bench-press", sets: 3, repMin: 5, repMax: 8 },
          { slug: "barbell-row", sets: 3, repMin: 6, repMax: 10 },
          { slug: "overhead-press", sets: 3, repMin: 8, repMax: 10 },
          { slug: "lat-pulldown", sets: 3, repMin: 8, repMax: 12 },
          { slug: "tricep-pushdown", sets: 2, repMin: 10, repMax: 15 },
        ],
      },
      {
        name: "Lower A",
        exercises: [
          { slug: "squat", sets: 3, repMin: 5, repMax: 8 },
          { slug: "romanian-deadlift", sets: 3, repMin: 8, repMax: 10 },
          { slug: "leg-press", sets: 3, repMin: 10, repMax: 12 },
          { slug: "lying-leg-curl", sets: 3, repMin: 10, repMax: 15 },
          { slug: "standing-calf-raise", sets: 3, repMin: 10, repMax: 15 },
        ],
      },
      {
        name: "Upper B",
        exercises: [
          { slug: "incline-dumbbell-press", sets: 3, repMin: 8, repMax: 12 },
          { slug: "pull-up", sets: 3, repMin: 6, repMax: 10 },
          { slug: "lateral-raise", sets: 3, repMin: 12, repMax: 15 },
          { slug: "face-pull", sets: 3, repMin: 12, repMax: 15 },
          { slug: "bicep-curl", sets: 2, repMin: 10, repMax: 12 },
        ],
      },
      {
        name: "Lower B",
        exercises: [
          { slug: "deadlift", sets: 3, repMin: 3, repMax: 5 },
          { slug: "hip-thrust", sets: 3, repMin: 8, repMax: 12 },
          { slug: "leg-extension", sets: 3, repMin: 10, repMax: 15 },
          { slug: "seated-leg-curl", sets: 3, repMin: 10, repMax: 15 },
          { slug: "plank", sets: 3, seconds: 45 },
        ],
      },
    ],
  },
  {
    id: "push-pull-legs",
    name: "Push / pull / legs",
    summary: "3 days a week, repeated for 6 if you like",
    days: [
      {
        name: "Push",
        exercises: [
          { slug: "bench-press", sets: 3, repMin: 5, repMax: 8 },
          { slug: "overhead-press", sets: 3, repMin: 8, repMax: 10 },
          { slug: "incline-dumbbell-press", sets: 3, repMin: 8, repMax: 12 },
          { slug: "lateral-raise", sets: 3, repMin: 12, repMax: 15 },
          { slug: "tricep-pushdown", sets: 3, repMin: 10, repMax: 15 },
        ],
      },
      {
        name: "Pull",
        exercises: [
          { slug: "deadlift", sets: 3, repMin: 3, repMax: 5 },
          { slug: "pull-up", sets: 3, repMin: 6, repMax: 10 },
          { slug: "barbell-row", sets: 3, repMin: 8, repMax: 10 },
          { slug: "face-pull", sets: 3, repMin: 12, repMax: 15 },
          { slug: "bicep-curl", sets: 3, repMin: 10, repMax: 12 },
        ],
      },
      {
        name: "Legs",
        exercises: [
          { slug: "squat", sets: 3, repMin: 5, repMax: 8 },
          { slug: "romanian-deadlift", sets: 3, repMin: 8, repMax: 10 },
          { slug: "leg-press", sets: 3, repMin: 10, repMax: 12 },
          { slug: "lying-leg-curl", sets: 3, repMin: 10, repMax: 15 },
          { slug: "standing-calf-raise", sets: 4, repMin: 10, repMax: 15 },
        ],
      },
    ],
  },
];
