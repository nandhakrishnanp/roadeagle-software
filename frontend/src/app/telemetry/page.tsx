import { Navigation } from "lucide-react";
import { BackendError } from "@/components/backend-error";
import { DroneLive } from "@/components/drone/drone-live";
import { TelemetryTrackMap } from "@/components/map/telemetry-track-map";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiGet } from "@/lib/api/server";
import type { Page, Telemetry, TelemetryLatest } from "@/lib/api/types";

// Live dashboard data — allow blocking (non-instant) rendering.
export const instant = false;

export default async function DronePage() {
  const [latest, track] = await Promise.all([
    apiGet<TelemetryLatest>("/telemetry/latest"),
    apiGet<Page<Telemetry>>("/telemetry", { order: "asc", limit: 1000 }),
  ]);

  // 404 on /latest simply means "no drone sample yet" — not an error state.
  const latestError =
    latest.error && latest.status !== 404 ? latest.error : null;

  const trackPoints = (track.data?.items ?? [])
    .filter((t) => t.lat !== null && t.lon !== null)
    .map((t) => ({ lat: t.lat as number, lon: t.lon as number }));

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Telemetry</h1>
      </div>

      {latestError ? (
        <BackendError message={latestError} />
      ) : (
        <DroneLive initial={latest.data} />
      )}

      <Card className="overflow-hidden p-0">
        <CardHeader className="p-4 pb-3 sm:p-6 sm:pb-3">
          <CardTitle className="flex items-center gap-2">
            <Navigation className="size-5" /> Flight track
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {trackPoints.length > 0 ? (
            <div className="h-[380px] w-full">
              <TelemetryTrackMap points={trackPoints} />
            </div>
          ) : (
            <p className="px-4 pb-6 text-sm text-muted-foreground sm:px-6">
              No GPS samples this session.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
