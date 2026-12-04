import { useCallback, useEffect, useState } from "react";
import { loadDataset } from "./data";
import { Explore } from "./sections/Explore";
import { MapSection } from "./sections/MapSection";
import { Methods } from "./sections/Methods";
import {
  ComplianceSection,
  DensitySection,
  ModelSection,
  PlansSection,
  ShiftSection,
  TrendSection,
} from "./sections/Story";
import type { Dataset } from "./types";

const REPO_URL = "https://github.com/sahaabhro10/ontario-ems-response-times";

function slugFromHash(): string {
  const m = window.location.hash.match(/^#explore\/([a-z0-9-]+)/);
  return m ? m[1] : "ottawa";
}

export default function App() {
  const [data, setData] = useState<Dataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slug, setSlug] = useState(slugFromHash);

  useEffect(() => {
    loadDataset().then(setData, (e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    const onHash = () => setSlug(slugFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const select = useCallback((s: string) => {
    setSlug(s);
    history.replaceState(null, "", `#explore/${s}`);
    document.getElementById("explore")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // Honour a deep link once data has rendered.
  useEffect(() => {
    if (!data || !window.location.hash.startsWith("#explore/")) return;
    // Charts above render after their containers are measured and push the page
    // down, so scroll once the page height has stopped changing.
    let last = -1;
    let stable = 0;
    const timer = window.setInterval(() => {
      const h = document.body.scrollHeight;
      stable = h === last ? stable + 1 : 0;
      last = h;
      if (stable >= 2) {
        window.clearInterval(timer);
        document.getElementById("explore")?.scrollIntoView();
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [data]);

  if (error) {
    return (
      <main className="page">
        <p className="error">Could not load the data: {error}</p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="page">
        <p className="loading">Loading Ontario response-time data…</p>
      </main>
    );
  }

  const m = data.metrics;
  return (
    <>
      <nav className="topnav" aria-label="Sections">
        <a href="#top" className="brand">
          <span className="brand-mark" aria-hidden="true" />
          Ontario EMS
        </a>
        <div className="navlinks">
          <a href="#trend">Trend</a>
          <a href="#shift">2021</a>
          <a href="#density">Density</a>
          <a href="#compliance">Compliance</a>
          <a href="#map">Map</a>
          <a href="#explore">Your area</a>
          <a href="#methods">Methods</a>
          <a href={REPO_URL} className="gh">
            GitHub
          </a>
        </div>
      </nav>
      <main className="page" id="top">
        <header className="hero">
          <p className="kicker">Ontario land ambulance response times · {m.first_year}–{m.last_year}</p>
          <h1>Ontario's ambulances got slower in 2021, and stayed that way.</h1>
          <p className="lede">
            An analysis of {m.n_areas} paramedic service areas and {m.n_area_years} area-years of provincial open
            data, built to answer each question with one chart, one sentence and its caveat.
          </p>
          <div className="tiles hero-tiles">
            <div className="tile">
              <span className="tile-label">Typical service, {m.last_year}</span>
              <span className="tile-value">{m.typical_last.replace(" min ", ":").replace(" s", "")}</span>
              <span className="tile-sub">was {m.typical_first} in {m.first_year}</span>
            </div>
            <div className="tile">
              <span className="tile-label">Typical resident, {m.last_year}</span>
              <span className="tile-value">{m.weighted_last.replace(" min ", ":").replace(" s", "")}</span>
              <span className="tile-sub">population-weighted</span>
            </div>
            <div className="tile">
              <span className="tile-label">Areas slower after 2021</span>
              <span className="tile-value">
                {m.n_slower}/{m.n_areas_compared}
              </span>
              <span className="tile-sub">median {m.median_shift}</span>
            </div>
            <div className="tile">
              <span className="tile-label">Cardiac arrests reached ≤ 6 min</span>
              <span className="tile-value">{m.sca_median_last}</span>
              <span className="tile-sub">median service, {m.compliance_last_year}</span>
            </div>
          </div>
        </header>

        <TrendSection data={data} />
        <ShiftSection data={data} />
        <DensitySection data={data} />
        <ComplianceSection data={data} />
        <PlansSection data={data} />
        <ModelSection data={data} />
        <MapSection data={data} onSelect={select} />
        <Explore data={data} slug={slug} onSelect={select} />
        <Methods data={data} repoUrl={REPO_URL} />
      </main>
      <footer className="footer">
        <p>
          Data: <a href={data.summary.meta.source}>Ontario Data Catalogue</a> and Ontario GeoHub, Open Government
          Licence – Ontario. Every number on this page is read from JSON exported by the{" "}
          <a href={REPO_URL}>analysis pipeline</a> (generated {data.summary.meta.generated}).
        </p>
      </footer>
    </>
  );
}
