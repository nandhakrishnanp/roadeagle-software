/**
 * Convert a backend path ("/api/v1/inspections/12/image") into a same-origin
 * proxy URL ("/api/backend/inspections/12/image") so <img> tags and browser
 * fetches work without exposing the dashboard API key to the browser.
 */
export function proxyUrl(apiPath: string): string {
  if (apiPath.startsWith("/api/v1")) return `/api/backend${apiPath.slice(7)}`;
  return apiPath;
}
