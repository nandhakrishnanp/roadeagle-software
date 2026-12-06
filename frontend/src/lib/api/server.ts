/**
 * Server-only FastAPI client. Sends the dashboard key from the server
 * environment — never import this from a client component; browser code
 * goes through app/api/backend/[...path]/route.ts instead.
 */

export interface ApiResult<T> {
  data: T | null;
  /** Human-readable error message, null on success. */
  error: string | null;
  /** HTTP status, or 0 when the request never reached the backend. */
  status: number;
}

type Params = Record<string, string | number | boolean | undefined | null>;

function apiBaseUrl(): string {
  return process.env.API_BASE_URL ?? "http://127.0.0.1:8000";
}

export function dashboardKey(): string {
  return process.env.DASHBOARD_API_KEY ?? "";
}

export async function apiGet<T>(
  path: string,
  params?: Params,
): Promise<ApiResult<T>> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  try {
    const res = await fetch(`${apiBaseUrl()}/api/v1${path}${suffix}`, {
      headers: { "X-API-Key": dashboardKey() },
      cache: "no-store",
    });
    if (!res.ok) {
      let message = `Request failed (${res.status})`;
      try {
        const body = await res.json();
        if (body?.detail?.message) message = body.detail.message;
      } catch {
        /* non-JSON error body */
      }
      return { data: null, error: message, status: res.status };
    }
    return { data: (await res.json()) as T, error: null, status: res.status };
  } catch {
    return {
      data: null,
      error: `Backend unreachable at ${apiBaseUrl()} — is it running on port 8000?`,
      status: 0,
    };
  }
}
