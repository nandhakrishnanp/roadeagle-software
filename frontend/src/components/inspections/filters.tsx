"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CLASS_OPTIONS, SEVERITY_ORDER } from "@/lib/severity";
import { cn } from "@/lib/utils";

const ALL = "__all__";

export interface FilterValues {
  severity?: string;
  class_id?: string;
  verdict?: string;
  verification_status?: string;
  image_kind?: string;
  has_location?: string;
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Select
        value={value || ALL}
        onValueChange={(v) => onChange(v === ALL ? "" : (v ?? ""))}
      >
        <SelectTrigger className="w-full">
          <SelectValue>
            {(value: unknown) =>
              [{ value: ALL, label: "All" }, ...options].find(
                (o) => o.value === String(value),
              )?.label ?? "All"
            }
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function InspectionFilters({
  initial,
  basePath = "/inspections",
  align = "left",
}: {
  initial: FilterValues;
  basePath?: string;
  align?: "left" | "right";
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const activeCount = Object.values(initial).filter(Boolean).length;
  const severity = initial.severity ?? "";

  function update(patch: FilterValues) {
    const params = new URLSearchParams();
    const merged: FilterValues = { ...initial, ...patch };
    for (const [k, v] of Object.entries(merged)) {
      if (v) params.set(k, v);
    }
    const qs = params.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath);
  }

  return (
    <div className="relative inline-block">
      <Button
        variant="outline"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <SlidersHorizontal className="size-4" />
        Filters
        {activeCount > 0 && (
          <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-semibold text-neutral-900">
            {activeCount}
          </span>
        )}
      </Button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close filters"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Inspection filters"
            className={cn(
              "absolute top-full z-50 mt-2 w-[min(560px,calc(100vw-2rem))] rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg",
              align === "right" ? "right-0" : "left-0",
            )}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold">Filters</p>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setOpen(false)}
                aria-label="Close filters"
              >
                <X className="size-4" />
              </Button>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Severity</Label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => update({ severity: "" })}
                    className={cn(
                      "rounded-full border px-3 py-1 text-sm transition-colors",
                      severity === ""
                        ? "bg-brand text-neutral-900"
                        : "text-muted-foreground hover:bg-accent",
                    )}
                  >
                    All
                  </button>
                  {SEVERITY_ORDER.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => update({ severity: s })}
                      className={cn(
                        "rounded-full border px-3 py-1 text-sm capitalize transition-colors",
                        severity === s
                          ? "bg-brand text-neutral-900"
                          : "text-muted-foreground hover:bg-accent",
                      )}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FilterSelect
                  label="Defect class"
                  value={initial.class_id ?? ""}
                  options={CLASS_OPTIONS.map((c) => ({
                    value: String(c.id),
                    label: c.name,
                  }))}
                  onChange={(v) => update({ class_id: v })}
                />
                <FilterSelect
                  label="Verdict"
                  value={initial.verdict ?? ""}
                  options={[
                    { value: "confirmed", label: "Confirmed" },
                    { value: "rejected", label: "Rejected" },
                    { value: "unverified", label: "Unverified" },
                  ]}
                  onChange={(v) => update({ verdict: v })}
                />
                <FilterSelect
                  label="Verification"
                  value={initial.verification_status ?? ""}
                  options={[
                    { value: "pending", label: "Pending" },
                    { value: "processing", label: "Processing" },
                    { value: "completed", label: "Completed" },
                    { value: "partial", label: "Partial" },
                    { value: "failed", label: "Failed" },
                  ]}
                  onChange={(v) => update({ verification_status: v })}
                />
                <FilterSelect
                  label="Image kind"
                  value={initial.image_kind ?? ""}
                  options={[
                    { value: "defect", label: "Defect" },
                    { value: "intact", label: "Intact" },
                  ]}
                  onChange={(v) => update({ image_kind: v })}
                />
                <FilterSelect
                  label="Location"
                  value={initial.has_location ?? ""}
                  options={[
                    { value: "true", label: "With GPS" },
                    { value: "false", label: "Without GPS" },
                  ]}
                  onChange={(v) => update({ has_location: v })}
                />
              </div>

              <div className="flex items-center justify-between border-t pt-3">
                <Link
                  href={basePath}
                  onClick={() => setOpen(false)}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                  )}
                >
                  <RotateCcw className="size-4" /> Reset
                </Link>
                <Button size="sm" onClick={() => setOpen(false)}>
                  Done
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
