import math

import pytest

from ems.parse import format_duration, parse_duration, parse_minutes, parse_number, parse_percent


@pytest.mark.parametrize(
    "text, expected",
    [
        ("11 min 46 sec", 706.0),
        ("6 min 43 sec ", 403.0),
        ("  7 min 0 sec", 420.0),
        ("7 min", 420.0),
        ("45 sec", 45.0),
        ("2 min 4 sec", 124.0),
        ("2:05", 125.0),
        ("10 minutes 3 seconds", 603.0),
        (612, 612.0),
    ],
)
def test_parse_duration_values(text, expected):
    assert parse_duration(text) == expected


@pytest.mark.parametrize(
    "text",
    ["TBD", "No data available", "See Thunder Bay (City)", "", "   ", None, float("nan")],
)
def test_parse_duration_sentinels_are_missing(text):
    assert parse_duration(text) is None


def test_parse_duration_rejects_impossible_seconds():
    with pytest.raises(ValueError):
        parse_duration("5 min 75 sec")


@pytest.mark.parametrize(
    "text, expected",
    [("80.00%", 0.8), ("0.75", 0.75), ("75", 0.75), ("100.00%", 1.0), ("51.7%", 0.517), (" 0.5 ", 0.5)],
)
def test_parse_percent(text, expected):
    assert math.isclose(parse_percent(text), expected)


@pytest.mark.parametrize("text", ["TBD", "No data available", "", "0", None])
def test_parse_percent_missing(text):
    assert parse_percent(text) is None


def test_parse_percent_rejects_over_100():
    with pytest.raises(ValueError):
        parse_percent("120%")


def test_parse_number_handles_thousands():
    assert parse_number("138,103") == 138103.0
    assert parse_number("") is None
    assert parse_number("n/a") is None


def test_parse_minutes_zero_is_blank_plan():
    assert parse_minutes("0") is None
    assert parse_minutes("8") == 8.0


def test_format_duration_round_trip():
    assert format_duration(706) == "11 min 46 s"
    assert format_duration(65.4) == "1 min 05 s"
    assert format_duration(None) == "n/a"
    assert format_duration(14) == "14 s"
    assert format_duration(-75) == "-1 min 15 s"
    assert parse_duration("11 min 46 sec") == 706
