"""Load and render editable AI prompt templates for the lessons app."""

import re
from functools import lru_cache
from pathlib import Path


PROMPT_TEMPLATE_DIR = Path(__file__).with_name('prompt_templates')
_PLACEHOLDER_RE = re.compile(r'\[\[([A-Z][A-Z0-9_]*)\]\]')


@lru_cache(maxsize=64)
def _read_prompt_template(template_name):
    """Read a UTF-8 prompt template, caching its source for the process lifetime."""
    relative_path = Path(template_name)
    if relative_path.is_absolute() or relative_path.suffix != '.txt' or '..' in relative_path.parts:
        raise ValueError('Prompt templates must be relative .txt paths inside prompt_templates/.')

    template_path = (PROMPT_TEMPLATE_DIR / relative_path).resolve()
    try:
        template_path.relative_to(PROMPT_TEMPLATE_DIR.resolve())
    except ValueError as exc:
        raise ValueError('Prompt template path escapes prompt_templates/.') from exc

    return template_path.read_text(encoding='utf-8')


def read_prompt_text(template_name):
    """Load a static prompt fragment such as shared pedagogy guidance."""
    return _read_prompt_template(template_name)


def render_prompt(template_name, values):
    """Substitute named ``[[PLACEHOLDER]]`` tokens without touching JSON braces."""
    template = _read_prompt_template(template_name)
    missing = set(_PLACEHOLDER_RE.findall(template)) - set(values)
    if missing:
        raise ValueError(
            f'Missing values for {template_name}: {", ".join(sorted(missing))}'
        )
    return _PLACEHOLDER_RE.sub(
        lambda match: str(values[match.group(1)]), template,
    )
