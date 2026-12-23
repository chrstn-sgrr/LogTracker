import { useEffect } from "react";
import { restRemainingSeconds } from "@/domain";
import { restDoneAlert } from "@/rest-alerts";
import {
  cancelRestNotification,
  scheduleRestNotification,
} from "@/rest-notification";
import { useAppStore } from "@/store";

/** A rest that ended this long ago, such as while the app was closed, ends silently. */
const STALE_REST_MS = 5000;

/**
 * Lives at the app root so a rest ends, alerts and syncs its notification
 * whichever screen is open. Renders nothing.
 */
export function RestWatcher() {
  const restEndsAt = useAppStore((s) => s.restEndsAt);

  useEffect(() => {
    if (restEndsAt === null) {
      cancelRestNotification();
      return;
    }
    scheduleRestNotification(restEndsAt);
    const now = Date.now();
    const finish = () => {
      const late = Date.now() - restEndsAt;
      useAppStore.getState().clearRest();
      if (late < STALE_REST_MS) restDoneAlert();
    };
    if (restRemainingSeconds(restEndsAt, now) <= 0) {
      finish();
      return;
    }
    const timer = setTimeout(finish, restEndsAt - now);
    return () => clearTimeout(timer);
  }, [restEndsAt]);

  return null;
}
