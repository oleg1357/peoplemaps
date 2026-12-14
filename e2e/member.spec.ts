import { expect, test } from "@playwright/test";
import {
  GROCERIES_MAP,
  addSpot,
  openMap,
  openMapAdmin,
  openSpot,
  placeSpot,
  signIn,
} from "./helpers";

// A signed-in contributor: the demo account runs the seeded maps, so it can
// add, review and report like any member while its own contributions show up
// in its activity and reach the map's moderation queue.

test("a contributor adds a spot, and it joins their activity", async ({
  page,
}) => {
  await signIn(page);
  const name = `E2E Falafel ${Date.now()}`;
  await addSpot(page, name);

  // The new spot is the contributor's own: the dashboard's Spots list holds
  // it, with the map it belongs to (the seeded maps accept spots directly).
  await page.goto("/dashboard");
  await expect(page.getByRole("tab", { name: /^Spots \(/ })).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(row.getByText("approved", { exact: true })).toBeVisible();
  await expect(row.getByText("Copenhagen Groceries")).toBeVisible();
});

test("a contributor reports a spot, and the map's owner resolves it", async ({
  page,
}) => {
  await signIn(page);
  // Another person's spot: the seeded ones are shared out between the demo
  // accounts, and only someone else's spot can be reported.
  await openSpot(page, "demo-spot-g2");

  const panel = page.locator("#details");
  await expect(
    panel.getByRole("heading", { level: 2, name: "Torvehallerne" })
  ).toBeVisible();
  await panel.getByRole("button", { name: "Report" }).click();
  await panel.getByPlaceholder("Reason…").fill("Closed last month");
  await panel.getByRole("button", { name: "Submit report" }).click();
  await expect(panel.getByRole("button", { name: "Reported ✓" })).toBeVisible();

  // The report reaches the map's moderation queue, where it is resolved.
  await openMapAdmin(page);
  await page.getByRole("button", { name: "Reports", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  await expect(page.getByText("Torvehallerne")).toBeVisible();
  await expect(page.getByText("Closed last month", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Resolve" }).click();
  await expect(page.getByText("No open reports.")).toBeVisible();
});

test("a contributor keeps a spot's status up to date", async ({ page }) => {
  await signIn(page);
  await openSpot(page);

  const panel = page.locator("#details");
  const closed = panel.getByRole("button", { name: "Closed", exact: true });
  const open = panel.getByRole("button", { name: "Open", exact: true });

  // The active status carries the status colour (#e05a5a / #61c67a).
  await closed.click();
  await expect(closed).toHaveCSS("background-color", "rgb(224, 90, 90)");

  await open.click();
  await expect(open).toHaveCSS("background-color", "rgb(97, 198, 122)");

  // The change is kept: a reload shows the same status.
  await page.reload();
  await expect(
    page
      .locator("#details")
      .getByRole("button", { name: "Open", exact: true })
  ).toHaveCSS("background-color", "rgb(97, 198, 122)");
});

test("a contributor opens a spot from the map's layers and routes", async ({
  page,
}) => {
  await signIn(page);
  await openMap(page);

  // The Layers panel lists the map's zones and routes so they can be opened
  // without aiming at an outline (the seeded zone is a circle).
  await page.getByRole("button", { name: "Layers", exact: true }).click();
  await expect(page.getByRole("switch", { name: "Spots" })).toBeVisible();
  const zone = page.getByRole("button", { name: /Nørrebro discount strip/ });
  await expect(zone).toBeVisible();
  await zone.click();

  const panel = page.locator("#shape-details");
  await expect(
    panel.getByRole("heading", { name: "Nørrebro discount strip" })
  ).toBeVisible();
  await expect(panel.getByText("600 m", { exact: false })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
});

test("a contributor picks a preset, then rewrites their spot in the same builder", async ({
  page,
}) => {
  await signIn(page);
  await page.goto(`/map?map=${GROCERIES_MAP}&add=1`);
  await expect(
    page.getByRole("button", { name: "Cancel adding a spot" })
  ).toBeVisible();
  await placeSpot(page);

  // A preset paints the pin and starts the tags and hours.
  const bakery = page.getByRole("button", { name: "Bakery", exact: true });
  await bakery.click();
  await expect(bakery).toHaveAttribute("aria-pressed", "true");
  const builder = page.locator(".map-form-card");
  await expect(builder.getByPlaceholder(/^Tags/)).toHaveValue("bakery, pastry");
  await expect(builder.getByPlaceholder(/^Hours/)).toHaveValue("Until sold out");

  // The typed fields stay as they were when the preset was picked.
  const name = `E2E Bakery ${Date.now()}`;
  await builder.getByPlaceholder("Spot name").fill(name);
  await builder.getByPlaceholder(/^Street/).fill("E2E Testgade 3");
  await builder.getByPlaceholder(/^City/).fill("Copenhagen");
  await builder.getByRole("button", { name: "Save spot" }).click();

  const panel = page.locator("#details");
  await expect(panel.getByRole("heading", { level: 2, name })).toBeVisible();

  // The author's edit is the same builder, opened on the spot's fields.
  await panel.getByRole("button", { name: "Edit spot" }).click();
  const edit = panel.locator(".spot-builder");
  await expect(edit.getByPlaceholder("Spot name")).toHaveValue(name);
  await expect(edit.getByPlaceholder(/^Tags/)).toHaveValue("bakery, pastry");
  await edit.getByPlaceholder("Spot name").fill(`${name} rewritten`);
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(
    panel.getByRole("heading", { level: 2, name: `${name} rewritten` })
  ).toBeVisible();
});

test("a contributor saves a photo to a spot's card", async ({ page }) => {
  await signIn(page);
  await openSpot(page);

  const card = page.locator("#details");
  await expect(
    card.getByRole("heading", { name: /Photos/ })
  ).toBeVisible();
  const before = await card.getByRole("img").count();
  // A one-pixel PNG is enough: the card downscales it before storing.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
  await card.locator('input[type="file"]').setInputFiles({
    name: "e2e.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(card.getByRole("img")).toHaveCount(before + 1);
  // The new photo is kept: reopening the spot still shows it.
  await page.reload();
  await expect(page.locator("#details").getByRole("img")).toHaveCount(
    before + 1
  );
});

test("the map's tags read as labels, without a # in front", async ({ page }) => {
  await signIn(page);
  await openMap(page);

  // The seeded groceries carry the "discount" tag; the filter shows the word.
  await expect(
    page.getByRole("button", { name: "discount", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "#discount", exact: true })
  ).toHaveCount(0);
});
