#!/usr/bin/env python3
"""Controlled live paired A/B verification benchmark for Phase 4 prompt upgrades.

Compares:
  - Arm A (BEFORE): pre-Phase-4 templates from `git HEAD`, no `bands/*.txt`,
    pre-Phase-4 subject aliases, and pre-linter acceptance.
  - Arm B (AFTER): current Phase 4 templates, dynamic `bands/*.txt` injection,
    updated NaCCA subject aliases, and `question_linter.py` enforced via
    `AIService._validate_waec_question`.

Runs read-only against the Django curriculum database (zero DB writes).
Outputs are written under `downloads/mickinet_exam_questions/_verification/`
(gitignored).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import statistics
import subprocess
import sys
import threading
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
WEBSITE_PORTAL_DIR = REPO_ROOT / "Website_Portal"
DEFAULT_OUTPUT = REPO_ROOT / "downloads" / "mickinet_exam_questions" / "_verification"

sys.path.insert(0, str(WEBSITE_PORTAL_DIR))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "Website_Portal.settings")

import django

django.setup()

from ai_coach_questions.ghanaian_language import (
    build_dialect_prompt_block,
    is_ghanaian_language_subject,
    normalize_dialect,
)
from ai_coach_questions.math_checker import check_math_question
from ai_coach_questions.validators import WAECValidationService
from lessons.models import CurriculumIndicator
from lessons.prompting import read_prompt_text
from portal.services.ai_service import (
    AIService,
    QUESTION_SUBJECT_MODULES,
    _resolve_class_band,
    _resolve_subject_module,
)
from portal.services.question_balancer import QuestionBalancer
from portal.services.question_linter import lint_waec_question

# Exact pre-Phase-4 aliases removed to faithfully reproduce BEFORE routing
_NEW_PHASE4_ALIASES = frozenset({
    "numeracy",
    "language & literacy",
    "language and literacy",
    "literacy",
    "our world our people",
    "our world and our people",
    "owop",
})

_SHS_CONTROL_PAIRS = [
    ("SHS 1", "Mathematics"),
    ("SHS 1", "Biology"),
    ("SHS 2", "Social Studies"),
    ("SHS 2", "Computing"),
    ("SHS 3", "Chemistry"),
    ("SHS 3", "Mathematics"),
]

_FOCUSED_PAIRS = [
    ("Basic 1", "Mathematics"),
    ("Basic 3", "Mathematics"),
    ("Basic 5", "Mathematics"),
    ("JHS 1", "Mathematics"),
    ("JHS 2", "Mathematics"),
    ("SHS 1", "Mathematics"),
    ("Basic 4", "Computing"),
    ("Basic 6", "Computing"),
    ("JHS 2", "Computing"),
    ("SHS 2", "Computing"),
    ("Basic 2", "Religious and Moral Education"),
    ("Basic 5", "Religious and Moral Education"),
    ("JHS 2", "Religious and Moral Education"),
    ("Basic 3", "History"),
    ("Basic 5", "History"),
    ("JHS 1", "Social Studies"),
    ("SHS 2", "Social Studies"),
    ("Basic 2", "Science"),
    ("Basic 5", "Science"),
    ("JHS 2", "Science"),
    ("SHS 1", "Biology"),
    ("Basic 2", "English Language"),
    ("Basic 5", "English Language"),
    ("Basic 3", "Creative Arts"),
]

_BLOOM_NAMES = {3: "Apply", 4: "Analyze", 5: "Evaluate", 6: "Create"}
_DIFFICULTIES = ("foundation", "core", "extended")
_BLOOMS = (3, 4, 5)
_MATH_SCIENCE_CHECK = frozenset({
    "mathematics",
    "additional mathematics",
    "elective mathematics",
    "science",
    "integrated science",
    "chemistry",
    "biology",
    "physics",
})


def load_git_head_template(rel_path: str) -> str:
    git_path = f"Website_Portal/lessons/prompt_templates/{rel_path}"
    proc = subprocess.run(
        ["git", "show", f"HEAD:{git_path}"],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    return proc.stdout.strip()


def load_head_templates() -> dict[str, str]:
    files = [
        "question_generation/difficulty_rules.txt",
        "question_generation/subjects/mathematics.txt",
        "question_generation/subjects/language_reading.txt",
        "question_generation/subjects/ghanaian_language.txt",
        "question_generation/subjects/scientific_reasoning.txt",
        "question_generation/subjects/social_values.txt",
        "question_generation/subjects/practical_applied.txt",
        "question_generation/subjects/general.txt",
    ]
    return {rel: load_git_head_template(rel) for rel in files}


def resolve_before_subject_module(subject_name: str) -> str:
    normalized = str(subject_name or "").strip().casefold()
    if normalized in _NEW_PHASE4_ALIASES:
        return "general"
    if normalized in QUESTION_SUBJECT_MODULES:
        return QUESTION_SUBJECT_MODULES[normalized]
    if is_ghanaian_language_subject(subject_name):
        return "ghanaian_language"
    return "general"


def format_extra_curriculum_block(
    content_standard: dict, sub_strand: dict, indicator: dict
) -> str:
    def _format_lo_lines(raw_los):
        items = []
        for lo in (raw_los or [])[:6]:
            if isinstance(lo, dict):
                desc = str(lo.get("description") or "").strip()
                code = str(lo.get("code") or "").strip()
                if desc:
                    items.append(f"{code}: {desc}" if code else desc)
            elif isinstance(lo, str) and lo.strip():
                items.append(lo.strip())
        return items

    def _format_task_lines(raw_tasks, limit=3):
        items = []
        for task in (raw_tasks or [])[:limit]:
            if not isinstance(task, dict):
                continue
            prompt_txt = str(task.get("prompt") or "").strip()
            if not prompt_txt:
                continue
            if len(prompt_txt) > 300:
                prompt_txt = prompt_txt[:297].rstrip() + "..."
            dok = str(task.get("dok_level") or "").strip()
            items.append(f"[{dok}] {prompt_txt}" if dok else prompt_txt)
        return items

    lo_lines = _format_lo_lines(sub_strand.get("learning_outcomes"))
    tlr_items = [str(r).strip() for r in (sub_strand.get("teaching_resources") or []) if str(r).strip()]
    nb_alerts = [str(a).strip() for a in (indicator.get("nb_alerts") or []) if str(a).strip()]
    ind_assessment = indicator.get("assessment") if isinstance(indicator.get("assessment"), dict) else {}
    primary_dok = [
        str(d).strip()
        for d in (ind_assessment.get("primary_depth_of_knowledge") or [])
        if str(d).strip()
    ]
    ref_tasks = _format_task_lines(ind_assessment.get("tasks"), limit=3)

    extra_lines = []
    cs_desc = str(content_standard.get("description") or "").strip()
    if cs_desc:
        cs_code = str(content_standard.get("code") or "").strip()
        extra_lines.append(
            f"Content Standard: {cs_code} - {cs_desc}" if cs_code else f"Content Standard: {cs_desc}"
        )
    if lo_lines:
        extra_lines.append("Learning Outcomes: " + " | ".join(lo_lines))
    if tlr_items:
        extra_lines.append("Teaching & Learning Resources: " + ", ".join(tlr_items[:12]))
    if nb_alerts:
        extra_lines.append("Curriculum Alerts (NB): " + " | ".join(nb_alerts[:4]))
    if primary_dok:
        extra_lines.append("Target Depth of Knowledge (DoK): " + ", ".join(primary_dok))
    if ref_tasks:
        extra_lines.append("Official NaCCA Reference Tasks:\n  - " + "\n  - ".join(ref_tasks))
    return ("\n" + "\n".join(extra_lines)) if extra_lines else ""


def build_prompts(
    curriculum_context: dict,
    quantity: int,
    *,
    arm: str,
    head_templates: dict[str, str],
) -> tuple[str, str, str | None, str]:
    """Return (system_prompt, user_prompt, class_band_used, subject_module_used)."""
    level = curriculum_context.get("level", {})
    subject = curriculum_context.get("subject", {})
    sub_strand = curriculum_context.get("sub_strand", {}) or {}
    content_standard = curriculum_context.get("content_standard", {}) or {}
    indicator = curriculum_context.get("indicator", {})
    config = curriculum_context.get("config", {})

    level_name = str(level.get("name", "") or "").strip()
    is_shs_level = level_name.upper().startswith("SHS")
    school_audience_line = (
        "You are an expert assessment designer for Ghanaian Senior High School (SHS / WASSCE) learners."
        if is_shs_level
        else "You are an expert assessment designer for Ghanaian Basic School learners."
    )
    system_prompt = f"""{school_audience_line}
Generate clear, curriculum-aligned multiple-choice questions grounded in the supplied NaCCA context.

CRITICAL STANDARDS:
1. Test the exact selected Bloom skill: Apply, Analyze, Evaluate, or Create. Never lower or change it to make an item easier.
2. Keep each stem concise, clear, unambiguous, and appropriate to the selected class level. Do not impose a fixed word count.
3. Provide exactly four plausible options from the same knowledge category and exactly one correct answer.
4. Make each distractor reflect a plausible learner error or misconception related to the topic; keep all distractors clearly wrong when the skill is applied correctly.
5. Keep options similar in length and grammatical form so the correct answer does not stand out.
6. Make the correct answer unquestionably correct and provide a brief explanation (one or two sentences).
7. Do not use trick wording, grammatical clues, absurd options, or "All of the above" / "None of the above" options.
8. Explain the concept without referring to answer letters; option positions may be rebalanced after generation.

OUTPUT REQUIREMENTS:
- Return ONLY a JSON object with a "questions" array of question objects
- No markdown, no preamble, no extra text
- Each question must have all 5 fields: question_text, options, correct_answer, explanation, difficulty
- options must be a JSON object with exactly the keys "A", "B", "C", and "D", each containing the option text
- Validate that correct_answer is one of A, B, C, D
- Ensure all options exist before setting correct_answer
- Do not output question numbers, skill checks, difficulty checks, distractor rationales, or subject-module QA fields"""

    bloom_level = int(config.get("bloom_level", 3))
    bloom_label = _BLOOM_NAMES.get(bloom_level, str(bloom_level))
    bloom_summary = f"{bloom_label} (Bloom level {bloom_level})"
    bloom_instruction = f"test the selected {bloom_label} skill"
    difficulty = config.get("difficulty_level", "core")
    subject_name = subject.get("name", "Science")
    ghanaian_language = is_ghanaian_language_subject(subject_name)
    resolved_dialect = (
        normalize_dialect(config.get("language_dialect"), subject_name)
        if ghanaian_language
        else None
    )

    if arm == "before":
        difficulty_guidance = head_templates["question_generation/difficulty_rules.txt"]
        class_band = None
        subject_module = resolve_before_subject_module(subject_name)
        difficulty_guidance += "\n\n" + head_templates[
            f"question_generation/subjects/{subject_module}.txt"
        ]
    else:
        difficulty_guidance = read_prompt_text("question_generation/difficulty_rules.txt").strip()
        class_band = _resolve_class_band(level_name)
        if class_band:
            difficulty_guidance += "\n\n" + read_prompt_text(
                f"question_generation/bands/{class_band}.txt"
            ).strip()
        subject_module = _resolve_subject_module(subject_name)
        difficulty_guidance += "\n\n" + read_prompt_text(
            f"question_generation/subjects/{subject_module}.txt"
        ).strip()

    extra_block = format_extra_curriculum_block(content_standard, sub_strand, indicator)
    curriculum_context_text = f"""CURRICULUM CONTEXT:
Subject: {subject_name}
Level: {level_name or 'Unknown'}
Indicator Code: {indicator.get('code', 'Unknown')}
Indicator: {indicator.get('description', 'No description')}
Target thinking skill(s): {bloom_summary}
Difficulty: {difficulty}
Core Competencies: {', '.join(indicator.get('core_competencies', []) or [])}
Exemplars: {', '.join(indicator.get('exemplars', []) or [])}{extra_block}

Generate {quantity} questions that align with this indicator and {bloom_instruction}."""

    if ghanaian_language:
        curriculum_context_text += "\n\n" + build_dialect_prompt_block(
            resolved_dialect, subject_name
        )

    closing_line = (
        f'Every question\'s difficulty field must be exactly "{difficulty}".'
        if arm == "before"
        else f'Every question\'s difficulty field must be exactly "{difficulty}", and every question object MUST include all 5 keys: "question_text", "options", "correct_answer", "explanation", "difficulty".'
    )
    user_prompt = f"""{curriculum_context_text}

DIFFICULTY RUBRIC AND SUBJECT MODULE:
{difficulty_guidance}

Apply the subject-module self-check internally. Do not add module-specific fields to the JSON response.

Return a JSON object with a "questions" array containing exactly {quantity} questions.
{closing_line}"""

    return system_prompt, user_prompt, class_band, subject_module


def _validate_before_schema(question: Any, expected_difficulty: str) -> bool:
    """Pre-Phase-4 structural check (schema/difficulty only, NO question_linter)."""
    if not isinstance(question, dict):
        return False
    required = {"question_text", "options", "correct_answer", "explanation", "difficulty"}
    if not all(field in question for field in required):
        return False
    if not isinstance(question["question_text"], str) or len(question["question_text"].strip()) < 10:
        return False
    if not isinstance(question["options"], dict):
        return False
    if not isinstance(question["correct_answer"], str):
        return False
    if not isinstance(question["explanation"], str) or len(question["explanation"].strip()) < 5:
        return False
    if question["difficulty"] != expected_difficulty:
        return False
    expected_keys = {"A", "B", "C", "D"}
    if set(question["options"].keys()) != expected_keys:
        return False
    if not all(isinstance(v, str) and len(v.strip()) > 0 for v in question["options"].values()):
        return False
    if question["correct_answer"] not in expected_keys:
        return False
    return True


def _normalize_option_list(q: Any) -> Any:
    if isinstance(q, dict) and isinstance(q.get("options"), list):
        options = q["options"]
        if len(options) == 4 and all(isinstance(item, str) for item in options):
            matches = [re.fullmatch(r"\s*([A-D])[.):]\s*(\S.*?)\s*", item) for item in options]
            if all(matches) and {m.group(1) for m in matches} == {"A", "B", "C", "D"}:
                return {**q, "options": {m.group(1): m.group(2) for m in matches}}
    return q


def _validator_subject_label(subject_name: str) -> str:
    low = subject_name.casefold()
    if "math" in low:
        return "Math"
    if "science" in low or low in {"biology", "chemistry", "physics"}:
        return "Science"
    if "english" in low or "literacy" in low:
        return "English"
    if "social" in low or "history" in low or "religious" in low or "owop" in low:
        return "SocialStudies"
    return subject_name


def score_question(
    q: dict,
    *,
    subject_name: str,
    bloom_level: int,
    exemplars: list[str],
    competencies: list[str],
) -> dict[str, Any]:
    lint = lint_waec_question(q)

    stem = str(q.get("question_text") or "")
    words = [w for w in re.findall(r"[A-Za-z0-9₵'’-]+", stem) if w not in {"-", "—"}]
    opts = q.get("options") if isinstance(q.get("options"), dict) else {}
    opt_lens = [len(str(v).strip()) for v in opts.values() if isinstance(v, str)]
    med_opt_len = statistics.median(opt_lens) if opt_lens else 0.0
    max_opt_len = max(opt_lens) if opt_lens else 0
    balance_ratio = round(max_opt_len / med_opt_len, 2) if med_opt_len > 0 else None
    four_opt_ok = set(opts.keys()) == {"A", "B", "C", "D"} and all(
        isinstance(v, str) and bool(v.strip()) for v in opts.values()
    )

    waec_result = None
    try:
        res = WAECValidationService.validate_question({
            "question_text": stem,
            "options": opts,
            "correct_answer": str(q.get("correct_answer") or ""),
            "explanation": str(q.get("explanation") or ""),
            "bloom_level": bloom_level,
            "subject": _validator_subject_label(subject_name),
            "indicator_exemplars": exemplars or [],
            "indicator_competencies": competencies or [],
        })
        waec_result = {
            "quality_score": float(res["quality_score"]),
            "critical_thinking_score": float(res["critical_thinking_score"]),
            "approval_status": res["approval_status"],
            "breakdown": {k: float(v) for k, v in res["breakdown"].items()},
            "issues_count": len(res["issues"]),
            "warnings_count": len(res["warnings"]),
        }
    except Exception as exc:
        waec_result = {"error": f"{type(exc).__name__}: {exc}"}

    math_status = "not_applicable"
    if subject_name.casefold() in _MATH_SCIENCE_CHECK and isinstance(opts, dict):
        try:
            mres = check_math_question(stem, opts, str(q.get("correct_answer") or ""))
            math_status = mres.status
        except Exception:
            math_status = "error"

    return {
        "lint_ok": lint["ok"],
        "lint_errors": lint["errors"],
        "lint_warnings": lint["warnings"],
        "stem_words": len(words),
        "option_balance_ratio": balance_ratio,
        "four_opt_ok": four_opt_ok,
        "waec": waec_result,
        "math_status": math_status,
    }


def select_indicators(*, focused: bool = False) -> list[dict[str, Any]]:
    qs = CurriculumIndicator.objects.select_related(
        "content_standard__sub_strand__strand__level",
        "content_standard__sub_strand__strand__subject",
    ).order_by("id")

    groups: dict[tuple[str, str], list[CurriculumIndicator]] = defaultdict(list)
    for ind in qs:
        st = ind.content_standard.sub_strand.strand
        lvl_name = st.level.name
        subj_name = st.subject.name
        if focused:
            if (lvl_name, subj_name) in _FOCUSED_PAIRS:
                groups[(lvl_name, subj_name)].append(ind)
        elif lvl_name.startswith(("Basic ", "JHS ")) or (lvl_name, subj_name) in _SHS_CONTROL_PAIRS:
            groups[(lvl_name, subj_name)].append(ind)

    if focused:
        ordered_pairs = [pair for pair in _FOCUSED_PAIRS if pair in groups]
    else:
        basic_jhs_pairs = sorted(
            [(lvl, subj) for (lvl, subj) in groups.keys() if lvl.startswith(("Basic ", "JHS "))]
        )
        shs_pairs = [pair for pair in _SHS_CONTROL_PAIRS if pair in groups]
        ordered_pairs = basic_jhs_pairs + shs_pairs

    selected: list[dict[str, Any]] = []
    for idx, (lvl_name, subj_name) in enumerate(ordered_pairs):
        candidates = groups[(lvl_name, subj_name)]
        # Prefer indicators with non-empty description + exemplars (deterministic)
        ranked = sorted(
            candidates,
            key=lambda x: (
                -(1 if (x.description or "").strip() else 0),
                -(1 if (x.exemplars or []) else 0),
                -(min(len(x.exemplars or []), 5)),
                x.id,
            ),
        )
        ind = ranked[0]
        cs = ind.content_standard
        ss = cs.sub_strand
        st = ss.strand

        difficulty = _DIFFICULTIES[idx % len(_DIFFICULTIES)]
        bloom_level = _BLOOMS[(idx // len(_DIFFICULTIES)) % len(_BLOOMS)]

        context = {
            "subject": {"id": st.subject.id, "name": subj_name},
            "level": {"id": st.level.id, "name": lvl_name},
            "strand": {"code": st.code, "name": st.name},
            "sub_strand": {
                "code": ss.code,
                "name": ss.name,
                "learning_outcomes": ss.learning_outcomes or [],
                "teaching_resources": ss.teaching_resources or [],
            },
            "content_standard": {
                "code": cs.code,
                "description": cs.description or "",
            },
            "indicator": {
                "id": ind.id,
                "code": ind.code,
                "description": ind.description or "",
                "core_competencies": ind.core_competencies or [],
                "exemplars": ind.exemplars or [],
                "nb_alerts": ind.nb_alerts or [],
                "assessment": ind.assessment or {},
            },
            "config": {
                "bloom_level": bloom_level,
                "difficulty_level": difficulty,
                "question_type": "MC",
                **({"language_dialect": "asante_twi"} if is_ghanaian_language_subject(subj_name) else {}),
            },
        }
        band_bucket = (
            "shs_control"
            if lvl_name.startswith("SHS ")
            else (_resolve_class_band(lvl_name) or "other")
        )
        selected.append({
            "pair_index": idx + 1,
            "indicator_id": ind.id,
            "indicator_code": ind.code,
            "level_name": lvl_name,
            "band_bucket": band_bucket,
            "subject_name": subj_name,
            "difficulty": difficulty,
            "bloom_level": bloom_level,
            "context": context,
        })

    return selected


def run_single_arm(
    entry: dict[str, Any],
    *,
    arm: str,
    quantity: int,
    head_templates: dict[str, str],
) -> dict[str, Any]:
    ctx = entry["context"]
    difficulty = entry["difficulty"]
    bloom_level = entry["bloom_level"]
    subject_name = entry["subject_name"]
    exemplars = ctx["indicator"].get("exemplars") or []
    competencies = ctx["indicator"].get("core_competencies") or []

    sys_prompt, user_prompt, class_band, subject_module = build_prompts(
        ctx, quantity, arm=arm, head_templates=head_templates
    )
    prompt_chars = len(sys_prompt) + len(user_prompt)

    call_kwargs: dict[str, Any] = {}
    if is_ghanaian_language_subject(subject_name):
        cfg = AIService.get_provider_config()
        call_kwargs["provider_order_override"] = [
            AIService.PROVIDER_GEMINI,
            AIService.PROVIDER_OPENROUTER,
        ]
        call_kwargs["model_overrides"] = {
            "gemini": cfg["ghanaian_language_gemini_model"],
            "openrouter": cfg["ghanaian_language_openrouter_models"],
        }

    started = time.monotonic()
    parsed, error_msg, provider = None, None, None
    for attempt in range(1, 3):
        parsed, error_msg, provider = AIService.generate_chat_json(
            prompt=user_prompt,
            system_message=sys_prompt,
            temperature=0.3,
            max_tokens=3500,
            budget_seconds=45,
            **call_kwargs,
        )
        if not error_msg and parsed is not None:
            break
        if attempt < 2 and error_msg and any(
            k in str(error_msg).lower() for k in ("429", "rate", "timeout", "502", "503", "504")
        ):
            time.sleep(2.5)
            continue
        break

    duration_ms = int((time.monotonic() - started) * 1000)

    raw_list: list[dict] = []
    if not error_msg and parsed is not None:
        items = parsed.get("questions") if isinstance(parsed, dict) else parsed
        if isinstance(items, list):
            raw_list = [_normalize_option_list(x) for x in items if isinstance(x, dict)]

    raw_scored = []
    accepted = []
    rejected_by_validator = 0
    for q in raw_list:
        sc = score_question(
            q,
            subject_name=subject_name,
            bloom_level=bloom_level,
            exemplars=exemplars,
            competencies=competencies,
        )
        raw_scored.append({"question": q, "metrics": sc})
        if arm == "before":
            ok = _validate_before_schema(q, difficulty)
        else:
            ok = AIService._validate_waec_question(q, expected_difficulty=difficulty)
        if ok:
            accepted.append({"question": q, "metrics": sc})
        else:
            rejected_by_validator += 1

    if accepted:
        balanced_qs = QuestionBalancer.balance_batch([item["question"] for item in accepted])
        accepted = [
            {"question": bq, "metrics": item["metrics"]}
            for bq, item in zip(balanced_qs, accepted)
        ]

    return {
        "arm": arm,
        "class_band_injected": class_band,
        "subject_module_used": subject_module,
        "prompt_chars": prompt_chars,
        "approx_prompt_tokens": prompt_chars // 4,
        "provider": provider,
        "duration_ms": duration_ms,
        "error": str(error_msg) if error_msg else None,
        "raw_count": len(raw_list),
        "accepted_count": len(accepted),
        "rejected_count": rejected_by_validator,
        "raw_questions": raw_scored,
        "accepted_questions": accepted,
    }


def summarize_arm(records: list[dict[str, Any]], arm_key: str) -> dict[str, Any]:
    raw_items = []
    acc_items = []
    prompt_tokens = []
    durations = []
    errors_count = 0
    lint_error_counts = Counter()
    lint_warning_counts = Counter()
    math_counts = Counter()
    quality_scores = []
    ct_scores = []
    bloom_scores = []
    content_scores = []
    stem_words = []
    balance_ratios = []
    four_opt_ok = 0

    for rec in records:
        arm = rec[arm_key]
        prompt_tokens.append(arm["approx_prompt_tokens"])
        durations.append(arm["duration_ms"])
        if arm["error"]:
            errors_count += 1
        for item in arm["raw_questions"]:
            m = item["metrics"]
            raw_items.append(m)
            for err in m["lint_errors"]:
                lint_error_counts[err] += 1
            for w in m["lint_warnings"]:
                lint_warning_counts[w] += 1
        for item in arm["accepted_questions"]:
            m = item["metrics"]
            acc_items.append(m)
            stem_words.append(m["stem_words"])
            if m["option_balance_ratio"] is not None:
                balance_ratios.append(m["option_balance_ratio"])
            if m["four_opt_ok"]:
                four_opt_ok += 1
            if m["math_status"] != "not_applicable":
                math_counts[m["math_status"]] += 1
            waec = m["waec"] or {}
            if "quality_score" in waec:
                quality_scores.append(waec["quality_score"])
                ct_scores.append(waec["critical_thinking_score"])
                bloom_scores.append(waec["breakdown"]["bloom"])
                content_scores.append(waec["breakdown"]["content"])

    raw_n = len(raw_items)
    acc_n = len(acc_items)
    raw_lint_fail = sum(1 for m in raw_items if not m["lint_ok"])
    acc_lint_fail = sum(1 for m in acc_items if not m["lint_ok"])

    return {
        "calls": len(records),
        "call_errors": errors_count,
        "raw_questions": raw_n,
        "accepted_questions": acc_n,
        "avg_approx_prompt_tokens": round(statistics.mean(prompt_tokens), 1) if prompt_tokens else 0,
        "median_duration_ms": round(statistics.median(durations), 1) if durations else 0,
        "raw_lint_fail_count": raw_lint_fail,
        "raw_lint_fail_rate_pct": round(100.0 * raw_lint_fail / raw_n, 1) if raw_n else 0.0,
        "accepted_lint_fail_count": acc_lint_fail,
        "accepted_lint_fail_rate_pct": round(100.0 * acc_lint_fail / acc_n, 1) if acc_n else 0.0,
        "raw_lint_errors": dict(lint_error_counts.most_common()),
        "raw_lint_warnings": dict(lint_warning_counts.most_common()),
        "mean_quality_score": round(statistics.mean(quality_scores), 2) if quality_scores else None,
        "mean_critical_thinking_score": round(statistics.mean(ct_scores), 2) if ct_scores else None,
        "mean_bloom_score": round(statistics.mean(bloom_scores), 2) if bloom_scores else None,
        "mean_content_score": round(statistics.mean(content_scores), 2) if content_scores else None,
        "median_stem_words": round(statistics.median(stem_words), 1) if stem_words else None,
        "mean_option_balance_ratio": round(statistics.mean(balance_ratios), 2) if balance_ratios else None,
        "four_opt_compliance_pct": round(100.0 * four_opt_ok / acc_n, 1) if acc_n else 0.0,
        "math_checker": dict(math_counts),
    }


def write_summary_and_samples(output_dir: Path, results: list[dict[str, Any]]) -> None:
    overall = {
        "before": summarize_arm(results, "before"),
        "after": summarize_arm(results, "after"),
    }
    by_band: dict[str, list[dict]] = defaultdict(list)
    by_subject: dict[str, list[dict]] = defaultdict(list)
    for r in results:
        by_band[r["band_bucket"]].append(r)
        by_subject[r["subject_name"]].append(r)

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_indicators": len(results),
        "overall": overall,
        "by_band": {
            b: {"before": summarize_arm(rs, "before"), "after": summarize_arm(rs, "after")}
            for b, rs in sorted(by_band.items())
        },
        "by_subject": {
            s: {"before": summarize_arm(rs, "before"), "after": summarize_arm(rs, "after")}
            for s, rs in sorted(by_subject.items())
        },
    }
    (output_dir / "automated_summary.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    b = overall["before"]
    a = overall["after"]
    md_lines = [
        "# Live Paired A/B Automated Verification Summary",
        "",
        f"- **Generated:** {summary['generated_at']}",
        f"- **Indicators tested:** {len(results)}",
        f"- **Token delta:** `{b['avg_approx_prompt_tokens']} → {a['avg_approx_prompt_tokens']}` approx tokens/call (`+{round(a['avg_approx_prompt_tokens'] - b['avg_approx_prompt_tokens'], 1)}`)",
        "",
        "## Overall Metrics (BEFORE vs AFTER)",
        "",
        "| Metric | BEFORE | AFTER | Delta |",
        "| --- | ---: | ---: | ---: |",
        f"| API call errors | {b['call_errors']}/{b['calls']} | {a['call_errors']}/{a['calls']} | {a['call_errors'] - b['call_errors']:+d} |",
        f"| Raw questions parsed | {b['raw_questions']} | {a['raw_questions']} | {a['raw_questions'] - b['raw_questions']:+d} |",
        f"| Accepted questions | {b['accepted_questions']} | {a['accepted_questions']} | {a['accepted_questions'] - b['accepted_questions']:+d} |",
        f"| Raw lint-defect rate | {b['raw_lint_fail_rate_pct']}% ({b['raw_lint_fail_count']}) | {a['raw_lint_fail_rate_pct']}% ({a['raw_lint_fail_count']}) | {round(a['raw_lint_fail_rate_pct'] - b['raw_lint_fail_rate_pct'], 1):+.1f} pp |",
        f"| Accepted lint-defect rate | {b['accepted_lint_fail_rate_pct']}% ({b['accepted_lint_fail_count']}) | {a['accepted_lint_fail_rate_pct']}% ({a['accepted_lint_fail_count']}) | {round(a['accepted_lint_fail_rate_pct'] - b['accepted_lint_fail_rate_pct'], 1):+.1f} pp |",
        f"| Mean WAEC quality score | {b['mean_quality_score']} | {a['mean_quality_score']} | {round((a['mean_quality_score'] or 0) - (b['mean_quality_score'] or 0), 2):+.2f} |",
        f"| Mean critical-thinking score | {b['mean_critical_thinking_score']} | {a['mean_critical_thinking_score']} | {round((a['mean_critical_thinking_score'] or 0) - (b['mean_critical_thinking_score'] or 0), 2):+.2f} |",
        f"| Mean Bloom score | {b['mean_bloom_score']} | {a['mean_bloom_score']} | {round((a['mean_bloom_score'] or 0) - (b['mean_bloom_score'] or 0), 2):+.2f} |",
        f"| Median stem words | {b['median_stem_words']} | {a['median_stem_words']} | {round((a['median_stem_words'] or 0) - (b['median_stem_words'] or 0), 1):+.1f} |",
        f"| Mean option balance ratio | {b['mean_option_balance_ratio']} | {a['mean_option_balance_ratio']} | {round((a['mean_option_balance_ratio'] or 0) - (b['mean_option_balance_ratio'] or 0), 2):+.2f} |",
        f"| Math checker counts | `{b['math_checker']}` | `{a['math_checker']}` | — |",
        f"| Raw lint errors | `{b['raw_lint_errors']}` | `{a['raw_lint_errors']}` | — |",
        f"| Raw lint warnings | `{b['raw_lint_warnings']}` | `{a['raw_lint_warnings']}` | — |",
        "",
        "## By Class Band",
        "",
        "| Band | n | Raw Lint Fail (B→A) | Acc Lint Fail (B→A) | Quality (B→A) | Crit Think (B→A) | Stem Words (B→A) | Tokens (B→A) |",
        "| --- | ---: | --- | --- | --- | --- | --- | --- |",
    ]
    for band, d in summary["by_band"].items():
        bd, ad = d["before"], d["after"]
        md_lines.append(
            f"| `{band}` | {bd['calls']} | "
            f"{bd['raw_lint_fail_rate_pct']}% → {ad['raw_lint_fail_rate_pct']}% | "
            f"{bd['accepted_lint_fail_rate_pct']}% → {ad['accepted_lint_fail_rate_pct']}% | "
            f"{bd['mean_quality_score']} → {ad['mean_quality_score']} | "
            f"{bd['mean_critical_thinking_score']} → {ad['mean_critical_thinking_score']} | "
            f"{bd['median_stem_words']} → {ad['median_stem_words']} | "
            f"{bd['avg_approx_prompt_tokens']} → {ad['avg_approx_prompt_tokens']} |"
        )

    md_lines.extend([
        "",
        "## By Subject",
        "",
        "| Subject | n | Raw Lint Fail (B→A) | Acc Lint Fail (B→A) | Quality (B→A) | Crit Think (B→A) | Stem Words (B→A) |",
        "| --- | ---: | --- | --- | --- | --- | --- |",
    ])
    for subj, d in summary["by_subject"].items():
        bd, ad = d["before"], d["after"]
        md_lines.append(
            f"| `{subj}` | {bd['calls']} | "
            f"{bd['raw_lint_fail_rate_pct']}% → {ad['raw_lint_fail_rate_pct']}% | "
            f"{bd['accepted_lint_fail_rate_pct']}% → {ad['accepted_lint_fail_rate_pct']}% | "
            f"{bd['mean_quality_score']} → {ad['mean_quality_score']} | "
            f"{bd['mean_critical_thinking_score']} → {ad['mean_critical_thinking_score']} | "
            f"{bd['median_stem_words']} → {ad['median_stem_words']} |"
        )
    (output_dir / "automated_summary.md").write_text("\n".join(md_lines) + "\n", encoding="utf-8")

    # Build curated side-by-side markdown covering diverse bands & subjects (up to 18 pairs)
    picked: list[dict] = []
    seen_buckets = set()
    for r in results:
        if r["before"]["accepted_questions"] and r["after"]["accepted_questions"]:
            key = (r["band_bucket"], r["subject_name"])
            if key not in seen_buckets and len(picked) < 18:
                seen_buckets.add(key)
                picked.append(r)

    sbs_lines = [
        "# Side-by-Side Sample Questions (BEFORE vs AFTER)",
        "",
        f"Showing {len(picked)} paired indicator samples across bands and subjects.",
        "",
    ]
    for r in picked:
        bq = r["before"]["accepted_questions"][0]["question"]
        aq = r["after"]["accepted_questions"][0]["question"]
        bm = r["before"]["accepted_questions"][0]["metrics"]
        am = r["after"]["accepted_questions"][0]["metrics"]
        sbs_lines.extend([
            f"## {r['level_name']} · {r['subject_name']} · `{r['indicator_code']}` ({r['difficulty']}, Bloom {r['bloom_level']})",
            f"*{r['context']['indicator']['description'][:220]}*",
            "",
            f"### BEFORE (`module={r['before']['subject_module_used']}`, `band=None`, `words={bm['stem_words']}`, `lint_ok={bm['lint_ok']}`, `waec={bm['waec'].get('quality_score')}`)",
            f"**Q:** {bq['question_text']}",
            f"- **A)** {bq['options']['A']}",
            f"- **B)** {bq['options']['B']}",
            f"- **C)** {bq['options']['C']}",
            f"- **D)** {bq['options']['D']}",
            f"- **Key:** `{bq['correct_answer']}` — {bq['explanation']}",
            "",
            f"### AFTER (`module={r['after']['subject_module_used']}`, `band={r['after']['class_band_injected']}`, `words={am['stem_words']}`, `lint_ok={am['lint_ok']}`, `waec={am['waec'].get('quality_score')}`)",
            f"**Q:** {aq['question_text']}",
            f"- **A)** {aq['options']['A']}",
            f"- **B)** {aq['options']['B']}",
            f"- **C)** {aq['options']['C']}",
            f"- **D)** {aq['options']['D']}",
            f"- **Key:** `{aq['correct_answer']}` — {aq['explanation']}",
            "",
            "---",
            "",
        ])
    (output_dir / "sample_side_by_side.md").write_text("\n".join(sbs_lines), encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Live paired A/B prompt verification benchmark.")
    parser.add_argument("--limit", type=int, default=0, help="Limit number of indicators (0 = all).")
    parser.add_argument("--focused", action="store_true", help="Run the 24-indicator focused v2 suite.")
    parser.add_argument("--quantity", type=int, default=3, help="Questions per indicator per arm.")
    parser.add_argument("--workers", type=int, default=4, help="Concurrent indicator workers.")
    parser.add_argument("--resume", action="store_true", help="Resume from existing ab_results.json.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="Output directory.")
    args = parser.parse_args()

    args.output.mkdir(parents=True, exist_ok=True)
    results_path = args.output / "ab_results.json"

    head_templates = load_head_templates()
    selected = select_indicators(focused=args.focused)
    if args.limit and args.limit > 0:
        selected = selected[: args.limit]

    existing_by_id: dict[int, dict[str, Any]] = {}
    if args.resume and results_path.is_file():
        saved = json.loads(results_path.read_text(encoding="utf-8"))
        for r in saved:
            if not r["before"]["error"] and not r["after"]["error"]:
                existing_by_id[r["indicator_id"]] = r

    todo = [e for e in selected if e["indicator_id"] not in existing_by_id]
    print(
        f"Selected {len(selected)} indicators ({len(existing_by_id)} cached, {len(todo)} to run) "
        f"| quantity={args.quantity}/arm | workers={args.workers}"
    )

    all_results: list[dict[str, Any]] = list(existing_by_id.values())
    save_lock = threading.Lock()

    def process_entry(entry: dict[str, Any]) -> dict[str, Any]:
        # Alternate arm call order to cancel any time-of-day/provider drift
        if entry["pair_index"] % 2 == 1:
            before = run_single_arm(entry, arm="before", quantity=args.quantity, head_templates=head_templates)
            after = run_single_arm(entry, arm="after", quantity=args.quantity, head_templates=head_templates)
        else:
            after = run_single_arm(entry, arm="after", quantity=args.quantity, head_templates=head_templates)
            before = run_single_arm(entry, arm="before", quantity=args.quantity, head_templates=head_templates)
        return {**entry, "before": before, "after": after}

    if todo:
        with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            futs = {pool.submit(process_entry, e): e for e in todo}
            done = 0
            for fut in as_completed(futs):
                done += 1
                res = fut.result()
                with save_lock:
                    all_results.append(res)
                    all_results.sort(key=lambda x: x["pair_index"])
                    results_path.write_text(
                        json.dumps(all_results, indent=2, ensure_ascii=False), encoding="utf-8"
                    )
                b = res["before"]
                a = res["after"]
                print(
                    f"[{done:2d}/{len(todo)}] {res['level_name']:8s} | {res['subject_name']:28s} | "
                    f"B:{b['accepted_count']}/{b['raw_count']} (err={bool(b['error'])}, {b['approx_prompt_tokens']}tok) | "
                    f"A:{a['accepted_count']}/{a['raw_count']} (err={bool(a['error'])}, {a['approx_prompt_tokens']}tok)"
                )

    all_results.sort(key=lambda x: x["pair_index"])
    results_path.write_text(json.dumps(all_results, indent=2, ensure_ascii=False), encoding="utf-8")
    write_summary_and_samples(args.output, all_results)
    print(f"\nSaved results to: {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
