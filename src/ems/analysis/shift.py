"""The 2021 jump in response times, investigated rather than just reported.

1. Composition check: is the same set of areas reporting every year? If not, a
   change in the mix of areas could manufacture a jump on its own.
2. Within-area change: compare every area with itself, before and after.
3. Who shifted more: urban vs rural, tested on one number per area.
"""
from __future__ import annotations

from typing import Dict, List

import numpy as np
import pandas as pd
from scipy import stats

from ..config import POST_YEARS, PRE_YEARS, SHIFT_YEAR
from .trends import observed


def balanced_areas(panel: pd.DataFrame, years: List[int]) -> List[str]:
    obs = observed(panel)
    counts = obs[obs["year"].isin(years)].groupby("area")["year"].nunique()
    return sorted(counts[counts == len(years)].index)


def composition(panel: pd.DataFrame) -> Dict[str, object]:
    obs = observed(panel)
    years = sorted(obs["year"].unique())
    sets = {y: set(obs.loc[obs["year"] == y, "area"]) for y in years}
    pre = sets.get(SHIFT_YEAR - 1, set())
    post = sets.get(SHIFT_YEAR, set())
    balanced = balanced_areas(panel, years)
    return {
        "years": [int(y) for y in years],
        "n_by_year": {int(y): len(s) for y, s in sets.items()},
        "entered_in_shift_year": sorted(post - pre),
        "left_in_shift_year": sorted(pre - post),
        "balanced_areas": balanced,
        "n_balanced": len(balanced),
    }


def balanced_trend(panel: pd.DataFrame) -> pd.DataFrame:
    """Mean response time per year over a fixed set of areas."""
    obs = observed(panel)
    years = sorted(obs["year"].unique())
    keep = balanced_areas(panel, years)
    g = obs[obs["area"].isin(keep)].groupby("year")["rt_sec"]
    out = pd.DataFrame({"balanced_mean_sec": g.mean(), "balanced_median_sec": g.median()})
    out["yoy_change_sec"] = out["balanced_mean_sec"].diff()
    return out.reset_index()


def within_area(panel: pd.DataFrame) -> pd.DataFrame:
    """One row per area: pre-period mean, post-period mean and the change."""
    obs = observed(panel)
    rows = []
    for area, g in obs.groupby("area"):
        s = g.set_index("year")["rt_sec"]
        pre = s.reindex(list(PRE_YEARS)).dropna()
        post = s.reindex(list(POST_YEARS)).dropna()
        if len(pre) < 2 or len(post) < 1:
            continue
        y0 = s.get(SHIFT_YEAR - 1, np.nan)
        y1 = s.get(SHIFT_YEAR, np.nan)
        rows.append(
            {
                "area": area,
                "slug": g["slug"].iloc[0],
                "urban": bool(g["urban"].iloc[-1]),
                "first_nations": bool(g["first_nations"].iloc[0]),
                "log_density": float(g["log_density"].median()),
                "pre_sec": float(pre.mean()),
                "post_sec": float(post.mean()),
                "delta_sec": float(post.mean() - pre.mean()),
                "delta_pct": float((post.mean() - pre.mean()) / pre.mean()),
                "yoy_shift_sec": float(y1 - y0) if np.isfinite(y0) and np.isfinite(y1) else np.nan,
            }
        )
    return pd.DataFrame(rows).sort_values("delta_sec", ascending=False).reset_index(drop=True)


def summary(panel: pd.DataFrame) -> Dict[str, object]:
    comp = composition(panel)
    trend = balanced_trend(panel).set_index("year")
    deltas = within_area(panel)
    yoy = trend["yoy_change_sec"].dropna()
    biggest_year = int(yoy.idxmax())
    urban = deltas.loc[deltas["urban"], "delta_sec"]
    rural = deltas.loc[~deltas["urban"], "delta_sec"]
    mw = stats.mannwhitneyu(urban, rural, alternative="two-sided")
    # Sign test: did more areas get slower than would happen by chance?
    n_slower = int((deltas["delta_sec"] > 0).sum())
    sign_p = stats.binomtest(n_slower, len(deltas), 0.5, alternative="greater").pvalue
    return {
        "n_balanced": comp["n_balanced"],
        "n_years": len(comp["years"]),
        "entered_in_shift_year": comp["entered_in_shift_year"],
        "left_in_shift_year": comp["left_in_shift_year"],
        "biggest_jump_year": biggest_year,
        "biggest_jump_sec": float(yoy.max()),
        "second_biggest_jump_sec": float(yoy.drop(biggest_year).max()),
        "shift_year_jump_sec": float(trend.loc[SHIFT_YEAR, "yoy_change_sec"]),
        "n_areas_compared": int(len(deltas)),
        "n_slower": n_slower,
        "share_slower": float(n_slower / len(deltas)),
        "sign_test_p": float(sign_p),
        "median_delta_sec": float(deltas["delta_sec"].median()),
        "median_delta_pct": float(deltas["delta_pct"].median()),
        "urban_median_delta_sec": float(urban.median()),
        "rural_median_delta_sec": float(rural.median()),
        "n_urban": int(len(urban)),
        "n_rural": int(len(rural)),
        "urban_vs_rural_mw_p": float(mw.pvalue),
        "largest_increase_area": deltas.iloc[0]["area"],
        "largest_increase_sec": float(deltas.iloc[0]["delta_sec"]),
    }
