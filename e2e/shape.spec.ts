import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// Zones and routes are drawn shapes, which only a pointer can hit on the map:
// the Layers panel lists them so the keyboard can open them too.
test("a zone opens from the Layers list, can be renamed, and closes with Escape", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/map?map=demo-cph-groceries");

  await page.getByRole("button", { name: "Layers", exact: true }).click();
  // The seeded circle zone (its radius is set), not one drawn by hand.
  const opener = page.getByRole("button", { name: /Nørrebro discount strip/ });
  await opener.click();

  const panel = page.locator("#shape-details");
  await expect(
    panel.getByRole("heading", { name: "Nørrebro discount strip" })
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Close", exact: true })
  ).toBeFocused();

  await panel.getByLabel("Name", { exact: true }).fill("Discount strip renamed");
  await panel.getByRole("button", { name: "Save changes" }).click();
  await expect(
    panel.getByRole("heading", { name: "Discount strip renamed" })
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  // Focus goes back to the row that opened the panel.
  await expect(
    page.getByRole("button", { name: /Discount strip renamed/ })
  ).toBeFocused();
});
