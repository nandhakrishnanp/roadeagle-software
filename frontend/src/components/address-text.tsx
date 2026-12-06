"use client";

import { useEffect, useState } from "react";
import { reverseGeocode } from "@/lib/geocode";

/**
 * Shows the reverse-geocoded address for a coordinate once loaded,
 * falling back to the raw coordinates meanwhile (and if lookup fails).
 */
export function AddressText({
  lat,
  lon,
  fallback,
  className,
}: {
  lat: number;
  lon: number;
  fallback: string;
  className?: string;
}) {
  const [address, setAddress] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    reverseGeocode(lat, lon).then((value) => {
      if (!cancelled && value) setAddress(value);
    });
    return () => {
      cancelled = true;
    };
  }, [lat, lon]);

  return (
    <span className={className} title={`${lat.toFixed(5)}, ${lon.toFixed(5)}`}>
      {address ?? fallback}
    </span>
  );
}
