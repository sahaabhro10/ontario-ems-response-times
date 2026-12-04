"""Statistical tests that respect the panel structure.

Rows from the same coverage area are not independent: an area observed for eight
years is one area, not eight. A row-level Mann-Whitney test therefore overstates the
evidence. This module reports the naive test next to three corrected approaches:

* the same test on one mean per area;
* OLS with standard errors clustered by area;
* a linear mixed-effects model with a random intercept per area (the main model):

      response_min ~ log10(density) + year + post2021 + (1 | area)
"""
from __future__ import annotations

import warnings
from typing import Dict

import numpy as np
import pandas as pd
import statsmodels.formula.api as smf
from scipy import stats

from ..config import SHIFT_YEAR
from .trends import observed


def model_frame(panel: pd.DataFrame, include_first_nations: bool = False) -> pd.DataFrame:
    df = observed(panel)
    df = df[df["density"].notna() & (df["density"] > 0)]
    if not include_first_nations:
        df = df[~df["first_nations"]]
    df = df.copy()
    df["year_c"] = df["year"] - SHIFT_YEAR
    df["post"] = (df["year"] >= SHIFT_YEAR).astype(int)
    df["urban_i"] = df["urban"].astype(int)
    return df.reset_index(drop=True)


def naive_vs_area_level(df: pd.DataFrame) -> Dict[str, float]:
    urban_rows = df.loc[df["urban"], "rt_min"]
    rural_rows = df.loc[~df["urban"], "rt_min"]
    naive = stats.mannwhitneyu(urban_rows, rural_rows, alternative="two-sided")
    area_means = df.groupby("area").agg(rt_min=("rt_min", "mean"), urban=("urban", "last"))
    u_area = area_means.loc[area_means["urban"], "rt_min"]
    r_area = area_means.loc[~area_means["urban"], "rt_min"]
    area = stats.mannwhitneyu(u_area, r_area, alternative="two-sided")
    return {
        "n_urban_rows": int(len(urban_rows)),
        "n_rural_rows": int(len(rural_rows)),
        "n_urban_areas": int(len(u_area)),
        "n_rural_areas": int(len(r_area)),
        "naive_p": float(naive.pvalue),
        "area_level_p": float(area.pvalue),
        "urban_area_median_min": float(u_area.median()),
        "rural_area_median_min": float(r_area.median()),
    }


def cluster_ols(df: pd.DataFrame):
    return smf.ols("rt_min ~ log_density + year_c + post", data=df).fit(
        cov_type="cluster", cov_kwds={"groups": pd.factorize(df["area"])[0]}
    )


def naive_ols(df: pd.DataFrame):
    return smf.ols("rt_min ~ log_density + year_c + post", data=df).fit()


def mixed(df: pd.DataFrame, formula: str = "rt_min ~ log_density + year_c + post"):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        model = smf.mixedlm(formula, data=df, groups=df["area"])
        return model.fit(reml=True, method=["lbfgs", "powell"])


def _coef(res, name: str) -> Dict[str, float]:
    ci = res.conf_int().loc[name]
    return {
        "coef": float(res.params[name]),
        "se": float(res.bse[name]),
        "ci_low": float(ci[0]),
        "ci_high": float(ci[1]),
        "p": float(res.pvalues[name]),
    }


def summary(panel: pd.DataFrame) -> Dict[str, object]:
    df = model_frame(panel)
    tests = naive_vs_area_level(df)

    ols = naive_ols(df)
    cl = cluster_ols(df)
    mm = mixed(df)
    group_var = float(mm.cov_re.iloc[0, 0])
    resid_var = float(mm.scale)
    icc = group_var / (group_var + resid_var)

    # Did the 2021 shift scale with density? Interaction model.
    mm_int = mixed(df, "rt_min ~ log_density * post + year_c")

    # Sensitivity: keep First Nations services in the model.
    mm_fn = mixed(model_frame(panel, include_first_nations=True))

    terms = ["log_density", "year_c", "post"]
    return {
        "n_rows": int(len(df)),
        "n_areas": int(df["area"].nunique()),
        "tests": tests,
        "naive_ols": {t: _coef(ols, t) for t in terms},
        "cluster_ols": {t: _coef(cl, t) for t in terms},
        "mixed": {t: _coef(mm, t) for t in terms + ["Intercept"]},
        "mixed_icc": icc,
        "mixed_interaction": _coef(mm_int, "log_density:post"),
        "mixed_with_first_nations": {t: _coef(mm_fn, t) for t in terms},
        "se_inflation_log_density": float(cl.bse["log_density"] / ols.bse["log_density"]),
    }


def fitted_line(panel: pd.DataFrame, n: int = 40) -> pd.DataFrame:
    """Mixed-model prediction across the observed density range, at 2019 and 2022."""
    df = model_frame(panel)
    mm = mixed(df)
    grid = np.linspace(df["log_density"].min(), df["log_density"].max(), n)
    rows = []
    for year in (2019, 2022):
        for x in grid:
            post = int(year >= SHIFT_YEAR)
            pred = (
                mm.fe_params["Intercept"]
                + mm.fe_params["log_density"] * x
                + mm.fe_params["year_c"] * (year - SHIFT_YEAR)
                + mm.fe_params["post"] * post
            )
            rows.append({"year": year, "log_density": float(x), "rt_min": float(pred)})
    return pd.DataFrame(rows)
