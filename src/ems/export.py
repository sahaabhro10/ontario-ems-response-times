"""Export every number the website and README show, from one pipeline run.

The site never computes statistics itself: it reads the JSON written here. The
README quotes values from ``reports/metrics.json`` between ``<!--m:key-->`` markers,
and ``scripts/check_numbers.py`` fails CI if any of them drift.
"""
from __future__ import annotations

import json
import math
from datetime import date
from pathlib import Path
from typing import Any, Dict

import numpy as np
import pandas as pd

from . import clean
from .analysis import classify, compliance, models, shift, trends
from .config import (
    DATASET_URL,
    METRICS_PATH,
    PROCESSED_DIR,
    RAW_DIR,
    SITE_DATA_DIR,
    URBAN_DENSITY,
)
from .parse import format_duration


def _clean(obj: Any) -> Any:
    """Make numpy/pandas values JSON-safe and round floats for small files."""
    if isinstance(obj, dict):
        return {str(k): _clean(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [_clean(v) for v in obj]
    if isinstance(obj, (np.integer,)):
        return int(obj)
    if isinstance(obj, (np.bool_,)):
        return bool(obj)
    if isinstance(obj, (float, np.floating)):
        f = float(obj)
        if math.isnan(f) or math.isinf(f):
            return None
        return float(f"{f:.6g}")
    return obj


def _records(df: pd.DataFrame):
    return _clean(df.to_dict(orient="records"))


def _write(path: Path, payload: Any, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if compact:
        text = json.dumps(_clean(payload), separators=(",", ":"), ensure_ascii=False)
    else:
        text = json.dumps(_clean(payload), indent=1, ensure_ascii=False)
    path.write_text(text + "\n")


def _pct(x: float, digits: int = 0) -> str:
    return f"{x * 100:.{digits}f}%"


def _p(p: float) -> str:
    """Format a p-value; very small values in scientific notation so they stay comparable."""
    if p < 1e-15:
        return "< 1e-15"
    if p < 0.001:
        mantissa, exp = f"{p:.1e}".split("e")
        return f"{mantissa}e{int(exp)}"
    return f"{p:.3f}"


def _signed_duration(sec: float) -> str:
    sign = "+" if sec >= 0 else "−"
    return sign + format_duration(abs(sec))


def peers(panel: pd.DataFrame, k: int = 5) -> Dict[str, list]:
    """The k areas with the closest median population density (excluding First Nations)."""
    dens = (
        panel[~panel["first_nations"] & panel["log_density"].notna()]
        .groupby("area")["log_density"]
        .median()
    )
    out = {}
    all_dens = panel.groupby("area")["log_density"].median()
    for area, x in all_dens.items():
        if not np.isfinite(x):
            out[area] = []
            continue
        dist = (dens.drop(area, errors="ignore") - x).abs().sort_values()
        out[area] = list(dist.index[:k])
    return out


def area_profiles(panel: pd.DataFrame, plans: pd.DataFrame, deltas: pd.DataFrame) -> list:
    peer_map = peers(panel)
    obs = trends.observed(panel)
    delta_by_area = deltas.set_index("area")
    profiles = []
    for area, g in panel.groupby("area"):
        g = g.sort_values("year")
        o = g[g["rt_sec"].notna()]
        latest = g.dropna(subset=["population"]).iloc[-1] if g["population"].notna().any() else g.iloc[-1]
        p = plans[plans["area"] == area]
        legislated = p[p["severity"].isin(["SCA", "CTAS 1"])]
        last_plan_year = int(p["year"].max()) if len(p) else None
        latest_plans = p[p["year"] == last_plan_year] if last_plan_year else p.iloc[0:0]
        d = delta_by_area.loc[area] if area in delta_by_area.index else None
        profiles.append(
            {
                "area": area,
                "slug": g["slug"].iloc[0],
                "urban": bool(latest["urban"]),
                "first_nations": bool(g["first_nations"].iloc[0]),
                "population": latest["population"],
                "land_km2": latest["land_km2"],
                "density": latest["density"],
                "peers": peer_map.get(area, []),
                "series": [
                    {"year": int(r.year), "rt_sec": r.rt_sec} for r in o.itertuples()
                ],
                "min_sec": o["rt_sec"].min() if len(o) else None,
                "max_sec": o["rt_sec"].max() if len(o) else None,
                "mean_sec": o["rt_sec"].mean() if len(o) else None,
                "latest_year": int(o["year"].max()) if len(o) else None,
                "latest_sec": o["rt_sec"].iloc[-1] if len(o) else None,
                "shift": None
                if d is None
                else {"pre_sec": d["pre_sec"], "post_sec": d["post_sec"], "delta_sec": d["delta_sec"]},
                "legislated": [
                    {
                        "severity": r.severity,
                        "year": int(r.year),
                        "plan_pct": r.plan_pct,
                        "perf_pct": r.perf_pct,
                        "met": None if pd.isna(r.met) else bool(r.met),
                    }
                    for r in legislated.itertuples()
                    if pd.notna(r.perf_pct)
                ],
                "plans_year": last_plan_year,
                "plans": [
                    {
                        "severity": r.severity,
                        "plan_min": r.plan_min,
                        "plan_pct": r.plan_pct,
                    }
                    for r in latest_plans.itertuples()
                ],
            }
        )
    assert len(obs) > 0
    return profiles


def build_metrics(s: Dict[str, Any]) -> Dict[str, str]:
    """Human-readable headline numbers, keyed for README markers and the site."""
    t, sh, m, c, ml = s["trend"], s["shift"], s["models"], s["compliance"], s["ml"]
    mixed = m["mixed"]
    cv = ml["cv"]
    best = ml["best_model"]
    nice = {"logistic": "logistic regression", "random_forest": "random forest"}
    return {
        "first_year": str(t["first_year"]),
        "last_year": str(t["last_year"]),
        "n_areas": str(s["meta"]["n_areas"]),
        "n_area_years": str(s["meta"]["n_area_years"]),
        "typical_first": format_duration(t["typical_first_sec"]),
        "typical_last": format_duration(t["typical_last_sec"]),
        "weighted_first": format_duration(t["weighted_first_sec"]),
        "weighted_last": format_duration(t["weighted_last_sec"]),
        "weighted_gap_last": format_duration(t["weighted_gap_last_sec"]),
        "n_balanced": str(sh["n_balanced"]),
        "biggest_jump_year": str(sh["biggest_jump_year"]),
        "biggest_jump": _signed_duration(sh["biggest_jump_sec"]),
        "second_biggest_jump": _signed_duration(sh["second_biggest_jump_sec"]),
        "n_areas_compared": str(sh["n_areas_compared"]),
        "n_slower": str(sh["n_slower"]),
        "share_slower": _pct(sh["share_slower"]),
        "median_shift": _signed_duration(sh["median_delta_sec"]),
        "median_shift_pct": _pct(sh["median_delta_pct"], 1),
        "urban_median_shift": _signed_duration(sh["urban_median_delta_sec"]),
        "rural_median_shift": _signed_duration(sh["rural_median_delta_sec"]),
        "shift_urban_rural_p": _p(sh["urban_vs_rural_mw_p"]),
        "largest_increase_area": sh["largest_increase_area"],
        "largest_increase": _signed_duration(sh["largest_increase_sec"]),
        "naive_p": _p(m["tests"]["naive_p"]),
        "area_level_p": _p(m["tests"]["area_level_p"]),
        "n_urban_rows": str(m["tests"]["n_urban_rows"]),
        "n_urban_areas": str(m["tests"]["n_urban_areas"]),
        "n_rural_areas": str(m["tests"]["n_rural_areas"]),
        "mixed_density_coef": f"{mixed['log_density']['coef']:+.2f} min",
        "mixed_density_ci": f"{mixed['log_density']['ci_low']:+.2f} to {mixed['log_density']['ci_high']:+.2f}",
        "mixed_post_coef": f"{mixed['post']['coef']:+.2f} min",
        "mixed_post_ci": f"{mixed['post']['ci_low']:+.2f} to {mixed['post']['ci_high']:+.2f}",
        "mixed_year_coef": f"{mixed['year_c']['coef']:+.2f} min",
        "mixed_icc": _pct(m["mixed_icc"]),
        "mixed_interaction_coef": f"{m['mixed_interaction']['coef']:+.2f} min",
        "mixed_interaction_ci": f"{m['mixed_interaction']['ci_low']:+.2f} to {m['mixed_interaction']['ci_high']:+.2f}",
        "mixed_fn_density_coef": f"{m['mixed_with_first_nations']['log_density']['coef']:+.2f} min",
        "urban_area_median": format_duration(m["tests"]["urban_area_median_min"] * 60),
        "rural_area_median": format_duration(m["tests"]["rural_area_median_min"] * 60),
        "n_rural_rows": str(m["tests"]["n_rural_rows"]),
        "mixed_n_rows": str(m["n_rows"]),
        "mixed_n_areas": str(m["n_areas"]),
        "se_inflation": f"{m['se_inflation_log_density']:.1f}×",
        "ctas1_median_first": _pct(c["ctas1_median_first"]),
        "ctas1_median_last": _pct(c["ctas1_median_last"]),
        "sca_median_first": _pct(c["sca_median_first"]),
        "sca_median_last": _pct(c["sca_median_last"]),
        "compliance_first_year": str(c["first_year"]),
        "compliance_last_year": str(c["last_year"]),
        "met_rate_ctas1": _pct(c["met_rate_ctas1"]),
        "met_rate_sca": _pct(c["met_rate_sca"]),
        "met_rate_low_acuity": _pct(c["met_rate_low_acuity"]),
        "looseness_rho": f"{c['looseness_spearman_rho']:+.2f}",
        "looseness_p": _p(c["looseness_spearman_p"]),
        "slow_threshold": format_duration(ml["holdout"]["threshold_sec"]),
        "baseline_f1": f"{cv['baseline_rule']['f1_mean']:.2f}",
        "logistic_f1": f"{cv['logistic']['f1_mean']:.2f}",
        "rf_f1": f"{cv['random_forest']['f1_mean']:.2f}",
        "best_model": nice[best],
        "best_f1": f"{cv[best]['f1_mean']:.2f}",
        "lift_over_baseline": f"{ml['cv_lift_over_baseline']:+.2f}",
        "holdout_baseline_f1": f"{ml['holdout']['scores']['baseline_rule']['f1']:.2f}",
        "holdout_rf_f1": f"{ml['holdout']['scores']['random_forest']['f1']:.2f}",
        "holdout_logistic_f1": f"{ml['holdout']['scores']['logistic']['f1']:.2f}",
        "n_test_areas": str(ml["holdout"]["n_test_areas"]),
        "urban_density": f"{URBAN_DENSITY:.0f}",
    }


def run(raw_dir: Path = RAW_DIR, site_dir: Path = SITE_DATA_DIR, verbose: bool = True) -> Dict[str, Any]:
    tables = clean.build(raw_dir, PROCESSED_DIR)
    panel, plans, cacc = tables["panel"], tables["plans"], tables["cacc"]
    obs = trends.observed(panel)
    deltas = shift.within_area(panel)

    summary = {
        "meta": {
            "generated": date.today().isoformat(),
            "source": DATASET_URL,
            "n_areas": int(obs["area"].nunique()),
            "n_area_years": int(len(obs)),
            "urban_density": URBAN_DENSITY,
        },
        "trend": trends.summary(panel),
        "shift": shift.summary(panel),
        "models": models.summary(panel),
        "compliance": compliance.summary(plans, panel),
        "ml": classify.summary(panel),
    }
    cacc_obs = cacc.dropna(subset=["processing_sec"])
    summary["cacc"] = {
        "n_centres": int(cacc_obs["cacc"].nunique()),
        "median_processing_sec": float(cacc_obs["processing_sec"].median()),
    }
    metrics = build_metrics(summary)
    metrics["cacc_median"] = format_duration(summary["cacc"]["median_processing_sec"])
    metrics["n_cacc"] = str(summary["cacc"]["n_centres"])

    by_year = trends.by_year(panel).merge(shift.balanced_trend(panel), on="year", how="left")
    density_points = (
        obs[~obs["first_nations"]]
        .groupby(["area", "slug"])
        .agg(log_density=("log_density", "median"), rt_min=("rt_min", "mean"), urban=("urban", "last"))
        .reset_index()
    )

    _write(METRICS_PATH, metrics)
    _write(METRICS_PATH.with_name("summary.json"), summary)
    _write(site_dir / "metrics.json", metrics)
    _write(site_dir / "summary.json", summary, compact=True)
    _write(site_dir / "trend.json", _records(by_year), compact=True)
    _write(site_dir / "shift.json", _records(deltas), compact=True)
    _write(
        site_dir / "density.json",
        {"points": _records(density_points), "fit": _records(models.fitted_line(panel))},
        compact=True,
    )
    _write(
        site_dir / "compliance.json",
        {
            "legislated": _records(compliance.legislated_by_year(plans, panel)),
            "looseness": _records(compliance.plan_looseness(plans)),
            "met_by_severity": _records(compliance.met_rate_by_severity(plans)),
        },
        compact=True,
    )
    _write(site_dir / "areas.json", area_profiles(panel, plans, deltas), compact=True)

    if verbose:
        width = max(len(k) for k in metrics)
        for k, v in metrics.items():
            print(f"{k:<{width}}  {v}")
    return summary
