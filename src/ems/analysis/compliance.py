"""Plans, performance and why "met its plan" is not comparable across services.

Ontario lets each service set its own response-time plan for CTAS 1–5, but every
service must report performance for sudden cardiac arrest (SCA) within 6 minutes and
CTAS 1 within 8 minutes. Those two fixed-minute measures are the only ones where
performance can fairly be compared across services.
"""
from __future__ import annotations

from typing import Dict

import numpy as np
import pandas as pd
from scipy import stats

from ..config import LEGISLATED_MINUTES

LOW_ACUITY = ["CTAS 2", "CTAS 3", "CTAS 4", "CTAS 5"]


def reported(plans: pd.DataFrame) -> pd.DataFrame:
    return plans[plans["perf_pct"].notna()].copy()


def legislated_by_year(plans: pd.DataFrame, panel: pd.DataFrame) -> pd.DataFrame:
    """Distribution of SCA and CTAS 1 performance across services, per year."""
    df = reported(plans)
    df = df[df["severity"].isin(LEGISLATED_MINUTES)]
    df = df.merge(panel[["area", "year", "population"]], on=["area", "year"], how="left")
    rows = []
    for (sev, year), g in df.groupby(["severity", "year"]):
        w = g["population"].fillna(0)
        rows.append(
            {
                "severity": sev,
                "year": int(year),
                "n": int(len(g)),
                "median": float(g["perf_pct"].median()),
                "p25": float(g["perf_pct"].quantile(0.25)),
                "p75": float(g["perf_pct"].quantile(0.75)),
                "weighted": float(np.average(g["perf_pct"], weights=w)) if w.sum() else np.nan,
                "share_met_plan": float(g["met"].mean()),
            }
        )
    return pd.DataFrame(rows)


def met_rate_by_severity(plans: pd.DataFrame) -> pd.DataFrame:
    df = reported(plans).dropna(subset=["met"])
    return (
        df.groupby("severity")
        .agg(met_rate=("met", "mean"), n=("met", "size"), median_plan_min=("plan_min", "median"))
        .reset_index()
    )


def plan_looseness(plans: pd.DataFrame) -> pd.DataFrame:
    """Per area: how loose its CTAS 2–5 plans are, and how often it meets them.

    Looseness is the area's plan minutes divided by the provincial median for the same
    severity and year, averaged over CTAS 2–5 (1.0 = typical, 1.5 = 50% more time).
    """
    df = reported(plans)
    df = df[df["severity"].isin(LOW_ACUITY)].dropna(subset=["plan_min", "met"]).copy()
    med = df.groupby(["severity", "year"])["plan_min"].transform("median")
    df["looseness"] = df["plan_min"] / med
    out = (
        df.groupby(["area", "slug"])
        .agg(looseness=("looseness", "mean"), met_rate=("met", "mean"), n=("met", "size"))
        .reset_index()
    )
    return out[out["n"] >= 8].reset_index(drop=True)


def summary(plans: pd.DataFrame, panel: pd.DataFrame) -> Dict[str, object]:
    leg = legislated_by_year(plans, panel)
    last_year = int(leg["year"].max())
    first_year = int(leg["year"].min())
    loose = plan_looseness(plans)
    rho = stats.spearmanr(loose["looseness"], loose["met_rate"])
    met = met_rate_by_severity(plans).set_index("severity")

    def leg_val(sev: str, year: int, col: str) -> float:
        row = leg[(leg["severity"] == sev) & (leg["year"] == year)]
        return float(row[col].iloc[0])

    low = reported(plans)
    low = low[low["severity"].isin(LOW_ACUITY)].dropna(subset=["met"])
    return {
        "first_year": first_year,
        "last_year": last_year,
        "ctas1_median_first": leg_val("CTAS 1", first_year, "median"),
        "ctas1_median_last": leg_val("CTAS 1", last_year, "median"),
        "sca_median_first": leg_val("SCA", first_year, "median"),
        "sca_median_last": leg_val("SCA", last_year, "median"),
        "ctas1_weighted_last": leg_val("CTAS 1", last_year, "weighted"),
        "sca_weighted_last": leg_val("SCA", last_year, "weighted"),
        "met_rate_ctas1": float(met.loc["CTAS 1", "met_rate"]),
        "met_rate_sca": float(met.loc["SCA", "met_rate"]),
        "met_rate_low_acuity": float(low["met"].mean()),
        "looseness_spearman_rho": float(rho.correlation),
        "looseness_spearman_p": float(rho.pvalue),
        "looseness_n_areas": int(len(loose)),
        "looseness_max": float(loose["looseness"].max()),
        "looseness_min": float(loose["looseness"].min()),
    }
