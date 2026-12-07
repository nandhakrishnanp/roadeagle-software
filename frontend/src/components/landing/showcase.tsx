"use client";

import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  ListChecks,
  Map as MapIcon,
  ScanSearch,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

interface Tab {
  id: string;
  label: string;
  icon: LucideIcon;
  blurb: string;
  image: string;
  alt: string;
  route: string;
  routeLabel: string;
}

const TABS: Tab[] = [
  {
    id: "map",
    label: "Detection map",
    icon: MapIcon,
    blurb: "Every located inspection plotted and colour-coded by its worst severity, with one-tap severity filters.",
    image: "/landing/map.png",
    alt: "RoadEagle detection map with severity filter bubbles",
    route: "/map",
    routeLabel: "localhost:3001/map",
  },
  {
    id: "inspections",
    label: "Inspections",
    icon: ListChecks,
    blurb: "A filterable flight log — severity, class, verdict, verification status and GPS — with pagination built in.",
    image: "/landing/inspections.png",
    alt: "Inspection list with severity badges and filters",
    route: "/inspections",
    routeLabel: "localhost:3001/inspections",
  },
  {
    id: "detail",
    label: "Inspection detail",
    icon: ScanSearch,
    blurb: "The source image with detection boxes, per-box crops, AI verifier details and manual review controls.",
    image: "/landing/inspection-detail.png",
    alt: "Inspection detail with box overlays, crops and manual review",
    route: "/inspections",
    routeLabel: "localhost:3001/inspections/#",
  },
  {
    id: "analytics",
    label: "Analytics",
    icon: BarChart3,
    blurb: "Totals and breakdowns by severity, defect class, verdict and verification status — the network-health view.",
    image: "/landing/analytics.png",
    alt: "Analytics charts by severity, class, verdict and verification status",
    route: "/analytics",
    routeLabel: "localhost:3001/analytics",
  },
  {
    id: "telemetry",
    label: "Live telemetry",
    icon: Activity,
    blurb: "Battery, speed, altitude, GPS and Raspberry Pi vitals streamed from the drone, with its flight track on the map.",
    image: "/landing/telemetry.png",
    alt: "Live drone telemetry, Raspberry Pi vitals and flight track",
    route: "/telemetry",
    routeLabel: "localhost:3001/telemetry",
  },
];

const CYCLE_MS = 5200;

export function Showcase() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setActive((a) => (a + 1) % TABS.length), CYCLE_MS);
    return () => clearInterval(t);
  }, [paused]);

  const tab = TABS[active];

  return (
    <section id="dashboard" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
      <SectionHeading eyebrow="The dashboard" title="Mission control for your roads">
        This is the actual RoadEagle interface — browse a flight, drill into a
        detection, or watch the drone breathe down the telemetry wire.
      </SectionHeading>

      <div
        className="mt-14 grid gap-6 lg:grid-cols-[340px_1fr] lg:gap-8"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {/* Tab list */}
        <Reveal className="flex flex-col gap-2.5">
          {TABS.map(({ id, label, icon: Icon, blurb }, i) => {
            const isActive = i === active;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActive(i)}
                aria-pressed={isActive}
                className={cn(
                  "group rounded-xl border p-4 text-left transition-all duration-300",
                  isActive
                    ? "border-brand/50 bg-brand/[0.06]"
                    : "border-border bg-card hover:border-brand/30 hover:bg-accent/50",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex size-9 items-center justify-center rounded-lg transition-colors",
                      isActive
                        ? "bg-brand text-neutral-900"
                        : "bg-muted text-muted-foreground group-hover:text-brand",
                    )}
                  >
                    <Icon className="size-4.5" />
                  </span>
                  <span className="font-semibold">{label}</span>
                  <ArrowUpRight
                    className={cn(
                      "ml-auto size-4 transition-all",
                      isActive ? "text-brand opacity-100" : "opacity-0 group-hover:opacity-60",
                    )}
                  />
                </span>
                {isActive && (
                  <span className="animate-pop mt-2 block text-sm leading-relaxed text-muted-foreground">
                    {blurb}
                  </span>
                )}
                {/* auto-cycle progress */}
                {isActive && !paused && (
                  <span className="mt-3 block h-1 overflow-hidden rounded-full bg-brand/15">
                    <span
                      key={id}
                      className="block h-full origin-left bg-brand"
                      style={{ animation: `landing-progress-x ${CYCLE_MS}ms linear forwards` }}
                    />
                  </span>
                )}
              </button>
            );
          })}

          <Link
            href={tab.route}
            className="group inline-flex items-center gap-1.5 self-start px-1 pt-2 text-sm font-semibold text-brand"
          >
            Open this view in the dashboard
            <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </Reveal>

        {/* Browser frame */}
        <Reveal delay={120}>
          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center gap-3 border-b bg-muted/60 px-4 py-2.5">
              <span className="flex gap-1.5" aria-hidden="true">
                <span className="size-3 rounded-full bg-red-400" />
                <span className="size-3 rounded-full bg-amber-400" />
                <span className="size-3 rounded-full bg-emerald-400" />
              </span>
              <span className="mx-auto w-full max-w-sm truncate rounded-md bg-background px-3 py-1 text-center font-mono text-[11px] text-muted-foreground sm:text-xs">
                {tab.routeLabel}
              </span>
              <span className="hidden w-12 sm:block" aria-hidden="true" />
            </div>
            <div className="relative aspect-[16/10] w-full bg-muted">
              <Image
                key={tab.id}
                src={tab.image}
                alt={tab.alt}
                fill
                sizes="(min-width: 1024px) 820px, 100vw"
                className="animate-pop object-cover object-top"
                priority={active === 0}
              />
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Screenshots from the running RoadEagle dashboard — open one above
            to try it live.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
