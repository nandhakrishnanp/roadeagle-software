"use client";

import { useEffect, useState } from "react";
import { Crosshair } from "lucide-react";
import type { SeverityLabel } from "@/lib/api/types";
import { SEVERITY_HEX } from "@/lib/severity";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

interface DemoDefect {
  code: string;
  name: string;
  severity: SeverityLabel;
  confidence: string;
  blurb: string;
  action: string;
  box: { left: string; top: string; width: string; height: string };
}

const DEFECTS: DemoDefect[] = [
  {
    code: "D00",
    name: "Longitudinal crack",
    severity: "medium",
    confidence: "0.91",
    blurb: "A crack running parallel to the direction of travel — the classic early warning that the pavement structure is starting to fail.",
    action: "Tracked on the map by severity and class.",
    box: { left: "5%", top: "29%", width: "38%", height: "21%" },
  },
  {
    code: "D10",
    name: "Transverse crack",
    severity: "low",
    confidence: "0.87",
    blurb: "A crack cutting across the lane. Often thermal in origin, but worth logging now so its spread can be measured flight over flight.",
    action: "Trended in Analytics by defect class.",
    box: { left: "66%", top: "9%", width: "22%", height: "43%" },
  },
  {
    code: "D20",
    name: "Alligator cracking",
    severity: "high",
    confidence: "0.89",
    blurb: "Interconnected cracks forming a reptile-skin pattern — the surface is telling you the base underneath has weakened.",
    action: "Flagged for priority manual review.",
    box: { left: "24%", top: "62%", width: "32%", height: "31%" },
  },
  {
    code: "D40",
    name: "Pothole",
    severity: "high",
    confidence: "0.94",
    blurb: "The one every driver feels. Detected, verified and pinned with GPS so repair crews go straight to the right spot.",
    action: "Pinned at worst-severity on the Map.",
    box: { left: "60%", top: "65%", width: "30%", height: "29%" },
  },
];

function RoadScene() {
  return (
    <svg
      viewBox="0 0 800 560"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <rect width="800" height="560" fill="#1b1b1f" />
      <rect y="70" width="800" height="420" fill="#2b2b31" />
      <rect y="94" width="800" height="6" fill="#e5e5e5" opacity="0.75" />
      <rect y="460" width="800" height="6" fill="#e5e5e5" opacity="0.75" />
      {[30, 190, 350, 510, 670].map((x) => (
        <rect key={x} x={x} y="272" width="72" height="12" rx="3" fill="#facc15" opacity="0.85" />
      ))}

      {/* D00 longitudinal crack */}
      <g stroke="#0e0e11" fill="none" strokeLinecap="round">
        <path d="M36 212 L92 202 L140 218 L196 206 L252 220 L306 208 L344 216" strokeWidth="6" />
        <path d="M140 218 L162 238 M252 220 L268 240" strokeWidth="3" />
      </g>
      {/* D10 transverse crack */}
      <g stroke="#0e0e11" fill="none" strokeLinecap="round">
        <path d="M596 96 L586 140 L602 182 L590 224 L600 258" strokeWidth="6" />
        <path d="M602 182 L626 196 M590 224 L568 240" strokeWidth="3" />
      </g>
      {/* D20 alligator cracking */}
      <g stroke="#0e0e11" fill="none" strokeWidth="3.5">
        <polygon points="230,400 270,372 314,388 330,428 300,462 248,458 218,430" />
        <polygon points="262,408 292,398 306,424 288,446 258,440 248,420" />
        <path d="M270 372 L278 404 M314 388 L292 406 M248 458 L266 438" />
      </g>
      {/* D40 pothole */}
      <g>
        <ellipse cx="575" cy="425" rx="66" ry="42" fill="#131316" stroke="#4b4b55" strokeWidth="6" />
        <ellipse cx="575" cy="425" rx="38" ry="24" fill="#0b0b0d" />
        <g stroke="#0e0e11" strokeWidth="4" strokeLinecap="round">
          <path d="M520 400 L488 374 M628 406 L664 384 M640 440 L676 452 M560 462 L548 494" />
        </g>
      </g>
      {/* speckle */}
      {[
        [120, 130], [420, 150], [700, 180], [180, 500], [470, 480], [90, 330], [720, 520], [380, 320],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 4 : 6} fill="#3a3a41" />
      ))}
    </svg>
  );
}

export function ScanDemo() {
  const [active, setActive] = useState(3);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setActive((a) => (a + 1) % DEFECTS.length), 2600);
    return () => clearInterval(t);
  }, [paused]);

  const defect = DEFECTS[active];
  const hex = SEVERITY_HEX[defect.severity];

  return (
    <section id="live-demo" className="border-y bg-muted/40">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1fr_1.15fr] lg:px-8">
        <div>
          <SectionHeading align="left" eyebrow="Live scan demo" title="Watch it spot defects as it flies">
            This is the same box-and-verify story your dashboard tells — simulated
            here. Pick a detection to see how RoadEagle labels it.
          </SectionHeading>

          <Reveal delay={120} className="mt-8 flex flex-col gap-2.5">
            {DEFECTS.map((d, i) => {
              const isActive = i === active;
              return (
                <button
                  key={d.code}
                  type="button"
                  onClick={() => setActive(i)}
                  onMouseEnter={() => setActive(i)}
                  aria-pressed={isActive}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-all",
                    isActive
                      ? "border-brand/50 bg-brand/[0.06]"
                      : "border-border bg-card hover:border-brand/30",
                  )}
                >
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: SEVERITY_HEX[d.severity] }}
                  />
                  <span className="font-mono text-sm font-bold">{d.code}</span>
                  <span className="text-sm font-medium">{d.name}</span>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">
                    conf {d.confidence}
                  </span>
                </button>
              );
            })}
          </Reveal>

          <Reveal delay={200}>
            <div
              key={defect.code}
              className="animate-pop mt-5 rounded-xl border bg-card p-5"
            >
              <div className="flex items-center gap-2.5">
                <h3 className="font-semibold">
                  {defect.code} · {defect.name}
                </h3>
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white capitalize"
                  style={{ backgroundColor: hex }}
                >
                  {defect.severity}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {defect.blurb}
              </p>
              <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-brand">
                <Crosshair className="size-4" />
                {defect.action}
              </p>
            </div>
          </Reveal>
        </div>

        <Reveal delay={150}>
          <div
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            <div className="relative overflow-hidden rounded-xl border">
              <div className="relative aspect-[10/7] w-full">
                <RoadScene />

                {/* detection boxes */}
                {DEFECTS.map((d, i) => {
                  const isActive = i === active;
                  return (
                    <div
                      key={d.code}
                      className={cn(
                        "absolute rounded-md border-2 transition-all duration-500",
                        isActive
                          ? "scale-[1.02] opacity-100"
                          : "opacity-40 saturate-50",
                      )}
                      style={{
                        ...d.box,
                        borderColor: SEVERITY_HEX[d.severity],
                      }}
                    >
                      <span
                        className="absolute -top-6 left-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap text-white"
                        style={{ backgroundColor: SEVERITY_HEX[d.severity] }}
                      >
                        {d.code} · {d.confidence}
                      </span>
                    </div>
                  );
                })}

                {/* scanning sweep */}
                <div
                  aria-hidden="true"
                  className="animate-scan-y pointer-events-none absolute inset-x-0 h-16 bg-brand/15"
                  style={{ borderBottom: "2px solid var(--brand)" }}
                />

                {/* HUD chrome */}
                <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-black/45 px-3.5 py-2 font-mono text-[10px] tracking-widest text-white/85 backdrop-blur-sm sm:text-[11px]">
                  <span className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-red-500 animate-blink-soft" />
                    CAM · LIVE PREVIEW
                  </span>
                  <span>GPS LOCK · 9 SATS</span>
                </div>
                <span aria-hidden="true" className="absolute top-10 left-2.5 size-5 border-t-2 border-l-2 border-white/60" />
                <span aria-hidden="true" className="absolute top-10 right-2.5 size-5 border-t-2 border-r-2 border-white/60" />
                <span aria-hidden="true" className="absolute bottom-2.5 left-2.5 size-5 border-b-2 border-l-2 border-white/60" />
                <span aria-hidden="true" className="absolute right-2.5 bottom-2.5 size-5 border-r-2 border-b-2 border-white/60" />
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Illustrative preview — the real dashboard shows your drone&apos;s
              actual detections.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
