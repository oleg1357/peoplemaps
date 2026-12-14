import Link from "next/link";
import { IconMapMarker } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STEPS = [
  "Create a map about anything you care about.",
  "Add spots with a quick review and rating.",
  "Keep spots current — mark them open, closed or unknown.",
  "Save your favourites and share the map with others.",
  "Be respectful and accurate so other people can rely on the map.",
];

export function AboutPage() {
  return (
    <div className="page">
      <div className="mx-auto max-w-[820px] px-6 pt-16 pb-24">
        <header className="home-hero about-hero">
          <div className="home-hero-body">
            <span className="home-eyebrow">About PeopleMaps</span>
            <h1 className="home-hero-title">Maps made by the people who use them.</h1>
            <p className="home-hero-sub">
              A collaborative map of the places that matter in your city — the
              hidden bakery, the community fridge, the quiet bench in the sun.
            </p>
          </div>
        </header>

        <div className="about-grid">
          <section className="about-card">
            <h2>Why</h2>
            <p>
              Cities are full of useful places nobody knows about. Maps work
              best when the people who live there keep them up to date, rather
              than when someone guesses from the outside.
            </p>
          </section>

          <section className="about-card">
            <h2>How</h2>
            <ol className="about-steps">
              {STEPS.map((step, i) => (
                <li key={step}>
                  <span>{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="about-actions">
          <Link
            href="/map"
            prefetch={false}
            className={cn(buttonVariants({ size: "lg" }), "gap-2 px-6 text-base")}
          >
            <IconMapMarker size={18} /> Open the map
          </Link>
          <Link
            href="/signup"
            prefetch={false}
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "px-6 text-base"
            )}
          >
            Create a profile
          </Link>
        </div>
      </div>
    </div>
  );
}
