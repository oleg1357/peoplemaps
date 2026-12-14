import { expect, type Page } from "@playwright/test";

// The seeded demo account (lib/auth-data.ts). Demo mode needs no backend, so
// every test signs in with it and works on the seeded data.
export const DEMO_EMAIL = "demo@peoplemaps.app";
export const DEMO_PASSWORD = "demo123";

// Seeded maps (lib/demo-data.ts) and the spot the panels open on.
export const GROCERIES_MAP = "demo-cph-groceries";
export const COFFEE_MAP = "demo-coffee";
export const GROCERIES_SPOT = "demo-spot-g1";

export async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(DEMO_EMAIL);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
}

// The demo's seeded accounts, one click each on /login (lib/auth-data.ts):
// the owner of the seeded maps, a moderator, a viewer and the global admin.
export type DemoRole =
  | "Owner"
  | "Moderator"
  | "Reviewer"
  | "Viewer"
  | "Contributor"
  | "Admin";

export async function signInAsRole(
  page: Page,
  role: DemoRole
): Promise<void> {
  await page.goto("/login");
  await page.getByRole("button", { name: `Sign in as the ${role}` }).click();
  await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
}

// Signs a brand-new account up: the demo store keeps its users in
// localStorage, so a fresh email starts with nothing of its own.
export async function signUp(
  page: Page,
  email: string,
  firstName = "E2E"
): Promise<void> {
  await page.goto("/signup");
  await page.getByLabel("First name").fill(firstName);
  await page.getByLabel("Last name").fill("Visitor");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("e2e-password");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
}

export async function signOut(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Log out" }).first().click();
  await expect(page.getByRole("link", { name: "Login" })).toBeVisible();
}

// A map page in demo mode: the Leaflet map is up and its seeded pins have
// been drawn (the page fetches the map's spots after it mounts).
export async function openMap(
  page: Page,
  mapId: string = GROCERIES_MAP
): Promise<void> {
  await page.goto(`/map?map=${mapId}`);
  await expect(page.locator(".leaflet-container")).toBeVisible();
  await expect(page.locator(".pm-marker").first()).toBeVisible();
}

// A spot deep link: the map page opens with that spot's panel, its Close
// button focused (the panel is a dialog for the keyboard).
export async function openSpot(
  page: Page,
  spotId: string = GROCERIES_SPOT,
  mapId: string = GROCERIES_MAP
): Promise<void> {
  await page.goto(`/map?map=${mapId}&spot=${spotId}`);
  const panel = page.locator("#details");
  await expect(panel).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Close", exact: true })
  ).toBeFocused();
}

// The dashboard's Map admin tab for one map: its moderation views.
export async function openMapAdmin(
  page: Page,
  mapId: string = GROCERIES_MAP
): Promise<void> {
  await page.goto(`/dashboard?map=${mapId}`);
  await expect(page.getByRole("heading", { name: "Map Admin" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Spots", exact: true })
  ).toBeVisible();
}

// The add-spot flow places the spot where the map is clicked. The water east
// of the city centre holds no pins at the default zoom, so this click always
// lands on the map itself.
export async function placeSpot(page: Page): Promise<void> {
  const map = page.locator(".leaflet-container");
  const box = await map.boundingBox();
  if (!box) throw new Error("The map has no box to click in.");
  await map.click({
    position: {
      x: Math.min(1200, box.width - 60),
      y: Math.min(300, box.height - 60),
    },
  });
  // A draft pin appears at the click until the spot is saved.
  await expect(page.getByText("Click anywhere to move")).toBeVisible();
}

// Adds a spot on the Copenhagen Groceries map (it requires a street and a
// city), then waits for the new spot's own panel. The seeded maps accept
// spots straight away, so no pending-review message is shown.
export async function addSpot(page: Page, name: string): Promise<void> {
  await page.goto(`/map?map=${GROCERIES_MAP}&add=1`);
  await expect(
    page.getByRole("button", { name: "Cancel adding a spot" })
  ).toBeVisible();
  await placeSpot(page);

  const form = page.locator(".map-form-card");
  await form.getByPlaceholder("Spot name").fill(name);
  await form.getByPlaceholder(/^Street/).fill("E2E Testgade 1");
  await form.getByPlaceholder(/^City/).fill("Copenhagen");
  await form.getByRole("button", { name: "Save spot" }).click();

  await expect(
    page.locator("#details").getByRole("heading", { level: 2, name })
  ).toBeVisible();
}
