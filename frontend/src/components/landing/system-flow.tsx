import {
  ArrowRight,
  Bot,
  Drone,
  KeyRound,
  Monitor,
  Server,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

interface Node {
  icon: LucideIcon;
  title: string;
  sub: string;
  lines: string[];
}

const NODES: Node[] = [
  {
    icon: Drone,
    title: "Drone · Raspberry Pi 4B",
    sub: "droneRpi onboard software",
    lines: ["POST image + detector boxes", "POST telemetry · every 2 s"],
  },
  {
    icon: Server,
    title: "Backend · FastAPI",
    sub: "inspection ingestion + stats",
    lines: ["202 + status URL (async)", "crop + prompt per box"],
  },
  {
    icon: Bot,
    title: "Ollama verifier",
    sub: "internal only — never exposed",
    lines: ["confirm / reject each box", "severity: none → high"],
  },
  {
    icon: Monitor,
    title: "Dashboard · Next.js",
    sub: "map · inspections · telemetry",
    lines: ["GET via server-side proxy", "API key never reaches browser"],
  },
];

function Connector({ label, flip = false }: { label: string; flip?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="relative hidden h-8 items-center justify-center lg:flex lg:h-auto lg:flex-1"
    >
      <div className="relative mx-1 h-px w-full bg-brand/40">
        <span className="animate-flow-dot absolute top-1/2 size-2 -translate-y-1/2 rounded-full bg-brand" />
      </div>
      <span className="absolute -bottom-7 left-1/2 w-max -translate-x-1/2 font-mono text-[10px] whitespace-nowrap text-muted-foreground">
        {label}
      </span>
      <ArrowRight
        className={`size-4 shrink-0 text-brand ${flip ? "rotate-180" : ""}`}
      />
    </div>
  );
}

const NOTES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Timer,
    title: "Async by design",
    body: "The drone uploads and flies on — verification finishes in the background and the dashboard polls for the verdict.",
  },
  {
    icon: KeyRound,
    title: "Keys stay on the server",
    body: "The browser only talks to the dashboard's server-side proxy. Ollama and API keys are never exposed to drone or browser.",
  },
];

export function SystemFlow() {
  return (
    <section id="system" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
      <SectionHeading eyebrow="Under the wings" title="One pipeline, three machines, zero exposed keys">
        The drone is the only uploader. Everything else — verification, storage,
        serving — happens behind the backend.
      </SectionHeading>

      {/* Flow diagram: horizontal on desktop, stacked on mobile */}
      <Reveal className="mt-16">
        <div className="flex flex-col items-stretch gap-8 lg:flex-row lg:items-center lg:gap-1">
          {NODES.map((n, i) => (
            <div key={n.title} className="contents">
              {i > 0 && (
                <div className="relative flex justify-center lg:hidden" aria-hidden="true">
                  <span className="h-8 w-px bg-brand/40" />
                  <span className="animate-flow-dot absolute left-1/2 size-2 -translate-x-1/2 rounded-full bg-brand" />
                </div>
              )}
              <article className="group rounded-xl border bg-card p-5 transition-colors hover:border-brand/40 lg:w-56 lg:shrink-0">
                <span className="flex size-11 items-center justify-center rounded-xl bg-brand/10 text-brand transition-all group-hover:bg-brand group-hover:text-neutral-900">
                  <n.icon className="size-5.5" />
                </span>
                <h3 className="mt-4 text-sm font-semibold">{n.title}</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">{n.sub}</p>
                <ul className="mt-3 space-y-1.5">
                  {n.lines.map((l) => (
                    <li
                      key={l}
                      className="rounded-md bg-muted/70 px-2 py-1 font-mono text-[10.5px] leading-snug text-muted-foreground"
                    >
                      {l}
                    </li>
                  ))}
                </ul>
              </article>
              {i < NODES.length - 1 && (
                <div className="hidden lg:contents">
                  <Connector label={["image + boxes", "crop + prompt", "verdict + severity"][i]} />
                </div>
              )}
            </div>
          ))}
        </div>
      </Reveal>

      <div className="mt-14 grid gap-5 sm:grid-cols-2">
        {NOTES.map(({ icon: Icon, title, body }, i) => (
          <Reveal key={title} delay={i * 120}>
            <div className="flex h-full gap-4 rounded-xl border bg-card p-6 transition-colors hover:border-brand/40">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-brand text-neutral-900">
                <Icon className="size-5.5" />
              </span>
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {body}
                </p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
