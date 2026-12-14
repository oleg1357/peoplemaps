import { expect, test } from "@playwright/test";
import { signOut, signUp, GROCERIES_MAP, openMap } from "./helpers";

// The plain visitor: no account, no map of their own. Everything they can see
// and the places where the site asks them to sign in.

test("a visitor browses the maps on the home page by category", async ({
  page,
}) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Maps filled by people" })
  ).toBeVisible();
  // The live counts beside the hero say what the site actually holds.
  await expect(page.getByText("Public maps", { exact: true })).toBeVisible();

  const groceries = page.getByRole("link", { name: /Copenhagen Groceries/ });
  await expect(groceries).toBeVisible();

  // A category with no maps says so instead of showing an empty grid.
  await page.getByRole("button", { name: "Sports", exact: true }).click();
  await expect(page.getByText("Nothing in this category yet")).toBeVisible();
  await expect(groceries).toHaveCount(0);

  // "All" brings the maps back.
  await page.getByRole("button", { name: "All", exact: true }).click();
  await expect(groceries).toBeVisible();
});

test("a visitor opens a map from the home page and searches its spots", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Copenhagen Groceries/ }).click();

  // The map page keeps the chosen map in its switcher.
  await expect(page).toHaveURL(/\/map/);
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.locator("#map-buttons select")).toHaveValue(GROCERIES_MAP);

  // The search field counts its matches, and Enter opens the first one.
  const search = page.getByRole("searchbox", { name: "Search spots" });
  await search.fill("Rema");
  await expect(page.locator(".map-search-count")).toHaveText("1");
  await search.press("Enter");

  const panel = page.locator("#details");
  await expect(
    panel.getByRole("heading", { level: 2, name: "Rema 1000 Nørrebrogade" })
  ).toBeVisible();

  // Closing removes the panel and leaves the map in view.
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator(".leaflet-container")).toBeVisible();
});

test("a search with no matches says so quietly", async ({ page }) => {
  await openMap(page);

  await page.getByRole("searchbox", { name: "Search spots" }).fill("zzzz");
  await expect(page.locator(".map-search-count")).toHaveText("0");
  await expect(page.getByText("No spots match the search")).toBeAttached();
});

test("a visitor reads a spot without being able to confirm it", async ({
  page,
}) => {
  await openMap(page);
  await page.goto(`/map?map=${GROCERIES_MAP}&spot=demo-spot-g1`);

  const panel = page.locator("#details");
  await expect(
    panel.getByRole("heading", { level: 2, name: "Rema 1000 Nørrebrogade" })
  ).toBeVisible();
  // The details, the reviews and the status history are all public.
  await expect(panel.getByText("Daily 08–22")).toBeVisible();
  await expect(panel.getByText("💡 The cheap coffee beans are actually great.")).toBeVisible();
  await expect(panel.getByText("from 2 reviews")).toBeVisible();
  await expect(panel.getByText("Parking is a pain but prices are unbeatable.")).toBeVisible();

  // Reviews are readable, but voting, replying, reviewing, adding photos and
  // reporting all need an account, as the API does (401/403).
  await expect(panel.getByRole("button", { name: "Helpful" })).toHaveCount(0);
  await expect(panel.getByRole("button", { name: "Reply" })).toHaveCount(0);
  await expect(panel.locator(".spot-review-form")).toHaveCount(0);
  await expect(
    panel.getByText("Sign in to review and vote on this spot.")
  ).toBeVisible();
  await expect(panel.getByRole("button", { name: "Add a photo" })).toHaveCount(0);

  // Reporting is for signed-in people; the status is confirmed by them too.
  await expect(panel.getByRole("button", { name: "Report" })).toHaveCount(0);
  await expect(
    panel.getByText("Sign in to confirm it is still up to date.")
  ).toBeVisible();
});

test("a visitor is asked to sign in before adding a spot", async ({ page }) => {
  await page.goto(`/map?map=${GROCERIES_MAP}&add=1`);

  await expect(page.getByText("Could not add spot:", { exact: false })).toBeVisible();
  await expect(page.getByText("You must be signed in to add a spot.")).toBeVisible();
  // The form never opened, so the map stays as it was.
  await expect(page.locator(".map-form-card")).toHaveCount(0);
});

test("a visitor reads the About page", async ({ page }) => {
  await page.goto("/about");

  await expect(
    page.getByRole("heading", {
      name: "Maps made by the people who use them.",
    })
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Why" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How" })).toBeVisible();
  await expect(
    page.getByText("Keep spots current — mark them open, closed or unknown.")
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the map" })).toBeVisible();
});

test("a wrong address shows the 404 page", async ({ page }) => {
  await page.goto("/no-such-page");

  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByText("404", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Go to the map" }).click();
  await expect(page).toHaveURL(/\/map/);
});

test("a wrong password keeps a visitor on the login page", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("demo@peoplemaps.app");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Log in" }).click();

  await expect(page.getByText("Invalid email or password.")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("signed out, the dashboard asks a visitor to sign in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();

  // /admin redirects to the dashboard, which asks for the same sign-in.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login/);
});

test("a new account signs up, sees its dashboard and signs out again", async ({
  page,
}) => {
  const email = `e2e-${Date.now()}@peoplemaps.app`;
  await signUp(page, email, "Ada");

  // The name it signed up with, its plan, and the nav's signed-in links.
  await page.goto("/dashboard");
  await expect(
    page.getByRole("heading", { level: 1, name: "Ada Visitor" })
  ).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("0 of 5 maps")).toBeVisible();

  await signOut(page);
});
