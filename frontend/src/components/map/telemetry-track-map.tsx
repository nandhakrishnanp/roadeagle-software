"use client";

import { Navigation } from "lucide-react";
import { useEffect, useMemo } from "react";
import {
  Map,
  MapControls,
  MapMarker,
  MapRoute,
  MarkerContent,
  useMap,
} from "@/components/ui/map";

export interface TrackPoint {
  lat: number;
  lon: number;
}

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

export function TelemetryTrackMap({ points }: { points: TrackPoint[] }) {
  const coordinates = useMemo<[number, number][]>(
    () => points.map((p) => [p.lon, p.lat]),
    [points],
  );

  const last = points[points.length - 1];
  const center: [number, number] = last ? [last.lon, last.lat] : FALLBACK_CENTER;

  return (
    <Map center={center} zoom={14} className="h-full w-full">
      <FitBounds points={coordinates} />
      <MapControls position="bottom-right" showZoom showCompass showLocate />
      {coordinates.length > 1 && (
        <MapRoute coordinates={coordinates} color="#2563eb" width={3} />
      )}
      {last && (
        <MapMarker longitude={last.lon} latitude={last.lat}>
          <MarkerContent>
            <div className="flex size-8 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-md">
              <Navigation className="size-4" />
            </div>
          </MarkerContent>
        </MapMarker>
      )}
    </Map>
  );
}
