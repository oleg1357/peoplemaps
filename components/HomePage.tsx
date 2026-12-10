"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PeopleMapsLogo } from "./Logo";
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
      <section className="mx-auto flex max-w-[760px] flex-col items-center px-6 pt-[88px] pb-14 text-center">
        <div className="animate-[home-logo-float_4s_ease-in-out_infinite] pb-7">
          <PeopleMapsLogo size={150} />
        </div>
        <h1 className="mt-0 mb-5 text-[clamp(2.1em,5vw,3em)] font-extrabold leading-[1.08] tracking-[-0.03em] text-ink">
          Maps made by people, for people.
        </h1>
        <p className="mt-0 mb-8 max-w-[560px] text-[1.12em] leading-relaxed text-muted-foreground">
          PeopleMaps is a collaborative map of the places that matter in your
          city — hidden bakeries, community fridges, quiet spots to sit. Anyone
          can add a spot, rate it, and keep it up to date.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4">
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
      </section>

      <section className="mx-auto max-w-[1080px] px-6 pt-6 pb-16">
        <h2 className="mt-0 mb-2 text-center text-[clamp(1.5em,3vw,2em)] font-bold tracking-[-0.02em]">
          Maps filled by people
        </h2>
        <p className="mt-0 mb-6 text-center text-[1.05em] text-muted-foreground">
          A few maps created and kept fresh by the community.
        </p>
        <div className="mb-[18px] flex flex-wrap justify-center gap-2 px-6">
          {HOME_CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              className={cn(
                "cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-all",
                category === c.value
                  ? "border-green bg-green text-white shadow-(--shadow-sm)"
                  : "border-border bg-surface text-muted-foreground hover:border-green hover:text-ink"
              )}
              onClick={() => setCategory(c.value)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="grid gap-5 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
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

      <section className="mx-auto max-w-[1080px] px-6 pt-4 pb-[72px]">
        <div className="home-cta-inner">
          <h2>Have a spot worth sharing?</h2>
          <p>
            Add your favourite places, rate the ones you know, and help keep the
            map useful for everyone around you.
          </p>
          <Link href="/map?add=1" prefetch={false} className="home-cta-btn">
            <IconMapMarker size={17} />
            Add a spot to the map
          </Link>
        </div>
      </section>
    </div>
  );
}