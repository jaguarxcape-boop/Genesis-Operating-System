"""Automated timetable generation engine (Phase 5).

Turns weekly *subject allocation* rules into concrete ``academics.Timetable`` rows
for one term. Allocations declare intent ("JHS 1 needs Mathematics 6 times a
week"); this solver decides *when* those lessons happen.

Inputs it reads
---------------
* ``Period``            - the institution's ordered teaching blocks (LESSON only).
* ``SubjectAllocation`` - the weekly load rules for the term.
* ``staff.SubjectAssignment`` - supplies the teacher for a (term, form, subject)
  triple. A rule with no assignment is reported in ``unplaced_rules`` and is never
  placed, because ``Timetable.teacher`` is mandatory.
* Existing ``Timetable`` rows for the term - occupied slots stay occupied unless
  ``overwrite_existing`` is set.

Hard constraints (never violated)
---------------------------------
1. A teacher is booked in at most one (day, period) slot across ALL forms.
2. A form has at most one lesson in a (day, period) slot.
3. Every rule is placed exactly ``periods_per_week`` times, or the shortfall is
   reported in ``unplaced_rules``.

Soft constraints (best effort)
------------------------------
* Subjects are spread across different days before any day repeats.
* ``allow_double_periods`` rules prefer two adjacent lesson periods on one day.
  "Adjacent" means adjacent in the LESSON-filtered sequence, so a break or an
  assembly sitting between two lessons does not prevent a double.

Rooms are intentionally out of scope: generated rows carry ``room=None``.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence, Set, Tuple

from django.db import transaction
from django.utils import timezone

from .models import Period, SubjectAllocation, Timetable

logger = logging.getLogger(__name__)

#: Monday-Friday, mirroring ``Timetable.DayOfWeek``.
WEEK_DAYS: Tuple[int, ...] = (1, 2, 3, 4, 5)

# Reasons surfaced in ``unplaced_rules``.
REASON_NO_TEACHER = 'no_teacher_assignment'
REASON_NO_FREE_SLOT = 'no_free_slot'
REASON_PARTIAL = 'partial_placement'

_UNPLACED_MESSAGES = {
    REASON_NO_TEACHER: (
        "No teacher is assigned to {subject} for {form} this term. Assign one in "
        "Staff Assignments, then generate again."
    ),
    REASON_NO_FREE_SLOT: "No clash-free slot was left for {subject} in {form}.",
    REASON_PARTIAL: (
        "Only {placed} of {requested} periods of {subject} could be placed in {form} "
        "without a clash."
    ),
}


@dataclass(frozen=True)
class AllocationRule:
    """One generatable rule: a form, a subject, a teacher and a weekly target."""

    allocation_id: int
    form_id: int
    form_name: str
    subject_id: int
    subject_name: str
    teacher_id: Optional[int]
    teacher_name: str
    periods_per_week: int
    allow_double_periods: bool


@dataclass(frozen=True)
class Slot:
    """A concrete (day, period) position in the weekly grid.

    ``start_time``/``end_time`` are carried along because ``bulk_create()`` skips
    ``Timetable.save()`` (and therefore ``sync_period_times()``), so the period
    window has to be mirrored explicitly at placement time.
    """

    day: int
    period_id: int
    period_order: int
    start_time: object
    end_time: object


@dataclass
class GeneratorResult:
    """Outcome of a solver pass. Pure computation - nothing is persisted yet."""

    placements: List[dict] = field(default_factory=list)
    unplaced_rules: List[dict] = field(default_factory=list)

    @property
    def placed_entries(self) -> int:
        return len(self.placements)


class TimetableGeneratorEngine:
    """Greedy, constraint-first weekly timetable solver.

    Usage::

        engine = TimetableGeneratorEngine.for_term(
            school=school, term=term, overwrite_existing=True
        )
        summary = engine.run()
    """

    def __init__(
        self,
        *,
        school,
        term,
        periods: Sequence[Period],
        rules: Sequence[AllocationRule],
        occupied_form_slots: Optional[Set[Tuple[int, int, int]]] = None,
        occupied_teacher_slots: Optional[Set[Tuple[int, int, int]]] = None,
        overwrite_existing: bool = False,
    ):
        self.school = school
        self.term = term
        self.periods = list(periods)
        self.rules = list(rules)
        self.overwrite_existing = overwrite_existing

        # Every (day, period) cell of the week for the LESSON periods only.
        self.slots: List[Slot] = [
            Slot(
                day=day,
                period_id=period.id,
                period_order=period.order,
                start_time=period.start_time,
                end_time=period.end_time,
            )
            for period in self.periods
            for day in WEEK_DAYS
        ]

        self._form_busy: Set[Tuple[int, int, int]] = set(occupied_form_slots or ())
        self._teacher_busy: Set[Tuple[int, int, int]] = set(occupied_teacher_slots or ())
        # (form, subject, day) -> periods of that subject already on that day.
        self._day_usage: Dict[Tuple[int, int, int], int] = {}
        self._placements: List[dict] = []
        self._fully_placed = 0

    # ------------------------------------------------------------------ loading

    @classmethod
    def for_term(cls, *, school, term, overwrite_existing: bool = False):
        """Load a term's periods, rules and existing occupancy into a ready engine."""
        from staff.models import SubjectAssignment

        periods = list(
            Period.unfiltered_objects.filter(
                school=school,
                is_deleted=False,
                period_type=Period.PeriodType.LESSON,
            ).order_by('order', 'start_time')
        )

        allocations = (
            SubjectAllocation.unfiltered_objects
            .filter(school=school, term=term, is_deleted=False)
            .select_related('form', 'subject')
            .order_by('form__name', 'subject__name')
        )

        # staff.SubjectAssignment is uniquely constrained on
        # (school, subject, form, term) for live rows, so at most one assignment
        # applies per triple. setdefault keeps the load deterministic anyway, in
        # case legacy rows predate that constraint.
        assignments: Dict[Tuple[int, int], object] = {}
        for assignment in (
            SubjectAssignment.unfiltered_objects
            .filter(school=school, term=term, is_deleted=False)
            .select_related('teacher__user')
        ):
            assignments.setdefault(
                (assignment.form_id, assignment.subject_id), assignment
            )

        rules = []
        for allocation in allocations:
            assignment = assignments.get((allocation.form_id, allocation.subject_id))
            teacher = assignment.teacher if assignment is not None else None
            rules.append(AllocationRule(
                allocation_id=allocation.id,
                form_id=allocation.form_id,
                form_name=allocation.form.name,
                subject_id=allocation.subject_id,
                subject_name=allocation.subject.name,
                teacher_id=teacher.id if teacher is not None else None,
                teacher_name=cls._teacher_name(teacher),
                periods_per_week=allocation.periods_per_week,
                allow_double_periods=allocation.allow_double_periods,
            ))

        form_slots, teacher_slots = cls._load_occupancy(
            school=school, term=term, locked_only=overwrite_existing
        )
        return cls(
            school=school,
            term=term,
            periods=periods,
            rules=rules,
            occupied_form_slots=form_slots,
            occupied_teacher_slots=teacher_slots,
            overwrite_existing=overwrite_existing,
        )

    @staticmethod
    def _teacher_name(teacher) -> str:
        if teacher is None:
            return ''
        user = getattr(teacher, 'user', None)
        if user is not None:
            full_name = user.get_full_name().strip()
            if full_name:
                return full_name
        return f"Staff #{teacher.id}"

    @classmethod
    def _load_occupancy(cls, *, school, term, locked_only: bool = False):
        """Index the (day, period) slots already taken by live entries for this term.

        With ``locked_only`` only LOCKED rows count, which is what an
        ``overwrite_existing`` run needs: every other row is about to be
        soft-deleted and must not keep constraining the solver.
        """
        form_slots: Set[Tuple[int, int, int]] = set()
        teacher_slots: Set[Tuple[int, int, int]] = set()

        existing = Timetable.unfiltered_objects.filter(
            school=school, term=term, is_deleted=False, period__isnull=False
        )
        if locked_only:
            existing = existing.filter(status=Timetable.Status.LOCKED)

        for form_id, teacher_id, day, period_id in existing.values_list(
            'form_id', 'teacher_id', 'day_of_week', 'period_id'
        ):
            if form_id:
                form_slots.add((form_id, day, period_id))
            if teacher_id:
                teacher_slots.add((teacher_id, day, period_id))

        return form_slots, teacher_slots

    # ------------------------------------------------------------------- solver

    def _is_free(self, rule: AllocationRule, slot: Slot) -> bool:
        """True when neither the form nor the teacher is booked in this slot."""
        if rule.teacher_id is None:
            return False
        if (rule.form_id, slot.day, slot.period_id) in self._form_busy:
            return False
        if (rule.teacher_id, slot.day, slot.period_id) in self._teacher_busy:
            return False
        return True

    def _occupy(self, rule: AllocationRule, slot: Slot) -> None:
        """Book a slot for the rule and record the pending Timetable row."""
        self._form_busy.add((rule.form_id, slot.day, slot.period_id))
        self._teacher_busy.add((rule.teacher_id, slot.day, slot.period_id))
        usage_key = (rule.form_id, rule.subject_id, slot.day)
        self._day_usage[usage_key] = self._day_usage.get(usage_key, 0) + 1

        self._placements.append({
            'school': self.school,
            'term': self.term,
            'form_id': rule.form_id,
            'subject_id': rule.subject_id,
            'teacher_id': rule.teacher_id,
            'period_id': slot.period_id,
            # Rooms are out of scope for generated rows (see module docstring).
            'room': None,
            'day_of_week': slot.day,
            # bulk_create() bypasses save() -> sync_period_times(), so the period
            # window the API path normally mirrors is written explicitly here.
            'start_time': slot.start_time,
            'end_time': slot.end_time,
            'status': Timetable.Status.DRAFT,
            'is_deleted': False,
        })

    def _ranked_slots(self, rule: AllocationRule) -> List[Slot]:
        """Candidate slots, best-first for spreading a subject across days."""
        return sorted(
            self.slots,
            key=lambda slot: (
                self._day_usage.get((rule.form_id, rule.subject_id, slot.day), 0),
                slot.day,
                slot.period_order,
            ),
        )

    def _ranked_pairs(self, rule: AllocationRule) -> List[Tuple[Slot, Slot]]:
        """Same-day adjacent lesson pairs, best-first for double periods."""
        by_day: Dict[int, List[Slot]] = {}
        for slot in self.slots:
            by_day.setdefault(slot.day, []).append(slot)

        pairs: List[Tuple[Slot, Slot]] = []
        for day_slots in by_day.values():
            ordered = sorted(day_slots, key=lambda item: item.period_order)
            # self.slots holds LESSON periods only, so neighbours here are adjacent
            # lessons even when a break or assembly sits between them on the clock.
            pairs.extend(zip(ordered, ordered[1:]))

        return sorted(
            pairs,
            key=lambda pair: (
                self._day_usage.get((rule.form_id, rule.subject_id, pair[0].day), 0),
                pair[0].day,
                pair[0].period_order,
            ),
        )

    def _pair_is_free(self, rule: AllocationRule, pair: Tuple[Slot, Slot]) -> bool:
        first, second = pair
        if first.period_id == second.period_id:
            return False
        return self._is_free(rule, first) and self._is_free(rule, second)

    @staticmethod
    def _difficulty_key(rule: AllocationRule):
        """Hardest rules first; unplaceable rules last so they cannot eat slots."""
        return (
            0 if rule.teacher_id is not None else 1,   # placeable before impossible
            0 if rule.allow_double_periods else 1,     # doubles are the scarcest
            -rule.periods_per_week,                    # heaviest weekly load first
            rule.form_id,
            rule.subject_id,
        )

    def _place_rule(self, rule: AllocationRule) -> int:
        """Place as many of a rule's periods as the hard constraints allow."""
        if rule.teacher_id is None:
            return 0

        placed = 0

        # Doubles first: securing them early avoids fragmenting the grid around
        # two-slot holes that no later rule could use.
        if rule.allow_double_periods:
            while rule.periods_per_week - placed >= 2:
                pair = next(
                    (p for p in self._ranked_pairs(rule) if self._pair_is_free(rule, p)),
                    None,
                )
                if pair is None:
                    break
                first, second = pair
                self._occupy(rule, first)
                self._occupy(rule, second)
                placed += 2

        while placed < rule.periods_per_week:
            slot = next(
                (s for s in self._ranked_slots(rule) if self._is_free(rule, s)), None
            )
            if slot is None:
                break
            self._occupy(rule, slot)
            placed += 1

        return placed

    def _unplaced(self, rule: AllocationRule, *, placed: int, reason: str) -> dict:
        """Describe a rule the solver could not satisfy, for the API summary."""
        return {
            'allocation_id': rule.allocation_id,
            'form_id': rule.form_id,
            'form_name': rule.form_name,
            'subject_id': rule.subject_id,
            'subject_name': rule.subject_name,
            'teacher_id': rule.teacher_id,
            'teacher_name': rule.teacher_name,
            'requested': rule.periods_per_week,
            'placed': placed,
            'reason': reason,
            'message': _UNPLACED_MESSAGES[reason].format(
                subject=rule.subject_name,
                form=rule.form_name,
                placed=placed,
                requested=rule.periods_per_week,
            ),
        }

    def generate(self) -> GeneratorResult:
        """Solve the week without touching the database."""
        result = GeneratorResult()

        if not self.slots:
            # No LESSON periods configured: every rule is structurally unplaceable.
            for rule in self.rules:
                result.unplaced_rules.append(
                    self._unplaced(rule, placed=0, reason=REASON_NO_FREE_SLOT)
                )
            return result

        for rule in sorted(self.rules, key=self._difficulty_key):
            if rule.teacher_id is None:
                result.unplaced_rules.append(
                    self._unplaced(rule, placed=0, reason=REASON_NO_TEACHER)
                )
                continue

            placed = self._place_rule(rule)
            if placed == rule.periods_per_week:
                self._fully_placed += 1
            else:
                reason = REASON_NO_FREE_SLOT if placed == 0 else REASON_PARTIAL
                result.unplaced_rules.append(
                    self._unplaced(rule, placed=placed, reason=reason)
                )

        result.placements = list(self._placements)
        return result

    # -------------------------------------------------------------- persistence

    def commit(self, result: GeneratorResult) -> dict:
        """Persist a solver result atomically and describe what happened.

        Overwriting soft-deletes (never hard-deletes): every partial unique
        constraint on Timetable carries ``is_deleted=False``, so a soft-deleted row
        frees its slot immediately for the new entries. LOCKED rows are the one
        exception - they were seeded as occupied and are left untouched.
        """
        now = timezone.now()
        removed = 0
        skipped_locked = 0

        existing = Timetable.unfiltered_objects.filter(
            school=self.school, term=self.term, is_deleted=False
        )

        with transaction.atomic():
            if self.overwrite_existing:
                skipped_locked = existing.filter(status=Timetable.Status.LOCKED).count()
                # unfiltered_objects is a plain Manager, so .delete() on it would be
                # a permanent SQL delete. Use the same bulk soft-delete that
                # TenantAwareQuerySet.delete() performs instead.
                removed = (
                    existing
                    .exclude(status=Timetable.Status.LOCKED)
                    .update(is_deleted=True, deleted_at=now)
                )

            created = Timetable.unfiltered_objects.bulk_create(
                [Timetable(**placement) for placement in result.placements]
            )

        placed = len(created) if created is not None else len(result.placements)

        return {
            'placed_entries': placed,
            'unplaced_rules': result.unplaced_rules,
            'removed_entries': removed,
            'skipped_locked_entries': skipped_locked,
            'rules_total': len(self.rules),
            'rules_fully_placed': self._fully_placed,
            'lesson_periods': len(self.periods),
            'available_slots': len(self.slots),
        }

    def run(self) -> dict:
        """Solve and persist in one call; returns the API summary payload."""
        return self.commit(self.generate())