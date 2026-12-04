import type { FeatureCollection, MultiPolygon } from "geojson";

export type Metrics = Record<string, string>;

export interface TrendRow {
  year: number;
  n_areas: number;
  mean_sec: number;
  median_sec: number;
  p25_sec: number;
  p75_sec: number;
  weighted_sec: number | null;
  urban_median_sec: number;
  rural_median_sec: number;
  balanced_mean_sec: number | null;
  yoy_change_sec: number | null;
}

export interface ShiftRow {
  area: string;
  slug: string;
  urban: boolean;
  first_nations: boolean;
  log_density: number;
  pre_sec: number;
  post_sec: number;
  delta_sec: number;
  delta_pct: number;
}

export interface DensityData {
  points: { area: string; slug: string; log_density: number; rt_min: number; urban: boolean }[];
  fit: { year: number; log_density: number; rt_min: number }[];
}

export interface LegislatedRow {
  severity: "SCA" | "CTAS 1";
  year: number;
  n: number;
  median: number;
  p25: number;
  p75: number;
  weighted: number | null;
  share_met_plan: number;
}

export interface ComplianceData {
  legislated: LegislatedRow[];
  looseness: { area: string; slug: string; looseness: number; met_rate: number; n: number }[];
  met_by_severity: { severity: string; met_rate: number; n: number; median_plan_min: number }[];
}

export interface AreaProfile {
  area: string;
  slug: string;
  urban: boolean;
  first_nations: boolean;
  population: number | null;
  land_km2: number | null;
  density: number | null;
  peers: string[];
  series: { year: number; rt_sec: number }[];
  min_sec: number | null;
  max_sec: number | null;
  mean_sec: number | null;
  latest_year: number | null;
  latest_sec: number | null;
  shift: { pre_sec: number; post_sec: number; delta_sec: number } | null;
  legislated: { severity: string; year: number; plan_pct: number | null; perf_pct: number; met: boolean | null }[];
  plans_year: number | null;
  plans: { severity: string; plan_min: number | null; plan_pct: number | null }[];
}

export interface CvScore {
  f1_mean: number;
  f1_sd: number;
  folds: number;
}

export interface Summary {
  meta: { generated: string; source: string; n_areas: number; n_area_years: number };
  ml: {
    cv: Record<"baseline_rule" | "logistic" | "random_forest", CvScore>;
    holdout: {
      threshold_sec: number;
      n_test_areas: number;
      scores: Record<string, { f1: number; precision: number; recall: number }>;
    };
  };
  models: {
    tests: { naive_p: number; area_level_p: number };
    naive_ols: Record<string, { coef: number; se: number; p: number }>;
    cluster_ols: Record<string, { coef: number; se: number; p: number }>;
    mixed: Record<string, { coef: number; se: number; ci_low: number; ci_high: number; p: number }>;
  };
}

export interface Dataset {
  metrics: Metrics;
  summary: Summary;
  trend: TrendRow[];
  shift: ShiftRow[];
  density: DensityData;
  compliance: ComplianceData;
  areas: AreaProfile[];
  geo: FeatureCollection<MultiPolygon, { name: string; slug: string; members: string[] }>;
}
