import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

const STEPS: { title: string; body: string; tag: string }[] = [
  {
    title: "Fly & capture",
    body: "The drone sweeps the road surface, capturing inspection imagery along its route with the Raspberry Pi flight stack.",
    tag: "camera · GPS · heading",
  },
  {
    title: "Detect on board",
    body: "An onboard detector draws a box around every suspected defect — class and confidence included — then uploads image + boxes.",
    tag: "boxes · confidence",
  },
  {
    title: "Verify with AI",
    body: "The backend crops each detection and asks a vision model to confirm or reject it and score its severity — asynchronously, so the drone never waits.",
    tag: "Ollama · async · 202",
  },
  {
    title: "Review & prioritise",
    body: "Confirmed defects land on the dashboard map, severity-coloured and filterable — ready for manual review and repair planning.",
    tag: "map · review · analytics",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
      <SectionHeading eyebrow="How it works" title="From runway to repair list in four steps">
        No manual road walks, no screenshot archaeology — defects go from lens to
        dashboard in one automated pipeline.
      </SectionHeading>

      <div className="mt-14 border-t">
        {STEPS.map((s, i) => (
          <Reveal key={s.title} delay={i * 90}>
            <div className="grid gap-2 border-b py-7 sm:grid-cols-[72px_1fr_1.5fr] sm:gap-6 sm:items-baseline">
              <span className="font-mono text-sm font-semibold text-brand">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="font-display text-2xl font-medium tracking-tight uppercase">
                {s.title}
              </h3>
              <div>
                <p className="max-w-xl leading-relaxed text-muted-foreground">
                  {s.body}
                </p>
                <p className="mt-2 font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
                  {s.tag}
                </p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
