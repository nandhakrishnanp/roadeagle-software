import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { BackendError } from "@/components/backend-error";
import { DetectionsMap } from "@/components/map/detections-map";
import { apiGet } from "@/lib/api/server";
import type { InspectionPage, StatsSummary } from "@/lib/api/types";
import { SEVERITY_ORDER, severityHex } from "@/lib/severity";
import { cn } from "@/lib/utils";

// Live dashboard data — allow blocking (non-instant) rendering.
export const instant = false;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function param(v: string | string[] | undefined): string | undefined {
  return typeof v === "string" && v ? v : undefined;
}

const bubbleClass = (active: boolean) =>
  cn(
    "inline-flex items-center gap-1.5 rounded-full border bg-background/90 px-3 py-1 text-sm shadow-sm backdrop-blur transition-colors hover:bg-accent",
    active && "bg-brand text-neutral-900 hover:bg-brand",
  );

export default async function MapPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const severity = param(sp.severity);
  const classId = param(sp.class_id);
  const verdict = param(sp.verdict);

  const [located, stats] = await Promise.all([
    apiGet<InspectionPage>("/inspections", {
      has_location: true,
      limit: 200,
      severity,
      class_id: classId,
      verdict,
    }),
    apiGet<StatsSummary>("/stats/summary"),
  ]);

  if (located.error || !located.data) {
    return (
      <div className="p-4 sm:p-6">
        <BackendError message={located.error ?? "No data"} />
      </div>
    );
  }

  const noGpsCount =
    stats.data !== null
      ? stats.data.inspections - stats.data.images_with_location
      : null;

  const severityHref = (s: string | null) => {
    const p = new URLSearchParams();
    if (s) p.set("severity", s);
    if (classId) p.set("class_id", classId);
    if (verdict) p.set("verdict", verdict);
    const qs = p.toString();
    return qs ? `/map?${qs}` : "/map";
  };

  return (
    <div className="relative h-[calc(100dvh-7.1rem)] w-full md:h-dvh">
      <div className="absolute inset-0">
        <DetectionsMap inspections={located.data.items} />
      </div>

      {/* Floating severity bubbles */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex flex-wrap gap-1.5">
          <Link href={severityHref(null)} className={bubbleClass(!severity)}>
            All
          </Link>
          {SEVERITY_ORDER.map((s) => (
            <Link
              key={s}
              href={severityHref(s)}
              className={cn(bubbleClass(severity === s), "capitalize")}
            >
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: severityHex(s) }}
              />
              {s}
            </Link>
          ))}
        </div>

        {located.data.items.length > 0 && (
          <span className="pointer-events-auto hidden shrink-0 items-center rounded-full border bg-background/90 px-3 py-1 text-sm shadow-sm backdrop-blur sm:inline-flex">
            {located.data.total} located
          </span>
        )}
      </div>

      {/* Floating no-GPS bubble */}
      {located.data.items.length === 0 && noGpsCount !== null && (
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border bg-background/95 px-3.5 py-1.5 text-sm whitespace-nowrap shadow-sm backdrop-blur">
          <TriangleAlert className="size-4 shrink-0 text-amber-500" />
          No located inspections — {noGpsCount} without GPS
        </div>
      )}
    </div>
  );
}
