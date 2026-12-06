import { NextResponse, type NextRequest } from "next/server";
import { dashboardKey } from "@/lib/api/server";

/**
 * Same-origin proxy to the FastAPI backend. Adds the dashboard API key
 * server-side so the browser never sees it, and lets <img> tags load
 * authenticated inspection images / box crops.
 *
 * Only the dashboard's read + box-review surface is allowlisted.
 */

const ALLOWED_ROOTS = new Set([
  "inspections",
  "boxes",
  "stats",
  "telemetry",
]);

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(request: NextRequest, ctx: Ctx): Promise<Response> {
  const { path } = await ctx.params;
  if (!path.length || !ALLOWED_ROOTS.has(path[0])) {
    return NextResponse.json(
      { detail: { code: "not_found", message: "Not proxied" } },
      { status: 404 },
    );
  }
  // The only write the dashboard key may perform is PATCH /boxes/{id}
  // (the backend enforces this too — belt and braces).
  if (request.method === "PATCH" && path[0] !== "boxes") {
    return NextResponse.json(
      { detail: { code: "read_only_key", message: "Read-only proxy" } },
      { status: 403 },
    );
  }

  const base = process.env.API_BASE_URL ?? "http://127.0.0.1:8000";
  const url = `${base}/api/v1/${path.join("/")}${request.nextUrl.search}`;

  const headers: Record<string, string> = {
    "X-API-Key": dashboardKey(),
  };
  const contentType = request.headers.get("content-type");
  if (contentType) headers["Content-Type"] = contentType;

  try {
    const upstream = await fetch(url, {
      method: request.method,
      headers,
      body:
        request.method === "GET" || request.method === "HEAD"
          ? undefined
          : await request.arrayBuffer(),
      cache: "no-store",
    });

    const body = await upstream.arrayBuffer();
    const respHeaders: Record<string, string> = {};
    const upstreamType = upstream.headers.get("content-type");
    if (upstreamType) respHeaders["Content-Type"] = upstreamType;
    if (request.method === "GET") {
      respHeaders["Cache-Control"] = "private, no-store";
    }
    return new NextResponse(body, {
      status: upstream.status,
      headers: respHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        detail: {
          code: "backend_unavailable",
          message: `Backend unreachable at ${base}`,
        },
      },
      { status: 502 },
    );
  }
}

export const GET = handle;
export const PATCH = handle;
