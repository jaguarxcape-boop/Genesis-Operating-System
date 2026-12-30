"""
question_balancer.py — Silent, deterministic balancing for multiple-choice questions.

Ensures that multiple-choice options (A, B, C, D) have an evenly spread
distribution of correct answers across any generated batch, eliminating
the cognitive & LLM "middle bias" (where B and C are disproportionately selected).
"""

import random
import re
from typing import Any, Dict, List, Optional, Sequence, Tuple


# Regex pattern to identify self-referential options that cannot safely be shuffled
_SELF_REFERENTIAL_RE = re.compile(
    r'\b(?:all|none)\s+of\s+the\s+above\b|'
    r'\bboth\s+[A-D]\s+and\s+[A-D]\b|'
    r'\bneither\s+[A-D]\s+nor\s+[A-D]\b|'
    r'\boptions?\s+[A-D]\s+(?:and|or)\s+[A-D]\b',
    re.IGNORECASE,
)


class QuestionBalancer:
    """
    Service to balance answer keys uniformly across batches of multiple-choice questions.
    """

    DEFAULT_KEYS: Tuple[str, ...] = ('A', 'B', 'C', 'D')

    @classmethod
    def calculate_quotas(
        cls,
        total: int,
        keys: Sequence[str] = DEFAULT_KEYS,
        existing_counts: Optional[Dict[str, int]] = None,
    ) -> Dict[str, int]:
        """
        Calculate the exact number of times each key should appear as the correct answer.

        When ``existing_counts`` is omitted, guarantees ``max(quotas) - min(quotas) <= 1``.
        When ``existing_counts`` is supplied (e.g. continuing a partial batch), allocates
        new quotas via water-filling so the combined distribution ``existing + new`` is
        as uniform as possible.
        """
        if total <= 0 or not keys:
            return {k: 0 for k in keys}

        if existing_counts:
            base_counts = {
                k: max(0, int(existing_counts.get(k, 0) or 0))
                for k in keys
            }
            if any(base_counts.values()):
                quotas = {k: 0 for k in keys}
                for _ in range(total):
                    min_val = min(base_counts[k] + quotas[k] for k in keys)
                    tied = [k for k in keys if base_counts[k] + quotas[k] == min_val]
                    chosen = random.choice(tied)
                    quotas[chosen] += 1
                return quotas

        num_keys = len(keys)
        base = total // num_keys
        rem = total % num_keys

        quotas = {k: base for k in keys}
        # Randomly allocate the remainder across keys
        for k in random.sample(list(keys), rem):
            quotas[k] += 1

        return quotas

    @classmethod
    def generate_balanced_sequence(
        cls,
        total: int,
        keys: Sequence[str] = DEFAULT_KEYS,
        max_run: int = 2,
        existing_counts: Optional[Dict[str, int]] = None,
    ) -> List[str]:
        """
        Generate a sequence of target correct keys of length `total`
        such that counts are uniform (within 1, accounting for any
        `existing_counts`) and no key appears more than `max_run` times
        consecutively.
        """
        if total <= 0 or not keys:
            return []

        quotas = cls.calculate_quotas(
            total, keys=keys, existing_counts=existing_counts
        )
        pool: List[str] = []
        for k in keys:
            pool.extend([k] * quotas[k])

        if total <= max_run:
            random.shuffle(pool)
            return pool

        # Attempt up to 100 constrained shuffles to avoid runs > max_run
        for _ in range(100):
            random.shuffle(pool)
            has_long_run = False
            for i in range(len(pool) - max_run):
                # Check if elements from i to i + max_run are all identical
                window = pool[i : i + max_run + 1]
                if all(item == window[0] for item in window):
                    has_long_run = True
                    break

            if not has_long_run:
                return pool

        # If strict max_run could not be met in 100 tries (very rare),
        # return the shuffled pool as fallback
        return pool

    @classmethod
    def is_balanceable(
        cls,
        question: Any,
        keys: Sequence[str] = DEFAULT_KEYS,
    ) -> bool:
        """Return True if a question has standard non-self-referential options."""
        if not isinstance(question, dict):
            return False
        expected_keys_set = set(keys)
        options = question.get('options')
        correct_answer = question.get('correct_answer')
        return (
            isinstance(options, dict)
            and set(options.keys()) == expected_keys_set
            and correct_answer in expected_keys_set
            and not cls.has_self_referential_options(options)
        )

    @classmethod
    def remap_single_question_to_key(
        cls,
        question: Dict[str, Any],
        target_key: str,
        keys: Sequence[str] = DEFAULT_KEYS,
    ) -> Dict[str, Any]:
        """
        Shuffle a single MCQ's options so the correct option lands on ``target_key``
        and rewrite any answer-letter references in ``explanation``.

        Self-referential or non-standard questions are returned untouched.
        """
        if not cls.is_balanceable(question, keys=keys) or target_key not in set(keys):
            return question

        original_options = question['options']
        old_correct_key = question['correct_answer']

        correct_text = original_options[old_correct_key]
        distractors = [
            text
            for k, text in original_options.items()
            if k != old_correct_key
        ]
        random.shuffle(distractors)

        new_options: Dict[str, Any] = {}
        distractor_idx = 0
        for k in keys:
            if k == target_key:
                new_options[k] = correct_text
            else:
                new_options[k] = distractors[distractor_idx]
                distractor_idx += 1

        question['options'] = new_options
        question['correct_answer'] = target_key

        if 'explanation' in question and isinstance(question['explanation'], str):
            question['explanation'] = cls.sanitize_explanation(
                question['explanation'], old_correct_key, target_key
            )

        return question

    @classmethod
    def has_self_referential_options(cls, options: Dict[str, Any]) -> bool:
        """
        Check if any option in the question contains text like 'All of the above'
        or 'Both A and B' which would become logically incorrect if options are moved.
        """
        if not isinstance(options, dict):
            return False

        for opt_text in options.values():
            if isinstance(opt_text, str) and _SELF_REFERENTIAL_RE.search(opt_text):
                return True

        return False

    @classmethod
    def sanitize_explanation(
        cls, explanation: str, old_key: str, new_key: str
    ) -> str:
        """
        If the original AI-generated explanation referenced the previous letter
        (e.g., 'Option B is correct because...'), update the letter reference
        to match the new target key.
        """
        if not explanation or old_key == new_key:
            return explanation

        sanitized = explanation

        # Replace 'Option B' / 'Choice B' -> 'Option A'
        sanitized = re.sub(
            rf'\b(Option|Choice)\s+{re.escape(old_key)}\b',
            rf'\g<1> {new_key}',
            sanitized,
            flags=re.IGNORECASE,
        )

        # Replace 'answer is B' / 'choice is B' -> 'answer is A'
        sanitized = re.sub(
            rf'\b(answer|choice)\s+is\s+{re.escape(old_key)}\b',
            rf'\g<1> is {new_key}',
            sanitized,
            flags=re.IGNORECASE,
        )

        # Replace 'B is correct' / 'B is the correct answer' -> 'A is correct'
        sanitized = re.sub(
            rf'\b{re.escape(old_key)}\s+is\s+(the\s+correct\s+(?:answer|choice)|correct)\b',
            rf'{new_key} is \g<1>',
            sanitized,
            flags=re.IGNORECASE,
        )

        return sanitized

    @classmethod
    def balance_batch(
        cls,
        questions: List[Dict[str, Any]],
        keys: Sequence[str] = DEFAULT_KEYS,
        max_run: int = 2,
    ) -> List[Dict[str, Any]]:
        """
        Balance an entire batch of questions.
        Modifies and returns the question dictionaries with options and correct_answer
        evenly spread across the keys.
        """
        if not questions or not isinstance(questions, list):
            return questions

        # Separate questions into balanceable and unbalanceable (self-referential or non-standard)
        balanceable_indices: List[int] = [
            idx for idx, q in enumerate(questions)
            if cls.is_balanceable(q, keys=keys)
        ]

        total_balanceable = len(balanceable_indices)
        if total_balanceable == 0:
            return questions

        # Generate target keys for the balanceable questions
        target_keys = cls.generate_balanced_sequence(
            total_balanceable, keys=keys, max_run=max_run
        )

        # Remap each balanceable question
        for idx, target_key in zip(balanceable_indices, target_keys):
            cls.remap_single_question_to_key(questions[idx], target_key, keys=keys)

        return questions


def generate_balanced_sequence(
    total: int,
    keys: Sequence[str] = QuestionBalancer.DEFAULT_KEYS,
    max_run: int = 2,
    existing_counts: Optional[Dict[str, int]] = None,
) -> List[str]:
    """Pre-allocate a balanced sequence of target answer keys."""
    return QuestionBalancer.generate_balanced_sequence(
        total=total,
        keys=keys,
        max_run=max_run,
        existing_counts=existing_counts,
    )


def remap_single_question_to_key(
    question: Dict[str, Any],
    target_key: str,
    keys: Sequence[str] = QuestionBalancer.DEFAULT_KEYS,
) -> Dict[str, Any]:
    """Remap a single MCQ so its correct answer lands on ``target_key``."""
    return QuestionBalancer.remap_single_question_to_key(
        question=question,
        target_key=target_key,
        keys=keys,
    )
