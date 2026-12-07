import Link from "next/link";
import { ArrowRight, MonitorPlay } from "lucide-react";
import { DroneLogo } from "@/components/logo/drone-logo";
import { Drone3D } from "./drone-3d";
import { Reveal } from "./reveal";

export function CtaBand() {
  return (
    <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
      <Reveal>
        <div className="overflow-hidden rounded-xl bg-neutral-950 text-white">
          <div className="grid items-center gap-8 px-6 py-10 sm:px-10 lg:grid-cols-[1.1fr_0.9fr] lg:px-12 lg:py-12">
            <div>
              <h2 className="font-display text-4xl leading-[1.05] font-semibold tracking-tight text-balance uppercase sm:text-5xl">
                See your roads the way RoadEagle does.
              </h2>
              <p className="mt-4 max-w-lg leading-relaxed text-white/80">
                Open the live dashboard to explore the detection map,
                inspection detail with manual review, analytics and the
                drone&apos;s telemetry feed.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  href="/map"
                  className="group inline-flex h-11 items-center gap-2 rounded-md bg-[#d7e94b] px-5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-[#c9df3e]"
                >
                  Launch the dashboard
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <a
                  href="#dashboard"
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/40 px-5 text-sm font-medium text-white transition-colors hover:bg-white/10"
                >
                  <MonitorPlay className="size-4" />
                  Replay the tour
                </a>
              </div>
            </div>

            <div className="relative hidden h-64 overflow-hidden rounded-lg bg-neutral-100 md:block lg:h-72">
              <Drone3D variant="compact" />
            </div>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

const DASH_LINKS = [
  { href: "/map", label: "Map" },
  { href: "/inspections", label: "Inspections" },
  { href: "/analytics", label: "Analytics" },
  { href: "/telemetry", label: "Telemetry" },
];

const TOUR_LINKS = [
  { href: "#how", label: "How it works" },
  { href: "#live-demo", label: "Live scan demo" },
  { href: "#defects", label: "Defect classes" },
  { href: "#system", label: "System pipeline" },
];

export function Footer() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr] lg:px-8">
        <div>
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-brand text-neutral-900">
              <DroneLogo className="size-6" />
            </span>
            <span className="text-sm font-semibold tracking-tight">
              Road<span className="text-brand">Eagle</span>
            </span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
            A drone-based road defect detection system — Raspberry Pi in the
            air, FastAPI and Ollama on the ground, and a live dashboard for
            every crack in between.
          </p>
          <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Tech stack">
            {["Next.js", "FastAPI", "Ollama", "Raspberry Pi 4B", "MapLibre"].map(
              (t) => (
                <li
                  key={t}
                  className="rounded-full border bg-background px-2.5 py-1 font-mono text-[11px] text-muted-foreground"
                >
                  {t}
                </li>
              ),
            )}
          </ul>
        </div>

        <nav aria-label="Dashboard">
          <h3 className="text-sm font-semibold tracking-wide uppercase">Dashboard</h3>
          <ul className="mt-4 space-y-2.5">
            {DASH_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="text-sm text-muted-foreground transition-colors hover:text-brand"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Page tour">
          <h3 className="text-sm font-semibold tracking-wide uppercase">On this page</h3>
          <ul className="mt-4 space-y-2.5">
            {TOUR_LINKS.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  className="text-sm text-muted-foreground transition-colors hover:text-brand"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="border-t">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <p>RoadEagle — final-year project. Built for safer roads.</p>
          <p className="font-mono">drone · backend · dashboard</p>
        </div>
      </div>
    </footer>
  );
}
