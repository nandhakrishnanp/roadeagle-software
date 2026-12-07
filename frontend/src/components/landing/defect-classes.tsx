import { SEVERITY_HEX, SEVERITY_ORDER } from "@/lib/severity";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

const DEFECTS: {
  code: string;
  name: string;
  body: string;
  art: React.ReactNode;
}[] = [
  {
    code: "D00",
    name: "Longitudinal",
    body: "Runs with the traffic — early structural fatigue written along the lane.",
    art: (
      <path
        d="M6 34 L28 27 L46 36 L66 28 L86 35 L104 29 L118 33"
        className="crack-line"
      />
    ),
  },
  {
    code: "D10",
    name: "Transverse",
    body: "Cuts across the lane — often thermal, always worth a trend line.",
    art: (
      <path
        d="M60 4 L52 20 L64 36 L54 52 L62 64"
        className="crack-line"
      />
    ),
  },
  {
    code: "D20",
    name: "Alligator",
    body: "Interlocking polygons — the base has weakened and the surface is mapping it.",
    art: (
      <g className="crack-line">
        <polygon points="30,14 52,8 66,22 60,42 38,48 24,32" fill="none" />
        <polygon points="66,22 88,14 104,28 96,50 74,54 60,42" fill="none" />
        <path d="M52 8 L52 30 M38 48 L50 32" fill="none" />
      </g>
    ),
  },
  {
    code: "D40",
    name: "Pothole",
    body: "The crater. Verified, GPS-pinned and ranked first for the repair crew.",
    art: (
      <g className="crack-line" fill="none">
        <ellipse cx="62" cy="34" rx="26" ry="16" />
        <ellipse cx="62" cy="34" rx="14" ry="8" />
        <path d="M40 26 L22 14 M84 28 L102 16 M86 44 L104 52" />
      </g>
    ),
  },
];

export function DefectClasses() {
  return (
    <section id="defects" className="border-y bg-muted/40">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
        <SectionHeading
          eyebrow="Defect classes"
          title="Four signatures, one severity scale"
        >
          Every box the drone draws is classified, verified, and scored from{" "}
          <span className="font-semibold text-foreground">none</span> to{" "}
          <span className="font-semibold text-foreground">high</span> — the same
          scale that colours the map.
        </SectionHeading>

        <div className="mt-14 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {DEFECTS.map((d, i) => (
            <Reveal key={d.code} delay={i * 110}>
              <article className="group h-full border-t-2 border-foreground/80 pt-5">
                <div className="relative flex h-28 items-center justify-center rounded-md bg-muted">
                  <svg
                    viewBox="0 0 124 68"
                    className="h-full w-full p-3 text-foreground/60"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    {d.art}
                  </svg>
                  <span className="absolute top-2.5 left-2.5 rounded bg-brand px-1.5 py-0.5 font-mono text-[11px] font-bold text-neutral-900">
                    {d.code}
                  </span>
                </div>
                <div className="pt-5">
                  <h3 className="font-display text-xl font-medium tracking-tight uppercase">{d.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {d.body}
                  </p>
                  {/* severity scale */}
                  <div className="mt-4 flex gap-1" aria-hidden="true">
                    {SEVERITY_ORDER.map((s, si) => (
                      <span
                        key={s}
                        className="h-1.5 flex-1 rounded-full transition-all duration-300 group-hover:opacity-100"
                        style={{
                          backgroundColor: SEVERITY_HEX[s],
                          opacity: 0.35 + si * 0.2,
                        }}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] tracking-wide text-muted-foreground uppercase">
                    none · low · medium · high
                  </p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
