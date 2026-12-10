import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// A spot deep link (?map=<id>&spot=<id>) opens the spot's panel: the page
// every notification and profile link points at.
test("a spot deep link opens its panel and saves a review", async ({ page }) => {
  await signIn(page);
  await page.goto("/map?map=demo-coffee&spot=demo-spot-c1");

  const panel = page.locator("#details");
  await expect(
    panel.getByRole("heading", { name: "Coffee Collective Godthåbsvej" })
  ).toBeVisible();

  const text = "Flat white on the way to work — Playwright approves.";
  await panel.getByPlaceholder("How was your visit?").fill(text);
  await panel.getByRole("button", { name: "Submit review" }).click();
  await expect(panel.getByText(text)).toBeVisible();
});

// The panel is a dialog for the keyboard: focus moves into it on open,
// Escape closes it, and focus returns to the map (where Tab reaches the
// markers again).
test("Escape closes the spot panel and hands focus back to the map", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/map?map=demo-coffee&spot=demo-spot-c1");

  const panel = page.locator("#details");
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Close", exact: true })
  ).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(page.locator(".leaflet-container").first()).toBeFocused();
});
