import * as Plot from "@observablehq/plot";
import { useCallback, useMemo, useState } from "react";
import { PlotFigure } from "../components/PlotFigure";
import { Definition } from "../components/Section";
import { COLORS, mmss, signedMmss } from "../data";
import type { AreaProfile, Dataset } from "../types";

type Metric = "latest" | "shift";

const METRICS: Record<Metric, { label: string; legend: string }> = {
  latest: { label: "Latest average", legend: "average response time, latest year (min:sec)" },
  shift: { label: "Change after 2021", legend: "change, 2017–19 → 2021–22 (min:sec)" },
};

function value(p: AreaProfile | undefined, metric: Metric): number | null {
  if (!p) return null;
  return metric === "latest" ? p.latest_sec : p.shift?.delta_sec ?? null;
}

/** Population-weighted value for map features that combine reporting areas. */
function featureValue(members: string[], byName: Map<string, AreaProfile>, metric: Metric) {
  let total = 0;
  let weight = 0;
  for (const name of members) {
    const p = byName.get(name);
    const v = value(p, metric);
    if (p && v != null) {
      const w = p.population ?? 1;
      total += v * w;
      weight += w;
    }
  }
  return weight ? total / weight : null;
}

export function MapSection({ data, onSelect }: { data: Dataset; onSelect: (slug: string) => void }) {
  const [metric, setMetric] = useState<Metric>("latest");
  const byName = useMemo(() => new Map(data.areas.map((a) => [a.area, a])), [data.areas]);

  const features = useMemo(
    () =>
      data.geo.features.map((f) => ({
        ...f,
        properties: { ...f.properties, value: featureValue(f.properties.members, byName, metric) },
      })),
    [data.geo, byName, metric],
  );

  const colorScale: Plot.ScaleOptions =
    metric === "latest"
      ? { type: "quantize", n: 6, scheme: "OrRd", domain: [360, 840], label: METRICS.latest.legend, tickFormat: mmss, legend: true }
      : { type: "quantize", n: 6, scheme: "Reds", domain: [0, 180], label: METRICS.shift.legend, tickFormat: (d: number) => `+${mmss(d)}`, legend: true };

  const buildMap = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: Math.round(width * 0.95),
      projection: { type: "conic-conformal", parallels: [44.5, 53.5], rotate: [85, 0], domain: data.geo },
      color: colorScale,
      marks: [
        Plot.geo(features, {
          fill: (f) => f.properties.value,
          stroke: "white",
          strokeWidth: 0.6,
          title: (f) => {
            const v = f.properties.value;
            const label = f.properties.members.length > 1 ? `${f.properties.name} (urban + rural services)` : f.properties.name;
            return `${label}\n${METRICS[metric].label}: ${v == null ? "no data" : metric === "shift" ? signedMmss(v) : mmss(v)}\nClick to explore`;
          },
          tip: true,
        }),
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [features, metric, data.geo],
  );

  // Plot's tooltip pointer consumes clicks on marks, so read the hovered datum from
  // the chart's `value` (updated on every "input" event) and act on clicks in the
  // capture phase, before Plot sees them.
  const slugOf = useCallback(
    (f: (typeof features)[number]) => byName.get(f.properties.members[0])?.slug ?? f.properties.slug,
    [byName],
  );
  const onRender = useCallback(
    (chart: Element) => {
      let hovered: (typeof features)[number] | null = null;
      chart.addEventListener("input", () => {
        hovered = (chart as Element & { value: (typeof features)[number] | null }).value;
      });
      chart.addEventListener("click", () => hovered && onSelect(slugOf(hovered)), true);
      chart.querySelectorAll('g[aria-label="geo"] path').forEach((path, i) => {
        const f = features[i];
        if (!f) return;
        path.setAttribute("tabindex", "0");
        path.setAttribute("aria-label", f.properties.name);
        (path as SVGElement).style.cursor = "pointer";
        path.addEventListener("keydown", (e) => {
          if ((e as KeyboardEvent).key === "Enter") onSelect(slugOf(f));
        });
      });
    },
    [features, onSelect, slugOf],
  );

  // Ranked dot plot: size-neutral companion to the map.
  const ranked = useMemo(
    () =>
      data.areas
        .filter((a) => a.latest_sec != null)
        .map((a) => ({ ...a, group: a.first_nations ? "First Nations" : a.urban ? "Urban" : "Rural" }))
        .sort((a, b) => (b.latest_sec ?? 0) - (a.latest_sec ?? 0)),
    [data.areas],
  );
  const buildRank = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: ranked.length * 17 + 50,
      marginLeft: Math.min(200, width * 0.42),
      marginTop: 36,
      x: { tickFormat: mmss, label: "range of yearly averages · dot = latest year", labelAnchor: "center", grid: true, axis: "top" },
      y: {
        domain: ranked.map((d) => d.area),
        label: null,
        tickSize: 0,
        tickFormat: (d: string) => (d.length > 25 ? d.slice(0, 23).trimEnd() + "…" : d),
      },
      color: { domain: ["Urban", "Rural", "First Nations"], range: [COLORS.urban, COLORS.rural, COLORS.firstNations] },
      marks: [
        Plot.ruleY(ranked, { y: "area", x1: "min_sec", x2: "max_sec", stroke: "group", strokeOpacity: 0.35, strokeWidth: 5, strokeLinecap: "round" }),
        Plot.dot(ranked, {
          y: "area",
          x: "latest_sec",
          fill: "group",
          r: 4,
          title: (d) => `${d.area}\nlatest (${d.latest_year}): ${mmss(d.latest_sec)}\nrange: ${mmss(d.min_sec)}–${mmss(d.max_sec)}`,
          tip: true,
        }),
      ],
    }),
    [ranked],
  );

  const onRankRender = useCallback(
    (chart: Element) => {
      let hovered: { slug: string } | null = null;
      chart.addEventListener("input", () => {
        hovered = (chart as Element & { value: { slug: string } | null }).value;
      });
      chart.addEventListener("click", () => hovered && onSelect(hovered.slug), true);
      chart.querySelectorAll('g[aria-label="y-axis tick label"] text').forEach((t, i) => {
        const a = ranked[i];
        if (!a) return;
        (t as SVGElement).style.cursor = "pointer";
        t.addEventListener("click", () => onSelect(a.slug));
      });
    },
    [ranked, onSelect],
  );

  return (
    <section id="map" className="section">
      <p className="kicker">Where</p>
      <h2>Every coverage area, on a map and in a ranking</h2>
      <p className="answer">
        Huge northern districts dominate a map visually, so the ranking beside it gives every area the same space and
        shows its full range of yearly averages. Click an area to explore it.
      </p>
      <div className="toggle" role="radiogroup" aria-label="Map metric">
        {(Object.keys(METRICS) as Metric[]).map((k) => (
          <button key={k} role="radio" aria-checked={metric === k} className={metric === k ? "active" : ""} onClick={() => setMetric(k)}>
            {METRICS[k].label}
          </button>
        ))}
      </div>
      <div className="grid-2 map-grid">
        <div>
          <PlotFigure build={buildMap} onRender={onRender} ariaLabel="Map of Ontario ambulance coverage areas" />
          <p className="note">
            Boundaries: upper-tier municipalities, districts and single-tier cities (Ontario GeoHub). Lambton and
            Timiskaming report separate urban and rural services, shown population-weighted. First Nations services
            other than Weeneebayko (marked at Moosonee) serve reserves that are not drawn.
          </p>
        </div>
        <div className="rank-scroll">
          <PlotFigure build={buildRank} onRender={onRankRender} ariaLabel="Ranked dot plot of average response time by area" />
        </div>
      </div>
      <Definition />
    </section>
  );
}
