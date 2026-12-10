import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// Zones and routes are drawn shapes, which only a pointer can hit on the map:
// the Layers panel lists them so the keyboard can open them too.
test("a zone opens from the Layers list, can be renamed, and closes with Escape", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/map?map=demo-coffee");

  await page.getByRole("button", { name: "Layers", exact: true }).click();
  await page.getByRole("button", { name: /Accent zone/ }).click();

  const panel = page.locator("#shape-details");
  await expect(panel.getByRole("heading", { name: "Accent zone" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Close" })).toBeFocused();

  await panel.getByLabel("Name", { exact: true }).fill("Accent zone renamed");
  await panel.getByRole("button", { name: "Save changes" }).click();
  await expect(
    panel.getByRole("heading", { name: "Accent zone renamed" })
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});
