import { Drone3D } from "./drone-3d";
import { Reveal } from "./reveal";

/**
 * Editorial statement section under the sky hero — the white block steps
 * up into the hero (the notch in the reference), a front-on drone sits
 * above a single bold statement with a marker highlight.
 */
export function Statement() {
  return (
    <section className="relative bg-background">
      {/* Stepped tab rising into the hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-9 z-20 flex justify-center"
      >
        <div className="h-9 w-[min(720px,84%)] bg-background" />
      </div>

      <div className="mx-auto max-w-4xl px-4 pt-14 pb-20 text-center sm:px-6 sm:pt-16 sm:pb-24">
        <Reveal>
          <div className="mx-auto h-52 w-full max-w-xl sm:h-64">
            <Drone3D variant="front" />
          </div>
        </Reveal>

        <Reveal delay={120}>
          <p className="mx-auto mt-10 max-w-3xl text-2xl leading-snug font-bold tracking-tight text-balance sm:text-[2rem]">
            From highways to city streets, RoadEagle delivers{" "}
            <mark className="rounded-[3px] bg-[#e3f26b] px-1 text-inherit">
              smarter, faster, and safer
            </mark>{" "}
            road maintenance for the modern infrastructure team.
          </p>
        </Reveal>

        <Reveal delay={220}>
          <a
            href="#how"
            className="mt-8 inline-block text-sm font-medium underline decoration-[#9db82e] decoration-2 underline-offset-4 transition-colors hover:text-brand"
          >
            See how it works
          </a>
        </Reveal>
      </div>
    </section>
  );
}
