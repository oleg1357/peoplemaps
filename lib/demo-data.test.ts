import { describe, expect, it } from "vitest";
import {
  DEMO_COMMENTS,
  DEMO_MAP_IDS,
  DEMO_MAPS,
  DEMO_NOTIFICATIONS,
  DEMO_REVIEWS,
  DEMO_ROUTES,
  DEMO_SPOTS,
  DEMO_ZONES,
} from "./demo-data";

const MAP_IDS = new Set<string>(Object.values(DEMO_MAP_IDS));
const SPOT_IDS = new Set(DEMO_SPOTS.map((s) => s._id));

describe("demo seeds", () => {
  it("has the seven maps, each with a unique id", () => {
    const ids = DEMO_MAPS.map((m) => m._id);
    expect(ids.length).toBe(7);
    expect(new Set(ids).size).toBe(7);
    for (const id of ids) expect(MAP_IDS.has(id)).toBe(true);
  });

  it("puts every spot on a seeded map, inside Copenhagen, with a unique id", () => {
    const seen = new Set<string>();
    expect(DEMO_SPOTS.length).toBeGreaterThan(100);
    for (const spot of DEMO_SPOTS) {
      expect(MAP_IDS.has(spot.mapId)).toBe(true);
      expect(spot.name.length).toBeGreaterThan(0);
      expect(spot.lat).toBeGreaterThan(55);
      expect(spot.lat).toBeLessThan(56);
      expect(spot.lng).toBeGreaterThan(12);
      expect(spot.lng).toBeLessThan(13);
      expect(spot._id).toBeTruthy();
      expect(seen.has(spot._id as string)).toBe(false);
      seen.add(spot._id as string);
    }
  });

  it("puts every zone and route on a seeded map", () => {
    for (const zone of DEMO_ZONES) {
      expect(MAP_IDS.has(zone.mapId)).toBe(true);
      expect(zone.name.length).toBeGreaterThan(0);
    }
    for (const route of DEMO_ROUTES) {
      expect(MAP_IDS.has(route.mapId)).toBe(true);
      expect(route.points.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("attaches reviews, comments and notifications to things that exist", () => {
    const reviewIds = new Set(DEMO_REVIEWS.map((r) => r._id));
    for (const review of DEMO_REVIEWS) {
      expect(SPOT_IDS.has(review.spotId)).toBe(true);
      expect(review.score).toBeGreaterThanOrEqual(1);
      expect(review.score).toBeLessThanOrEqual(5);
    }
    for (const comment of DEMO_COMMENTS) {
      expect(reviewIds.has(comment.reviewId)).toBe(true);
      if (comment.parentId) {
        expect(DEMO_COMMENTS.some((c) => c._id === comment.parentId)).toBe(true);
      }
    }
    for (const notification of DEMO_NOTIFICATIONS) {
      expect(notification.userId).toBeTruthy();
      expect(MAP_IDS.has(notification.mapId)).toBe(true);
    }
  });
});
