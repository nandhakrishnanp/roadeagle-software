"use client";

import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import type { InspectionStatus } from "@/lib/api/types";

/**
 * While verification is pending/processing, poll the status endpoint
 * through the proxy and refresh the page when it settles.
 */
export function StatusPoller({ inspectionId }: { inspectionId: number }) {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/backend/inspections/${inspectionId}/status`,
          { cache: "no-store" },
        );
        if (!res.ok) return;
        const data = (await res.json()) as InspectionStatus;
        if (
          data.verification_status !== "pending" &&
          data.verification_status !== "processing"
        ) {
          clearInterval(timer);
          router.refresh();
        }
      } catch {
        /* backend hiccup — keep polling */
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [inspectionId, router]);

  return (
    <Badge variant="outline" className="gap-1.5">
      <Loader2 className="size-3.5 animate-spin" />
      Verification in progress — refreshing automatically…
    </Badge>
  );
}
