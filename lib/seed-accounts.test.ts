import { describe, expect, it } from "vitest";
import { DEMO_ACCOUNTS, INITIAL_USERS, SEED_ACCOUNTS } from "./auth-data";
import { DEMO_MAP_ROLES } from "./demo-data";

describe("the seed accounts", () => {
  it("has six accounts with unique ids and fake e-mails", () => {
    expect(SEED_ACCOUNTS).toHaveLength(6);
    expect(new Set(SEED_ACCOUNTS.map((a) => a.id)).size).toBe(6);
    expect(new Set(SEED_ACCOUNTS.map((a) => a.email)).size).toBe(6);
    for (const account of SEED_ACCOUNTS) {
      expect(account.email).toMatch(/@(peoplemaps\.app)$/);
      expect(account.password.length).toBeGreaterThanOrEqual(7);
    }
  });

  it("has one owner, of one map, and one global admin", () => {
    expect(SEED_ACCOUNTS.filter((a) => a.role === "Owner")).toHaveLength(1);
    expect(SEED_ACCOUNTS.find((a) => a.role === "Owner")?.owns).toBe(
      "copenhagen-groceries"
    );
    expect(SEED_ACCOUNTS.filter((a) => a.role === "Admin")).toHaveLength(1);
    expect(
      SEED_ACCOUNTS.filter((a) => a.owns !== null)
    ).toHaveLength(1);
  });

  it("only grants the known map roles", () => {
    const allowed = ["viewer", "reviewer", "moderator"];
    for (const account of SEED_ACCOUNTS) {
      for (const role of account.roles) {
        expect(allowed).toContain(role.role);
        expect(role.slug).toMatch(/^[a-z0-9-]+$/);
      }
    }
  });

  it("feeds the demo's sign-in list and its users", () => {
    expect(INITIAL_USERS).toHaveLength(SEED_ACCOUNTS.length);
    expect(DEMO_ACCOUNTS).toHaveLength(SEED_ACCOUNTS.length);
    expect(DEMO_ACCOUNTS.map((a) => a.email)).toEqual(
      SEED_ACCOUNTS.map((a) => a.email)
    );
    // The roles reach the demo maps too: the moderator is on the groceries.
    expect(DEMO_MAP_ROLES["demo-cph-groceries"]["5"]).toBe("moderator");
    expect(DEMO_MAP_ROLES["demo-cph-groceries"]["6"]).toBe("viewer");
    expect(DEMO_MAP_ROLES["demo-cph-groceries"]["8"]).toBe("reviewer");
    // The contributor and the admin hold no map roles.
    const rolesFor = (id: string) =>
      Object.values(DEMO_MAP_ROLES).filter((byUser) => byUser[id]);
    expect(rolesFor("9")).toHaveLength(0);
    expect(rolesFor("7")).toHaveLength(0);
  });
});
