"use client";

import Link from "next/link";
import { IconMapMarker, IconUser } from "./icons";

export interface HomeMapCardData {
  id: string;
  slug?: string;
  title: string;
  description: string;
  ownerName: string;
  spotCount: number;
  accent?: string;
  coverUrl?: string | null;
  category?: string | null;
  tags?: string | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  food: "Food & drink",
  sights: "Sightseeing",
  shopping: "Shopping",
  outdoors: "Outdoors",
  nightlife: "Nightlife",
  arts: "Arts & culture",
  sports: "Sports",
  other: "Other",
};

export function MapCard({
  map,
  index,
}: {
  map: HomeMapCardData;
  index: number;
}) {
  const hues = ["#61C67A", "#69D57C", "#4BB0E8", "#F0AD00", "#E8796F"];
  const accent = map.accent ?? hues[index % hues.length];
  // Sluggable maps get a permalink; everything else deep-links to the shared
  // /map page with `?map=<id>` (which the map page resolves against its list).
  const href = map.slug
    ? `/map/${encodeURIComponent(map.slug)}`
    : map.id
      ? `/map?map=${encodeURIComponent(map.id)}`
      : "/map";

  // prefetch={false}: the target is the heavy client-side /map/[slug] page, and
  // prefetching each visible card would execute the dynamic route on Vercel for
  // every homepage visit (~15 extra serverless requests). No navigation benefit.
  return (
    <Link href={href} className="home-map-card" prefetch={false}>
      {map.coverUrl ? (
        <div className="home-map-card-art">
          <img src={map.coverUrl} alt="" className="home-map-card-cover" />
        </div>
      ) : (
        // Without a cover the map's colour is a hairline rule at the top of the
        // card rather than a filled block, which keeps the grid quiet.
        <span
          aria-hidden="true"
          className="home-map-card-accent"
          style={{ backgroundColor: accent }}
        />
      )}
      <div className="home-map-card-body">
        {map.category && (
          <span className="home-map-card-category">
            {CATEGORY_LABELS[map.category] ?? map.category}
          </span>
        )}
        <h3>{map.title}</h3>
        <p className="home-map-card-desc">{map.description}</p>
      </div>
      <div className="home-map-card-foot">
        <span className="home-map-card-stat">
          <IconMapMarker size={13} />
          {map.spotCount} spot{map.spotCount === 1 ? "" : "s"}
        </span>
        <span className="home-map-card-stat">
          <IconUser size={13} />
          {map.ownerName}
        </span>
        <span className="home-map-card-go">
          Open
          <span aria-hidden="true">→</span>
        </span>
      </div>
    </Link>
  );
}
