import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  CircleCheck,
  Images,
  MapPin,
  ScanSearch,
  TriangleAlert,
} from "lucide-react";
import { AddressText } from "@/components/address-text";
import { BackendError } from "@/components/backend-error";
import {
  SeverityBadge,
  StatusBadge,
  VerdictBadge,
} from "@/components/badges";
import { BoxReview } from "@/components/inspections/box-review";
import { StatusPoller } from "@/components/inspections/status-poller";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { apiGet } from "@/lib/api/server";
import { proxyUrl } from "@/lib/api/proxy";
import type { Box, InspectionDetail } from "@/lib/api/types";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { severityHex } from "@/lib/severity";

// Live dashboard data — allow blocking (non-instant) rendering.
export const instant = false;

function BoxOverlay({
  box,
  detail,
}: {
  box: Box;
  detail: InspectionDetail;
}) {
  const [x1, y1, x2, y2] = box.box_xyxy;
  const left = (x1 / detail.image_width) * 100;
  const top = (y1 / detail.image_height) * 100;
  const width = ((x2 - x1) / detail.image_width) * 100;
  const height = ((y2 - y1) / detail.image_height) * 100;
  const color = severityHex(box.severity_label);

  return (
    <a
      href={`#box-${box.box_id}`}
      title={`${box.class_name} · ${box.verdict}`}
      className="group absolute"
      style={{
        left: `${left}%`,
        top: `${top}%`,
        width: `${width}%`,
        height: `${height}%`,
        border: `2px solid ${color}`,
      }}
    >
      <span
        className="absolute -top-5 left-0 px-1 py-px text-[10px] font-medium whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100"
        style={{ backgroundColor: color }}
      >
        {box.class_name} · {box.severity_label ?? "no severity"}
      </span>
    </a>
  );
}

export default async function InspectionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const inspectionId = Number(id);
  if (!Number.isInteger(inspectionId) || inspectionId <= 0) notFound();

  const result = await apiGet<InspectionDetail>(
    `/inspections/${inspectionId}`,
  );

  if (result.status === 404) notFound();
  if (!result.data) {
    return (
      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">
        <BackendError message={result.error ?? "No data"} />
      </div>
    );
  }

  const detail = result.data;
  const loc = detail.location;
  const hasGps = loc.lat !== null && loc.lon !== null;
  const pending =
    detail.verification_status === "pending" ||
    detail.verification_status === "processing";
  const confirmed = detail.boxes.filter(
    (b) => b.verdict === "confirmed",
  ).length;
  const failed = detail.boxes.filter(
    (b) => b.verification_status === "failed",
  ).length;

  return (
    <div className="flex w-full flex-col gap-3 p-4 sm:p-6 lg:h-dvh lg:overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link
          href="/inspections"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="text-lg font-semibold tracking-tight">
          Inspection #{detail.inspection_id}
        </h1>
        <StatusBadge status={detail.verification_status} />
        <Badge variant="outline" className="capitalize">
          {detail.image_kind}
        </Badge>
        {pending && <StatusPoller inspectionId={detail.inspection_id} />}
      </div>

      {/* Meta strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b pb-3 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <CalendarClock className="size-4" />
          {formatDateTime(detail.captured_at ?? detail.created_at)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Images className="size-4" />
          {detail.image_width} × {detail.image_height}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ScanSearch className="size-4" />
          {detail.boxes.length} boxes
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CircleCheck className="size-4 text-emerald-600" />
          {confirmed} confirmed
        </span>
        {failed > 0 && (
          <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
            <TriangleAlert className="size-4" />
            {failed} failed
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-4 shrink-0" />
          {hasGps ? (
            <>
              <AddressText
                lat={loc.lat as number}
                lon={loc.lon as number}
                fallback={`${loc.lat?.toFixed(5)}, ${loc.lon?.toFixed(5)}`}
              />
              {` · alt ${formatNumber(loc.altitude_m)} m · ${formatNumber(loc.heading_deg)}°`}
            </>
          ) : (
            "No GPS fix"
          )}
        </span>
      </div>

      {detail.notes && (
        <p className="text-sm">
          <span className="font-medium">Notes:</span>{" "}
          <span className="text-muted-foreground">{detail.notes}</span>
        </p>
      )}

      {/* Image (left) + boxes (right, scrolls independently on desktop) */}
      <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col lg:min-h-0">
          <div className="mb-2">
            <p className="text-sm font-medium">Source image</p>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-hidden rounded-xl border bg-muted/40 p-4 lg:min-h-0">
            <div
              className="relative shrink-0 overflow-hidden rounded-lg shadow-sm"
              style={{
                width: `min(100%, calc((100dvh - 200px) * ${detail.image_width / detail.image_height}))`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proxyUrl(detail.image_url)}
                alt={`Inspection ${detail.inspection_id}`}
                className="block w-full"
              />
              {detail.boxes.map((box) => (
                <BoxOverlay key={box.box_id} box={box} detail={detail} />
              ))}
            </div>
          </div>
        </div>

        <div className="min-w-0 rounded-xl border bg-muted/30 p-3 lg:min-h-0 lg:overflow-y-auto">
          <p className="mb-2 text-sm font-medium">
            Boxes ({detail.boxes.length})
          </p>
          {detail.boxes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No detector boxes in this inspection.
            </p>
          ) : (
            <div className="space-y-3">
              {detail.boxes.map((box) => (
                <Card
                  key={box.box_id}
                  id={`box-${box.box_id}`}
                  className="scroll-mt-24 gap-0 p-0"
                >
                  <CardContent className="space-y-3 p-3">
                    <div className="flex gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={proxyUrl(box.crop_url)}
                        alt={`Crop for box ${box.box_id}`}
                        loading="lazy"
                        className="size-24 shrink-0 rounded-md border object-cover"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2">
                            <p className="min-w-0 truncate text-sm font-medium">
                              {box.class_name}
                            </p>
                            <div className="ml-auto shrink-0">
                              <BoxReview box={box} />
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <VerdictBadge verdict={box.verdict} />
                            <SeverityBadge label={box.severity_label} />
                          </div>
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Confidence {formatPercent(box.confidence)} · P(defect){" "}
                          {formatPercent(box.verifier_p_yes)}
                          {box.verifier_type && ` · verifier ${box.verifier_type}`}
                          {box.verifier_model && ` · ${box.verifier_model}`}
                          {box.verifier_latency_ms != null &&
                            ` · ${box.verifier_latency_ms} ms`}
                        </p>
                        {box.verifier_error && (
                          <p className="text-xs text-destructive">
                            Verifier error: {box.verifier_error}
                          </p>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
