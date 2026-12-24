import { expect, test } from "@playwright/test";
import { historySnapshot, openFreshApp, seedSnapshot } from "./fixtures";

// Journeys on the web export: start a workout, log a set, finish it and read
// the history. Each starts from empty saved data, so they do not depend on
// one another.

test("start: an empty workout opens from the Log tab", async ({ page }) => {
  await openFreshApp(page);
  await page.getByRole("button", { name: "Start empty workout" }).click();
  await expect(page).toHaveURL(/\/workout\//);
  await expect(page.getByRole("button", { name: "Add exercise" })).toBeVisible();
});

test("log: a set is typed, ticked done and counted", async ({ page }) => {
  await openFreshApp(page);
  await page.getByRole("button", { name: "Start empty workout" }).click();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByPlaceholder("Search exercises").fill("Bench press");
  await page.getByRole("checkbox").first().click();
  await page.getByRole("button", { name: /^Add 1 exercise$/ }).click();
  await page.getByRole("button", { name: "Add set" }).click();

  await page.getByLabel("Weight in lb").first().fill("135");
  await page.getByLabel("Reps").first().fill("8");
  await page.getByRole("button", { name: "Mark set done" }).first().click();

  await expect(page.getByText(/1 of \d+ sets/)).toBeVisible();
  await expect(page.getByLabel("Weight in lb").first()).toHaveValue("135");
});

test("finish: a logged workout is saved and leaves the Log tab", async ({ page }) => {
  await openFreshApp(page);
  await page.getByRole("button", { name: "Start empty workout" }).click();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByPlaceholder("Search exercises").fill("Bench press");
  await page.getByRole("checkbox").first().click();
  await page.getByRole("button", { name: /^Add 1 exercise$/ }).click();
  await page.getByRole("button", { name: "Add set" }).click();
  await page.getByLabel("Weight in lb").first().fill("135");
  await page.getByLabel("Reps").first().fill("8");
  await page.getByRole("button", { name: "Mark set done" }).first().click();

  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("button", { name: "Save workout" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Start empty workout" })).toBeVisible();
  await page.getByRole("tab", { name: "History" }).click();
  await expect(page.getByText(/1 sets/)).toBeVisible();
});

test("history: finished workouts list by week and open a workout", async ({ page }) => {
  await seedSnapshot(page, historySnapshot(Date.now()));
  await page.getByRole("tab", { name: "History" }).click();

  await expect(page.getByText("Upper A").first()).toBeVisible();
  await expect(page.getByText("Lower A").first()).toBeVisible();
  await page.getByText("Lower A").first().click();
  await expect(page).toHaveURL(/\/session\/w2/);
});
