import * as Plot from "@observablehq/plot";
import { useCallback, useMemo } from "react";
import { PlotFigure } from "../components/PlotFigure";
import { Definition, Legend } from "../components/Section";
import { COLORS, mmss, num, pct, signedMmss } from "../data";
import type { AreaProfile, Dataset } from "../types";

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function Explore({ data, slug, onSelect }: { data: Dataset; slug: string; onSelect: (slug: string) => void }) {
  const sorted = useMemo(() => [...data.areas].sort((a, b) => a.area.localeCompare(b.area)), [data.areas]);
  const area: AreaProfile = useMemo(
    () => data.areas.find((a) => a.slug === slug) ?? data.areas.find((a) => a.slug === "ottawa") ?? data.areas[0],
    [data.areas, slug],
  );
  const byName = useMemo(() => new Map(data.areas.map((a) => [a.area, a])), [data.areas]);

  const series = useMemo(() => {
    const rows: { year: number; rt_sec: number; who: string }[] = [];
    for (const d of area.series) rows.push({ ...d, who: area.area });
    for (const t of data.trend) rows.push({ year: t.year, rt_sec: t.median_sec, who: "Ontario (typical service)" });
    const peerSeries = area.peers.map((p) => byName.get(p)).filter(Boolean) as AreaProfile[];
    const years = [...new Set(peerSeries.flatMap((p) => p.series.map((s) => s.year)))].sort();
    for (const y of years) {
      const v = median(peerSeries.flatMap((p) => p.series.filter((s) => s.year === y).map((s) => s.rt_sec)));
      if (v != null) rows.push({ year: y, rt_sec: v, who: "Density peers (median)" });
    }
    return rows;
  }, [area, data.trend, byName]);

  const whoDomain = [area.area, "Density peers (median)", "Ontario (typical service)"];
  const whoRange = [COLORS.accent, COLORS.peers, COLORS.ontario];

  const buildTrend = useCallback(
    (): Plot.PlotOptions => ({
      height: 300,
      marginLeft: 48,
      x: { tickFormat: (d: number) => String(d), label: null, ticks: 6 },
      y: { tickFormat: mmss, label: "min:sec", grid: true, zero: false },
      color: { domain: whoDomain, range: whoRange },
      marks: [
        Plot.ruleX([2021], { stroke: COLORS.accent, strokeDasharray: "3,3", strokeOpacity: 0.5 }),
        Plot.lineY(
          series.filter((d) => d.who === "Density peers (median)"),
          { x: "year", y: "rt_sec", stroke: "who", strokeWidth: 1.8, strokeDasharray: "5,3" },
        ),
        Plot.lineY(
          series.filter((d) => d.who === "Ontario (typical service)"),
          { x: "year", y: "rt_sec", stroke: "who", strokeWidth: 1.8 },
        ),
        Plot.lineY(
          series.filter((d) => d.who === area.area),
          { x: "year", y: "rt_sec", stroke: "who", strokeWidth: 3, marker: "circle" },
        ),
        Plot.tip(series, Plot.pointer({ x: "year", y: "rt_sec", title: (d) => `${d.who}, ${d.year}: ${mmss(d.rt_sec)}` })),
      ],
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, area.area],
  );

  const legislated = useMemo(
    () => area.legislated.map((d) => ({ ...d, label: d.severity === "SCA" ? "Cardiac arrest ≤ 6 min" : "CTAS 1 ≤ 8 min" })),
    [area],
  );
  const provincial = useMemo(
    () =>
      data.compliance.legislated.map((d) => ({
        ...d,
        label: d.severity === "SCA" ? "Cardiac arrest ≤ 6 min" : "CTAS 1 ≤ 8 min",
      })),
    [data.compliance.legislated],
  );
  const buildCompliance = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: 250,
      marginLeft: 44,
      marginTop: 34,
      x: { tickFormat: (d: number) => String(d), label: null, ticks: 5 },
      y: { tickFormat: (d: number) => pct(d), label: "share reached in time", grid: true, domain: [0, 1] },
      fx: { label: null, domain: ["Cardiac arrest ≤ 6 min", "CTAS 1 ≤ 8 min"] },
      marks: [
        Plot.lineY(provincial, { x: "year", y: "median", fx: "label", stroke: COLORS.ontario, strokeWidth: 1.5 }),
        Plot.lineY(legislated, { x: "year", y: "plan_pct", fx: "label", stroke: COLORS.peers, strokeDasharray: "3,3", curve: "step" }),
        Plot.lineY(legislated, { x: "year", y: "perf_pct", fx: "label", stroke: COLORS.accent, strokeWidth: 2.5 }),
        Plot.dot(legislated, {
          x: "year",
          y: "perf_pct",
          fx: "label",
          fill: (d) => (d.met ? COLORS.accent : "white"),
          stroke: COLORS.accent,
          r: 3.5,
          title: (d) => `${d.label}, ${d.year}\nachieved ${pct(d.perf_pct, 1)}\nown target ${pct(d.plan_pct)}\n${d.met ? "met" : "missed"} its plan`,
          tip: true,
        }),
      ],
      width,
    }),
    [legislated, provincial],
  );

  const ontarioLatest = data.trend.find((t) => t.year === area.latest_year)?.median_sec ?? null;
  const diff = area.latest_sec != null && ontarioLatest != null ? area.latest_sec - ontarioLatest : null;

  return (
    <section id="explore" className="section explore">
      <p className="kicker">Explore your area</p>
      <h2>
        <label htmlFor="area-select" className="sr-only">
          Choose a coverage area
        </label>
        <select id="area-select" value={area.slug} onChange={(e) => onSelect(e.target.value)}>
          {sorted.map((a) => (
            <option key={a.slug} value={a.slug}>
              {a.area}
            </option>
          ))}
        </select>
      </h2>
      <p className="answer">
        Compared with Ontario and with the {area.peers.length} services whose population density is closest, a fairer
        benchmark than a raw slowest-to-fastest ranking.
      </p>

      <div className="tiles">
        <div className="tile">
          <span className="tile-label">Latest average ({area.latest_year ?? "–"})</span>
          <span className="tile-value">{mmss(area.latest_sec)}</span>
          <span className="tile-sub">
            {diff == null ? "" : `${signedMmss(diff)} vs Ontario's typical service`}
          </span>
        </div>
        <div className="tile">
          <span className="tile-label">Change after 2021</span>
          <span className="tile-value">{area.shift ? signedMmss(area.shift.delta_sec) : "–"}</span>
          <span className="tile-sub">{area.shift ? `${mmss(area.shift.pre_sec)} → ${mmss(area.shift.post_sec)}` : "not enough years"}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Population</span>
          <span className="tile-value">{num(area.population)}</span>
          <span className="tile-sub">
            {num(area.land_km2)} km² · {num(area.density, area.density != null && area.density < 10 ? 1 : 0)} per km²
          </span>
        </div>
        <div className="tile">
          <span className="tile-label">Type</span>
          <span className="tile-value tile-text">{area.first_nations ? "First Nations" : area.urban ? "Urban" : "Rural"}</span>
          <span className="tile-sub">Peers: {area.peers.join(", ") || "–"}</span>
        </div>
      </div>

      <div className="grid-2">
        <div>
          <h3 className="figure-title">Average response time</h3>
          <Legend
            items={[
              { label: area.area, color: COLORS.accent, shape: "line" },
              { label: "Density peers (median)", color: COLORS.peers, shape: "line" },
              { label: "Ontario (typical service)", color: COLORS.ontario, shape: "line" },
            ]}
          />
          <PlotFigure build={buildTrend} ariaLabel={`Response time trend for ${area.area}`} />
          <Definition />
        </div>
        <div>
          <h3 className="figure-title">Legislated measures</h3>
          <Legend
            items={[
              { label: `${area.area} (filled = met own plan)`, color: COLORS.accent, shape: "line" },
              { label: "Own target", color: COLORS.peers, shape: "line" },
              { label: "Ontario median", color: COLORS.ontario, shape: "line" },
            ]}
          />
          {legislated.length ? (
            <PlotFigure build={buildCompliance} ariaLabel={`SCA and CTAS 1 performance for ${area.area}`} />
          ) : (
            <p className="note">No SCA or CTAS 1 performance reported.</p>
          )}
          {area.plans.length > 0 && (
            <table className="plans">
              <caption>Response-time plan, {area.plans_year}</caption>
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Within</th>
                  <th>Target share</th>
                </tr>
              </thead>
              <tbody>
                {area.plans.map((p) => (
                  <tr key={p.severity}>
                    <td>{p.severity}</td>
                    <td>{p.plan_min == null ? "–" : `${p.plan_min} min`}</td>
                    <td>{pct(p.plan_pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
