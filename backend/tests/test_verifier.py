import json

import httpx
import pytest

from app.config import get_settings
from app.verifier import (
    parse_model_response,
    parse_systemone_output,
    parse_verifier_output,
    verify_crop,
)


def test_parse_p_yes_mapping():
    result = parse_verifier_output(
        {
            "has_defect": True,
            "defect_type": "pothole",
            "severity": "medium",
            "p_yes": 0.97,
        },
        threshold=0.5,
    )
    assert result.verifier_p_yes == 0.97
    assert result.verdict == "confirmed"
    assert result.severity_score == 2
    assert result.severity_label == "medium"
    assert result.verifier_type == "pothole"


def test_parse_confidence_with_negative_has_defect():
    result = parse_verifier_output(
        {"has_defect": False, "confidence": 0.8, "severity": "none"}, threshold=0.5
    )
    assert result.verifier_p_yes == pytest.approx(0.2)
    assert result.verdict == "rejected"
    assert result.severity_score == 0


def test_parse_invalid_severity_and_type_become_null():
    result = parse_verifier_output(
        {"has_defect": True, "confidence": 0.6, "severity": "catastrophic", "defect_type": "lava"},
        threshold=0.5,
    )
    assert result.verdict == "confirmed"
    assert result.severity_score is None
    assert result.severity_label is None
    assert result.verifier_type is None


def test_parse_requires_probability():
    with pytest.raises(ValueError):
        parse_verifier_output({"has_defect": True}, threshold=0.5)


class FakeResponse:
    def __init__(self, status_code=200, body=None):
        self.status_code = status_code
        self._body = body or {}
        self.is_success = 200 <= status_code < 300

    def json(self):
        return self._body


def _enable(monkeypatch, retries=0):
    settings = get_settings()
    monkeypatch.setattr(settings, "verifier_enabled", True)
    monkeypatch.setattr(settings, "ollama_retries", retries)
    return settings


def test_parse_systemone_answers():
    result = parse_systemone_output(
        {
            "model": "d1",
            "answers": {
                "has_defect": {"type": "noul", "noul": 0.7747},
                "defect_type": {
                    "type": "choice",
                    "choice": "pothole",
                    "probabilities": {"pothole": 0.38, "none": 0.18},
                    "confidence": 0.23,
                },
                "severity": {
                    "type": "choice",
                    "choice": "medium",
                    "probabilities": {"medium": 0.39},
                    "confidence": 0.19,
                },
            },
        },
        threshold=0.5,
    )
    assert result.verdict == "confirmed"
    assert result.verifier_p_yes == pytest.approx(0.7747)
    assert result.verifier_type == "pothole"
    assert result.severity_score == 2
    assert result.severity_label == "medium"


def test_parse_model_response_accepts_legacy_chat_shape():
    content = json.dumps(
        {"has_defect": True, "defect_type": "alligator", "severity": "high", "confidence": 0.9}
    )
    result = parse_model_response({"message": {"content": content}}, threshold=0.5)
    assert result.verdict == "confirmed"
    assert result.verifier_type == "alligator"


def test_verify_crop_sends_shared_image_questions(monkeypatch):
    settings = _enable(monkeypatch)
    captured = {}

    def fake_post(url, **kwargs):
        captured["url"] = url
        captured["body"] = kwargs["json"]
        return FakeResponse(
            200,
            {
                "model": "d1",
                "answers": {
                    "has_defect": {"type": "noul", "noul": 0.91},
                    "defect_type": {"type": "choice", "choice": "pothole"},
                    "severity": {"type": "choice", "choice": "high"},
                },
                "usage": {"input_tokens": 927, "output_tokens": 0},
            },
        )

    monkeypatch.setattr("app.verifier.httpx.post", fake_post)
    result = verify_crop(b"jpeg-bytes", settings)

    assert result.ok
    assert result.verdict == "confirmed"
    assert result.verifier_p_yes == pytest.approx(0.91)
    assert result.severity_score == 3
    assert result.verifier_type == "pothole"
    assert result.verifier_model == "test-vision"

    assert captured["url"].endswith("/v1/systemone")
    body = captured["body"]
    assert body["model"] == "test-vision"
    assert body["state"]
    assert set(body["questions"]) == {"has_defect", "defect_type", "severity"}
    assert len(body["images"]) == 1


def test_verify_crop_handles_invalid_json(monkeypatch):
    settings = _enable(monkeypatch)
    monkeypatch.setattr(
        "app.verifier.httpx.post",
        lambda *args, **kwargs: FakeResponse(200, {"message": {"content": "nope"}}),
    )
    result = verify_crop(b"jpeg-bytes", settings)
    assert not result.ok
    assert result.verifier_error == "invalid_json"
    assert result.verdict == "unverified"


def test_verify_crop_handles_http_error_and_retries(monkeypatch):
    settings = _enable(monkeypatch, retries=1)
    calls = {"n": 0}

    def fake_post(*args, **kwargs):
        calls["n"] += 1
        return FakeResponse(500, {})

    monkeypatch.setattr("app.verifier.httpx.post", fake_post)
    result = verify_crop(b"jpeg-bytes", settings)
    assert not result.ok
    assert result.verifier_error == "http_500"
    assert calls["n"] == 2


def test_verify_crop_handles_timeout(monkeypatch):
    settings = _enable(monkeypatch)

    def fake_post(*args, **kwargs):
        raise httpx.TimeoutException("timed out")

    monkeypatch.setattr("app.verifier.httpx.post", fake_post)
    result = verify_crop(b"jpeg-bytes", settings)
    assert not result.ok
    assert result.verifier_error == "timeout"


def test_verify_crop_when_disabled(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "verifier_enabled", False)
    result = verify_crop(b"jpeg-bytes", settings)
    assert not result.ok
    assert result.verifier_error == "verifier_disabled"
