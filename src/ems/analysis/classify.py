"""Can we flag slow area-years? A classifier, held to an honest baseline.

The mixed-effects regression in :mod:`ems.analysis.models` is the main model. This
module is a secondary check that answers a narrower question: given an area's
density, size and the year, can we tell whether it will be in the slowest quarter?

Guards against leakage:

* areas, not rows, are split into train and test, so no area is seen in both;
* the "slow" threshold (75th percentile) is computed on training areas only;
* cross-validation uses GroupKFold with the threshold recomputed inside each fold.

Every model is compared with a one-line rule: *slow if rural or year ≥ 2021*.
"""
from __future__ import annotations

import warnings
from typing import Dict, Tuple

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, precision_score, recall_score
from sklearn.model_selection import GroupKFold, GroupShuffleSplit
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from ..config import RANDOM_SEED, SHIFT_YEAR, SLOW_PERCENTILE, TEST_SIZE
from .models import model_frame

FEATURES = ["log_density", "log_population", "log_land", "year", "post"]

# NumPy 2.0 on macOS Accelerate emits spurious matmul overflow warnings inside
# scikit-learn's logistic loss; results are unaffected (numpy/numpy#26669).
warnings.filterwarnings("ignore", message=".*encountered in matmul", category=RuntimeWarning)


def features(panel: pd.DataFrame) -> pd.DataFrame:
    df = model_frame(panel)
    df["log_population"] = np.log10(df["population"])
    df["log_land"] = np.log10(df["land_km2"])
    return df


def split_by_area(df: pd.DataFrame, seed: int = RANDOM_SEED) -> Tuple[np.ndarray, np.ndarray]:
    gss = GroupShuffleSplit(n_splits=1, test_size=TEST_SIZE, random_state=seed)
    train_idx, test_idx = next(gss.split(df, groups=df["area"]))
    return train_idx, test_idx


def threshold(train: pd.DataFrame) -> float:
    return float(np.percentile(train["rt_sec"], SLOW_PERCENTILE))


def baseline_rule(df: pd.DataFrame) -> np.ndarray:
    return ((~df["urban"]) | (df["year"] >= SHIFT_YEAR)).astype(int).to_numpy()


def _models():
    return {
        "logistic": make_pipeline(
            StandardScaler(), LogisticRegression(max_iter=1000, class_weight="balanced")
        ),
        "random_forest": RandomForestClassifier(
            n_estimators=300,
            max_depth=4,
            min_samples_leaf=5,
            class_weight="balanced",
            random_state=RANDOM_SEED,
        ),
    }


def _scores(y_true, y_pred) -> Dict[str, float]:
    return {
        "f1": float(f1_score(y_true, y_pred, zero_division=0)),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
    }


def holdout(panel: pd.DataFrame) -> Dict[str, object]:
    df = features(panel)
    tr, te = split_by_area(df)
    train, test = df.iloc[tr], df.iloc[te]
    overlap = set(train["area"]) & set(test["area"])
    if overlap:
        raise AssertionError(f"areas in both train and test: {sorted(overlap)}")
    cut = threshold(train)
    y_tr = (train["rt_sec"] > cut).astype(int)
    y_te = (test["rt_sec"] > cut).astype(int)
    results = {"baseline_rule": _scores(y_te, baseline_rule(test))}
    for name, model in _models().items():
        model.fit(train[FEATURES], y_tr)
        results[name] = _scores(y_te, model.predict(test[FEATURES]))
    return {
        "threshold_sec": cut,
        "n_train_rows": int(len(train)),
        "n_test_rows": int(len(test)),
        "n_train_areas": int(train["area"].nunique()),
        "n_test_areas": int(test["area"].nunique()),
        "test_positive_rate": float(y_te.mean()),
        "test_areas": sorted(test["area"].unique()),
        "scores": results,
    }


def cross_validated(panel: pd.DataFrame, n_splits: int = 5) -> Dict[str, Dict[str, float]]:
    df = features(panel)
    gkf = GroupKFold(n_splits=n_splits)
    per_model: Dict[str, list] = {"baseline_rule": [], "logistic": [], "random_forest": []}
    for tr, te in gkf.split(df, groups=df["area"]):
        train, test = df.iloc[tr], df.iloc[te]
        cut = threshold(train)
        y_tr = (train["rt_sec"] > cut).astype(int)
        y_te = (test["rt_sec"] > cut).astype(int)
        per_model["baseline_rule"].append(f1_score(y_te, baseline_rule(test), zero_division=0))
        for name, model in _models().items():
            model.fit(train[FEATURES], y_tr)
            per_model[name].append(f1_score(y_te, model.predict(test[FEATURES]), zero_division=0))
    return {
        name: {"f1_mean": float(np.mean(v)), "f1_sd": float(np.std(v, ddof=1)), "folds": len(v)}
        for name, v in per_model.items()
    }


def summary(panel: pd.DataFrame) -> Dict[str, object]:
    ho = holdout(panel)
    cv = cross_validated(panel)
    best_model = max(("logistic", "random_forest"), key=lambda m: cv[m]["f1_mean"])
    return {
        "holdout": ho,
        "cv": cv,
        "best_model": best_model,
        "cv_lift_over_baseline": float(cv[best_model]["f1_mean"] - cv["baseline_rule"]["f1_mean"]),
    }
