"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapCard, type HomeMapCardData } from "./MapCard";
import { IconMapMarker } from "./icons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";
import { backendLive } from "@/lib/api-client";
import { demoFetchMapData } from "@/lib/demo-store";

export const HOME_CATEGORIES: { value: string; label: string }[] = [
  { value: "", label: "All" },
  { value: "food", label: "Food & drink" },
  { value: "sights", label: "Sightseeing" },
  { value: "shopping", label: "Shopping" },
  { value: "outdoors", label: "Outdoors" },
  { value: "nightlife", label: "Nightlife" },
  { value: "arts", label: "Arts & culture" },
  { value: "sports", label: "Sports" },
  { value: "other", label: "Other" },
];

export function HomePage({ liveMaps = [] }: { liveMaps?: HomeMapCardData[] }) {
  // Public maps + their spot counts are resolved server-side (see app/page.tsx)
  // and passed in as props, so the homepage makes no client data requests.
  // Demo mode keeps its spots in this browser (a map can be filled through
  // Map admin → Import GeoJSON), so the cards' counts are refreshed here.
  const [allMaps, setAllMaps] = useState(liveMaps);
  useEffect(() => {
    setAllMaps(liveMaps);
    if (backendLive) return;
    let active = true;
    void (async () => {
      try {
        const counts = await Promise.all(
          liveMaps.map(async (map) => {
            const data = await demoFetchMapData(map.id);
            return [map.id, data.spots.length] as const;
          })
        );
        if (!active) return;
        const byId = new Map(counts);
        setAllMaps(
          liveMaps.map((map) => ({
            ...map,
            spotCount: byId.get(map.id) ?? map.spotCount,
          }))
        );
      } catch {
        // keep the seeded counts
      }
    })();
    return () => {
      active = false;
    };
  }, [liveMaps]);

  const [category, setCategory] = useState("");
  const filtered =
    category === "" ? allMaps : allMaps.filter((m) => (m.category ?? "") === category);

  return (
    <div className="page">
      <section className="home-hero">
        <div className="home-hero-body">
          <span className="home-eyebrow">A community atlas</span>
          <h1 className="home-hero-title">
            Good places are better shared.
          </h1>
          <p className="home-hero-sub">
            Find the places people know and love, from neighbourhood cafés to
            community fridges. Add what you know and help keep each map useful.
          </p>
          <div className="home-hero-actions">
            <Link
              href="/map"
              prefetch={false}
              className={cn(
                buttonVariants({ size: "lg" }),
                "gap-2 px-6 text-base max-[480px]:w-full max-[480px]:justify-center"
              )}
            >
              <IconMapMarker size={18} /> Explore the map
            </Link>
            <Link
              href="/signup"
              prefetch={false}
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "px-6 text-base max-[480px]:w-full max-[480px]:justify-center"
              )}
            >
              Get started
            </Link>
          </div>
        </div>
        {/* What is on the site right now, so the hero says something the page
            actually holds instead of a decoration. */}
        <dl className="home-hero-stats">
          <div>
            <dt>Public maps</dt>
            <dd>{allMaps.length}</dd>
          </div>
          <div>
            <dt>Places mapped</dt>
            <dd>{allMaps.reduce((sum, m) => sum + m.spotCount, 0)}</dd>
          </div>
        </dl>
      </section>

      <section className="home-maps">
        <div className="home-section-heading">
          <div>
            <span className="home-eyebrow">Explore</span>
            <h2 className="home-section-title">Maps filled by people</h2>
          </div>
          <p className="home-section-sub">Find a map for wherever you want to go.</p>
        </div>
        <div className="home-map-filters" aria-label="Filter maps by category">
          {HOME_CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              className={cn("home-map-filter", category === c.value && "active")}
              aria-pressed={category === c.value}
              onClick={() => setCategory(c.value)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="home-maps-grid">
          {filtered.map((m, i) => (
            <MapCard key={m.id} map={m} index={i} />
          ))}
        </div>
        {filtered.length === 0 && (
          <div className="home-empty">
            <span className="home-empty-icon">
              <IconMapMarker size={26} />
            </span>
            <strong>
              {category === ""
                ? "No public maps yet"
                : "Nothing in this category yet"}
            </strong>
            <p>
              Maps appear here once their owner publishes them — or open the map
              and start one for the places you know.
            </p>
            <Link
              href="/map"
              prefetch={false}
              className={cn(
                buttonVariants({ size: "sm" }),
                "rounded-full px-4"
              )}
            >
              Open the map
            </Link>
          </div>
        )}
      </section>

      <section className="home-cta">
        <div className="home-cta-inner">
          <div>
            <h2>Have a spot worth sharing?</h2>
            <p>
              Add the places you know, say what makes them worth the trip, and
              help keep the map useful for everyone around you.
            </p>
          </div>
          <Link href="/map?add=1" prefetch={false} className="home-cta-btn">
            <IconMapMarker size={17} />
            Add a spot
          </Link>
        </div>
      </section>
    </div>
  );
}