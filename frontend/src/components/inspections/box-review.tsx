"use client";

import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Box, SeverityLabel, Verdict } from "@/lib/api/types";
import { SEVERITY_ORDER, SEVERITY_SCORE } from "@/lib/severity";

const NO_SEVERITY = "__none__";

export function BoxReview({ box }: { box: Box }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [verdict, setVerdict] = useState<Verdict>(box.verdict);
  const [severity, setSeverity] = useState<string>(
    box.severity_label ?? NO_SEVERITY,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (next) {
      setVerdict(box.verdict);
      setSeverity(box.severity_label ?? NO_SEVERITY);
      setError(null);
    }
    setOpen(next);
  }

  async function onSubmit() {
    setSaving(true);
    setError(null);

    const sev =
      severity === NO_SEVERITY ? null : (severity as SeverityLabel);
    const body = {
      verdict,
      severity_score: sev ? SEVERITY_SCORE[sev] : null,
      severity_label: sev,
    };

    try {
      const res = await fetch(`/api/backend/boxes/${box.box_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        let msg = `Save failed (${res.status})`;
        try {
          const j = await res.json();
          if (j?.detail?.message) msg = j.detail.message;
        } catch {
          /* ignore */
        }
        throw new Error(msg);
      }
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <Button
        variant="outline"
        size="sm"
        className="shadow-sm"
        onClick={() => handleOpenChange(true)}
        aria-label={`Edit manual review for box ${box.box_id}`}
        title="Manual review"
      >
        <Pencil className="size-3.5" />
        Edit
      </Button>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Manual review</DialogTitle>
          <DialogDescription>
            {box.class_name} — overrides the verifier verdict and severity.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Verdict</Label>
            <Select
              value={verdict}
              onValueChange={(v) => v && setVerdict(v as Verdict)}
            >
              <SelectTrigger size="sm" className="w-full">
                <SelectValue>
                  {(value: unknown) =>
                    value === "confirmed"
                      ? "Confirmed"
                      : value === "rejected"
                        ? "Rejected"
                        : "Unverified"
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="confirmed">Confirmed</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
                <SelectItem value="unverified">Unverified</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Severity</Label>
            <Select value={severity} onValueChange={(v) => v && setSeverity(v)}>
              <SelectTrigger size="sm" className="w-full">
                <SelectValue>
                  {(value: unknown) =>
                    !value || value === NO_SEVERITY
                      ? "No severity"
                      : String(value).charAt(0).toUpperCase() +
                        String(value).slice(1)
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_SEVERITY}>No severity</SelectItem>
                {SEVERITY_ORDER.map((s) => (
                  <SelectItem key={s} value={s} className="capitalize">
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={saving}>
            {saving ? "Saving…" : "Save review"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
