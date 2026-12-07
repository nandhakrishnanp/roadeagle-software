import { BackendError } from "@/components/backend-error";
import { DroneLive } from "@/components/drone/drone-live";
import { TelemetryTrackMap } from "@/components/map/telemetry-track-map";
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

  const trackMap =
    trackPoints.length > 0 ? (
      <div className="h-[170px] w-full overflow-hidden rounded-lg">
        <TelemetryTrackMap points={trackPoints} />
      </div>
    ) : (
      <p className="py-2 text-sm text-muted-foreground">
        No GPS samples this session.
      </p>
    );

  return (
    <div className="min-h-full bg-[linear-gradient(180deg,#dceefc_0%,#f2f8fd_55%,#ffffff_100%)] dark:bg-[linear-gradient(180deg,#0c1622_0%,#0a0f14_100%)]">
      <div className="mx-auto w-full max-w-[1400px] space-y-5 px-4 py-5 sm:px-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Telemetry</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live flight data from the RoadEagle drone — updates every 5 seconds
            while flying.
          </p>
        </div>

        {latestError ? (
          <BackendError message={latestError} />
        ) : (
          <DroneLive initial={latest.data} trackMap={trackMap} />
        )}
      </div>
    </div>
  );
}
