"""How well an open site fits a scan's site preferences.

Reads the Recreation.gov campsite attributes camply returns
(``AvailableCampsite.campsite_attributes``). Many sites leave attributes blank,
so a blank or unrecognised value is unknown: it is left out of the alert and
neither helps nor hurts the site's rank. Other providers return no attributes,
so for them every preference is unknown.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Iterable, Literal, Mapping, Optional

Strength = Literal["must", "nice"]

PREFERENCE_KEYS = ("shade", "water", "level", "drive_in", "pets", "electric")
_WEIGHT = {"nice": 1, "must": 2}

_YES = {"y", "yes", "true", "1"}
_NO = {"n", "no", "false", "0", "none"}
_NA = {"n a", "na"}
_WATER_FLAGS = {
    "waterfront": "waterfront", "waterfront sites": "waterfront",
    "lake access": "lake access", "beach access": "beach access", "river access": "river access",
}
_WATER_WORDS = re.compile(r"lake|river|creek|stream|ocean|beach|bay|pond|water")
_ELECTRIC_NAMES = {"electric hookup", "electric hookups", "electricity hookup", "electrical hookup", "electricity"}


@dataclass(frozen=True)
class SiteFacts:
    shade: Optional[str] = None     # "full" | "partial" | "some" | "none"
    water: Optional[str] = None     # e.g. "riverfront", "lake access"; "" when stated as none
    grade: Optional[str] = None     # driveway grade: "flat" | "slight" | "moderate" | "severe"
    access: Optional[str] = None    # "drive-in" | "walk-in" | "hike-in" | "boat-in"
    pets: Optional[bool] = None
    electric: Optional[bool] = None


@dataclass
class SiteFit:
    fits: list[str] = field(default_factory=list)
    misses: list[str] = field(default_factory=list)
    earned: int = 0
    lost: int = 0
    missed_must: bool = False


def _norm(text: Any) -> str:
    return re.sub(r"[^a-z0-9]+", " ", str(text).lower()).strip()


def _pairs(raw: Optional[Iterable[Any]]) -> list[tuple[str, str]]:
    """(name, value), normalised, from camply attributes, dicts or tuples. Blank values are dropped."""
    out = []
    for item in raw or []:
        if isinstance(item, Mapping):
            name = item.get("attribute_name") or item.get("AttributeName")
            value = item.get("attribute_value", item.get("AttributeValue"))
        elif isinstance(item, tuple) and len(item) == 2:
            name, value = item
        else:
            name, value = getattr(item, "attribute_name", None), getattr(item, "attribute_value", None)
        if name and value is not None and _norm(value):
            out.append((_norm(name), _norm(value)))
    return out


def _yes_no(v: str, flag: bool) -> Optional[bool]:
    if flag or v in _YES or v.startswith("yes "):
        return True
    if v in _NO:
        return False
    return None


def _read(name: str, v: str) -> tuple[Optional[str], Any]:
    # Some attributes are flags: the value just repeats the name ("Pets Allowed": "Pets Allowed").
    flag = v == name
    if name == "shade":
        if flag or v in _YES:
            return "shade", "some"
        if v in ("full", "full shade"):
            return "shade", "full"
        if v in ("partial", "partial shade", "partly"):
            return "shade", "partial"
        return "shade", "none" if v in _NO or v in ("no shade", "full sun") else None
    if name == "proximity to water":
        if v in _NO or v in _NA:
            return "water", ""
        return "water", v if _WATER_WORDS.search(v) else None
    if name in _WATER_FLAGS:
        has = _yes_no(v, flag)
        return "water", None if has is None else (_WATER_FLAGS[name] if has else "")
    if name == "driveway grade":
        for word, grade in (("flat", "flat"), ("level", "flat"), ("slight", "slight"),
                            ("moderate", "moderate"), ("severe", "severe"), ("steep", "severe")):
            if word in v:
                return "grade", grade
        return "grade", None
    if name == "site access":
        for word, access in (("drive", "drive-in"), ("walk", "walk-in"), ("hike", "hike-in"),
                             ("boat", "boat-in"), ("paddle", "boat-in")):
            if word in v:
                return "access", access
        return "access", None
    if name in ("pets allowed", "pets"):
        return "pets", _yes_no(v, flag)
    if name in _ELECTRIC_NAMES:
        if re.search(r"[1-9]", v):  # amps, e.g. "50" or "20/30/50"
            return "electric", True
        return "electric", False if v in _NA else _yes_no(v, flag)
    return None, None


def facts_from_attributes(raw: Optional[Iterable[Any]]) -> SiteFacts:
    found: dict[str, Any] = {}
    for name, value in _pairs(raw):
        key, fact = _read(name, value)
        if key is None or fact is None:
            continue
        # The same fact can come from two attributes ("Electric Hookup": "N/A" and
        # "Electricity Hookup": "50"); a positive statement wins.
        old = found.get(key)
        if old is None or (old in (False, "", "none") and fact not in (False, "", "none")):
            found[key] = fact
    return SiteFacts(**found)


def _check(pref: str, f: SiteFacts) -> Optional[tuple[bool, str]]:
    """(has it, phrase for the "Has:" or "No:" line), or None when Recreation.gov doesn't say."""
    if pref == "shade" and f.shade is not None:
        if f.shade == "none":
            return False, "shade"
        return True, {"full": "full shade", "partial": "partial shade"}.get(f.shade, "shade")
    if pref == "water" and f.water is not None:
        return (True, f.water) if f.water else (False, "water nearby")
    if pref == "level" and f.grade is not None:
        if f.grade in ("flat", "slight"):
            return True, "level driveway" if f.grade == "flat" else "nearly level driveway"
        return False, f"level driveway ({f.grade} grade)"
    if pref == "drive_in" and f.access is not None:
        return (True, "drive-in parking") if f.access == "drive-in" else (False, f"drive-in parking ({f.access} site)")
    if pref == "pets" and f.pets is not None:
        return (True, "pets allowed") if f.pets else (False, "pets")
    if pref == "electric" and f.electric is not None:
        return f.electric, "electric hookup"
    return None


def clean_preferences(prefs: Optional[Mapping[str, Any]]) -> dict[str, Strength]:
    """Known keys with a "must"/"nice" strength; True means "nice". Anything else is dropped."""
    out: dict[str, Strength] = {}
    for key, strength in (prefs or {}).items():
        strength = "nice" if strength is True else strength
        if key in PREFERENCE_KEYS and strength in ("must", "nice"):
            out[key] = strength
    return out


def judge(facts: SiteFacts, prefs: Optional[Mapping[str, Any]]) -> SiteFit:
    wanted = clean_preferences(prefs)
    fit = SiteFit()
    for pref in PREFERENCE_KEYS:
        strength = wanted.get(pref)
        verdict = _check(pref, facts) if strength else None
        if verdict is None:
            continue
        has, phrase = verdict
        if has:
            fit.fits.append(phrase)
            fit.earned += _WEIGHT[strength]
        else:
            fit.misses.append(phrase)
            fit.lost += _WEIGHT[strength]
            fit.missed_must = fit.missed_must or strength == "must"
    return fit


def judge_site(site: Any, prefs: Optional[Mapping[str, Any]]) -> SiteFit:
    return judge(facts_from_attributes(getattr(site, "campsite_attributes", None)), prefs)


def fit_reasons(fit: SiteFit) -> list[str]:
    lines = []
    if fit.fits:
        lines.append("Has: " + ", ".join(fit.fits))
    if fit.misses:
        lines.append("No: " + ", ".join(fit.misses))
    return lines


def sort_key(fit: SiteFit) -> tuple[int, int, int]:
    """Best fit first: a missed "must" goes last, then most matched, then least missed.

    Ranking on what matched (not a share of what's known) keeps a site with one
    known match from outranking a well-documented site that matches more.
    """
    return (1 if fit.missed_must else 0, -fit.earned, fit.lost)
