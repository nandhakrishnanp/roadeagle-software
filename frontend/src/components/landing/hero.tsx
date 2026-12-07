import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Drone3D } from "./drone-3d";
import { Reveal } from "./reveal";

/**
 * Editorial sky hero (reference: FLIGHT-style) — condensed headline, the
 * 3D drone floating centre-frame over a sky photo, one lime pill CTA.
 * Sized to fit the first screen without scrolling on desktop or mobile.
 * Explicit colours on purpose: it behaves like a photo backdrop in both
 * app themes.
 */
export function Hero() {
  return (
    <section
      className="relative overflow-hidden text-neutral-900"
      style={{
        backgroundImage: "url(/landing/sky-background.jpg)",
        backgroundSize: "cover",
        backgroundPosition: "center 38%",
      }}
    >
      <div className="mx-auto max-w-7xl px-4 pt-24 sm:px-6 sm:pt-28 lg:px-8">
        <Reveal>
          <h1 className="font-display mx-auto max-w-4xl text-center text-[clamp(2.1rem,6.5vw,4.6rem)] leading-[1.02] font-semibold tracking-tight text-balance uppercase">
            The future of reliable road inspection
          </h1>
        </Reveal>
        <Reveal delay={120}>
          <p className="mx-auto mt-4 max-w-xl text-center text-sm text-neutral-800 text-pretty sm:text-base">
            Real-time, precise data for road infrastructure monitoring,
            delivered effortlessly.
          </p>
        </Reveal>
      </div>

      {/* Drone centre-frame over the clouds */}
      <Reveal delay={220} className="relative mx-auto w-full max-w-4xl px-4 sm:px-6">
        <div className="relative h-[230px] sm:h-[300px] lg:h-[330px]">
          <Drone3D />
        </div>
      </Reveal>

      <div className="relative flex justify-center pb-16 sm:pb-20">
        <Reveal delay={320}>
          <Link
            href="/map"
            className="group inline-flex h-11 items-center gap-2 rounded-md bg-[#d7e94b] px-5 text-sm font-semibold text-neutral-900 transition-colors hover:bg-[#c9df3e]"
          >
            Open the dashboard
            <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
