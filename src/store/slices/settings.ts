import { syncAutoWarmups } from "../warmups";
import type { AppSet, AppState } from "../state";
import { getAccentPreset } from "../../theme";
export function createSettingsSlice(
  set: AppSet,
  get: () => AppState,
): Pick<
  AppState,
  "setUnit" | "setAccent" | "setRoundedCorners" | "setWarmupScheme"
> {
  return {
    setUnit: (unit) => set({ unit }),

    setAccent: (id) => {
      if (getAccentPreset(id).id !== id) return;
      set({ accentId: id });
    },

    setRoundedCorners: (rounded) => set({ roundedCorners: rounded }),

    setWarmupScheme: (scheme) =>
      set((state) => ({
        warmupScheme: scheme,
        sessions: state.sessions.map((session) =>
          session.id === state.activeSessionId
            ? {
                ...session,
                exercises: session.exercises.map((e) =>
                  syncAutoWarmups(e, scheme, true),
                ),
              }
            : session,
        ),
      })),
  };
}
