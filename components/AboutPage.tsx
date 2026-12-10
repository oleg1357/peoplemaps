import Link from "next/link";
import { PeopleMapsLogo } from "@/components/Logo";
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
      <div className="mx-auto max-w-[900px] px-6 pt-16 pb-24">
        <header className="mb-12 flex flex-col items-center text-center">
          <PeopleMapsLogo size={96} />
          <span className="about-eyebrow mt-6">About PeopleMaps</span>
          <h1 className="mt-3 mb-4 text-[clamp(1.9em,4vw,2.6em)] font-extrabold tracking-[-0.03em] text-ink">
            Maps made by people, for people.
          </h1>
          <p className="mx-auto mt-0 mb-0 max-w-[560px] text-[1.08em] leading-relaxed text-muted-foreground">
            A collaborative map of the places that matter in your city — the
            hidden bakery, the community fridge, the quiet bench in the sun.
          </p>
        </header>

        <div className="grid gap-5 md:grid-cols-2">
          <section className="about-card">
            <span className="about-card-icon">
              <IconMapMarker size={22} />
            </span>
            <h2>Why</h2>
            <p>
              Cities are full of useful places nobody knows about. Maps work
              best when the people who live there keep them up to date, rather
              than when someone guesses from the outside.
            </p>
          </section>

          <section className="about-card">
            <span className="about-card-icon">
              <PeopleMapsLogo size={24} />
            </span>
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

        <div className="mt-12 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/map"
            prefetch={false}
            className={cn(
              buttonVariants({ size: "lg" }),
              "gap-2 rounded-[var(--radius)] px-6 text-base"
            )}
          >
            <IconMapMarker size={18} /> Open the map
          </Link>
          <Link
            href="/signup"
            prefetch={false}
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "rounded-[var(--radius)] bg-surface px-6 text-base"
            )}
          >
            Create a profile
          </Link>
        </div>
      </div>
    </div>
  );
}
