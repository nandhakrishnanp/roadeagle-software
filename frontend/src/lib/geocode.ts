/**
 * Reverse geocoding via the Nominatim /reverse endpoint
 * (https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=…&lon=…&zoom=18).
 *
 * Polite-use measures per the Nominatim usage policy: requests are queued
 * one at a time (~1 s apart), results are cached in memory and in
 * localStorage (addresses for a coordinate don't change).
 */

interface NominatimResponse {
  display_name?: string;
  address?: {
    house_number?: string;
    road?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state?: string;
    postcode?: string;
    country?: string;
  };
}

function formatAddress(data: NominatimResponse): string | null {
  const a = data.address;
  if (!a) return data.display_name ?? null;

  const road = [a.house_number, a.road].filter(Boolean).join(" ");
  const place = a.city || a.town || a.village || a.suburb || a.county || "";
  const parts = [road, place, a.postcode, a.country].filter(Boolean);
  const unique = [...new Set(parts)];
  return unique.length > 0 ? unique.join(", ") : (data.display_name ?? null);
}

const memoryCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string | null>>();
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

function storageKey(lat: number, lon: number): string {
  return `roadeagle-addr:${lat.toFixed(5)},${lon.toFixed(5)}`;
}

function readStored(lat: number, lon: number): string | null {
  try {
    return window.localStorage.getItem(storageKey(lat, lon));
  } catch {
    return null;
  }
}

function store(lat: number, lon: number, value: string) {
  try {
    window.localStorage.setItem(storageKey(lat, lon), value);
  } catch {
    /* storage unavailable (private mode etc.) — memory cache still works */
  }
}

async function fetchAddress(
  lat: number,
  lon: number,
): Promise<string | null> {
  // Serialize requests and keep ~1 s between them (Nominatim policy).
  const task = queue.then(async () => {
    const wait = Math.max(0, 1100 - (Date.now() - lastRequestAt));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestAt = Date.now();

    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const data = (await res.json()) as NominatimResponse;
    return formatAddress(data);
  });
  queue = task.catch(() => undefined);
  return task;
}

export function reverseGeocode(
  lat: number,
  lon: number,
): Promise<string | null> {
  const key = `${lat.toFixed(5)},${lon.toFixed(5)}`;

  const mem = memoryCache.get(key);
  if (mem) return Promise.resolve(mem);

  const stored = readStored(lat, lon);
  if (stored) {
    memoryCache.set(key, stored);
    return Promise.resolve(stored);
  }

  const pending = inFlight.get(key);
  if (pending) return pending;

  const promise = fetchAddress(lat, lon)
    .then((value) => {
      if (value) {
        memoryCache.set(key, value);
        store(lat, lon, value);
      }
      return value;
    })
    .catch(() => null)
    .finally(() => inFlight.delete(key));

  inFlight.set(key, promise);
  return promise;
}
