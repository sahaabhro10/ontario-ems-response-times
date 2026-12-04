import type { Dataset } from "./types";

const FILES = {
  metrics: "metrics.json",
  summary: "summary.json",
  trend: "trend.json",
  shift: "shift.json",
  density: "density.json",
  compliance: "compliance.json",
  areas: "areas.json",
  geo: "coverage-areas.geojson",
} as const;

/** Load every JSON file the pipeline exported. The site computes no statistics itself. */
export async function loadDataset(): Promise<Dataset> {
  const base = `${import.meta.env.BASE_URL}data/`;
  const entries = await Promise.all(
    Object.entries(FILES).map(async ([key, file]) => {
      const res = await fetch(base + file);
      if (!res.ok) throw new Error(`Could not load ${file} (HTTP ${res.status})`);
      return [key, await res.json()] as const;
    }),
  );
  return Object.fromEntries(entries) as unknown as Dataset;
}

/** 425 → "7:05" */
export function mmss(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec)) return "–";
  const t = Math.round(sec);
  const sign = t < 0 ? "−" : "";
  const a = Math.abs(t);
  return `${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`;
}

export function signedMmss(sec: number): string {
  return (sec >= 0 ? "+" : "") + mmss(sec);
}

export function pct(x: number | null | undefined, digits = 0): string {
  if (x == null || !Number.isFinite(x)) return "–";
  return `${(x * 100).toFixed(digits)}%`;
}

export function num(x: number | null | undefined, digits = 0): string {
  if (x == null || !Number.isFinite(x)) return "–";
  return x.toLocaleString("en-CA", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export const COLORS = {
  urban: "#2563a8",
  rural: "#c2570c",
  firstNations: "#7a5ea8",
  ontario: "#5b6472",
  accent: "#b42318",
  peers: "#8a94a3",
  muted: "#c9ced6",
};
