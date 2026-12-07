/** Types mirroring backend/app/schemas.py (RoadEagle API v1). */

export type SeverityLabel = "none" | "low" | "medium" | "high";
export type Verdict = "confirmed" | "rejected" | "unverified";
export type VerificationStatus =
  | "pending"
  | "processing"
  | "completed"
  | "partial"
  | "failed";

export interface Location {
  lat: number | null;
  lon: number | null;
  altitude_m: number | null;
  heading_deg: number | null;
}

export interface Box {
  box_id: number;
  class_id: number;
  class_name: string;
  box_xyxy: [number, number, number, number];
  confidence: number;
  verification_status: string;
  verifier_p_yes: number | null;
  verifier_type: string | null;
  verdict: Verdict;
  severity_score: number | null;
  severity_label: SeverityLabel | null;
  verifier_model: string | null;
  verifier_latency_ms: number | null;
  verifier_error: string | null;
  crop_path: string | null;
  crop_url: string;
}

export interface InspectionSummary {
  inspection_id: number;
  client_ref: string | null;
  image_url: string;
  image_kind: string;
  verification_status: VerificationStatus;
  captured_at: string | null;
  location: Location;
  classes: string[];
  box_count: number;
  verified_count: number;
  failed_count: number;
  confirmed_count: number;
  severity_max: SeverityLabel | null;
  created_at: string;
}

export interface InspectionDetail {
  inspection_id: number;
  client_ref: string | null;
  image_url: string;
  image_width: number;
  image_height: number;
  image_kind: string;
  captured_at: string | null;
  location: Location;
  notes: string | null;
  verification_status: VerificationStatus;
  verification_started_at: string | null;
  verification_completed_at: string | null;
  created_at: string;
  boxes: Box[];
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

/** Paginated inspections response (used by map + inspections pages). */
export type InspectionPage = Page<InspectionSummary>;

export interface StatsSummary {
  inspections: number;
  boxes: number;
  images_with_location: number;
  by_verification_status: Record<string, number>;
  by_verdict: Record<string, number>;
  by_class: Record<string, number>;
  by_severity: Record<string, number>;
  by_image_kind: Record<string, number>;
}

export interface SystemStats {
  cpu_percent?: number | null;
  cpu_per_core?: number[] | null;
  cpu_temp_c?: number | null;
  memory_percent?: number | null;
  memory_used_mb?: number | null;
  memory_total_mb?: number | null;
  disk_percent?: number | null;
  load_avg?: number[] | null;
  uptime_s?: number | null;
  throttled?: boolean | null;
  throttle_flags?: string | null;
}

export interface Telemetry {
  telemetry_id: number;
  drone_id: string;
  sample_id: string | null;
  recorded_at: string;
  lat: number | null;
  lon: number | null;
  altitude_m: number | null;
  heading_deg: number | null;
  speed_mps: number | null;
  vertical_speed_mps: number | null;
  battery_pct: number | null;
  satellites: number | null;
  fix_type: string | null;
  hdop: number | null;
  system: SystemStats | null;
  received_at: string;
}

export interface TelemetryLatest extends Telemetry {
  age_seconds: number;
  idle_seconds: number;
  active: boolean;
}

export interface InspectionStatus {
  inspection_id: number;
  verification_status: VerificationStatus;
  total_boxes: number;
  verified: number;
  failed: number;
  started_at: string | null;
  completed_at: string | null;
}
