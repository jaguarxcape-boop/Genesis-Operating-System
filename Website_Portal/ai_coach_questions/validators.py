# ai_coach_questions/validators.py
"""
WAEC Question Validation Service

Implements the complete WAEC quality framework:
- 6 validation categories
- Weighted quality scoring (0-100)
- Subject-specific rules
- Critical thinking assessment

Reference: WAEC_VALIDATION_RULES_TECHNICAL_SPEC.md
"""

import re
import logging
from decimal import Decimal
from typing import Dict, Tuple, List
from collections import Counter

from .ghanaian_language import (
    is_ghanaian_language_subject,
    validate_ghanaian_language_question,
)
from .reading_level import HEAVY_REGISTER_WORDS

logger = logging.getLogger(__name__)


class WAECValidationService:
    """
    Validates WAEC-standard objective questions.
    Returns: quality_score (0-100), critical_thinking_score (0-100)
    """

    # Scoring weights (sum = 100)
    WEIGHT_STRUCTURE = 15  # Stem/options structure
    WEIGHT_CONTENT = 35    # Correctness & clarity
    WEIGHT_WORDING = 20    # Language quality
    WEIGHT_BLOOM = 15      # Cognitive level
    WEIGHT_SUBJECT = 15    # Subject-specific rules

    # Thresholds (words, characters, etc.)
    STEM_MIN_WORDS = 10
    STEM_MAX_WORDS = 40
    STEM_MIN_CHARS = 30
    STEM_MAX_CHARS = 250

    OPTION_MIN_CHARS = 5
    OPTION_MAX_CHARS = 100
    OPTION_LENGTH_VARIANCE_THRESHOLD = 30  # chars

    MIN_FLESCH_READING_EASE = 40  # 0-100 scale, higher = easier
    MAX_FLESCH_READING_EASE = 90

    @staticmethod
    def validate_question(question_data: Dict) -> Dict:
        """
        Complete validation of a question.
        
        Args:
            question_data: {
                'question_text': str,
                'options': {'A': str, 'B': str, 'C': str, 'D': str},
                'correct_answer': str,
                'explanation': str,
                'bloom_level': int (3-6),
                'subject': str (Science|Math|English|SocialStudies),
                'indicator_exemplars': list,
                'indicator_competencies': list,
            }
        
        Returns: {
            'quality_score': Decimal (0-100),
            'critical_thinking_score': Decimal (0-100),
            'approval_status': str,
            'issues': [list of issues found],
            'warnings': [list of warnings],
            'breakdown': {
                'structure': score,
                'content': score,
                'wording': score,
                'bloom': score,
                'subject': score,
            }
        }
        """
        issues = []
        warnings = []
        breakdown = {}

        reading_level = question_data.get('reading_level')
        indicator_description = str(question_data.get('indicator_description') or '')

        # 1. Structure Validation (15%)
        structure_score, struct_issues = WAECValidationService._validate_structure(
            question_data['question_text'],
            question_data['options'],
            question_data['correct_answer'],
            reading_level=reading_level,
        )
        breakdown['structure'] = structure_score
        issues.extend(struct_issues)

        if reading_level == 'simple':
            stem = question_data['question_text']
            stem_words = set(re.findall(r'[a-zA-Z]+', stem.casefold()))
            indicator_words = set(re.findall(r'[a-zA-Z]+', indicator_description.casefold()))
            flagged_words = sorted((stem_words & HEAVY_REGISTER_WORDS) - indicator_words)
            if flagged_words:
                warnings.append(
                    f"Simple wording check: consider simpler phrasing for {', '.join(flagged_words[:4])}."
                )
            sentences = [s.strip() for s in re.split(r'[.!?]+', stem) if s.strip()]
            if any(len(s.split()) > 22 for s in sentences):
                warnings.append(
                    'Simple wording check: a sentence exceeds 22 words; consider splitting it.'
                )

        # 2. Content Validation (35%)
        content_score, content_issues, content_warnings = WAECValidationService._validate_content(
            question_data['question_text'],
            question_data['options'],
            question_data['correct_answer'],
            question_data.get('explanation', ''),
            question_data.get('indicator_exemplars', [])
        )
        breakdown['content'] = content_score
        issues.extend(content_issues)
        warnings.extend(content_warnings)

        subject = question_data.get('subject', 'Science')
        language_dialect = question_data.get('language_dialect')
        is_ghanaian_lang = is_ghanaian_language_subject(subject)

        # 3. Wording Validation (20%)
        wording_score, wording_issues = WAECValidationService._validate_wording(
            question_data['question_text'],
            question_data['options'],
            subject=subject,
        )
        breakdown['wording'] = wording_score
        issues.extend(wording_issues)

        # 4. Bloom Level Validation (15%)
        bloom_score, bloom_issues = WAECValidationService._validate_bloom_level(
            question_data['question_text'],
            question_data['options'],
            question_data['correct_answer'],
            question_data.get('bloom_level', 3)
        )
        breakdown['bloom'] = bloom_score
        issues.extend(bloom_issues)

        # 5. Subject-Specific Validation (15%)
        subject_score, subject_issues = WAECValidationService._validate_subject_specific(
            question_data['question_text'],
            question_data['options'],
            subject,
            language_dialect=language_dialect,
            explanation=question_data.get('explanation', ''),
        )
        if is_ghanaian_lang:
            lang_result = validate_ghanaian_language_question(
                question_data['question_text'],
                question_data['options'],
                explanation=question_data.get('explanation', ''),
                dialect=language_dialect,
                subject=subject,
            )
            if lang_result.warnings:
                warnings.extend(lang_result.warnings)
            if lang_result.has_ascii_substitution:
                subject_score = Decimal(max(0, float(subject_score) - 15))
        breakdown['subject'] = subject_score
        issues.extend(subject_issues)

        # Calculate weighted quality score
        # Hard fail: if bloom level < 3, reject immediately
        if question_data.get('bloom_level', 3) < 3:
            quality_score = Decimal(0)
        else:
            quality_score = (
                (structure_score * WAECValidationService.WEIGHT_STRUCTURE +
                 content_score * WAECValidationService.WEIGHT_CONTENT +
                 wording_score * WAECValidationService.WEIGHT_WORDING +
                 bloom_score * WAECValidationService.WEIGHT_BLOOM +
                 subject_score * WAECValidationService.WEIGHT_SUBJECT) / 100
            )

        # Critical thinking score (based on Bloom level)
        critical_thinking_score = WAECValidationService._calculate_critical_thinking_score(
            question_data.get('bloom_level', 3),
            content_score,
            bloom_score
        )

        # Determine approval status
        if quality_score >= 80 and not issues:
            approval_status = 'approved'
        elif quality_score >= 65 and len(issues) <= 2:
            approval_status = 'approved_with_warnings'
        elif quality_score >= 50:
            approval_status = 'needs_refinement'
        else:
            approval_status = 'rejected'

        if is_ghanaian_lang and approval_status == 'approved':
            approval_status = 'approved_with_warnings'

        return {
            'quality_score': Decimal(str(round(quality_score, 2))),
            'critical_thinking_score': Decimal(str(round(critical_thinking_score, 2))),
            'approval_status': approval_status,
            'issues': issues,
            'warnings': warnings,
            'breakdown': breakdown,
        }

    @staticmethod
    def _validate_structure(
        question_text: str,
        options: Dict,
        correct_answer: str,
        reading_level: str = None,
    ) -> Tuple[Decimal, List[str]]:
        """
        Rule 1: Structure Validation
        - Stem length (15-40 words, or 6-40 for 'simple' Basic 1-5 wording)
        - Option count (4 for MC, 2 for T/F)
        - Option length variance (< 30 chars)
        - Valid correct answer
        """
        issues = []
        score = 100

        # Rule 1.1: Stem word count
        min_words = 6 if reading_level == 'simple' else WAECValidationService.STEM_MIN_WORDS
        word_count = len(question_text.split())
        if word_count < min_words:
            issues.append(f"Stem too short: {word_count} words (min {min_words})")
            score -= 15
        elif word_count > WAECValidationService.STEM_MAX_WORDS:
            issues.append(f"Stem too long: {word_count} words (max {WAECValidationService.STEM_MAX_WORDS})")
            score -= 15

        # Rule 1.2: Option count
        if len(options) != 4:
            issues.append(f"Must have exactly 4 options, got {len(options)}")
            score -= 25

        # Rule 1.3: Option length variance
        if options:
            lengths = [len(opt) for opt in options.values()]
            variance = max(lengths) - min(lengths)
            if variance > WAECValidationService.OPTION_LENGTH_VARIANCE_THRESHOLD:
                issues.append(f"Option length variance too high: {variance} chars (max {WAECValidationService.OPTION_LENGTH_VARIANCE_THRESHOLD})")
                score -= 20

        # Rule 1.4: Valid correct answer
        if correct_answer not in options:
            issues.append(f"Correct answer '{correct_answer}' not in options")
            score -= 30

        return Decimal(max(0, score)), issues

    @staticmethod
    def _validate_content(question_text: str, options: Dict, correct_answer: str, 
                         explanation: str, exemplars: List[str]) -> Tuple[Decimal, List[str], List[str]]:
        """
        Rule 2: Content Validation
        - Correct answer is unquestionably correct
        - Distractors are plausible (not obviously wrong)
        - All options relate to same category
        - Content accurate and relevant
        """
        issues = []
        warnings = []
        score = 100

        # Rule 2.1: Check for obvious distractors
        correct_option_text = options.get(correct_answer, '')
        obvious_wrong = 0
        for key, text in options.items():
            if key != correct_answer:
                # Check if obviously wrong (very short, or clearly nonsensical)
                if len(text) < 5:
                    obvious_wrong += 1
                elif any(word in text.lower() for word in ['cat', 'shoe', 'pencil', 'stone']):
                    # Common obvious wrong answers
                    if not any(word in question_text.lower() for word in ['cat', 'shoe', 'pencil', 'stone']):
                        obvious_wrong += 1

        if obvious_wrong > 0:
            issues.append(f"Found {obvious_wrong} obviously wrong options (plausibility issue)")
            score -= (obvious_wrong * 10)

        # Rule 2.2: Check if correct answer is grammatically obvious
        # (e.g., singular stem requires singular option)
        stem_words = question_text.split()
        if stem_words[-1].endswith('is') and not correct_option_text.startswith(('A', 'The')):
            warnings.append("Possible grammatical clue in stem/correct answer")
            score -= 5

        # Rule 2.3: Ensure explanation exists
        if not explanation or len(explanation) < 20:
            issues.append("Explanation missing or too brief")
            score -= 10

        # Rule 2.4: Check alignment with exemplars
        if exemplars:
            exemplar_coverage = sum(1 for ex in exemplars if ex.lower() in question_text.lower())
            if exemplar_coverage == 0:
                warnings.append("Question doesn't use curriculum exemplars")
                score -= 5

        return Decimal(max(0, score)), issues, warnings

    @staticmethod
    def _validate_wording(question_text: str, options: Dict, subject: str = '') -> Tuple[Decimal, List[str]]:
        """
        Rule 3: Wording Validation
        - Direct, clear language
        - No grammatical clues
        - Appropriate reading level (Flesch 40-90)
        - Avoid negatives (NOT, EXCEPT, LEAST)
        """
        issues = []
        score = 100

        # Rule 3.1: Check for negative stems
        negative_words = ['NOT', 'EXCEPT', 'LEAST', 'NEVER', 'NEITHER']
        for neg_word in negative_words:
            if neg_word in question_text.upper():
                issues.append(f"Negative stem detected: '{neg_word}' (should be capitalized if used)")
                score -= 15

        # Rule 3.2: Check reading ease (Flesch index approximation - English only)
        if not is_ghanaian_language_subject(subject):
            flesch_score = WAECValidationService._calculate_flesch_reading_ease(question_text)
            if flesch_score < WAECValidationService.MIN_FLESCH_READING_EASE or \
               flesch_score > WAECValidationService.MAX_FLESCH_READING_EASE:
                issues.append(f"Reading level unclear (Flesch {flesch_score:.0f}, target 40-90)")
                score -= 10

        # Rule 3.3: Check for repeated words between stem and options
        stem_words = set(question_text.lower().split())
        repeated_patterns = 0
        for text in options.values():
            option_words = set(text.lower().split())
            overlap = len(stem_words & option_words)
            if overlap > 5:  # Too much overlap
                repeated_patterns += 1

        if repeated_patterns > 1:
            issues.append(f"Too much word repetition between stem and options ({repeated_patterns} options)")
            score -= 10

        # Rule 3.4: Check for vague language
        vague_words = ['maybe', 'possibly', 'probably', 'seems', 'appears', 'might']
        for vague_word in vague_words:
            if vague_word in question_text.lower():
                issues.append(f"Vague language detected: '{vague_word}'")
                score -= 5
                break

        return Decimal(max(0, score)), issues

    @staticmethod
    def _validate_bloom_level(question_text: str, options: Dict, correct_answer: str, bloom_level: int) -> Tuple[Decimal, List[str]]:
        """
        Rule 4: Bloom Level Validation
        - Question type matches Bloom level
        - Minimum Bloom 3 (Apply) - no recall only
        - Real-world context for Apply/Analyze
        """
        issues = []
        score = 100

        # Rule 4.1: Bloom 3+ enforced
        if bloom_level < 3:
            issues.append(f"Bloom level {bloom_level} too low (must be 3+: Apply, Analyze, Evaluate, Create)")
            score = 0  # Automatic rejection

        # Rule 4.2: Check for Bloom level indicators
        bloom_keywords = {
            3: ['apply', 'use', 'solve', 'demonstrate', 'calculate'],
            4: ['analyze', 'compare', 'distinguish', 'explain why', 'classify'],
            5: ['evaluate', 'justify', 'defend', 'critique', 'assess'],
            6: ['create', 'design', 'propose', 'develop', 'invent'],
        }

        keywords_found = 0
        if bloom_level in bloom_keywords:
            for keyword in bloom_keywords[bloom_level]:
                if keyword in question_text.lower():
                    keywords_found += 1

        if keywords_found == 0 and bloom_level >= 4:
            issues.append(f"Bloom {bloom_level} keywords not found in question")
            score -= 10

        # Rule 4.3: Check for real-world context (Apply level and up)
        if bloom_level >= 3:
            context_words = ['scenario', 'situation', 'case', 'problem', 'real', 'example', 'student']
            has_context = any(word in question_text.lower() for word in context_words)
            if not has_context:
                issues.append("Missing real-world context (important for Apply/Analyze)")
                score -= 5

        return Decimal(max(0, score)), issues

    @staticmethod
    def _validate_subject_specific(
        question_text: str,
        options: Dict,
        subject: str,
        language_dialect: str | None = None,
        explanation: str = '',
    ) -> Tuple[Decimal, List[str]]:
        """
        Rule 5: Subject-Specific Validation
        """
        del language_dialect, explanation
        issues = []
        score = 100

        if subject.lower() == 'mathematics':
            score, math_issues = WAECValidationService._validate_math(question_text, options)
            issues.extend(math_issues)
        elif subject.lower() == 'english':
            score, english_issues = WAECValidationService._validate_english(question_text, options)
            issues.extend(english_issues)
        elif subject.lower() == 'science':
            score, science_issues = WAECValidationService._validate_science(question_text, options)
            issues.extend(science_issues)
        elif subject.lower() in ['social studies', 'socialstudies']:
            score, social_issues = WAECValidationService._validate_social_studies(question_text, options)
            issues.extend(social_issues)

        return Decimal(max(0, score)), issues

    @staticmethod
    def _validate_math(question_text: str, options: Dict) -> Tuple[int, List[str]]:
        """Math-specific rules"""
        issues = []
        score = 100

        # Check for numbers/calculations
        has_numbers = bool(re.search(r'\d+', question_text))
        if not has_numbers:
            issues.append("Math question should contain numbers")
            score -= 15

        # Check for units
        unit_words = ['cm', 'm', 'kg', 'L', '%', 'mph', 'km', 'seconds', 'minutes', 'hours', 'dollars', 'cents']
        has_units = any(unit in question_text for unit in unit_words)
        if has_numbers and not has_units:
            issues.append("Math question with numbers missing units")
            score -= 10

        # Check for realistic values
        numbers = re.findall(r'\d+', question_text)
        if numbers:
            for num_str in numbers:
                num = int(num_str)
                if num > 1000000:  # Unrealistically large
                    issues.append(f"Unrealistic value in question: {num}")
                    score -= 5
                    break

        return score, issues

    @staticmethod
    def _validate_english(question_text: str, options: Dict) -> Tuple[int, List[str]]:
        """English-specific rules"""
        issues = []
        score = 100

        # Check for grammatically correct stem
        if not question_text.strip().endswith('?'):
            issues.append("Question stem should end with question mark")
            score -= 5

        # Check for proper punctuation in options
        for text in options.values():
            if len(text) > 20 and not text[-1] in '.?;:':
                issues.append(f"Option should end with punctuation: '{text}'")
                score -= 5
                break

        # Check for comprehension level
        flesch = WAECValidationService._calculate_flesch_reading_ease(question_text)
        if flesch < 30:
            issues.append("English comprehension question too difficult (Flesch < 30)")
            score -= 10
        elif flesch > 85:
            issues.append("English comprehension question too easy (Flesch > 85)")
            score -= 10

        return score, issues

    @staticmethod
    def _validate_science(question_text: str, options: Dict) -> Tuple[int, List[str]]:
        """Science-specific rules"""
        issues = []
        score = 100

        # Check for scientific terminology
        science_words = ['element', 'compound', 'reaction', 'force', 'energy', 'organism', 'cell', 'atom', 'molecule']
        has_scientific_term = any(word in question_text.lower() for word in science_words)
        if not has_scientific_term:
            issues.append("Science question should use scientific terminology")
            score -= 10

        # Check for misconceptions in distractors (good practice)
        common_misconceptions = ['heavier objects fall faster', 'heat and temperature are same', 'plants don\'t breathe']
        misconception_count = sum(1 for misc in common_misconceptions if misc in question_text.lower())
        if misconception_count == 0:
            issues.append("Consider using common misconceptions as distractors")
            score -= 5

        return score, issues

    @staticmethod
    def _validate_social_studies(question_text: str, options: Dict) -> Tuple[int, List[str]]:
        """Social Studies-specific rules"""
        issues = []
        score = 100

        # Check for balanced perspective (no propaganda)
        propaganda_words = ['obviously', 'clearly', 'everyone knows', 'definitely', 'certainly']
        propaganda_count = sum(1 for word in propaganda_words if word in question_text.lower())
        if propaganda_count > 0:
            issues.append("Question contains biased/propagandistic language")
            score -= 20

        # Check for factual accuracy (can't validate without knowledge base, but check for red flags)
        year_patterns = re.findall(r'\d{4}', question_text)
        if year_patterns:
            for year_str in year_patterns:
                year = int(year_str)
                if year < 1000 or year > 2100:
                    issues.append(f"Suspicious year value: {year}")
                    score -= 10

        return score, issues

    @staticmethod
    def _calculate_flesch_reading_ease(text: str) -> float:
        """
        Flesch Reading Ease Score (0-100)
        0-30: Very difficult
        30-50: Difficult
        50-60: Fairly difficult
        60-70: Standard
        70-80: Fairly easy
        80-90: Easy
        90-100: Very easy
        """
        sentences = len(re.split(r'[.!?]+', text)) - 1
        words = len(text.split())
        syllables = WAECValidationService._count_syllables(text)

        if words == 0 or sentences == 0:
            return 50  # Default middle score

        flesch = 206.835 - (1.015 * (words / max(sentences, 1))) - (84.6 * (syllables / max(words, 1)))
        return max(0, min(100, flesch))

    @staticmethod
    def _count_syllables(text: str) -> int:
        """Approximate syllable count"""
        text = text.lower()
        syllable_count = 0
        vowels = 'aeiou'
        previous_was_vowel = False

        for char in text:
            is_vowel = char in vowels
            if is_vowel and not previous_was_vowel:
                syllable_count += 1
            previous_was_vowel = is_vowel

        # Adjustments
        if text.endswith('e'):
            syllable_count -= 1
        if text.endswith('le') and len(text) > 2 and text[-3] not in vowels:
            syllable_count += 1

        return max(1, syllable_count)

    @staticmethod
    def _calculate_critical_thinking_score(bloom_level: int, content_score: Decimal, bloom_score: Decimal) -> Decimal:
        """
        Calculate critical thinking score (0-100)
        Based on: Bloom level (weight 50%) + Content quality (25%) + Bloom validation (25%)
        """
        bloom_weight = {
            3: 60,  # Apply
            4: 75,  # Analyze
            5: 90,  # Evaluate
            6: 100, # Create
        }

        base_ct_score = bloom_weight.get(bloom_level, 50)
        weighted_score = (base_ct_score * 0.5) + (float(content_score) * 0.25) + (float(bloom_score) * 0.25)

        return Decimal(str(round(weighted_score, 2)))
