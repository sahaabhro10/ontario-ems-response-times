import pandas as pd
import pytest

from ems import areas
from ems.config import RAW_DIR


def _raw_names(file, column):
    df = pd.read_csv(RAW_DIR / file, dtype=str, keep_default_na=False)
    df.columns = [" ".join(c.split()) for c in df.columns]
    return set(df[column].str.strip())


@pytest.mark.parametrize(
    "file, column",
    [
        ("population_density_avg_response.csv", "Ambulance Service Coverage Area"),
        ("service_plans_performance.csv", "Ambulance Service Coverage Area"),
    ],
)
def test_every_raw_area_has_a_canonical_name(file, column):
    names = _raw_names(file, column)
    assert areas.unmapped(names) == []


def test_both_files_cover_the_same_canonical_areas():
    a = {areas.canonical(n) for n in _raw_names("population_density_avg_response.csv", "Ambulance Service Coverage Area")}
    b = {areas.canonical(n) for n in _raw_names("service_plans_performance.csv", "Ambulance Service Coverage Area")}
    assert a == b == set(areas.CANONICAL_AREAS)


def test_aliases_point_at_canonical_names():
    for target in areas.ALIASES.values():
        assert target in areas.CANONICAL_AREAS


def test_unknown_area_raises():
    with pytest.raises(areas.UnknownAreaError):
        areas.canonical("Atlantis")


def test_whitespace_is_normalised():
    assert areas.canonical("Rainy River ") == "Rainy River"
    assert areas.canonical("York  Region") == "York"


def test_slugs_are_unique():
    slugs = [areas.slug(a) for a in areas.CANONICAL_AREAS]
    assert len(slugs) == len(set(slugs))
    assert areas.slug("Lambton (Rural)") == "lambton-rural"
