"""Turn the four raw CSVs into tidy, typed tables.

Outputs (written to ``data/processed``):

``panel.csv``       one row per coverage area and year: population, land area,
                    density and average response time (seconds).
``plans.csv``       one row per coverage area, year and patient severity: the plan
                    target in minutes, the planned share, the achieved share.
``cacc.csv``        one row per dispatch centre and year: average call-processing
                    time and call volume (kept only for a one-line note).
"""
from __future__ import annotations

from pathlib import Path
from typing import Dict, Optional

import numpy as np
import pandas as pd

from . import areas
from .config import PROCESSED_DIR, RAW_DIR, URBAN_DENSITY
from .parse import parse_duration, parse_minutes, parse_number, parse_percent

SEVERITIES = ["SCA", "CTAS 1", "CTAS 2", "CTAS 3", "CTAS 4", "CTAS 5"]


def _read(name: str, raw_dir: Path) -> pd.DataFrame:
    df = pd.read_csv(raw_dir / name, dtype=str, keep_default_na=False)
    # Headers contain stray spaces and embedded newlines.
    df.columns = [" ".join(c.split()) for c in df.columns]
    return df


def _dedupe(df: pd.DataFrame, keys, value_col: str, prefer_col: str) -> pd.DataFrame:
    """Collapse rows that map to the same canonical key.

    Keeps the row that has a value, and among those the one whose raw name sorts
    last (for Thunder Bay that is the district-wide report).
    """
    df = df.assign(_has=df[value_col].notna(), _pref=df[prefer_col])
    df = df.sort_values(keys + ["_has", "_pref"])
    df = df.drop_duplicates(keys, keep="last")
    return df.drop(columns=["_has", "_pref"])


def load_panel(raw_dir: Path = RAW_DIR) -> pd.DataFrame:
    raw = _read("population_density_avg_response.csv", raw_dir)
    out = pd.DataFrame(
        {
            "raw_name": raw["Ambulance Service Coverage Area"].str.strip(),
            "year": raw["Reporting Year"].astype(int),
            "population": raw["Population Estimate"].map(parse_number),
            "land_km2": raw["Land Area (km2)"].map(parse_number),
            "rt_sec": raw["Average Response Time"].map(parse_duration),
        }
    )
    out["area"] = out["raw_name"].map(areas.canonical)
    out = _dedupe(out, ["area", "year"], "rt_sec", "raw_name")
    out = out.drop(columns=["raw_name"])
    # Recompute density ourselves rather than trust the rounded published column.
    out["density"] = out["population"] / out["land_km2"]
    out["log_density"] = np.log10(out["density"])
    out["rt_min"] = out["rt_sec"] / 60.0
    out["urban"] = out["density"] >= URBAN_DENSITY
    out["first_nations"] = out["area"].isin(areas.FIRST_NATIONS)
    out["slug"] = out["area"].map(areas.slug)
    cols = [
        "area", "slug", "year", "population", "land_km2", "density", "log_density",
        "rt_sec", "rt_min", "urban", "first_nations",
    ]
    return out[cols].sort_values(["area", "year"]).reset_index(drop=True)


def load_plans(raw_dir: Path = RAW_DIR) -> pd.DataFrame:
    raw = _read("service_plans_performance.csv", raw_dir)
    out = pd.DataFrame(
        {
            "raw_name": raw["Ambulance Service Coverage Area"].str.strip(),
            "year": raw["Reporting Year"].astype(int),
            "severity": raw["Patient Severity"].str.strip(),
            "plan_min": raw["Response Time Plan (minutes)"].map(parse_minutes),
            "plan_pct": raw["Planned Response (%)"].map(parse_percent),
            "perf_pct": raw["Performance (%)"].map(parse_percent),
        }
    )
    unknown = set(out["severity"]) - set(SEVERITIES)
    if unknown:
        raise ValueError(f"unexpected severities: {sorted(unknown)}")
    out["area"] = out["raw_name"].map(areas.canonical)
    out = _dedupe(out, ["area", "year", "severity"], "perf_pct", "raw_name")
    out = out.drop(columns=["raw_name"])
    out["met"] = np.where(
        out["perf_pct"].notna() & out["plan_pct"].notna(),
        out["perf_pct"] >= out["plan_pct"] - 1e-9,
        np.nan,
    )
    out["slug"] = out["area"].map(areas.slug)
    cols = ["area", "slug", "year", "severity", "plan_min", "plan_pct", "perf_pct", "met"]
    return out[cols].sort_values(["area", "year", "severity"]).reset_index(drop=True)


def load_cacc(raw_dir: Path = RAW_DIR) -> pd.DataFrame:
    raw = _read("avg_response_call_volumes.csv", raw_dir)
    out = pd.DataFrame(
        {
            "cacc": raw["CACC Location"].str.strip(),
            "year": raw["Reporting Year"].astype(int),
            "processing_sec": raw["Average Response Time"].map(parse_duration),
            "calls": raw["Call Volume"].map(parse_number),
        }
    )
    return out.sort_values(["cacc", "year"]).reset_index(drop=True)


def build(raw_dir: Path = RAW_DIR, out_dir: Optional[Path] = PROCESSED_DIR) -> Dict[str, pd.DataFrame]:
    tables = {
        "panel": load_panel(raw_dir),
        "plans": load_plans(raw_dir),
        "cacc": load_cacc(raw_dir),
    }
    if out_dir is not None:
        out_dir.mkdir(parents=True, exist_ok=True)
        for name, df in tables.items():
            df.to_csv(out_dir / f"{name}.csv", index=False, float_format="%.6g")
    return tables
