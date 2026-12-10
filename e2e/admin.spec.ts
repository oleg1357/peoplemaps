import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// /admin redirects to the dashboard, whose "Map admin" tab holds the
// moderation panels: the map list, then the selected map's contents.
test("the dashboard's Map admin tab lists maps and their moderation tools", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/dashboard/);

  await page.getByRole("tab", { name: "Map admin" }).click();
  await expect(
    page.getByRole("button", { name: /Copenhagen Groceries/ })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Zones & routes" })
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Activity" })).toBeVisible();

  // The free plan's quota: the dashboard header says the plan, and the create
  // form says how much of it is left (the demo account owns one public map).
  await expect(page.getByText("1 of 2 public ·")).toBeVisible();
  await page.getByRole("button", { name: "Create map" }).click();
  await expect(page.getByText("1 of 2 public maps")).toBeVisible();
  await expect(page.getByText("0 of 1 private maps")).toBeVisible();

  // The map's pin options for creators live in its settings.
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByText("Pin size", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Show spot names beside the pins")
  ).toBeVisible();
  await expect(page.getByText("Open framed on every spot")).toBeVisible();

  // More display options: the pin shape, a status ring, zone names, route
  // arrows and the choropleth legend.
  await expect(page.getByText("Pin shape", { exact: true })).toBeVisible();
  await expect(page.getByText("Ring each pin by its status")).toBeVisible();
  await expect(page.getByText("Show zone names on the map")).toBeVisible();
  await expect(
    page.getByText("Show direction arrows on routes")
  ).toBeVisible();
  await expect(page.getByText("Show the choropleth legend")).toBeVisible();
});
