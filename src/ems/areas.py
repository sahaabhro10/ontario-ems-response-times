"""Canonical names for ambulance service coverage areas.

The province publishes the same services under slightly different names in each
file (``"York"`` vs ``"York Region"``, ``"Wellington"`` vs ``"Guelph"``), and Thunder
Bay was reported as a city and a district until 2015 before being reported as one
district-wide service. Every raw name must map to exactly one canonical area;
``tests/test_areas.py`` fails if a new name appears that is not listed here.
"""
from __future__ import annotations

from typing import Dict, Iterable, List

# raw name (stripped) -> canonical name
ALIASES: Dict[str, str] = {
    "York Region": "York",
    "Guelph": "Wellington",  # Guelph-Wellington Paramedic Service
    "City of Thunder Bay": "Thunder Bay",
    "District of Thunder Bay": "Thunder Bay",
    "Thunder Bay (City)": "Thunder Bay",
    "Thunder Bay (District)": "Thunder Bay",
}

# Services run by or for a First Nation. Their tiny populations and land areas make
# per-km² density misleading, so they are flagged and analysed separately.
FIRST_NATIONS = frozenset(
    {
        "Beausoleil First Nation",
        "Chippewas of Rama First Nation",
        "Naotkamegwanning First Nations (Whitefish Bay)",
        "Oneida Nation of the Thames",
        "Six Nations of the Grand River",
        "Weeneebayko Area Health Authority",
    }
)

# Every canonical area we expect to see. Used to catch silent mapping gaps.
CANONICAL_AREAS: List[str] = sorted(
    {
        "Algoma", "Beausoleil First Nation", "Brant", "Bruce", "Chatham-Kent",
        "Chippewas of Rama First Nation", "Cochrane", "Cornwall", "Dufferin", "Durham",
        "Elgin", "Essex", "Frontenac", "Grey", "Haldimand", "Haliburton", "Halton",
        "Hamilton", "Hastings", "Huron", "Kawartha Lakes", "Kenora", "Lambton (Rural)",
        "Lambton (Urban)", "Lanark", "Leeds and Grenville", "Lennox and Addington",
        "Manitoulin-Sudbury", "Middlesex", "Muskoka",
        "Naotkamegwanning First Nations (Whitefish Bay)", "Niagara", "Nipissing",
        "Norfolk", "Northumberland", "Oneida Nation of the Thames", "Ottawa", "Oxford",
        "Parry Sound", "Peel", "Perth", "Peterborough", "Prescott and Russell",
        "Prince Edward", "Rainy River", "Renfrew", "Sault Ste. Marie", "Simcoe",
        "Six Nations of the Grand River", "Sudbury", "Thunder Bay", "Timiskaming (Rural)",
        "Timiskaming (Urban)", "Toronto", "Waterloo", "Weeneebayko Area Health Authority",
        "Wellington", "York",
    }
)

_CANONICAL_SET = frozenset(CANONICAL_AREAS)


class UnknownAreaError(KeyError):
    """Raised when a raw name has no canonical mapping."""


def canonical(name: str) -> str:
    """Return the canonical coverage-area name for a raw name."""
    if name is None:
        raise UnknownAreaError("missing area name")
    cleaned = " ".join(str(name).split())
    mapped = ALIASES.get(cleaned, cleaned)
    if mapped not in _CANONICAL_SET:
        raise UnknownAreaError(f"no canonical mapping for area {name!r}")
    return mapped


def unmapped(names: Iterable[str]) -> List[str]:
    """Return the raw names that would fail :func:`canonical`."""
    bad = []
    for name in names:
        try:
            canonical(name)
        except UnknownAreaError:
            bad.append(name)
    return sorted(set(bad))


def slug(name: str) -> str:
    """URL-safe identifier used by the website."""
    out = []
    for ch in name.lower():
        if ch.isalnum():
            out.append(ch)
        elif out and out[-1] != "-":
            out.append("-")
    return "".join(out).strip("-")
