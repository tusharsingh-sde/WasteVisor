export type Condition = "working" | "damaged" | "dead" | "unknown";

export type ActionType =
  | "reuse"
  | "resale"
  | "repair"
  | "donate_refurbish"
  | "compost"
  | "recycling"
  | "authorized_disposal"
  | "hazardous_collection"
  | "used_cooking_oil_collection"
  | "medicine_takeback";

export interface DemoSample {
  id: string;
  item: string;
  label: string;
  image_url: string;
}

export interface DemoSamplesResponse {
  samples: DemoSample[];
}

export interface Identification {
  item: string;
  material: string[];
  category: string;
  condition: Condition;
  hazard_flags: string[];
  confidence: number;
  needs_confirmation: boolean;
  safe_guidance: string | null;
}

export interface DemoMetadata {
  is_demo: boolean;
  sample_id: string | null;
}

export interface IdentifyResponse {
  identification: Identification;
  demo: DemoMetadata;
}

export interface CatalogItem {
  id: string;
  display_name: string;
  category: string;
  conditions: Condition[];
  hazard_flags: string[];
}

export interface ItemsResponse {
  items: CatalogItem[];
}

export interface RecommendRequest {
  item: string;
  condition: Condition;
  hazard_flags: string[];
  category: string | null;
}

export interface EstimatedValue {
  min: number;
  max: number;
  is_estimate: boolean;
  basis: string;
}

export interface ImpactEstimate {
  kg_diverted: number;
  co2e_saved_kg: number;
  is_estimate: boolean;
  basis: string;
}

export interface RecommendedAction {
  action_type: ActionType;
  rank: number;
  why_best: string;
  reason_codes: string[];
  effort_minutes: number;
  estimated_value_inr: EstimatedValue | null;
  impact: ImpactEstimate | null;
  next_steps: string[];
  preparation_checklist: string[];
  safety_warning: string | null;
}

export interface RecommendationResult {
  item: string;
  condition: Condition;
  needs_confirmation: boolean;
  safe_guidance: string | null;
  recommended_actions: RecommendedAction[];
}

export interface CompleteActionRequest {
  item: string;
  condition: Condition;
  action_type: ActionType;
  hazard_flags: string[];
  recovered_value_inr?: number;
}

export interface EstimateMetric {
  value: number;
  is_estimate: boolean;
}

export interface StoredImpact {
  kg_diverted: number;
  co2e_saved_kg: number;
  is_estimate: boolean;
}

export interface HistoryEntry {
  id: string;
  item: string;
  condition: Condition;
  action_type: ActionType;
  completed_at: string;
  impact: StoredImpact;
  recovered_value_inr: EstimateMetric;
}

export interface ImpactTotals {
  kg_diverted: EstimateMetric;
  co2e_saved_kg: EstimateMetric;
  recovered_value_inr: EstimateMetric;
}

export interface CompleteActionResponse {
  history_entry: HistoryEntry;
  totals: ImpactTotals;
}

export interface HistoryResponse {
  items: HistoryEntry[];
  total: number;
  limit: number;
  offset: number;
}

export interface ImpactResponse extends ImpactTotals {
  basis: string;
}

export interface GuideRequest {
  item: string;
  condition: Condition;
  action_type: ActionType;
  hazard_flags: string[];
  category: string | null;
}

export interface GuideResponse {
  item: string;
  condition: Condition;
  action_type: ActionType;
  source: "groq" | "fallback";
  cached: boolean;
  preparation_checklist: string[];
  steps: string[];
  helper_title: string;
  helper_items: string[];
  copyable_text: string | null;
  maps_query: string | null;
  safety_warning: string | null;
}

export interface ClaimSessionResponse {
  claimed_count: number;
  user_id: string;
  session_id: string;
}
