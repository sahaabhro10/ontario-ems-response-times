"""Parsers for the inconsistent value formats in the Ontario CSVs.

The raw files mix several spellings for the same thing:

* response times: ``"11 min 46 sec"``, ``"6 min 43 sec "``, ``"7 min"``, ``"TBD"``,
  ``"No data available"``, ``"See Thunder Bay (City)"``
* percentages: ``"80.00%"``, ``"0.75"``, ``"75"``, ``"TBD"``
* counts: ``"138,103"``

Every parser returns ``None`` for values that are missing or not yet reported, so
callers never have to guess what a sentinel string means.
"""
from __future__ import annotations

import math
import re
from typing import Optional, Union

Number = Union[int, float]

_TIME_RE = re.compile(
    r"^\s*(?:(?P<min>\d+(?:\.\d+)?)\s*min(?:ute)?s?)?\s*(?:(?P<sec>\d+(?:\.\d+)?)\s*sec(?:ond)?s?)?\s*$",
    re.IGNORECASE,
)
_MMSS_RE = re.compile(r"^\s*(?P<min>\d+):(?P<sec>[0-5]?\d)\s*$")


def _is_missing(value: object) -> bool:
    if value is None:
        return True
    if isinstance(value, float) and math.isnan(value):
        return True
    return False


def parse_duration(value: object) -> Optional[float]:
    """Convert a response-time string to seconds.

    >>> parse_duration("11 min 46 sec")
    706.0
    >>> parse_duration("2:05")
    125.0
    >>> parse_duration("TBD") is None
    True
    """
    if _is_missing(value):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip()
    if not text:
        return None
    match = _MMSS_RE.match(text)
    if match:
        return float(int(match["min"]) * 60 + int(match["sec"]))
    match = _TIME_RE.match(text)
    if match and (match["min"] or match["sec"]):
        minutes = float(match["min"] or 0)
        seconds = float(match["sec"] or 0)
        if seconds >= 60:
            raise ValueError(f"seconds out of range in {value!r}")
        return minutes * 60 + seconds
    # Sentinels such as "TBD", "No data available", "See Thunder Bay (City)".
    return None


def parse_percent(value: object) -> Optional[float]:
    """Convert a percentage to a fraction in [0, 1].

    Accepts ``"80.00%"``, ``"0.8"`` and ``"80"``. A bare number above 1 is read as a
    percentage. Zero is treated as missing because the source uses it for blank plans.

    >>> parse_percent("80.00%")
    0.8
    >>> parse_percent("0.75")
    0.75
    """
    if _is_missing(value):
        return None
    text = str(value).strip().replace(",", "")
    if not text:
        return None
    has_pct = text.endswith("%")
    text = text.rstrip("%").strip()
    try:
        number = float(text)
    except ValueError:
        return None
    if has_pct or number > 1:
        number /= 100.0
    if number <= 0:
        return None
    if number > 1.0 + 1e-9:
        raise ValueError(f"percentage above 100% in {value!r}")
    return round(number, 6)


def parse_number(value: object) -> Optional[float]:
    """Parse a count or measurement that may contain thousands separators."""
    if _is_missing(value):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "")
    if not text:
        return None
    try:
        return float(text)
    except ValueError:
        return None


def parse_minutes(value: object) -> Optional[float]:
    """Parse a plan target in minutes; zero means the plan was left blank."""
    number = parse_number(value)
    if number is None or number <= 0:
        return None
    return number


def format_duration(seconds: Optional[Number]) -> str:
    """Format seconds as ``"7 min 05 s"`` for reports."""
    if seconds is None or (isinstance(seconds, float) and math.isnan(seconds)):
        return "n/a"
    total = int(round(float(seconds)))
    sign = "-" if total < 0 else ""
    total = abs(total)
    if total < 60:
        return f"{sign}{total} s"
    return f"{sign}{total // 60} min {total % 60:02d} s"
