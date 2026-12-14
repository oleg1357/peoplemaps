import { expect, test } from "@playwright/test";
import {
  COFFEE_MAP,
  GROCERIES_MAP,
  openMapAdmin,
  signIn,
  signInAsRole,
} from "./helpers";

// The demo's four accounts, one click each on /login (lib/auth-data.ts):
// the owner runs the Copenhagen Groceries map, a moderator and a viewer hold
// roles on it, and the admin runs every map. Each sees exactly its controls.

test("the owner sees their own map, with every admin view", async ({ page }) => {
  await signIn(page);
  await openMapAdmin(page);

  // The map list holds the maps they run, not every seeded map.
  await expect(
    page.getByRole("button", { name: /Copenhagen Groceries/ })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Best Coffee in Copenhagen/ })
  ).toHaveCount(0);

  // The owner sets the map's settings and its team.
  await expect(
    page.getByRole("button", { name: "Settings", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Moderators", exact: true })
  ).toBeVisible();
});

test("the owner's team lists the seeded people and takes an invite", async ({
  page,
}) => {
  await signIn(page);
  await openMapAdmin(page);
  await page.getByRole("button", { name: "Moderators", exact: true }).click();

  // The seeded team (lib/demo-data.ts): a moderator, a reviewer and a viewer,
  // the same people the map list tags with a role chip.
  await expect(page.getByText("Mia Moderator")).toBeVisible();
  await expect(page.getByText("Ravi Reviewer")).toBeVisible();
  await expect(page.getByText("Vik Viewer")).toBeVisible();

  // An invite finds the account by email and adds it to the team.
  await page.getByLabel("Invite by email").fill("contributor@peoplemaps.app");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByText("Team member added.")).toBeVisible();
  await expect(page.getByText("Cleo Contributor")).toBeVisible();
});

test("a viewer reads the map's admin lists and changes nothing", async ({
  page,
}) => {  await signInAsRole(page, "Viewer");
  await openMapAdmin(page);

  // The maps they hold a role on, each with its role beside the title.
  await expect(
    page.getByRole("button", { name: /Copenhagen Groceries/ })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Street Food Favorites/ })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Hidden Parks & Gardens/ })
  ).toBeVisible();
  await expect(page.getByText("viewer", { exact: true })).toHaveCount(3);

  // Reading is all a viewer can do: no settings, no team, no import, and no
  // buttons on a spot.
  await expect(
    page.getByRole("button", { name: "Settings", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Moderators", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Import GeoJSON" })
  ).toHaveCount(0);
  const row = page
    .getByRole("listitem")
    .filter({ hasText: "Rema 1000 Nørrebrogade" });
  await expect(row).toBeVisible();
  await expect(row.getByRole("button", { name: "Edit", exact: true })).toHaveCount(
    0
  );
  await expect(
    row.getByRole("button", { name: "Destroy spot" })
  ).toHaveCount(0);
});

test("a moderator keeps the map tidy but cannot change its settings", async ({
  page,
}) => {
  await signInAsRole(page, "Moderator");
  await openMapAdmin(page);

  // A moderator on the groceries and a reviewer on the coffee map.
  await expect(
    page.getByRole("button", { name: /Copenhagen Groceries/ })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Best Coffee in Copenhagen/ })
  ).toBeVisible();
  await expect(page.getByText("moderator", { exact: true })).toBeVisible();
  await expect(page.getByText("reviewer", { exact: true })).toBeVisible();

  // Content control, but not the map itself: no settings or team tabs.
  await expect(
    page.getByRole("button", { name: "Settings", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Moderators", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Import GeoJSON" })
  ).toBeVisible();

  const row = page
    .getByRole("listitem")
    .filter({ hasText: "Rema 1000 Nørrebrogade" });
  await row.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(row.getByText("hidden", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(row.getByText("hidden", { exact: true })).toHaveCount(0);
});

test("the admin manages every map, including the ones they do not own", async ({
  page,
}) => {
  await signInAsRole(page, "Admin");

  // A map with another owner still opens with its settings and team.
  await openMapAdmin(page, COFFEE_MAP);
  await expect(
    page.getByRole("button", { name: "Best Coffee in Copenhagen" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Settings", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Map settings" })
  ).toBeVisible();

  // The whole seeded set, and the groceries open as well.
  await page.goto(`/dashboard?map=${GROCERIES_MAP}`);
  await expect(
    page.getByRole("button", { name: /Copenhagen Groceries/ })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Late Night Eats" })
  ).toBeVisible();
});

test("a reviewer approves spots but cannot edit the map", async ({ page }) => {
  await signInAsRole(page, "Reviewer");
  await openMapAdmin(page);

  // Reviewer on both the groceries and the coffee map.
  await expect(page.getByText("reviewer", { exact: true })).toHaveCount(2);

  // Approving and rejecting only: no content editing, no settings, no import.
  await expect(
    page.getByRole("button", { name: "Settings", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Import GeoJSON" })
  ).toHaveCount(0);
  const row = page
    .getByRole("listitem")
    .filter({ hasText: "Rema 1000 Nørrebrogade" });
  await expect(row.getByRole("button", { name: "Edit", exact: true })).toHaveCount(
    0
  );
  await expect(row.getByRole("button", { name: "Hide", exact: true })).toHaveCount(
    0
  );
});
