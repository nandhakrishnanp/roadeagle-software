"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useMemo } from "react";
import { SeverityBadge } from "@/components/badges";
import {
  Map,
  MapControls,
  MapMarker,
  MarkerContent,
  MarkerPopup,
  useMap,
} from "@/components/ui/map";
import { proxyUrl } from "@/lib/api/proxy";
import type { InspectionSummary } from "@/lib/api/types";
import { formatDateTime } from "@/lib/format";
import { severityHex } from "@/lib/severity";

/** Default view (Colombo, Sri Lanka — from the API spec example) when no located inspections exist. */
const FALLBACK_CENTER: [number, number] = [79.8612, 6.9271];

function FitBounds({ points }: { points: [number, number][] }) {
  const { map, isLoaded } = useMap();

  useEffect(() => {
    if (!map || !isLoaded || points.length < 2) return;
    const lngs = points.map((p) => p[0]);
    const lats = points.map((p) => p[1]);
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: 48, duration: 600 },
    );
  }, [map, isLoaded, points]);

  return null;
}

export function DetectionsMap({
  inspections,
}: {
  inspections: InspectionSummary[];
}) {
  const located = useMemo(
    () =>
      inspections.filter(
        (i) => i.location.lat !== null && i.location.lon !== null,
      ),
    [inspections],
  );

  const points = useMemo<[number, number][]>(
    () =>
      located.map((i) => [i.location.lon as number, i.location.lat as number]),
    [located],
  );

  const center: [number, number] =
    points.length === 1 ? points[0] : FALLBACK_CENTER;
  const zoom = points.length <= 1 ? 12 : 11;

  return (
    <Map center={center} zoom={zoom} className="h-full w-full">
      <FitBounds points={points} />
      <MapControls
        position="bottom-right"
        showZoom
        showCompass
        showLocate
        showFullscreen
      />
      {located.map((inspection) => {
        const color = severityHex(inspection.severity_max);
        const isHigh = inspection.severity_max === "high";
        return (
          <MapMarker
            key={inspection.inspection_id}
            longitude={inspection.location.lon as number}
            latitude={inspection.location.lat as number}
          >
            <MarkerContent>
              <div
                className={`rounded-full border-2 border-white shadow-md ${
                  isHigh ? "size-5" : "size-4"
                }`}
                style={{ backgroundColor: color }}
                title={`Inspection #${inspection.inspection_id}`}
              />
            </MarkerContent>
            <MarkerPopup closeButton className="w-60">
              <div className="space-y-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={proxyUrl(inspection.image_url)}
                  alt={`Inspection ${inspection.inspection_id}`}
                  className="h-28 w-full rounded-md object-cover"
                />
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Inspection #{inspection.inspection_id}
                  </p>
                  <SeverityBadge label={inspection.severity_max} />
                </div>
                {inspection.classes.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {inspection.classes.join(", ")}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  {inspection.confirmed_count}/{inspection.box_count} boxes
                  confirmed · {formatDateTime(inspection.created_at)}
                </p>
                <Link
                  href={`/inspections/${inspection.inspection_id}`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
                >
                  View inspection <ArrowRight className="size-3.5" />
                </Link>
              </div>
            </MarkerPopup>
          </MapMarker>
        );
      })}
    </Map>
  );
}
