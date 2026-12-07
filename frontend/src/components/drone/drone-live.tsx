"use client";

import {
  AlertTriangle,
  Battery,
  Clock,
  Compass,
  Cpu,
  Fan,
  Gauge,
  HardDrive,
  MapPin,
  MemoryStick,
  Navigation,
  Radio,
  Satellite,
  Thermometer,
  Video,
  Zap,
} from "lucide-react";
import Link from "next/link";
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
import { Drone3D } from "@/components/landing/drone-3d";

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

/** Semicircular battery gauge (AeroView-style real-time card). */
function BatteryGauge({ pct }: { pct: number | null }) {
  const value = pct ?? 0;
  const arcLength = Math.PI * 80;
  return (
    <div className="relative mx-auto w-full max-w-[200px]">
      <svg viewBox="0 0 200 112" className="w-full" aria-hidden="true">
        <path
          d="M20 104 A80 80 0 0 1 180 104"
          fill="none"
          strokeWidth="14"
          strokeLinecap="round"
          className="stroke-neutral-200 dark:stroke-neutral-700"
        />
        <path
          d="M20 104 A80 80 0 0 1 180 104"
          fill="none"
          strokeWidth="14"
          strokeLinecap="round"
          stroke="var(--brand)"
          strokeDasharray={arcLength}
          strokeDashoffset={arcLength * (1 - value / 100)}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <Battery className="mx-auto size-4 text-emerald-500" aria-hidden="true" />
        <p className="mt-1 text-3xl font-bold tabular-nums">
          {pct == null ? "—" : `${Math.round(pct)}%`}
        </p>
        <p className="text-xs text-muted-foreground">Battery level</p>
      </div>
      <span className="absolute bottom-0 left-0 text-[10px] text-muted-foreground">0</span>
      <span className="absolute right-0 bottom-0 text-[10px] text-muted-foreground">100</span>
    </div>
  );
}

/** Small AeroView-style stat card: icon+label, big value, sub-caption. */
function MiniStat({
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
      <CardContent className="pt-1">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {icon}
          {label}
        </p>
        <p className="mt-1.5 text-xl font-semibold tabular-nums">{value}</p>
        {sub && <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}

/** Bottom status tile (GPS / link / Pi / battery). */
function StatusTile({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-3 text-center">
      <span className="flex justify-center text-brand">{icon}</span>
      <p className="mt-2 text-xs font-medium">{label}</p>
      <p className="mt-1 flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
        <span className="truncate">{value}</span>
      </p>
    </div>
  );
}


export function DroneLive({
  initial,
  trackMap,
}: {
  initial: TelemetryLatest | null;
  trackMap?: ReactNode;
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

  const sys = data?.system;
  const battery = data?.battery_pct;
  const throttled = sys?.throttled === true;

  return (
    <div className="space-y-3">
      {/* Selected-drone pill (single-drone fleet) */}
      <div className="flex flex-col items-center gap-1.5">
        <span className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-medium text-neutral-900">
          <span
            className={cn(
              "size-2 rounded-full",
              data?.active ? "bg-emerald-800" : "bg-neutral-600",
            )}
          />
          {data?.drone_id ?? "RoadEagle-01"} · {data?.active ? "Live" : "Offline"}
          {battery != null && ` · ${Math.round(battery)}%`}
        </span>
        <span className="text-xs text-muted-foreground">
          {data
            ? `last sample ${formatAge(data.age_seconds)} · idle ${formatAge(data.idle_seconds)}`
            : "Waiting for first sample…"}
        </span>
      </div>

      <div className="grid items-start gap-3 xl:grid-cols-[300px_1fr_320px]">
        {/* Left: drone overview */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm text-muted-foreground">
              Drone overview
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  {data?.drone_id ?? "—"}
                </p>
                <p className="text-base leading-tight font-semibold">
                  RoadEagle inspection drone
                </p>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  "shrink-0",
                  data?.active
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
                )}
              >
                <span className="size-1.5 rounded-full bg-current" />
                {data?.active ? "In Flight" : "Offline"}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-sm font-semibold tabular-nums">
                  {battery == null ? "—" : `${Math.round(battery)}%`}
                </p>
                <p className="text-[11px] text-muted-foreground">Battery</p>
              </div>
              <div>
                <p className="text-sm font-semibold tabular-nums">
                  {data?.satellites == null ? "—" : data.satellites}
                </p>
                <p className="text-[11px] text-muted-foreground">GPS sats</p>
              </div>
              <div>
                <p className="text-sm font-semibold tabular-nums">
                  {data?.altitude_m == null
                    ? "—"
                    : `${Math.round(data.altitude_m)} m`}
                </p>
                <p className="text-[11px] text-muted-foreground">Altitude</p>
              </div>
            </div>

            <Link
              href="/map"
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand text-sm font-medium text-neutral-900 transition-colors hover:bg-brand/90"
            >
              <MapPin className="size-4" /> Open detection map
            </Link>
            <a
              href="#pi-vitals"
              className="flex h-10 w-full items-center justify-center rounded-lg border text-sm font-medium transition-colors hover:bg-accent"
            >
              Diagnostics
            </a>

            <div>
              <p className="text-sm font-semibold">Component view</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { icon: Video, name: "Camera", sub: "Inspection" },
                  { icon: Fan, name: "Motors", sub: "Brushless" },
                  { icon: Battery, name: "Power", sub: "Raspberry Pi" },
                ].map(({ icon: Icon, name, sub }) => (
                  <div
                    key={name}
                    className="rounded-lg bg-muted/60 p-3 text-center"
                  >
                    <Icon className="mx-auto size-6 text-brand" />
                    <p className="mt-2 text-[11px] font-medium">{name}</p>
                    <p className="text-[10px] text-muted-foreground">{sub}</p>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Centre: drone stage over faint radar rings */}
        <div>
          <div className="relative overflow-hidden">
            {[560, 420, 285].map((size) => (
              <div
                key={size}
                aria-hidden="true"
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-sky-600/15 dark:border-sky-400/10"
                style={{ width: size, height: size }}
              />
            ))}
            <div className="relative h-[300px] sm:h-[380px] xl:h-[430px]">
              <Drone3D variant="hero" />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatusTile
              icon={<Satellite className="size-4" />}
              label="GPS"
              value={
                data?.satellites == null
                  ? "—"
                  : `${data.satellites} satellites`
              }
            />
            <StatusTile
              icon={<Radio className="size-4" />}
              label="Link"
              value={
                data == null ? "—" : `sample ${formatAge(data.age_seconds)}`
              }
            />
            <StatusTile
              icon={<Cpu className="size-4" />}
              label="Pi temp"
              value={
                sys?.cpu_temp_c == null
                  ? "—"
                  : `${sys.cpu_temp_c.toFixed(0)}°C`
              }
            />
            <StatusTile
              icon={<Battery className="size-4" />}
              label="Battery"
              value={battery == null ? "—" : `${Math.round(battery)}%`}
            />
          </div>
        </div>

        {/* Right: real-time flight data */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Zap className="size-4 text-brand" /> Real time flight data
              </CardTitle>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold",
                  data?.active
                    ? "bg-brand text-neutral-900"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {data?.active ? "Live" : "Offline"}
              </span>
            </CardHeader>
            <CardContent>
              <BatteryGauge pct={battery ?? null} />
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <MiniStat
              icon={<Navigation className="size-3.5" />}
              label="Altitude"
              value={
                data?.altitude_m == null
                  ? "—"
                  : `${data.altitude_m.toFixed(0)} m`
              }
              sub={
                data?.vertical_speed_mps == null
                  ? undefined
                  : `vertical ${data.vertical_speed_mps.toFixed(1)} m/s`
              }
            />
            <MiniStat
              icon={<Gauge className="size-3.5" />}
              label="Speed"
              value={
                data?.speed_mps == null
                  ? "—"
                  : `${data.speed_mps.toFixed(1)} m/s`
              }
              sub={
                data?.heading_deg == null
                  ? undefined
                  : `heading ${Math.round(data.heading_deg)}°`
              }
            />
            <MiniStat
              icon={<Clock className="size-3.5" />}
              label="Last sample"
              value={data == null ? "—" : formatAge(data.age_seconds)}
              sub={
                data == null
                  ? undefined
                  : `idle ${formatAge(data.idle_seconds)}`
              }
            />
            <MiniStat
              icon={<Satellite className="size-3.5" />}
              label="GPS fix"
              value={data?.fix_type ?? "—"}
              sub={
                data?.hdop == null
                  ? undefined
                  : `HDOP ${data.hdop.toFixed(1)}`
              }
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Navigation className="size-4" /> Location &amp; flight path
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {trackMap ?? (
                <p className="text-sm text-muted-foreground">
                  No track samples this session.
                </p>
              )}
              <div className="space-y-1.5 text-xs">
                {[
                  {
                    label: "Latitude",
                    value:
                      data?.lat == null ? "—" : `${data.lat.toFixed(6)}°`,
                  },
                  {
                    label: "Longitude",
                    value:
                      data?.lon == null ? "—" : `${data.lon.toFixed(6)}°`,
                  },
                  {
                    label: "Height",
                    value:
                      data?.altitude_m == null
                        ? "—"
                        : `${data.altitude_m.toFixed(1)} m`,
                  },
                  {
                    label: "Speed",
                    value:
                      data?.speed_mps == null
                        ? "—"
                        : `${data.speed_mps.toFixed(1)} m/s`,
                  },
                ].map((row) => (
                  <div key={row.label} className="flex justify-between">
                    <span className="text-muted-foreground">{row.label}</span>
                    <span className="font-mono font-medium tabular-nums">
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {!data && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Navigation className="size-4" /> Drone offline
            </CardTitle>
            <CardDescription>
              No live telemetry — stats appear here while the drone is online.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card id="pi-vitals" className="scroll-mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="size-4" /> Raspberry Pi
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
              <Navigation className="size-4" /> Position
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {data?.lat != null && data?.lon != null ? (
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
                  <span>{data?.fix_type ?? "—"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">HDOP</span>
                  <span>{data?.hdop ?? "—"}</span>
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
