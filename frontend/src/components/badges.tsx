import { Badge } from "@/components/ui/badge";
import type { SeverityLabel, Verdict } from "@/lib/api/types";
import { SEVERITY_BADGE_CLASSES } from "@/lib/severity";
import { cn } from "@/lib/utils";

export function SeverityBadge({
  label,
  className,
}: {
  label: SeverityLabel | null | undefined;
  className?: string;
}) {
  if (!label) {
    return (
      <Badge
        variant="outline"
        className={cn("text-muted-foreground", className)}
      >
        <span className="size-1.5 rounded-full bg-muted-foreground/50" />
        No severity
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className={cn(SEVERITY_BADGE_CLASSES[label], className)}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {label[0].toUpperCase() + label.slice(1)}
    </Badge>
  );
}

const VERDICT_CLASSES: Record<Verdict, string> = {
  confirmed:
    "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  rejected:
    "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400",
  unverified:
    "border-zinc-500/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
};

export function VerdictBadge({ verdict }: { verdict: Verdict | string }) {
  return (
    <Badge
      variant="outline"
      className={VERDICT_CLASSES[verdict as Verdict] ?? VERDICT_CLASSES.unverified}
    >
      {verdict}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="secondary" className="capitalize">
      {status}
    </Badge>
  );
}
