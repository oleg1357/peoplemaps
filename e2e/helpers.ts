import { expect, type Page } from "@playwright/test";

// The seeded demo account (lib/auth-data.ts). Demo mode needs no backend, so
// every test signs in with it and works on the seeded data.
export const DEMO_EMAIL = "demo@peoplemaps.app";
export const DEMO_PASSWORD = "demo123";

export async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(DEMO_EMAIL);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("link", { name: "Dashboard" })).toBeVisible();
}
