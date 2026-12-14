import { expect, test } from "@playwright/test";
import { openMapAdmin, signIn } from "./helpers";

// The map owner's side: the dashboard's Map admin tab, where the demo account
// moderates the seeded maps, reads their audit trail and sets how they look.

test("the Map admin tab lists maps and their moderation tools", async ({
  page,
}) => {
  await signIn(page);
  // /admin redirects to the dashboard, whose Map admin tab holds the panels.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/dashboard/);

  await page.getByRole("tab", { name: "Map admin" }).click();
  await expect(
    page.getByRole("button", { name: /Copenhagen Groceries/ })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Zones & routes", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Activity", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Settings", exact: true })
  ).toBeVisible();

  // The seeded map's totals, and one of its spots with its actions.
  await expect(page.getByText("Total", { exact: true })).toBeVisible();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await expect(page.getByText("Hidden", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Rema 1000 Nørrebrogade" })
  ).toBeVisible();
});

test("the owner moderates a spot: hide it, edit it and destroy it", async ({
  page,
}) => {
  await signIn(page);
  await openMapAdmin(page);
  const row = page
    .getByRole("listitem")
    .filter({ hasText: "Rema 1000 Nørrebrogade" });
  await expect(row).toBeVisible();

  // A hidden spot keeps its row with a chip, and can be restored.
  await row.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(row.getByText("hidden", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(row.getByText("hidden", { exact: true })).toHaveCount(0);

  // Editing rewrites the spot's fields in place.
  await row.getByRole("button", { name: "Edit", exact: true }).click();
  const name = page.getByLabel("Name", { exact: true });
  await expect(name).toHaveValue("Rema 1000 Nørrebrogade");
  await name.fill("Rema 1000 (rewritten)");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const renamed = page
    .getByRole("listitem")
    .filter({ hasText: "Rema 1000 (rewritten)" });
  await expect(renamed).toBeVisible();

  // Destroying asks first, then removes the spot for good.
  await renamed.getByRole("button", { name: "Destroy spot" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Destroy this spot?" })
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Destroy", exact: true }).click();
  await expect(page.getByText("Rema 1000 (rewritten)")).toHaveCount(0);

  // The audit trail keeps the hide, the restore and the destruction.
  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Activity log" })).toBeVisible();
  await expect(page.getByText("Spot hidden")).toBeVisible();
  await expect(page.getByText("Spot restored")).toBeVisible();
  await expect(page.getByText("Spot destroyed")).toBeVisible();
});

test("the owner imports a GeoJSON file into the map", async ({ page }) => {
  await signIn(page);
  await openMapAdmin(page);

  const geojson = JSON.stringify({
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { name: "E2E Imported Spot", tags: "imported" },
        geometry: { type: "Point", coordinates: [12.55, 55.68] },
      },
    ],
  });
  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-spot.geojson",
    mimeType: "application/geo+json",
    buffer: Buffer.from(geojson, "utf8"),
  });

  await expect(page.getByText("Imported 1 spot.")).toBeVisible();
  await expect(page.getByText("E2E Imported Spot")).toBeVisible();
});

test("the owner bans a user, unbans them, and the log records it", async ({
  page,
}) => {
  await signIn(page);
  await openMapAdmin(page);
  await page.getByRole("button", { name: "Bans", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Bans" })).toBeVisible();
  await expect(page.getByText("No bans on this map.")).toBeVisible();

  await page.getByPlaceholder("User id").fill("u-e2e-troll");
  await page.getByPlaceholder("Reason (optional)").fill("Spam");
  await page.getByRole("button", { name: "Ban user" }).click();
  await expect(page.getByText("User banned.", { exact: true })).toBeVisible();
  await expect(page.getByText("u-e2e-troll")).toBeVisible();

  await page.getByRole("button", { name: "Unban" }).click();
  await expect(page.getByText("No bans on this map.")).toBeVisible();

  await page.getByRole("button", { name: "Activity", exact: true }).click();
  await expect(page.getByText("User banned", { exact: true })).toBeVisible();
});

test("the owner sets the map's display options, and the map follows", async ({
  page,
}) => {
  await signIn(page);
  await openMapAdmin(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Map settings" })).toBeVisible();

  // Pin shape: the select holds the three shapes.
  const shape = page
    .locator("select")
    .filter({ has: page.locator('option[value="dot"]') });
  await shape.selectOption("dot");

  const ring = page.getByRole("switch", {
    name: "Ring each pin by its status",
  });
  await ring.click();
  await expect(ring).toHaveAttribute("aria-checked", "true");

  const zones = page.getByRole("switch", { name: "Show zone names on the map" });
  await zones.click();
  await expect(zones).toHaveAttribute("aria-checked", "true");

  const legend = page.getByRole("switch", {
    name: "Show the choropleth legend",
  });
  await legend.click();
  await expect(legend).toHaveAttribute("aria-checked", "false");

  const arrows = page.getByRole("switch", {
    name: "Show direction arrows on routes",
  });
  await arrows.click();
  await expect(arrows).toHaveAttribute("aria-checked", "false");

  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();

  // Demo mode keeps the map's settings in memory, and the nav's "Maps" link is
  // a client-side navigation, so the map opens with the options just saved.
  await page.getByRole("link", { name: "Maps", exact: true }).click();
  await expect(page.locator(".leaflet-container")).toBeVisible();
  // Dot pins at the map's small size (30px) are 56% of it.
  await expect(page.locator(".pm-marker").first()).toHaveCSS("width", "17px");
  await expect(
    page.locator(".pm-marker-wrap.status-open").first()
  ).toBeVisible();
  await expect(
    page.getByText("Nørrebro discount strip", { exact: true })
  ).toBeVisible();
  await expect(page.locator(".route-arrow")).toHaveCount(0);
  await expect(page.locator(".choropleth-legend-wrap")).toHaveCount(0);
});

test("the free plan's quota is shown, and the demo cannot create a map", async ({
  page,
}) => {
  await signIn(page);
  await openMapAdmin(page);

  // The header says how much of the free plan is used, and the create form
  // says what is left (the demo account owns one public map).
  await expect(page.getByText("1 of 2 public ·")).toBeVisible();
  await page.getByRole("button", { name: "Create map" }).click();
  await expect(page.getByText("1 of 2 public maps")).toBeVisible();
  await expect(page.getByText("0 of 1 private maps")).toBeVisible();

  // A new map document needs Sanity, so the demo says what is missing.
  await page.getByLabel("Title").fill("E2E Map");
  await page.getByRole("button", { name: "Create map", exact: true }).click();
  await expect(page.getByText(/Creating a map needs Sanity/)).toBeVisible();
});

test("the owner reads the map's zones, routes and contributors", async ({
  page,
}) => {
  await signIn(page);
  await openMapAdmin(page);

  await page.getByRole("button", { name: "Zones & routes", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Zones & routes" })
  ).toBeVisible();

  // The seeded circle zone is moderated in place.
  const zone = page
    .getByRole("listitem")
    .filter({ hasText: "Nørrebro discount strip" });
  await expect(zone).toBeVisible();
  await expect(zone.getByText("circle r=600m")).toBeVisible();
  await zone.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(zone.getByText("hidden", { exact: true })).toBeVisible();
  await zone.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(zone.getByText("hidden", { exact: true })).toHaveCount(0);

  // The contributors table counts what each person added to the map.
  await page.getByRole("button", { name: "Contributors", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Contributors" })).toBeVisible();
  await expect(
    page.getByRole("columnheader", { name: "Contributor" })
  ).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Spots" })).toBeVisible();
  // The demo account's own row: the spots it added and the zone it drew.
  await expect(
    page.getByRole("row", { name: /^1 · \d+ total/ })
  ).toBeVisible();
});
