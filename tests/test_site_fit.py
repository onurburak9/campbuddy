from types import SimpleNamespace

import pytest
from camply.containers.base_container import RecDotGovAttribute

from core.site_fit import (
    SiteFacts, clean_preferences, facts_from_attributes, fit_reasons, judge, judge_site, sort_key,
)


def attr(name, value):
    return RecDotGovAttribute(
        attribute_category="site_details", attribute_id=1, attribute_name=name, attribute_value=value,
    )


# Values as Recreation.gov returns them.
RIVERSIDE = [
    attr("Shade", "Yes"),
    attr("Proximity to Water", "Riverfront"),
    attr("Driveway Grade", "Slight"),
    attr("Site Access", "Drive-In"),
    attr("Pets Allowed", "Yes"),
    attr("Electricity Hookup", "20/30/50"),
]


# --- reading attributes -------------------------------------------------------

def test_facts_from_recreation_gov_attributes():
    assert facts_from_attributes(RIVERSIDE) == SiteFacts(
        shade="some", water="riverfront", grade="slight", access="drive-in", pets=True, electric=True,
    )


@pytest.mark.parametrize("value,expected", [
    ("Yes", "some"), ("Full", "full"), ("Partial", "partial"), ("No", "none"), ("", None), ("Varies", None),
])
def test_shade_yes_is_not_full_shade(value, expected):
    assert facts_from_attributes([attr("Shade", value)]).shade == expected


def test_flag_attributes_whose_value_repeats_the_name():
    f = facts_from_attributes([
        attr("Shade ", "Shade "), attr("Pets Allowed", "Pets Allowed"),
        attr("Waterfront Sites", "Waterfront Sites"), attr("Electric Hookups", "Electric Hookups"),
    ])
    assert f == SiteFacts(shade="some", water="waterfront", pets=True, electric=True)


@pytest.mark.parametrize("name,value,expected", [
    ("Proximity to Water", "Lakefront", "lakefront"),
    ("Proximity to Water", "N/A", ""),
    ("Proximity to Water", "", None),
    ("Lake Access", "Lake Access", "lake access"),
    ("Beach Access", "Beach Access", "beach access"),
])
def test_water_nearby(name, value, expected):
    assert facts_from_attributes([attr(name, value)]).water == expected


def test_a_water_hookup_or_spigot_is_not_water_nearby():
    f = facts_from_attributes([attr("Water Hookup", "Yes"), attr("Water Spigot", "Water Spigot")])
    assert f.water is None


@pytest.mark.parametrize("value,expected", [
    ("Slight", "slight"), ("Moderate", "moderate"), ("Severe", "severe"), ("N/A", None), ("", None),
])
def test_driveway_grade(value, expected):
    assert facts_from_attributes([attr("Driveway Grade", value)]).grade == expected


@pytest.mark.parametrize("value,expected", [
    ("Drive-In", "drive-in"), ("Drive In", "drive-in"), ("Walk-In", "walk-in"),
    ("Hike-In", "hike-in"), ("Boat-In", "boat-in"), ("", None),
])
def test_site_access(value, expected):
    assert facts_from_attributes([attr("Site Access", value)]).access == expected


@pytest.mark.parametrize("name,value,expected", [
    ("Electricity Hookup", "50", True), ("Electric Hookup", "30", True),
    ("Electric Hookup", "N/A", False), ("Electric Hookup", "", None), ("Electricity", "Electricity", True),
])
def test_electric_hookup(name, value, expected):
    assert facts_from_attributes([attr(name, value)]).electric is expected


def test_electric_heating_is_not_a_hookup():
    assert facts_from_attributes([attr("Electric Heating", "Y")]).electric is None


def test_pets_not_allowed():
    assert facts_from_attributes([attr("Pets Allowed", "No")]).pets is False


def test_accepts_dicts_and_pairs():
    f = facts_from_attributes([
        {"attribute_name": "SHADE", "attribute_value": "full"},
        ("Site Access", "Walk-In"),
    ])
    assert f == SiteFacts(shade="full", access="walk-in")


def test_no_attributes():
    assert facts_from_attributes(None) == SiteFacts()
    assert facts_from_attributes([]) == SiteFacts()


# --- preferences --------------------------------------------------------------

def test_clean_preferences_keeps_known_keys_and_strengths():
    assert clean_preferences({"shade": True, "water": "must", "hot_tub": "must", "level": "maybe"}) == {
        "shade": "nice", "water": "must",
    }


def test_no_preferences_means_no_verdict():
    fit = judge(facts_from_attributes(RIVERSIDE), None)
    assert fit_reasons(fit) == [] and fit.earned == 0 and not fit.missed_must


def test_unknown_preference_keys_are_ignored():
    assert fit_reasons(judge(SiteFacts(), {"sauna": "must"})) == []


# --- judging and reason lines -------------------------------------------------

def test_everything_asked_for_is_there():
    fit = judge(facts_from_attributes(RIVERSIDE), {
        "shade": "nice", "water": "must", "level": "nice", "drive_in": "nice", "pets": "must", "electric": "nice",
    })
    assert fit_reasons(fit) == [
        "Has: shade, riverfront, nearly level driveway, drive-in parking, pets allowed, electric hookup",
    ]
    assert not fit.misses and not fit.missed_must


def test_misses_read_as_plain_phrases():
    facts = SiteFacts(shade="none", water="", grade="moderate", access="walk-in", pets=False, electric=False)
    fit = judge(facts, {k: "nice" for k in ("shade", "water", "level", "drive_in", "pets", "electric")})
    assert fit_reasons(fit) == [
        "No: shade, water nearby, level driveway (moderate grade), drive-in parking (walk-in site), pets, electric hookup",
    ]


def test_full_and_partial_shade_say_so():
    assert fit_reasons(judge(SiteFacts(shade="full"), {"shade": "nice"})) == ["Has: full shade"]
    assert fit_reasons(judge(SiteFacts(shade="partial"), {"shade": "nice"})) == ["Has: partial shade"]


def test_missing_a_must_is_flagged():
    fit = judge(SiteFacts(pets=False, water="lakefront"), {"pets": "must", "water": "nice"})
    assert fit.missed_must
    assert fit_reasons(fit) == ["Has: lakefront", "No: pets"]


def test_unknown_is_left_out_of_the_lines():
    fit = judge(SiteFacts(pets=True), {"pets": "must", "water": "nice"})
    assert fit_reasons(fit) == ["Has: pets allowed"]
    assert not fit.missed_must


def test_judge_site_reads_campsite_attributes():
    assert fit_reasons(judge_site(SimpleNamespace(campsite_attributes=RIVERSIDE), {"pets": "nice"})) == [
        "Has: pets allowed",
    ]
    assert fit_reasons(judge_site(SimpleNamespace(), {"pets": "nice"})) == []


# --- ranking ------------------------------------------------------------------

PREFS = {"shade": "nice", "level": "nice", "water": "nice"}


def _rank(*facts):
    fits = [judge(f, PREFS) for f in facts]
    return [fits.index(f) for f in sorted(fits, key=sort_key)]


def test_more_matches_beat_fewer_even_when_the_rest_is_unknown():
    shade_only = SiteFacts(shade="some")
    shade_and_level = SiteFacts(shade="some", grade="slight")
    assert _rank(shade_only, shade_and_level) == [1, 0]


def test_a_known_miss_ranks_below_an_unknown():
    shade_unknown_grade = SiteFacts(shade="some")
    shade_steep = SiteFacts(shade="some", grade="severe")
    assert _rank(shade_steep, shade_unknown_grade) == [1, 0]


def test_a_site_with_no_data_ranks_below_a_match_but_above_a_miss():
    nothing = SiteFacts()
    match = SiteFacts(water="lakefront")
    miss = SiteFacts(water="")
    assert _rank(miss, nothing, match) == [2, 1, 0]


def test_missing_a_must_goes_last_however_much_else_fits():
    prefs = {"pets": "must", "shade": "nice", "water": "nice", "level": "nice"}
    great_but_no_pets = judge(SiteFacts(pets=False, shade="full", water="lakefront", grade="slight"), prefs)
    plain = judge(SiteFacts(), prefs)
    assert sorted([great_but_no_pets, plain], key=sort_key) == [plain, great_but_no_pets]


def test_a_must_match_outweighs_a_nice_match():
    prefs = {"pets": "must", "shade": "nice"}
    pets = judge(SiteFacts(pets=True), prefs)
    shade = judge(SiteFacts(shade="some"), prefs)
    assert sorted([shade, pets], key=sort_key) == [pets, shade]
