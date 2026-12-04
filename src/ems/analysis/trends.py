"""Provincial trend: the typical service vs the typical Ontarian.

An unweighted mean counts a service covering 600 people the same as Toronto. We
report both the typical *service* (unweighted median and mean) and a
population-weighted mean, which is closer to what a typical resident experiences.
"""
from __future__ import annotations

from typing import Dict

import numpy as np
import pandas as pd


def observed(panel: pd.DataFrame) -> pd.DataFrame:
    """Area-years that have a reported response time."""
    return panel[panel["rt_sec"].notna()].copy()


def by_year(panel: pd.DataFrame) -> pd.DataFrame:
    obs = observed(panel)
    rows = []
    for year, g in obs.groupby("year"):
        w = g["population"].fillna(0)
        rows.append(
            {
                "year": int(year),
                "n_areas": int(len(g)),
                "mean_sec": float(g["rt_sec"].mean()),
                "median_sec": float(g["rt_sec"].median()),
                "p25_sec": float(g["rt_sec"].quantile(0.25)),
                "p75_sec": float(g["rt_sec"].quantile(0.75)),
                "weighted_sec": float(np.average(g["rt_sec"], weights=w)) if w.sum() else np.nan,
                "urban_median_sec": float(g.loc[g["urban"], "rt_sec"].median()),
                "rural_median_sec": float(g.loc[~g["urban"], "rt_sec"].median()),
                "population_covered": float(w.sum()),
            }
        )
    return pd.DataFrame(rows)


def summary(panel: pd.DataFrame) -> Dict[str, float]:
    t = by_year(panel).set_index("year")
    first, last = int(t.index.min()), int(t.index.max())
    return {
        "first_year": first,
        "last_year": last,
        "typical_first_sec": float(t.loc[first, "median_sec"]),
        "typical_last_sec": float(t.loc[last, "median_sec"]),
        "weighted_first_sec": float(t.loc[first, "weighted_sec"]),
        "weighted_last_sec": float(t.loc[last, "weighted_sec"]),
        "mean_last_sec": float(t.loc[last, "mean_sec"]),
        "weighted_gap_last_sec": float(t.loc[last, "mean_sec"] - t.loc[last, "weighted_sec"]),
        "n_areas_last": int(t.loc[last, "n_areas"]),
    }
