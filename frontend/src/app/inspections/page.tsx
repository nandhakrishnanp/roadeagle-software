import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  MapPin,
  PackageSearch,
  TriangleAlert,
} from "lucide-react";
import { BackendError } from "@/components/backend-error";
import { SeverityBadge } from "@/components/badges";
import {
  InspectionFilters,
  type FilterValues,
} from "@/components/inspections/filters";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { apiGet } from "@/lib/api/server";
import { proxyUrl } from "@/lib/api/proxy";
import type { InspectionPage } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

// Live dashboard data — allow blocking (non-instant) rendering.
export const instant = false;

const PAGE_SIZE = 20;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function str(sp: Record<string, string | string[] | undefined>, k: string) {
  const v = sp[k];
  return typeof v === "string" && v ? v : undefined;
}

export default async function InspectionsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(str(sp, "page") ?? "1") || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const filters: FilterValues = {
    severity: str(sp, "severity"),
    class_id: str(sp, "class_id"),
    verdict: str(sp, "verdict"),
    verification_status: str(sp, "verification_status"),
    image_kind: str(sp, "image_kind"),
    has_location: str(sp, "has_location"),
  };

  const result = await apiGet<InspectionPage>("/inspections", {
    ...filters,
    limit: PAGE_SIZE,
    offset,
  });

  const total = result.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function pageHref(p: number) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v) qs.set(k, v);
    if (p > 1) qs.set("page", String(p));
    const s = qs.toString();
    return s ? `/inspections?${s}` : "/inspections";
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Inspections</h1>
        <div className="ml-auto">
          <InspectionFilters initial={filters} align="right" />
        </div>
      </div>

      {result.error || !result.data ? (
        <BackendError message={result.error ?? "No data"} />
      ) : result.data.items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <PackageSearch className="size-8 text-muted-foreground" />
            <p className="font-medium">No inspections match these filters</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {total} result{total === 1 ? "" : "s"} · page {page} of{" "}
            {totalPages}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {result.data.items.map((item) => {
              const hasGps =
                item.location.lat !== null && item.location.lon !== null;
              return (
                <Link
                  key={item.inspection_id}
                  href={`/inspections/${item.inspection_id}`}
                  className="group"
                >
                  <Card className="h-full overflow-hidden p-0 transition-shadow group-hover:shadow-md">
                    <div className="relative bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={proxyUrl(item.image_url)}
                        alt={`Inspection ${item.inspection_id}`}
                        loading="lazy"
                        className="h-44 w-full object-cover"
                      />
                      <div className="absolute top-2 left-2">
                        <SeverityBadge
                          label={item.severity_max}
                          className="bg-background/90 shadow-sm backdrop-blur"
                        />
                      </div>
                      {item.failed_count > 0 && (
                        <div className="absolute top-2 right-2">
                          <Badge
                            variant="outline"
                            className="border-amber-500/40 bg-background/90 text-amber-700 dark:text-amber-400"
                          >
                            <TriangleAlert className="size-3" />
                            {item.failed_count} failed
                          </Badge>
                        </div>
                      )}
                    </div>
                    <CardContent className="space-y-2.5 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold">
                          #{item.inspection_id}
                        </p>
                      </div>
                      {item.classes.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {item.classes.map((c) => (
                            <Badge
                              key={c}
                              variant="outline"
                              className="text-xs font-normal"
                            >
                              {c}
                            </Badge>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <span>
                          {item.box_count} box{item.box_count === 1 ? "" : "es"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CircleCheck className="size-3.5 text-emerald-600" />
                          {item.confirmed_count} confirmed
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>{formatDateTime(item.created_at)}</span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1",
                            !hasGps && "text-muted-foreground/70 italic",
                          )}
                        >
                          <MapPin className="size-3.5 shrink-0" />
                          {hasGps
                            ? `${item.location.lat?.toFixed(4)}, ${item.location.lon?.toFixed(4)}`
                            : "No GPS"}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            {page > 1 ? (
              <Link
                href={pageHref(page - 1)}
                className={cn(buttonVariants({ variant: "outline" }))}
              >
                <ArrowLeft className="size-4" /> Previous
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "pointer-events-none opacity-50",
                )}
              >
                <ArrowLeft className="size-4" /> Previous
              </span>
            )}
            <span className="text-sm text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            {page < totalPages ? (
              <Link
                href={pageHref(page + 1)}
                className={cn(buttonVariants({ variant: "outline" }))}
              >
                Next <ArrowRight className="size-4" />
              </Link>
            ) : (
              <span
                aria-disabled="true"
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "pointer-events-none opacity-50",
                )}
              >
                Next <ArrowRight className="size-4" />
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
