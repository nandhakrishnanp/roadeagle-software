import {
  CircleCheck,
  Images,
  Layers,
  MapPin,
  ScanSearch,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { BackendError } from "@/components/backend-error";
import { BreakdownChart } from "@/components/stats/stat-chart";
import { Card, CardContent } from "@/components/ui/card";
import { apiGet } from "@/lib/api/server";
import type { StatsSummary } from "@/lib/api/types";
import { SEVERITY_ORDER } from "@/lib/severity";

// Live dashboard data — allow blocking (non-instant) rendering.
export const instant = false;

function SummaryCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 pt-1">
        <span className="mt-0.5 text-muted-foreground">{icon}</span>
        <span>
          <span className="block text-xs tracking-wide text-muted-foreground uppercase">
            {label}
          </span>
          <span className="block text-2xl font-semibold">{value}</span>
          {sub && <span className="block text-xs text-muted-foreground">{sub}</span>}
        </span>
      </CardContent>
    </Card>
  );
}

export default async function StatsPage() {
  const result = await apiGet<StatsSummary>("/stats/summary");

  if (!result.data) {
    return (
      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">
        <BackendError message={result.error ?? "No data"} />
      </div>
    );
  }

  const s = result.data;
  const confirmed = s.by_verdict?.confirmed ?? 0;
  const locationPct =
    s.inspections > 0
      ? Math.round((s.images_with_location / s.inspections) * 100)
      : 0;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          icon={<Images className="size-5" />}
          label="Inspections"
          value={s.inspections.toLocaleString()}
          sub={`${s.by_image_kind?.defect ?? 0} defect · ${s.by_image_kind?.intact ?? 0} intact`}
        />
        <SummaryCard
          icon={<ScanSearch className="size-5" />}
          label="Boxes"
          value={s.boxes.toLocaleString()}
          sub="all detector boxes"
        />
        <SummaryCard
          icon={<MapPin className="size-5" />}
          label="With location"
          value={s.images_with_location.toLocaleString()}
          sub={`${locationPct}% of inspections carry GPS`}
        />
        <SummaryCard
          icon={<CircleCheck className="size-5" />}
          label="Confirmed boxes"
          value={confirmed.toLocaleString()}
          sub={
            s.boxes > 0
              ? `${Math.round((confirmed / s.boxes) * 100)}% of all boxes`
              : "verifier accepted"
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <BreakdownChart
          title="By severity"
          description="Boxes by severity level"
          icon={<ShieldCheck className="size-5" />}
          data={s.by_severity}
          orderedKeys={SEVERITY_ORDER}
        />
        <BreakdownChart
          title="By defect class"
          description="Boxes per detector class"
          icon={<Tag className="size-5" />}
          data={s.by_class}
        />
        <BreakdownChart
          title="By verdict"
          description="Boxes by verifier verdict"
          icon={<CircleCheck className="size-5" />}
          data={s.by_verdict}
          orderedKeys={["confirmed", "rejected", "unverified"]}
        />
        <BreakdownChart
          title="By verification status"
          description="Inspections by verification status"
          icon={<Layers className="size-5" />}
          data={s.by_verification_status}
          orderedKeys={["pending", "processing", "completed", "partial", "failed"]}
        />
      </div>
    </div>
  );
}
