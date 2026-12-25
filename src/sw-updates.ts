import { useEffect, useState } from "react";

/**
 * Pure check for whether the app should offer to reload into a waiting service worker.
 * Never swaps code while a workout is open.
 */
export function shouldOfferServiceWorkerReload({
  hasWaitingWorker,
  hasOpenWorkout,
}: {
  hasWaitingWorker: boolean;
  hasOpenWorkout: boolean;
}): boolean {
  return hasWaitingWorker && !hasOpenWorkout;
}

/**
 * Tracks a waiting service worker on the web so the app can offer a manual Reload
 * instead of swapping code underneath an active workout.
 */
export function useServiceWorkerUpdate() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    let cancelled = false;
    let trackedRegistration: ServiceWorkerRegistration | null = null;
    let trackedInstalling: ServiceWorker | null = null;

    const handleStateChange = () => {
      if (cancelled || !trackedInstalling) return;
      if (
        trackedInstalling.state === "installed" &&
        navigator.serviceWorker.controller
      ) {
        setWaitingWorker(trackedRegistration?.waiting ?? trackedInstalling);
      }
    };

    const handleUpdateFound = () => {
      if (!trackedRegistration) return;
      if (trackedInstalling) {
        trackedInstalling.removeEventListener("statechange", handleStateChange);
      }
      trackedInstalling = trackedRegistration.installing;
      if (trackedInstalling) {
        trackedInstalling.addEventListener("statechange", handleStateChange);
      }
    };

    navigator.serviceWorker
      .getRegistration("/sw.js")
      .then((registration) => {
        if (cancelled || !registration) return;
        trackedRegistration = registration;
        if (registration.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(registration.waiting);
        }
        registration.addEventListener("updatefound", handleUpdateFound);
        if (registration.installing) {
          trackedInstalling = registration.installing;
          trackedInstalling.addEventListener("statechange", handleStateChange);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      trackedRegistration?.removeEventListener("updatefound", handleUpdateFound);
      trackedInstalling?.removeEventListener("statechange", handleStateChange);
    };
  }, []);

  const reloadToUpdate = (hasOpenWorkout: boolean) => {
    if (
      !waitingWorker ||
      hasOpenWorkout ||
      typeof window === "undefined" ||
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }
    let reloading = false;
    const onControllerChange = () => {
      if (reloading) return;
      reloading = true;
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
  };

  return { hasWaitingWorker: waitingWorker !== null, reloadToUpdate };
}
