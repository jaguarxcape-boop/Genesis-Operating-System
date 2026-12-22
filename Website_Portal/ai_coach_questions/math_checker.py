"""
Code-based arithmetic checker for objective Mathematics questions.

Uses Python's ``ast`` and ``fractions.Fraction`` to evaluate simple arithmetic
expressions without ``eval()`` or third-party dependencies. Anything ambiguous
(word problems, algebra with variables, geometry, non-numeric options) returns
``status='not_checkable'`` rather than guessing.
"""

from __future__ import annotations

import ast
from dataclasses import dataclass, field
from fractions import Fraction
import math
import re
from typing import Mapping


_MAX_ABS_EXPONENT = 20
_MAX_BASE_FOR_LARGE_EXP = 10_000
_MAX_BIT_LENGTH = 500
_MAX_EXPRESSION_LENGTH = 200
_MAX_AST_NODES = 120

_LEADING_DIRECTIVE_RE = re.compile(
    r'^\s*(?:'
    r'find\s+the\s+value\s+of'
    r'|what\s+is\s+the\s+value\s+of'
    r'|what\s+is'
    r'|work\s+out'
    r'|calculate'
    r'|evaluate'
    r'|simplify'
    r'|compute'
    r'|determine'
    r'|solve'
    r'|find'
    r')\b\s*:?\s*',
    re.IGNORECASE,
)

_TRAILING_BLANK_RE = re.compile(r'(?:\s*=\s*(?:\?|_{2,}|\.{3,})?|\s*[?.])\s*$')
_LATEX_FRAC_RE = re.compile(r'\\d?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}')
_MIXED_LATEX_RE = re.compile(
    r'(?<![/\d])(\d+)\s*\\d?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}'
)
_MIXED_NUMBER_RE = re.compile(r'(?<![/\d.])(\d+)\s+(\d+)\s*/\s*(\d+)(?![/\d.])')
_PERCENT_OF_RE = re.compile(r'(\d+(?:\.\d+)?)\s*%\s+of\s+', re.IGNORECASE)
_FRAC_OF_RE = re.compile(
    r'(\(\s*\d+(?:\s*\+\s*\(\s*\d+\s*/\s*\d+\s*\))?\s*\)|\d+\s*/\s*\d+)\s+of\s+',
    re.IGNORECASE,
)
_STANDALONE_PERCENT_RE = re.compile(r'(\d+(?:\.\d+)?)\s*%')
_THOUSANDS_COMMA_RE = re.compile(r'(?<=\d),(?=\d{3}\b)')

_UNIT_PREFIXES = (
    'gh₵', 'ghs', 'ghc', '₵', '$', '£', '€',
)
_UNIT_SUFFIX_RE = re.compile(
    r'\s*(?:'
    r'sq\.?\s*(?:cm|mm|km|m|ft|in)'
    r'|cubic\s*(?:cm|mm|km|m)'
    r'|(?:cm|mm|km|m|ft|in)\s*[²³23]?'
    r'|kg|mg|g|ml|l|litres?|liters?'
    r'|seconds?|secs?|s|minutes?|mins?|min|hours?|hrs?|hr|days?|weeks?|years?'
    r'|degrees?|deg|°'
    r'|cedis?|pesewas?'
    r')\s*$',
    re.IGNORECASE,
)


@dataclass
class MathCheckResult:
    """Outcome of checking one objective question with deterministic maths."""

    status: str  # 'verified' | 'mismatch' | 'not_checkable'
    computed_value: Fraction | None = None
    computed_display: str = ''
    expression: str = ''
    matched_options: list[str] = field(default_factory=list)
    expected_answer: str | None = None
    worked_steps: list[str] = field(default_factory=list)


def is_math_subject(subject: str | None) -> bool:
    """Return True when the subject name refers to Mathematics."""
    return 'math' in (subject or '').casefold()


_CONTROL_LATEX_REPAIRS = (
    (re.compile(r'\x08ullet\b'), r'\\circ'),
    (re.compile(r'\\ullet\b'), r'\\circ'),
    (re.compile(r'\x0crac(?=\s*\{)'), r'\\frac'),
    (re.compile(r'\x09imes\b'), r'\\times'),
    (re.compile(r'\x09heta\b'), r'\\theta'),
    (re.compile(r'\x09frac(?=\s*\{)'), r'\\tfrac'),
    (re.compile(r'\x09an\b'), r'\\tan'),
    (re.compile(r'\x09ext(?=\s*\{)'), r'\\text'),
    (re.compile(r'\x0dight\b'), r'\\right'),
    (re.compile(r'\x0dho\b'), r'\\rho'),
    (re.compile(r'\x0aabla\b'), r'\\nabla'),
    (re.compile(r'\x0aeq\b'), r'\\neq'),
)
_ANGLE_BULLET_RE = re.compile(r'(\d+)\s*\^\s*(?:\{\s*(?:\\bullet|\\ullet|o)\s*\}|(?:\\bullet|\\ullet|o)\b)')
_STRAY_CONTROL_RE = re.compile(r'[\x08\x0c]')


def repair_corrupted_latex(raw: str) -> str:
    """Repair LaTeX commands corrupted by JSON escape decoding (e.g. \\b -> \\x08)."""
    if not isinstance(raw, str) or not raw:
        return raw
    text = raw
    for pattern, replacement in _CONTROL_LATEX_REPAIRS:
        text = pattern.sub(replacement, text)
    text = _ANGLE_BULLET_RE.sub(r'\1^\\circ', text)
    text = _STRAY_CONTROL_RE.sub('', text)
    return text


def repair_question_latex(question: dict) -> dict:
    """Return a copy of a generated question dict with repaired LaTeX strings."""
    if not isinstance(question, dict):
        return question
    updated = dict(question)
    for field in ('question_text', 'correct_answer', 'explanation', 'solution', 'hint', 'marking_guide'):
        if isinstance(updated.get(field), str):
            updated[field] = repair_corrupted_latex(updated[field])
    if isinstance(updated.get('options'), dict):
        updated['options'] = {
            k: repair_corrupted_latex(v) if isinstance(v, str) else v
            for k, v in updated['options'].items()
        }
    return updated


def _normalize_latex_and_symbols(raw: str) -> str:
    text = raw.strip()
    text = text.replace('$', '')
    text = text.replace('\\left', '').replace('\\right', '')
    text = text.replace('\\,', '').replace('\\!', '').replace('\\;', ' ').replace('\\:', ' ')
    text = text.replace('\\times', '*').replace('\\cdot', '*').replace('\\div', '/')
    text = text.replace('×', '*').replace('·', '*').replace('÷', '/')
    text = text.replace('−', '-').replace('–', '-').replace('—', '-')
    text = text.replace('[', '(').replace(']', ')')
    text = _THOUSANDS_COMMA_RE.sub('', text)

    # Convert mixed LaTeX fractions first (e.g. 2\frac{1}{2} -> (2+((1)/(2)))).
    for _ in range(4):
        updated = _MIXED_LATEX_RE.sub(r'(\1+((\2)/(\3)))', text)
        if updated == text:
            break
        text = updated

    # Convert remaining \frac{a}{b} -> ((a)/(b)) including simple nesting.
    for _ in range(6):
        updated = _LATEX_FRAC_RE.sub(r'((\1)/(\2))', text)
        if updated == text:
            break
        text = updated

    text = text.replace('{', '(').replace('}', ')')
    text = text.replace('^', '**')
    return text.strip()


def _prepare_arithmetic_text(raw: str) -> str:
    text = _normalize_latex_and_symbols(raw)
    text = _MIXED_NUMBER_RE.sub(r'(\1+((\2)/(\3)))', text)
    text = _PERCENT_OF_RE.sub(r'((\1)/100)*', text)
    text = _STANDALONE_PERCENT_RE.sub(r'((\1)/100)', text)
    text = _FRAC_OF_RE.sub(r'(\1)*', text)
    return text.strip()


def _fraction_within_limits(value: Fraction) -> bool:
    return (
        value.numerator.bit_length() <= _MAX_BIT_LENGTH
        and value.denominator.bit_length() <= _MAX_BIT_LENGTH
    )


def _eval_ast_node(node: ast.AST) -> Fraction | None:
    if isinstance(node, ast.Expression):
        return _eval_ast_node(node.body)

    if isinstance(node, ast.Constant):
        if isinstance(node.value, bool):
            return None
        if isinstance(node.value, int):
            value = Fraction(node.value)
            return value if _fraction_within_limits(value) else None
        if isinstance(node.value, float):
            if not math.isfinite(node.value):
                return None
            value = Fraction(str(node.value))
            return value if _fraction_within_limits(value) else None
        return None

    if isinstance(node, ast.UnaryOp):
        operand = _eval_ast_node(node.operand)
        if operand is None:
            return None
        if isinstance(node.op, ast.UAdd):
            return operand
        if isinstance(node.op, ast.USub):
            return -operand
        return None

    if isinstance(node, ast.BinOp):
        left = _eval_ast_node(node.left)
        right = _eval_ast_node(node.right)
        if left is None or right is None:
            return None

        if isinstance(node.op, ast.Add):
            result = left + right
        elif isinstance(node.op, ast.Sub):
            result = left - right
        elif isinstance(node.op, ast.Mult):
            result = left * right
        elif isinstance(node.op, ast.Div):
            if right == 0:
                return None
            result = left / right
        elif isinstance(node.op, ast.Pow):
            if right.denominator != 1:
                return None
            exponent = int(right.numerator)
            if abs(exponent) > _MAX_ABS_EXPONENT:
                return None
            if abs(exponent) > 4 and (
                abs(left.numerator) > _MAX_BASE_FOR_LARGE_EXP
                or abs(left.denominator) > _MAX_BASE_FOR_LARGE_EXP
            ):
                return None
            if left == 0 and exponent < 0:
                return None
            try:
                result = left ** exponent
            except (OverflowError, ZeroDivisionError, ValueError):
                return None
        else:
            return None

        return result if _fraction_within_limits(result) else None

    return None


def safe_eval_expression(expr: str) -> Fraction | None:
    """Safely evaluate a pure arithmetic expression into an exact Fraction."""
    if not isinstance(expr, str):
        return None
    cleaned = _prepare_arithmetic_text(expr)
    if not cleaned or len(cleaned) > _MAX_EXPRESSION_LENGTH:
        return None
    # Reject anything containing letters, quotes, semicolons, underscores, etc.
    if not re.fullmatch(r'[\d\s+\-*/().]+', cleaned):
        return None

    try:
        tree = ast.parse(cleaned, mode='eval')
    except (SyntaxError, ValueError, RecursionError):
        return None

    if sum(1 for _ in ast.walk(tree)) > _MAX_AST_NODES:
        return None

    return _eval_ast_node(tree)


def _strip_units(text: str) -> str:
    cleaned = text.strip()
    lowered = cleaned.casefold()
    for prefix in _UNIT_PREFIXES:
        if lowered.startswith(prefix):
            cleaned = cleaned[len(prefix):].strip()
            break
    # Strip trailing currency/unit only when preceded by a digit, %, or closing bracket.
    if re.search(r'[\d%)}]\s*[a-zA-Z°²³]', cleaned):
        cleaned = _UNIT_SUFFIX_RE.sub('', cleaned).strip()
    return cleaned


def _parse_numeric_option_meta(option_text: str) -> tuple[Fraction, bool] | None:
    if not isinstance(option_text, str):
        return None
    raw = option_text.strip()
    if not raw:
        return None

    # Normalize symbols/LaTeX first so "$1\frac{5}{12}$" becomes "(1+((5)/(12)))".
    text = raw.replace('$', '').strip()
    is_percent = bool(re.search(r'%\s*$', text))
    without_units = _strip_units(text)
    if without_units.endswith('%'):
        is_percent = True
    # Only allow simple numeric values/fractions/mixed numbers/powers in options.
    value = safe_eval_expression(without_units)
    if value is None:
        return None
    return value, is_percent


def parse_numeric_option(option_text: str) -> Fraction | None:
    """Parse a multiple-choice option into an exact Fraction, or None."""
    parsed = _parse_numeric_option_meta(option_text)
    return parsed[0] if parsed is not None else None


def extract_arithmetic_expression(question_text: str) -> str | None:
    """
    Extract a standalone arithmetic expression from a short question stem.

    Returns ``None`` for word problems, algebra with unknowns, equations,
    inequalities, or anything ambiguous.
    """
    if not isinstance(question_text, str):
        return None
    text = question_text.strip()
    if not text or len(text) > 260:
        return None

    # Reject rounding/estimation instructions that alter exact numeric matching.
    if re.search(r'\b(?:round|nearest|estimate|approx(?:imate(?:ly)?)?|decimal\s+places?|significant\s+figures?)\b', text, re.IGNORECASE):
        return None

    stripped = _LEADING_DIRECTIVE_RE.sub('', text, count=1).strip()
    stripped = _TRAILING_BLANK_RE.sub('', stripped).strip()
    if not stripped:
        return None

    # Reject equations, inequalities, and comparisons.
    if any(ch in stripped for ch in ('=', '<', '>', '≤', '≥', '≠', '?')):
        return None

    prepared = _prepare_arithmetic_text(stripped)
    if not prepared or not re.fullmatch(r'[\d\s+\-*/().]+', prepared):
        return None
    if not re.search(r'\d', prepared):
        return None
    # Require at least one operator so bare numbers aren't "evaluated".
    if not re.search(r'[+\-*/]', prepared):
        return None

    return stripped


def format_fraction(value: Fraction) -> str:
    """Format a Fraction cleanly for learner-facing worked steps."""
    if value.denominator == 1:
        return str(value.numerator)

    exact = f'{value.numerator}/{value.denominator}'
    approx = float(value)
    approx_str = f'{approx:.4f}'.rstrip('0').rstrip('.')

    if abs(value.numerator) > value.denominator:
        sign = '-' if value < 0 else ''
        whole, rem = divmod(abs(value.numerator), value.denominator)
        return f'{exact} ({sign}{whole} {rem}/{value.denominator}, ≈ {approx_str})'
    return f'{exact} (≈ {approx_str})'


def _values_match(option_value: Fraction, computed: Fraction, tolerance: float) -> bool:
    if option_value == computed:
        return True
    diff = abs(float(option_value - computed))
    scale = max(1.0, abs(float(computed)))
    return diff <= tolerance * scale


def check_math_question(
    question_text: str,
    options: Mapping[str, str],
    correct_answer: str,
    *,
    tolerance: float = 1e-3,
) -> MathCheckResult:
    """
    Deterministically check an objective arithmetic question.

    Returns ``MathCheckResult`` with status:
    - ``'verified'``: exactly one option matches and it is ``correct_answer``
    - ``'mismatch'``: matched options do not equal ``[correct_answer]``
    - ``'not_checkable'``: expression or any option cannot be safely parsed
    """
    if not isinstance(options, Mapping) or not options:
        return MathCheckResult(status='not_checkable')

    expression = extract_arithmetic_expression(question_text)
    if not expression:
        return MathCheckResult(status='not_checkable')

    computed = safe_eval_expression(expression)
    if computed is None:
        return MathCheckResult(status='not_checkable', expression=expression)

    parsed_options: dict[str, tuple[Fraction, bool]] = {}
    for key, text in options.items():
        parsed = _parse_numeric_option_meta(text)
        if parsed is None:
            return MathCheckResult(status='not_checkable', expression=expression)
        parsed_options[str(key)] = parsed

    percent_flags = {flag for _, flag in parsed_options.values()}
    # Avoid ambiguous mixing of percentages and plain numbers unless the stem
    # itself contains a percentage.
    if len(percent_flags) > 1 and '%' not in expression:
        return MathCheckResult(status='not_checkable', expression=expression)

    matched = [
        key for key, (value, _) in parsed_options.items()
        if _values_match(value, computed, tolerance)
    ]
    display = format_fraction(computed)
    display_expr = expression.replace('$', '').strip()
    steps = [
        f'Expression: {display_expr}',
        f'Exact calculated result: {display}',
    ]

    if matched == [str(correct_answer)]:
        opt_text = options.get(correct_answer, '')
        steps.append(f'Matches Option {correct_answer} ({opt_text}).')
        return MathCheckResult(
            status='verified',
            computed_value=computed,
            computed_display=display,
            expression=display_expr,
            matched_options=matched,
            expected_answer=str(correct_answer),
            worked_steps=steps,
        )

    expected = matched[0] if len(matched) == 1 else None
    if expected is not None:
        steps.append(
            f'Matches Option {expected} ({options.get(expected, "")}), '
            f'not Option {correct_answer}.'
        )
    elif not matched:
        steps.append('None of the listed options match the calculated value.')
    else:
        steps.append(f'Multiple options match the calculated value: {", ".join(matched)}.')

    return MathCheckResult(
        status='mismatch',
        computed_value=computed,
        computed_display=display,
        expression=display_expr,
        matched_options=matched,
        expected_answer=expected,
        worked_steps=steps,
    )
