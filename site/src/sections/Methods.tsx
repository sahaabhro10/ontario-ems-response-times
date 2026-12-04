import type { Dataset } from "../types";

export function Methods({ data, repoUrl }: { data: Dataset; repoUrl: string }) {
  const m = data.metrics;
  return (
    <section id="methods" className="section methods">
      <p className="kicker">Methods and limits</p>
      <h2>How these numbers were made</h2>
      <div className="methods-grid">
        <div>
          <h3>Data</h3>
          <ul>
            <li>
              Ontario Ministry of Health,{" "}
              <a href={data.summary.meta.source}>Land Ambulance Response Time Standard – Response Times</a>: average
              response time, population and land area per coverage area, and each service's plan and performance by
              patient severity.
            </li>
            <li>
              Area names differ between files ("York" vs "York Region"); every raw name maps to one canonical area,
              and a test fails if a new name appears. Thunder Bay city and district are merged.
            </li>
            <li>
              Response times run from crew assignment to arrival on scene for the highest-priority calls; dispatch
              ({m.n_cacc} centres, median {m.cacc_median} to process a call) is not included.
            </li>
          </ul>
        </div>
        <div>
          <h3>Statistics</h3>
          <ul>
            <li>
              Main model: linear mixed-effects regression, response ~ log₁₀ density + year + post-2021 + (1 | area),
              {" "}{m.mixed_n_rows} area-years, {m.mixed_n_areas} areas.
            </li>
            <li>Tests on one value per area, or with standard errors clustered by area, never on raw rows.</li>
            <li>
              The 2021 shift compares each area with itself (2017–19 vs 2021–22) on a fixed set of areas, so the mix
              of reporting areas cannot create it.
            </li>
            <li>Ontario figures are shown both unweighted (typical service) and population-weighted (typical resident).</li>
          </ul>
        </div>
        <div>
          <h3>Classifier</h3>
          <ul>
            <li>
              Target: area-year in the slowest quarter. Threshold from training areas only ({m.slow_threshold}).
            </li>
            <li>Train and test are split by area; reported F1 is 5-fold grouped CV repeated with 5 seeds.</li>
            <li>
              Compared with the rule "rural or year ≥ 2021" (F1 {m.baseline_f1}): logistic {m.logistic_f1}, random
              forest {m.rf_f1}.
            </li>
          </ul>
        </div>
        <div>
          <h3>Limits</h3>
          <ul>
            <li>Annual averages hide the tail: a fast average can coexist with very long waits.</li>
            <li>The data cannot say why times rose; offload delay at hospitals is a plausible, untested cause.</li>
            <li>Urban means at least {m.urban_density} people per km², a simple cut for a continuous measure.</li>
            <li>
              First Nations services cover small populations on large or non-contiguous land; they are shown but kept
              out of density models.
            </li>
          </ul>
        </div>
      </div>
      <p className="note">
        Reproduce everything with <code>make all</code>. Code, tests and CI: <a href={repoUrl}>{repoUrl.replace("https://", "")}</a>.
      </p>
    </section>
  );
}
