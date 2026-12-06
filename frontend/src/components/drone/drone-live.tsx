"use client";

import {
  AlertTriangle,
  Battery,
  Compass,
  Cpu,
  Gauge,
  HardDrive,
  MemoryStick,
  Navigation,
  Satellite,
  Thermometer,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { TelemetryLatest } from "@/lib/api/types";
import { formatAge, formatUptime } from "@/lib/format";
import { cn } from "@/lib/utils";

function StatCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 pt-1">
        <span className="mt-0.5 text-muted-foreground">{icon}</span>
        <span className="min-w-0">
          <span className="block text-xs tracking-wide text-muted-foreground uppercase">
            {label}
          </span>
          <span className="block truncate text-xl font-semibold">{value}</span>
          {sub && (
            <span className="block text-xs text-muted-foreground">{sub}</span>
          )}
        </span>
      </CardContent>
    </Card>
  );
}

function Meter({
  label,
  value,
  display,
  danger,
}: {
  label: string;
  value: number | null | undefined;
  display: string;
  danger?: boolean;
}) {
  const pct =
    value === null || value === undefined
      ? 0
      : Math.min(100, Math.max(0, value));
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground">{display}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full",
            danger ? "bg-red-500" : "bg-brand",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function DroneLive({
  initial,
}: {
  initial: TelemetryLatest | null;
}) {
  const [data, setData] = useState<TelemetryLatest | null>(initial);

  useEffect(() => {
    let cancelled = false;
    async function poll() {
      try {
        const res = await fetch("/api/backend/telemetry/latest", {
          cache: "no-store",
        });
        if (cancelled) return;
        if (res.ok) setData((await res.json()) as TelemetryLatest);
        else if (res.status === 404) setData(null);
      } catch {
        /* keep last known sample */
      }
    }
    const timer = setInterval(poll, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  if (!data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Navigation className="size-5" /> Drone offline
          </CardTitle>
          <CardDescription>
            No live telemetry — stats appear here while the drone is online.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const sys = data.system;
  const battery = data.battery_pct;
  const throttled = sys?.throttled === true;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="outline"
          className={cn(
            data.active
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
          )}
        >
          <span className="size-1.5 rounded-full bg-current" />
          {data.active ? "Live" : "Offline"}
        </Badge>
        <span className="text-sm text-muted-foreground">
          {data.drone_id} · last sample {formatAge(data.age_seconds)} · idle{" "}
          {formatAge(data.idle_seconds)}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<Battery className="size-5" />}
          label="Battery"
          value={
            battery === null || battery === undefined
              ? "—"
              : `${Math.round(battery)}%`
          }
        />
        <StatCard
          icon={<Gauge className="size-5" />}
          label="Speed"
          value={
            data.speed_mps == null
              ? "—"
              : `${data.speed_mps.toFixed(1)} m/s`
          }
          sub={
            data.vertical_speed_mps == null
              ? undefined
              : `vertical ${data.vertical_speed_mps.toFixed(1)} m/s`
          }
        />
        <StatCard
          icon={<Navigation className="size-5" />}
          label="Altitude / heading"
          value={
            data.altitude_m == null
              ? "—"
              : `${data.altitude_m.toFixed(1)} m`
          }
          sub={
            data.heading_deg == null
              ? undefined
              : `${Math.round(data.heading_deg)}°`
          }
        />
        <StatCard
          icon={<Satellite className="size-5" />}
          label="GPS"
          value={
            data.satellites == null ? "—" : `${data.satellites} sats`
          }
          sub={
            data.fix_type
              ? `${data.fix_type}${data.hdop != null ? ` · HDOP ${data.hdop.toFixed(1)}` : ""}`
              : undefined
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="size-5" /> Raspberry Pi
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Meter
              label="CPU utilization"
              value={sys?.cpu_percent}
              display={
                sys?.cpu_percent == null
                  ? "—"
                  : `${Math.round(sys.cpu_percent)}%`
              }
              danger={(sys?.cpu_percent ?? 0) > 90}
            />
            {sys?.cpu_per_core && sys.cpu_per_core.length > 0 && (
              <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
                {sys.cpu_per_core.map((v, i) => (
                  <Meter
                    key={i}
                    label={`Core ${i}`}
                    value={v}
                    display={`${Math.round(v)}%`}
                  />
                ))}
              </div>
            )}
            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              <StatCard
                icon={<Thermometer className="size-4" />}
                label="CPU temp"
                value={
                  sys?.cpu_temp_c == null
                    ? "—"
                    : `${sys.cpu_temp_c.toFixed(1)}°C`
                }
              />
              <StatCard
                icon={<MemoryStick className="size-4" />}
                label="Memory"
                value={
                  sys?.memory_percent == null
                    ? "—"
                    : `${Math.round(sys.memory_percent)}%`
                }
                sub={
                  sys?.memory_used_mb != null && sys?.memory_total_mb != null
                    ? `${Math.round(sys.memory_used_mb)} / ${Math.round(sys.memory_total_mb)} MB`
                    : undefined
                }
              />
              <StatCard
                icon={<HardDrive className="size-4" />}
                label="Disk"
                value={
                  sys?.disk_percent == null
                    ? "—"
                    : `${Math.round(sys.disk_percent)}%`
                }
              />
            </div>
            <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="size-4" /> Load avg:{" "}
                {sys?.load_avg && sys.load_avg.length === 3
                  ? sys.load_avg.map((v) => v.toFixed(2)).join(" / ")
                  : "—"}
              </span>
              <span>·</span>
              <span>Uptime: {formatUptime(sys?.uptime_s)}</span>
            </div>
            {throttled ? (
              <p className="flex items-center gap-2 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
                <AlertTriangle className="size-4 shrink-0" />
                Pi reports throttling ({sys?.throttle_flags ?? "unknown flags"}
                ) — check power supply / thermals.
              </p>
            ) : (
              sys && (
                <p className="text-sm text-muted-foreground">
                  No throttling reported
                  {sys.throttle_flags ? ` (${sys.throttle_flags})` : ""}.
                </p>
              )
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Navigation className="size-5" /> Position
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {data.lat !== null && data.lon !== null ? (
              <>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Latitude</span>
                  <span className="font-mono">{data.lat.toFixed(6)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Longitude</span>
                  <span className="font-mono">{data.lon.toFixed(6)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Fix</span>
                  <span>{data.fix_type ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">HDOP</span>
                  <span>{data.hdop ?? "—"}</span>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">
                No GPS fix in the latest sample.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
