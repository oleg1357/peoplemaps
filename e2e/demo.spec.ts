import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// Demo mode: the home page lists the seeded community maps, and the demo
// account can sign in without any backend configured.
test("the home page lists the demo maps", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Maps filled by people" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Copenhagen Groceries/ })
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Login" })).toBeVisible();
});

test("the demo account signs in and reads its notifications", async ({ page }) => {
  await signIn(page);

  // The seeded notifications: one unread reply, one read moderation result.
  const bell = page.getByRole("button", { name: "Notifications, 1 unread" });
  await expect(bell).toBeVisible();
  await bell.click();
  const panel = page.locator("#notifications-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByText(/Nørrebro discount strip/)).toBeVisible();

  // Opening the panel refetches the list; give that update time to land so
  // the button is not detached between the click's press and release.
  await expect(panel.getByRole("button", { name: "Mark all read" })).toBeVisible();
  await page.waitForTimeout(400);
  await panel.getByRole("button", { name: "Mark all read" }).click();
  await expect(
    page.getByRole("button", { name: "Notifications", exact: true })
  ).toBeVisible();
});
