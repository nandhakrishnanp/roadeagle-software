"""Ollama HTTP client and verifier response parsing."""

from __future__ import annotations

import base64
import json
import logging
import time
from dataclasses import dataclass
from typing import Any

import httpx

from .config import Settings, get_settings
from .models import SEVERITY_SCORE_BY_LABEL, VERIFIER_TYPES

logger = logging.getLogger("roadeagle.verifier")

PROMPT = (
    "You are a road-defect verifier. Look at the road crop and return ONLY JSON "
    "with keys: has_defect (boolean), defect_type (one of longitudinal, transverse, "
    "alligator, pothole, none), severity (none, low, medium, high), confidence "
    "(0..1, probability that the crop contains a defect)."
)

STATE = "Road inspection crop captured by a drone."

QUESTIONS = {
    "has_defect": {
        "type": "noul",
        "instructions": (
            "Does this image show a visible road surface defect such as a pothole, "
            "crack, or alligator cracking?"
        ),
    },
    "defect_type": {
        "type": "choice",
        "instructions": "What type of road defect is visible?",
        "criteria": {
            "longitudinal": None,
            "transverse": None,
            "alligator": None,
            "pothole": None,
            "none": None,
        },
    },
    "severity": {
        "type": "choice",
        "instructions": "How severe is the road defect?",
        "criteria": {
            "none": None,
            "low": None,
            "medium": None,
            "high": None,
        },
    },
}


@dataclass
class VerifyOutcome:
    verifier_p_yes: float | None = None
    verdict: str = "unverified"
    severity_score: int | None = None
    severity_label: str | None = None
    verifier_type: str | None = None
    verifier_model: str | None = None
    verifier_latency_ms: int | None = None
    verifier_error: str | None = None

    @property
    def ok(self) -> bool:
        return self.verifier_error is None


def verifier_available(settings: Settings | None = None) -> bool:
    settings = settings or get_settings()
    return bool(settings.verifier_enabled and settings.ollama_model)


def ollama_healthy(settings: Settings | None = None) -> bool:
    settings = settings or get_settings()
    if not verifier_available(settings):
        return False
    headers = {}
    if settings.ollama_api_key:
        headers["Authorization"] = f"Bearer {settings.ollama_api_key}"
    try:
        response = httpx.get(
            f"{settings.ollama_base_url}/api/tags",
            headers=headers,
            timeout=min(settings.ollama_timeout_s, 10.0),
        )
        return response.is_success
    except httpx.HTTPError:
        return False


def _clamp(value: float) -> float:
    return max(0.0, min(1.0, value))


def _extract_json(content: str) -> Any:
    text = content.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            return json.loads(text[start : end + 1])
        raise


def _severity(value: Any) -> tuple[int | None, str | None]:
    if value is None:
        return None, None
    if isinstance(value, bool):
        return None, None
    if isinstance(value, (int, float)) and int(value) == value and 0 <= int(value) <= 3:
        score = int(value)
        from .models import SEVERITY_BY_SCORE

        return score, SEVERITY_BY_SCORE[score]
    if isinstance(value, str):
        label = value.strip().lower()
        if label in SEVERITY_SCORE_BY_LABEL:
            return SEVERITY_SCORE_BY_LABEL[label], label
    return None, None


def parse_verifier_output(data: Any, threshold: float) -> VerifyOutcome:
    """Map a parsed model result onto stored verifier fields."""
    if not isinstance(data, dict):
        raise ValueError("model output is not an object")

    has_defect = data.get("has_defect")
    if isinstance(has_defect, str):
        lowered = has_defect.strip().lower()
        if lowered in {"true", "yes"}:
            has_defect = True
        elif lowered in {"false", "no"}:
            has_defect = False
        else:
            has_defect = None

    p_yes_raw = data.get("p_yes")
    confidence_raw = data.get("confidence")

    if p_yes_raw is not None:
        try:
            p_yes = _clamp(float(p_yes_raw))
        except (TypeError, ValueError) as exc:
            raise ValueError("p_yes is not a number") from exc
    elif confidence_raw is not None:
        try:
            confidence = _clamp(float(confidence_raw))
        except (TypeError, ValueError) as exc:
            raise ValueError("confidence is not a number") from exc
        p_yes = (1.0 - confidence) if has_defect is False else confidence
    else:
        raise ValueError("result has neither p_yes nor confidence")

    verdict = "confirmed" if p_yes >= threshold else "rejected"

    severity_score, severity_label = _severity(data.get("severity"))

    defect_type = data.get("defect_type")
    verifier_type = None
    if isinstance(defect_type, str) and defect_type.strip().lower() in VERIFIER_TYPES:
        verifier_type = defect_type.strip().lower()

    return VerifyOutcome(
        verifier_p_yes=p_yes,
        verdict=verdict,
        severity_score=severity_score,
        severity_label=severity_label,
        verifier_type=verifier_type,
    )


def parse_systemone_output(data: Any, threshold: float) -> VerifyOutcome:
    """Map a ``/v1/systemone`` answers object onto stored verifier fields.

    The d1 decision model returns one answer per question:
    ``{"answers": {"has_defect": {"noul": 0.77}, ...}}``. The ``noul`` value is
    the probability that the question is true, i.e. ``P(defect present)``.
    """
    if not isinstance(data, dict):
        raise ValueError("model output is not an object")
    answers = data.get("answers")
    if not isinstance(answers, dict):
        raise ValueError("model output has no answers object")

    has_defect = answers.get("has_defect")
    p_yes_raw = None
    if isinstance(has_defect, dict):
        for key in ("noul", "p_yes", "probability", "confidence", "value", "score"):
            if has_defect.get(key) is not None:
                p_yes_raw = has_defect[key]
                break
        if p_yes_raw is None:
            answer = has_defect.get("answer", has_defect.get("bool"))
            if isinstance(answer, bool):
                p_yes_raw = 1.0 if answer else 0.0
            elif isinstance(answer, str) and answer.strip().lower() in {"yes", "no"}:
                p_yes_raw = 1.0 if answer.strip().lower() == "yes" else 0.0
    elif isinstance(has_defect, (int, float, bool)):
        p_yes_raw = float(has_defect)

    if p_yes_raw is None:
        raise ValueError("has_defect answer is missing a probability")

    try:
        p_yes = _clamp(float(p_yes_raw))
    except (TypeError, ValueError) as exc:
        raise ValueError("has_defect probability is not a number") from exc

    def _choice(name: str) -> Any:
        answer = answers.get(name)
        if isinstance(answer, dict):
            return answer.get("choice")
        return None

    severity_score, severity_label = _severity(_choice("severity"))

    defect_type = _choice("defect_type")
    verifier_type = None
    if isinstance(defect_type, str) and defect_type.strip().lower() in VERIFIER_TYPES:
        verifier_type = defect_type.strip().lower()

    return VerifyOutcome(
        verifier_p_yes=p_yes,
        verdict="confirmed" if p_yes >= threshold else "rejected",
        severity_score=severity_score,
        severity_label=severity_label,
        verifier_type=verifier_type,
    )


def parse_model_response(data: Any, threshold: float) -> VerifyOutcome:
    """Accept the systemone answers shape or a legacy chat JSON payload."""
    if isinstance(data, dict) and isinstance(data.get("answers"), dict):
        return parse_systemone_output(data, threshold)

    content = ""
    if isinstance(data, dict):
        message = data.get("message")
        if isinstance(message, dict):
            content = message.get("content", "") or ""
        if not content and isinstance(data.get("response"), str):
            content = data["response"]
    if not content:
        raise ValueError("model output has no answers or message content")

    return parse_verifier_output(_extract_json(content), threshold)


def _request_once(
    jpeg_bytes: bytes, settings: Settings, model: str
) -> tuple[int, Any]:
    headers = {"Content-Type": "application/json"}
    if settings.ollama_api_key:
        headers["Authorization"] = f"Bearer {settings.ollama_api_key}"

    payload = {
        "model": model,
        "state": STATE,
        "images": [base64.b64encode(jpeg_bytes).decode("ascii")],
        "questions": QUESTIONS,
    }

    started = time.perf_counter()
    response = httpx.post(
        f"{settings.ollama_base_url}{settings.ollama_judge_path}",
        json=payload,
        headers=headers,
        timeout=settings.ollama_timeout_s,
    )
    latency_ms = int((time.perf_counter() - started) * 1000)
    if not response.is_success:
        return latency_ms, f"http_{response.status_code}"

    try:
        body = response.json()
    except ValueError:
        return latency_ms, "invalid_json"
    if not isinstance(body, dict):
        return latency_ms, "invalid_json"
    return latency_ms, body


def verify_crop(jpeg_bytes: bytes, settings: Settings | None = None) -> VerifyOutcome:
    """Send one crop to Ollama and map the result, retrying per configuration."""
    settings = settings or get_settings()
    model = settings.ollama_model
    outcome = VerifyOutcome(verifier_model=model or None)

    if not verifier_available(settings):
        outcome.verifier_error = "verifier_disabled"
        return outcome

    attempts = settings.ollama_retries + 1
    last_error = "unknown_error"
    last_latency: int | None = None

    for attempt in range(attempts):
        try:
            latency, result = _request_once(jpeg_bytes, settings, model)
            last_latency = latency
            if isinstance(result, str):
                last_error = result
                continue
            parsed = parse_model_response(result, settings.verdict_threshold)
            parsed.verifier_model = model
            parsed.verifier_latency_ms = latency
            return parsed
        except httpx.TimeoutException:
            last_error = "timeout"
        except httpx.ConnectError:
            last_error = "connection_error"
        except httpx.HTTPError as exc:
            last_error = f"http_error:{type(exc).__name__}"
        except (ValueError, TypeError):
            last_error = "invalid_json"
        except Exception:  # pragma: no cover - defensive
            logger.exception("Unexpected verifier failure")
            last_error = "internal_error"

        logger.warning(
            "Verifier attempt %s/%s failed: %s", attempt + 1, attempts, last_error
        )

    outcome.verifier_error = last_error
    outcome.verifier_latency_ms = last_latency
    outcome.verdict = "unverified"
    return outcome
