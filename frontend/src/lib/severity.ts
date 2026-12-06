import type { SeverityLabel } from "@/lib/api/types";

export const SEVERITY_ORDER: SeverityLabel[] = ["none", "low", "medium", "high"];

export const SEVERITY_SCORE: Record<SeverityLabel, number> = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
};

export const SCORE_SEVERITY: Record<number, SeverityLabel> = {
  0: "none",
  1: "low",
  2: "medium",
  3: "high",
};

/** Data colors for map markers / box overlays (real colors, per mapcn skill). */
export const SEVERITY_HEX: Record<SeverityLabel, string> = {
  none: "#6b7280",
  low: "#22c55e",
  medium: "#f59e0b",
  high: "#ef4444",
};

export function severityHex(label: string | null | undefined): string {
  if (label && label in SEVERITY_HEX) {
    return SEVERITY_HEX[label as SeverityLabel];
  }
  return "#94a3b8";
}

/** Tailwind classes for severity badges in the app UI (theme colors). */
export const SEVERITY_BADGE_CLASSES: Record<string, string> = {
  high: "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400",
  medium:
    "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  low: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  none: "border-zinc-500/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
};

export const CLASS_OPTIONS: { id: number; name: string }[] = [
  { id: 0, name: "D00 longitudinal" },
  { id: 1, name: "D10 transverse" },
  { id: 2, name: "D20 alligator" },
  { id: 3, name: "D40 pothole" },
];
