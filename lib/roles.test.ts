import { describe, expect, it } from "vitest";
import {
  ALL_CAPABILITIES,
  ROLE_CAPABILITIES,
  TEAM_GRANTABLE_CAPABILITIES,
  capabilitiesForMember,
  capsMatchRole,
  sanitizeCapabilities,
  type MapCapability,
} from "./roles";

describe("capabilitiesForMember", () => {
  it("uses the role preset", () => {
    expect(capabilitiesForMember({ role: "viewer" })).toEqual(["read", "export"]);
    expect(capabilitiesForMember({ role: "reviewer" })).toEqual([
      "read",
      "export",
      "approve",
    ]);
    expect(capabilitiesForMember({ role: "moderator" })).toContain("moderate");
  });

  it("defaults to the moderator preset when no role is stored", () => {
    expect(capabilitiesForMember({})).toEqual([
      "read",
      "export",
      "approve",
      "moderate",
      "staff",
    ]);
  });

  it("lets explicit capabilities override the preset", () => {
    expect(capabilitiesForMember({ role: "moderator", capabilities: ["read"] })).toEqual([
      "read",
    ]);
  });

  it("never grants manage to a team member", () => {
    expect(
      capabilitiesForMember({
        role: "moderator",
        capabilities: ["manage", "read"] as MapCapability[],
      })
    ).toEqual(["read"]);
    expect(TEAM_GRANTABLE_CAPABILITIES).not.toContain("manage");
  });
});

describe("sanitizeCapabilities", () => {
  it("keeps known grants only, without duplicates", () => {
    expect(
      sanitizeCapabilities(["read", "read", "moderate", "manage", "bogus"])
    ).toEqual(["read", "moderate"]);
  });

  it("returns null for a non-list", () => {
    expect(sanitizeCapabilities("read")).toBeNull();
    expect(sanitizeCapabilities(null)).toBeNull();
    expect(sanitizeCapabilities(42)).toBeNull();
  });

  it("returns an empty list for an empty one", () => {
    expect(sanitizeCapabilities([])).toEqual([]);
  });
});

describe("capsMatchRole", () => {
  it("matches a preset exactly and not a subset", () => {
    expect(capsMatchRole([...ROLE_CAPABILITIES.reviewer], "reviewer")).toBe(true);
    expect(capsMatchRole(["read"], "reviewer")).toBe(false);
    expect(capsMatchRole([...ROLE_CAPABILITIES.viewer], "moderator")).toBe(false);
  });
});

describe("role presets", () => {
  it("are subsets of all capabilities, and manage stays owner-only", () => {
    for (const role of Object.values(ROLE_CAPABILITIES)) {
      for (const cap of role) expect(ALL_CAPABILITIES).toContain(cap);
      expect(role).not.toContain("manage");
    }
  });
});
