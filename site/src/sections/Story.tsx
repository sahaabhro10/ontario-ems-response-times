import * as Plot from "@observablehq/plot";
import { useCallback, useMemo } from "react";
import { PlotFigure } from "../components/PlotFigure";
import { Definition, Legend, Section } from "../components/Section";
import { COLORS, mmss, pct } from "../data";
import type { Dataset } from "../types";

const yearTick = (d: number) => String(d);
const groupColor = { domain: ["Urban", "Rural", "First Nations"], range: [COLORS.urban, COLORS.rural, COLORS.firstNations] };

export function TrendSection({ data }: { data: Dataset }) {
  const m = data.metrics;
  const build = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: Math.min(360, width * 0.55),
      marginLeft: 48,
      x: { tickFormat: yearTick, label: null, ticks: data.trend.map((d) => d.year) },
      y: { tickFormat: mmss, label: "min:sec", grid: true, nice: true },
      marks: [
        Plot.areaY(data.trend, { x: "year", y1: "p25_sec", y2: "p75_sec", fill: COLORS.muted, fillOpacity: 0.55 }),
        Plot.ruleX([2021], { stroke: COLORS.accent, strokeDasharray: "3,3", strokeOpacity: 0.7 }),
        Plot.text([2021], { x: (d: number) => d, frameAnchor: "top", text: () => "2021", fill: COLORS.accent, dx: 4, dy: 4, textAnchor: "start" }),
        Plot.lineY(data.trend, { x: "year", y: "median_sec", stroke: COLORS.ontario, strokeWidth: 2.5, marker: "circle" }),
        Plot.lineY(
          data.trend.filter((d) => d.weighted_sec != null),
          { x: "year", y: "weighted_sec", stroke: COLORS.accent, strokeWidth: 2, strokeDasharray: "6,3" },
        ),
        Plot.tip(
          data.trend,
          Plot.pointerX({
            x: "year",
            y: "median_sec",
            title: (d) =>
              `${d.year}\nTypical service: ${mmss(d.median_sec)}\nTypical resident: ${mmss(d.weighted_sec)}\nMiddle half: ${mmss(d.p25_sec)}–${mmss(d.p75_sec)}\nAreas reporting: ${d.n_areas}`,
          }),
        ),
      ],
    }),
    [data.trend],
  );
  return (
    <Section
      id="trend"
      kicker="Question 1"
      question="How long does Ontario wait for an ambulance, and is it changing?"
      answer={
        <>
          The typical service went from <b>{m.typical_first}</b> in {m.first_year} to <b>{m.typical_last}</b> in{" "}
          {m.last_year}; weighted by population, the typical resident went from {m.weighted_first} to{" "}
          {m.weighted_last}.
        </>
      }
      caveat={
        <>
          The unweighted figure counts a service covering a few hundred people the same as Toronto. Big cities are
          faster, so the population-weighted line sits below it. Both are shown because they answer different
          questions.
        </>
      }
    >
      <Legend
        items={[
          { label: "Typical service (median)", color: COLORS.ontario, shape: "line" },
          { label: "Typical resident (population-weighted)", color: COLORS.accent, shape: "line" },
          { label: "Middle half of services", color: COLORS.muted, shape: "band" },
        ]}
      />
      <PlotFigure build={build} ariaLabel="Line chart of Ontario response times by year" />
      <Definition />
    </Section>
  );
}

export function ShiftSection({ data }: { data: Dataset }) {
  const m = data.metrics;
  const rows = useMemo(
    () =>
      data.shift.map((d) => ({
        ...d,
        group: d.first_nations ? "First Nations" : d.urban ? "Urban" : "Rural",
      })),
    [data.shift],
  );
  const yoy = useMemo(() => data.trend.filter((d) => d.yoy_change_sec != null), [data.trend]);

  const buildYoy = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: 220,
      marginLeft: 48,
      x: { tickFormat: yearTick, label: null, type: "band" },
      y: { tickFormat: (d: number) => `${d >= 0 ? "+" : ""}${d}s`, label: "change vs previous year", grid: true },
      marks: [
        Plot.barY(yoy, {
          x: "year",
          y: "yoy_change_sec",
          fill: (d) => (d.year === 2021 ? COLORS.accent : COLORS.peers),
          tip: { format: { fill: false } },
          title: (d) => `${d.year}: ${d.yoy_change_sec > 0 ? "+" : ""}${Math.round(d.yoy_change_sec)} s`,
        }),
        Plot.ruleY([0]),
      ],
      width,
    }),
    [yoy],
  );

  const buildStrip = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: 240,
      marginLeft: 96,
      marginBottom: 40,
      x: {
        ticks: [-60, 0, 60, 120, 180, 240, 300],
        tickFormat: (d: number) => `${d > 0 ? "+" : ""}${d / 60} min`,
        label: "change in average response time, 2017–19 → 2021–22",
        labelAnchor: "center",
        grid: true,
      },
      y: { axis: null },
      color: groupColor,
      marks: [
        Plot.ruleX([0], { stroke: "#333" }),
        Plot.dot(
          rows,
          Plot.dodgeY("middle", {
            x: "delta_sec",
            fy: "group",
            fill: "group",
            r: 4.5,
            stroke: "white",
            strokeWidth: 0.7,
            title: (d) => `${d.area}\n${mmss(d.pre_sec)} → ${mmss(d.post_sec)} (${d.delta_sec >= 0 ? "+" : ""}${Math.round(d.delta_sec)} s)`,
            tip: true,
          }),
        ),
        Plot.tickX(
          rows,
          Plot.groupZ({ x: "median" }, { x: "delta_sec", fy: "group", stroke: "#111", strokeWidth: 2.5 }),
        ),
      ],
      fy: { label: null, domain: ["Urban", "Rural", "First Nations"], padding: 0.1, axis: "left" },
      width,
    }),
    [rows],
  );

  return (
    <Section
      id="shift"
      kicker="Question 2"
      question="Was the 2021 jump real, and did it hit everyone?"
      answer={
        <>
          Yes. Tracking the same {m.n_balanced} areas every year, {m.biggest_jump_year} added{" "}
          <b>{m.biggest_jump}</b> to the average, against {m.second_biggest_jump} in the next-worst year, and{" "}
          <b>
            {m.n_slower} of {m.n_areas_compared}
          </b>{" "}
          areas got slower (median {m.median_shift}, {m.median_shift_pct}).
        </>
      }
      caveat={
        <>
          The same areas report in every year, so a change in the mix of areas cannot explain the jump. Ottawa's
          paramedic chief points to hospital offload delay; this data cannot test that cause, so we describe the shift
          without claiming one. Rural areas shifted more (median {m.rural_median_shift} vs {m.urban_median_shift}); on
          one number per area that gap is suggestive (p = {m.shift_urban_rural_p}), and the mixed model below makes it
          sharper.
        </>
      }
    >
      <div className="grid-2">
        <div>
          <h3 className="figure-title">Year-over-year change, fixed set of {m.n_balanced} areas</h3>
          <PlotFigure build={buildYoy} ariaLabel="Bar chart of year-over-year change in response time" />
        </div>
        <div>
          <h3 className="figure-title">Each dot is one area, compared with itself</h3>
          <PlotFigure build={buildStrip} ariaLabel="Dot plot of within-area change after 2021" />
          <p className="note">Black tick: median of the group.</p>
        </div>
      </div>
    </Section>
  );
}

export function DensitySection({ data }: { data: Dataset }) {
  const m = data.metrics;
  const s = data.summary.models;
  const points = useMemo(
    () => data.density.points.map((d) => ({ ...d, group: d.urban ? "Urban" : "Rural" })),
    [data.density.points],
  );
  const build = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: Math.min(380, width * 0.62),
      marginLeft: 48,
      x: {
        label: "people per km² (log scale)",
        tickFormat: (d: number) => (10 ** d >= 1 ? (10 ** d).toLocaleString("en-CA", { maximumFractionDigits: 0 }) : (10 ** d).toFixed(1)),
        ticks: [-1, 0, 1, 2, 3],
        grid: true,
      },
      y: { label: "average response time (min)", grid: true },
      color: groupColor,
      marks: [
        Plot.line(data.density.fit, { x: "log_density", y: "rt_min", z: "year", stroke: (d) => (d.year === 2022 ? COLORS.accent : COLORS.ontario), strokeWidth: 2 }),
        Plot.text(
          data.density.fit.filter((_, i, arr) => i === arr.length - 1 || arr[i + 1]?.year !== arr[i].year),
          { x: "log_density", y: "rt_min", text: (d) => `model, ${d.year}`, dx: 4, dy: -8, textAnchor: "end", fill: (d) => (d.year === 2022 ? COLORS.accent : COLORS.ontario) },
        ),
        Plot.dot(points, {
          x: "log_density",
          y: "rt_min",
          fill: "group",
          r: 5,
          stroke: "white",
          strokeWidth: 0.8,
          title: (d) => `${d.area}\n${Math.round(10 ** d.log_density).toLocaleString()} people/km²\nmean ${mmss(d.rt_min * 60)}`,
          tip: true,
        }),
      ],
    }),
    [data.density.fit, points],
  );

  const fmtP = (p: number) => (p < 1e-15 ? "< 1e-15" : p < 0.001 ? p.toExponential(1) : p.toFixed(3));
  return (
    <Section
      id="density"
      kicker="Question 3"
      question="Are rural areas slower once you test it properly?"
      answer={
        <>
          Yes. In a mixed-effects model with a random intercept per area, each tenfold increase in density cuts{" "}
          <b>{m.mixed_density_coef.replace(/^[-+]/, "").replace(" min", "")} minutes</b> off the average (95% CI{" "}
          {m.mixed_density_ci}), and the 2021 shift adds <b>{m.mixed_post_coef}</b> on top of the trend.
        </>
      }
      caveat={
        <>
          Rows from the same area are not independent: {m.mixed_icc} of the variation is between areas, not within
          them. A row-level test treats {m.n_urban_rows} urban rows as independent and reports p {m.naive_p}; one mean
          per area gives p = {m.area_level_p}, and clustered standard errors are {m.se_inflation} wider than naive
          ones. The conclusion survives, but the evidence is weaker than the naive test claims. First Nations
          services are excluded because density per km² misdescribes them (including them gives{" "}
          {m.mixed_fn_density_coef}).
        </>
      }
    >
      <div className="grid-2 wide-left">
        <div>
          <Legend
            items={[
              { label: "Urban area (≥ 100 people/km²)", color: COLORS.urban },
              { label: "Rural area", color: COLORS.rural },
            ]}
          />
          <PlotFigure build={build} ariaLabel="Scatter plot of response time against population density" />
        </div>
        <div className="stat-table">
          <h3 className="figure-title">Same question, four tests</h3>
          <table>
            <thead>
              <tr>
                <th>Approach</th>
                <th>Density effect</th>
                <th>p-value</th>
              </tr>
            </thead>
            <tbody>
              <tr className="row-bad">
                <td>Mann–Whitney on rows</td>
                <td>–</td>
                <td>{fmtP(s.tests.naive_p)}</td>
              </tr>
              <tr>
                <td>Mann–Whitney on area means</td>
                <td>–</td>
                <td>{fmtP(s.tests.area_level_p)}</td>
              </tr>
              <tr className="row-bad">
                <td>OLS, naive SEs</td>
                <td>{s.naive_ols.log_density.coef.toFixed(2)} ± {(1.96 * s.naive_ols.log_density.se).toFixed(2)}</td>
                <td>{fmtP(s.naive_ols.log_density.p)}</td>
              </tr>
              <tr>
                <td>OLS, SEs clustered by area</td>
                <td>{s.cluster_ols.log_density.coef.toFixed(2)} ± {(1.96 * s.cluster_ols.log_density.se).toFixed(2)}</td>
                <td>{fmtP(s.cluster_ols.log_density.p)}</td>
              </tr>
              <tr className="row-main">
                <td>Mixed model (main)</td>
                <td>{s.mixed.log_density.coef.toFixed(2)} ± {(1.96 * s.mixed.log_density.se).toFixed(2)}</td>
                <td>{fmtP(s.mixed.log_density.p)}</td>
              </tr>
            </tbody>
          </table>
          <p className="note">
            Effect in minutes per tenfold increase in density. Model: response ~ log₁₀ density + year + post-2021 +
            (1 | area), fitted on {m.mixed_n_rows} area-years from {m.mixed_n_areas} areas. Denser areas also shifted
            less in 2021 (interaction {m.mixed_interaction_coef}, CI {m.mixed_interaction_ci}).
          </p>
        </div>
      </div>
    </Section>
  );
}

export function ComplianceSection({ data }: { data: Dataset }) {
  const m = data.metrics;
  const build = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: 280,
      marginLeft: 44,
      marginTop: 34,
      x: { tickFormat: yearTick, label: null, ticks: 5 },
      y: { tickFormat: (d: number) => pct(d), label: "share of calls reached in time", grid: true, domain: [0.2, 0.9] },
      fx: { label: null, domain: ["SCA", "CTAS 1"], tickFormat: (d: string) => (d === "SCA" ? "Cardiac arrest within 6 min" : "CTAS 1 within 8 min") },
      marks: [
        Plot.areaY(data.compliance.legislated, { x: "year", y1: "p25", y2: "p75", fx: "severity", fill: COLORS.muted, fillOpacity: 0.55 }),
        Plot.lineY(data.compliance.legislated, { x: "year", y: "median", fx: "severity", stroke: COLORS.ontario, strokeWidth: 2.5, marker: "circle" }),
        Plot.lineY(
          data.compliance.legislated.filter((d) => d.weighted != null),
          { x: "year", y: "weighted", fx: "severity", stroke: COLORS.accent, strokeWidth: 2, strokeDasharray: "6,3" },
        ),
        Plot.tip(
          data.compliance.legislated,
          Plot.pointerX({
            x: "year",
            y: "median",
            fx: "severity",
            title: (d) => `${d.severity}, ${d.year}\nMedian service: ${pct(d.median, 1)}\nPopulation-weighted: ${pct(d.weighted, 1)}\nServices meeting own plan: ${pct(d.share_met_plan)}`,
          }),
        ),
      ],
      width,
    }),
    [data.compliance.legislated],
  );
  return (
    <Section
      id="compliance"
      kicker="Question 4"
      question="How often do the most urgent patients get help in time?"
      answer={
        <>
          The median service reached cardiac-arrest patients within 6 minutes <b>{m.sca_median_last}</b> of the
          time in {m.compliance_last_year} ({m.sca_median_first} in {m.compliance_first_year}), and CTAS 1 patients
          within 8 minutes <b>{m.ctas1_median_last}</b> of the time ({m.ctas1_median_first}).
        </>
      }
      caveat={
        <>
          These two measures use the same minutes everywhere, so they are the only fair cross-service comparison.
          Each service still chooses its own target percentage, so "met its plan" is shown only as a hover detail.
          These percentages come from each service's annual report to the Ministry, a different measure from the
          coverage-area average in Question 1.
        </>
      }
    >
      <Legend
        items={[
          { label: "Median service", color: COLORS.ontario, shape: "line" },
          { label: "Population-weighted", color: COLORS.accent, shape: "line" },
          { label: "Middle half of services", color: COLORS.muted, shape: "band" },
        ]}
      />
      <PlotFigure build={build} ariaLabel="Line charts of SCA and CTAS 1 compliance by year" />
    </Section>
  );
}

export function PlansSection({ data }: { data: Dataset }) {
  const m = data.metrics;
  const build = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: Math.min(340, width * 0.62),
      marginLeft: 48,
      x: { label: "plan looseness (1 = provincial median minutes; higher = more time allowed)", grid: true },
      y: { label: "share of CTAS 2–5 targets met", tickFormat: (d: number) => pct(d), grid: true },
      marks: [
        Plot.ruleX([1], { stroke: "#999", strokeDasharray: "3,3" }),
        Plot.linearRegressionY(data.compliance.looseness, { x: "looseness", y: "met_rate", stroke: COLORS.accent, fill: COLORS.accent, fillOpacity: 0.08 }),
        Plot.dot(data.compliance.looseness, {
          x: "looseness",
          y: "met_rate",
          r: 4.5,
          fill: COLORS.ontario,
          stroke: "white",
          strokeWidth: 0.7,
          title: (d) => `${d.area}\nlooseness ${d.looseness.toFixed(2)}\nmet ${pct(d.met_rate)} of ${d.n} targets`,
          tip: true,
        }),
      ],
    }),
    [data.compliance.looseness],
  );
  const buildBars = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: 230,
      marginLeft: 56,
      x: { domain: [0, 1], tickFormat: (d: number) => pct(d), label: "share of service-years meeting own plan", grid: true },
      y: { label: null, domain: data.compliance.met_by_severity.map((d) => d.severity) },
      marks: [
        Plot.barX(data.compliance.met_by_severity, {
          y: "severity",
          x: "met_rate",
          fill: (d) => (d.severity === "SCA" || d.severity === "CTAS 1" ? COLORS.accent : COLORS.peers),
        }),
        Plot.text(data.compliance.met_by_severity, { y: "severity", x: "met_rate", text: (d) => pct(d.met_rate), dx: 4, textAnchor: "start" }),
      ],
      width,
    }),
    [data.compliance.met_by_severity],
  );
  return (
    <Section
      id="plans"
      kicker="Question 5"
      question={'Does "met its plan" mean the same thing everywhere?'}
      answer={
        <>
          No. Services set their own CTAS 2–5 targets, and those allowing more minutes meet them more often
          (Spearman ρ = <b>{m.looseness_rho}</b>, p = {m.looseness_p}); low-acuity targets are met{" "}
          {m.met_rate_low_acuity} of the time against {m.met_rate_ctas1} for CTAS 1.
        </>
      }
      caveat={
        <>
          Looseness only compares minutes; services also choose the target percentage. "Met its plan" tells you
          whether a service kept its own promise, not whether it was fast.
        </>
      }
    >
      <div className="grid-2 wide-left">
        <PlotFigure build={build} ariaLabel="Scatter plot of plan looseness against share of targets met" />
        <div>
          <h3 className="figure-title">How often each target is met</h3>
          <PlotFigure build={buildBars} ariaLabel="Bar chart of plan met rate by severity" />
        </div>
      </div>
    </Section>
  );
}

export function ModelSection({ data }: { data: Dataset }) {
  const m = data.metrics;
  const cv = data.summary.ml.cv;
  const rows = useMemo(
    () => [
      { model: "Rule: rural or year ≥ 2021", ...cv.baseline_rule, kind: "baseline" },
      { model: "Logistic regression", ...cv.logistic, kind: "model" },
      { model: "Random forest", ...cv.random_forest, kind: "model" },
    ],
    [cv],
  );
  const build = useCallback(
    (width: number): Plot.PlotOptions => ({
      height: 180,
      marginLeft: 170,
      x: { domain: [0, 1], label: "F1 on held-out areas (5 × 5-fold grouped CV, mean ± 1 sd)", grid: true },
      y: { label: null, domain: rows.map((r) => r.model) },
      marks: [
        Plot.barX(rows, { y: "model", x: "f1_mean", fill: (d) => (d.kind === "baseline" ? COLORS.peers : COLORS.urban) }),
        Plot.ruleY(rows, { y: "model", x1: (d) => d.f1_mean - d.f1_sd, x2: (d) => d.f1_mean + d.f1_sd, stroke: "#111", strokeWidth: 1.5 }),
        Plot.text(rows, { y: "model", x: (d) => d.f1_mean + d.f1_sd, text: (d) => d.f1_mean.toFixed(2), dx: 6, textAnchor: "start" }),
      ],
      width,
    }),
    [rows],
  );
  return (
    <Section
      id="model"
      kicker="Question 6"
      question="Can a model flag which areas will be slow?"
      answer={
        <>
          Somewhat. Labelling the slowest quarter of area-years (over {m.slow_threshold}), {m.best_model} reaches F1{" "}
          <b>{m.best_f1}</b> on areas it never saw, against <b>{m.baseline_f1}</b> for a one-line rule, a lift of{" "}
          {m.lift_over_baseline}.
        </>
      }
      caveat={
        <>
          The mixed-effects regression above is the main model; this classifier is a secondary check. Turning a
          continuous time into slow/not-slow throws information away, and folds are small (about{" "}
          {Math.round(Number(m.mixed_n_areas) / 5)} areas each), so the spread is wide. Leakage guards: areas are
          split, never rows, and the threshold is computed on training areas only.
        </>
      }
    >
      <PlotFigure build={build} ariaLabel="Bar chart comparing classifier F1 with a one-rule baseline" />
    </Section>
  );
}
