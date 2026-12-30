"""Regression tests for semantic matching edge cases."""

import math
from unittest.mock import patch

from app.models.semantic_matcher import calculate_semantic_similarity


def test_blank_and_whitespace_inputs_return_zeros():
    for resume, jd in [("", "python developer"), ("resume text", "   "), ("", "")]:
        result = calculate_semantic_similarity(resume, jd, ["FastAPI"])
        assert result == {
            "semantic_match_pct": 0.0,
            "exact_match_pct": 0.0,
            "hidden_skills": [],
            "alternative_skills": {},
        }


def test_unrelated_text_returns_zero_without_inflated_boost():
    with patch("app.models.semantic_matcher.is_llm_available", return_value=False):
        result = calculate_semantic_similarity(
            "orchid gardening greenhouse soil watering",
            "kubernetes distributed consensus terraform",
            ["gardening"],
        )
    assert result["exact_match_pct"] == 0.0
    assert result["semantic_match_pct"] == 0.0
    assert result["alternative_skills"] == {}


def test_supported_synonym_mapping_is_bounded_and_finite():
    with patch("app.models.semantic_matcher.is_llm_available", return_value=False):
        result = calculate_semantic_similarity(
            "Built scalable services using FastAPI and Docker",
            "Experience with REST APIs and containerization required",
            ["FastAPI", "Docker"],
        )
    assert math.isfinite(result["exact_match_pct"])
    assert math.isfinite(result["semantic_match_pct"])
    assert 0.0 <= result["exact_match_pct"] <= 100.0
    assert 0.0 <= result["semantic_match_pct"] <= 100.0
    assert result["alternative_skills"].get("rest apis") == "fastapi"
    assert result["alternative_skills"].get("containerization") == "docker"


def test_internal_exception_falls_back_to_zero_scores():
    with patch("app.models.semantic_matcher.TfidfVectorizer", side_effect=ValueError("empty vocabulary")):
        result = calculate_semantic_similarity("some text", "other text", [])
    assert result == {
        "semantic_match_pct": 0.0,
        "exact_match_pct": 0.0,
        "hidden_skills": [],
        "alternative_skills": {},
    }


def _baseline_result(resume: str, jd: str, skills):
    with patch("app.models.semantic_matcher.is_llm_available", return_value=False):
        return calculate_semantic_similarity(resume, jd, skills)


def test_invalid_llm_refinement_retains_deterministic_result():
    resume = "Built scalable services using FastAPI and Docker"
    jd = "Experience with REST APIs and containerization required"
    skills = ["FastAPI", "Docker"]
    expected = _baseline_result(resume, jd, skills)

    invalid_payloads = [
        {"exact_match": float("nan"), "semantic_match": 80.0},
        {"exact_match": 50.0, "semantic_match": float("nan")},
        {"exact_match": float("inf"), "semantic_match": 80.0},
        {"exact_match": 50.0, "semantic_match": float("inf")},
        {"exact_match": float("-inf"), "semantic_match": 80.0},
        {"exact_match": 50.0, "semantic_match": float("-inf")},
        {"exact_match": True, "semantic_match": 80.0},
        {"exact_match": 50.0, "semantic_match": False},
        {"exact_match": "65", "semantic_match": 80.0},
        {"exact_match": 50.0, "semantic_match": "82.0"},
        {"exact_match": None, "semantic_match": 80.0},
        {"exact_match": 50.0},
        {"semantic_match": 80.0},
        {},
        "not-a-dict",
        [50.0, 80.0],
    ]

    for payload in invalid_payloads:
        with patch("app.models.semantic_matcher.is_llm_available", return_value=True), \
                patch("app.models.semantic_matcher._refine_similarity_with_llm", return_value=payload):
            result = calculate_semantic_similarity(resume, jd, skills)
        assert result["exact_match_pct"] == expected["exact_match_pct"], f"Failed for {payload!r}"
        assert result["semantic_match_pct"] == expected["semantic_match_pct"], f"Failed for {payload!r}"
        assert math.isfinite(result["exact_match_pct"])
        assert math.isfinite(result["semantic_match_pct"])


def test_raw_llm_non_finite_and_malformed_json_retain_deterministic_result():
    resume = "Built scalable services using FastAPI and Docker"
    jd = "Experience with REST APIs and containerization required"
    skills = ["FastAPI", "Docker"]
    expected = _baseline_result(resume, jd, skills)

    raw_responses = [
        '{"exact_match": NaN, "semantic_match": 85.0, "hidden_skills": ["bad"]}',
        '{"exact_match": 50.0, "semantic_match": Infinity, "hidden_skills": ["bad"]}',
        '{"exact_match": -Infinity, "semantic_match": 85.0, "hidden_skills": ["bad"]}',
        '{"exact_match": true, "semantic_match": 85.0}',
        '{"exact_match": "50", "semantic_match": "85"}',
        '{"exact_match": null, "semantic_match": null}',
        '{"exact_match": 50.0}',
        'not valid json at all',
    ]

    for raw in raw_responses:
        with patch("app.models.semantic_matcher.is_llm_available", return_value=True), \
                patch("app.models.semantic_matcher.call_llm", return_value=raw):
            result = calculate_semantic_similarity(resume, jd, skills)
        assert result["exact_match_pct"] == expected["exact_match_pct"], f"Failed for {raw!r}"
        assert result["semantic_match_pct"] == expected["semantic_match_pct"], f"Failed for {raw!r}"
        assert set(result["hidden_skills"]) == set(expected["hidden_skills"]), f"Failed for {raw!r}"
