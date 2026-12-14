import { expect, test } from "@playwright/test";
import { addSpot, openMap, openMapAdmin, openSpot, signIn } from "./helpers";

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
