"""Integrity checks on the cleaned tables and the leakage guards."""
import numpy as np
import pytest

from ems import clean
from ems.analysis import classify, models, shift


@pytest.fixture(scope="module")
def tables():
    return clean.build(out_dir=None)


def test_panel_has_one_row_per_area_year(tables):
    panel = tables["panel"]
    assert not panel.duplicated(["area", "year"]).any()


def test_plans_have_one_row_per_area_year_severity(tables):
    plans = tables["plans"]
    assert not plans.duplicated(["area", "year", "severity"]).any()


def test_response_times_are_plausible(tables):
    rt = tables["panel"]["rt_sec"].dropna()
    assert len(rt) > 400
    assert rt.between(60, 40 * 60).all()


def test_percentages_are_fractions(tables):
    plans = tables["plans"]
    for col in ("plan_pct", "perf_pct"):
        values = plans[col].dropna()
        assert values.between(0, 1).all(), col


def test_density_recomputed_consistently(tables):
    p = tables["panel"].dropna(subset=["density"])
    assert np.allclose(p["density"], p["population"] / p["land_km2"])


def test_thunder_bay_is_merged(tables):
    panel = tables["panel"]
    assert "Thunder Bay" in set(panel["area"])
    assert not panel["area"].str.contains("City of Thunder Bay").any()


def test_no_area_in_both_train_and_test(tables):
    df = classify.features(tables["panel"])
    tr, te = classify.split_by_area(df)
    assert set(df.iloc[tr]["area"]).isdisjoint(set(df.iloc[te]["area"]))
    assert len(tr) + len(te) == len(df)


def test_threshold_uses_training_areas_only(tables):
    df = classify.features(tables["panel"])
    tr, te = classify.split_by_area(df)
    expected = np.percentile(df.iloc[tr]["rt_sec"], 75)
    assert classify.threshold(df.iloc[tr]) == pytest.approx(expected)


def test_within_area_shift_covers_most_areas(tables):
    deltas = shift.within_area(tables["panel"])
    assert len(deltas) >= 50
    assert deltas["area"].is_unique


def test_model_frame_excludes_first_nations_by_default(tables):
    df = models.model_frame(tables["panel"])
    assert not df["first_nations"].any()
    assert models.model_frame(tables["panel"], include_first_nations=True)["first_nations"].any()


def test_grouped_folds_cover_each_area_once(tables):
    df = classify.features(tables["panel"])
    seen = []
    for tr, te in classify.grouped_folds(df):
        assert set(df.iloc[tr]["area"]).isdisjoint(set(df.iloc[te]["area"]))
        seen.extend(df.iloc[te]["area"].unique())
    assert sorted(seen) == sorted(df["area"].unique())


def test_splits_are_deterministic(tables):
    df = classify.features(tables["panel"])
    a, b = classify.split_by_area(df), classify.split_by_area(df)
    assert (a[0] == b[0]).all() and (a[1] == b[1]).all()
