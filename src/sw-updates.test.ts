import { describe, expect, it } from "vitest";
import { shouldOfferServiceWorkerReload } from "./sw-updates";

// Intent: Step 3 of LOGT-47 offline-web-app — a new service worker waits and
// offers Reload only when no workout is open.

describe("shouldOfferServiceWorkerReload", () => {
  it("offers Reload when a worker is waiting and no workout is open", () => {
    expect(
      shouldOfferServiceWorkerReload({
        hasWaitingWorker: true,
        hasOpenWorkout: false,
      }),
    ).toBe(true);
  });

  it("hides Reload during an open workout even when a worker is waiting", () => {
    expect(
      shouldOfferServiceWorkerReload({
        hasWaitingWorker: true,
        hasOpenWorkout: true,
      }),
    ).toBe(false);
  });

  it("hides Reload when no worker is waiting", () => {
    expect(
      shouldOfferServiceWorkerReload({
        hasWaitingWorker: false,
        hasOpenWorkout: false,
      }),
    ).toBe(false);
  });
});
