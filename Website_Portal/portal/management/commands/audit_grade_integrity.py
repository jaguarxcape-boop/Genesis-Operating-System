import csv
import json
from io import StringIO

from django.core.management.base import BaseCommand, CommandError

from portal.integrity import build_integrity_report
from portal.models import AcademicTerm, Department, SchoolForm


class Command(BaseCommand):
    help = 'Audit grade and assignment integrity mismatches for the admin grading workflow.'

    def add_arguments(self, parser):
        parser.add_argument('--term', type=int, help='Filter by AcademicTerm id.')
        parser.add_argument('--department', type=int, help='Filter by Department id.')
        parser.add_argument('--form', type=int, help='Filter by SchoolForm id.')
        parser.add_argument(
            '--format',
            choices=('text', 'json', 'csv'),
            default='text',
            help='Output format for the report.',
        )
        parser.add_argument(
            '--limit',
            type=int,
            default=None,
            help='Optional maximum number of detailed issue rows to emit.',
        )

    def handle(self, *args, **options):
        term = self._resolve_term(options.get('term'))
        department = self._resolve_department(options.get('department'))
        form = self._resolve_form(options.get('form'))

        if form and department and form.department_id != department.pk:
            raise CommandError('The selected form does not belong to the selected department.')

        report = build_integrity_report(
            term=term,
            department=department,
            form=form,
            limit=options.get('limit'),
        )

        output_format = options['format']
        if output_format == 'json':
            self.stdout.write(self._as_json(report, term=term, department=department, form=form))
            return

        if output_format == 'csv':
            self.stdout.write(self._as_csv(report))
            return

        self.stdout.write(self._as_text(report, term=term, department=department, form=form))

    def _resolve_term(self, term_id):
        if not term_id:
            return None
        term = AcademicTerm.objects.select_related('year').filter(pk=term_id).first()
        if not term:
            raise CommandError(f'AcademicTerm with id={term_id} does not exist.')
        return term

    def _resolve_department(self, department_id):
        if not department_id:
            return None
        department = Department.objects.filter(pk=department_id).first()
        if not department:
            raise CommandError(f'Department with id={department_id} does not exist.')
        return department

    def _resolve_form(self, form_id):
        if not form_id:
            return None
        form = SchoolForm.objects.select_related('department').filter(pk=form_id).first()
        if not form:
            raise CommandError(f'SchoolForm with id={form_id} does not exist.')
        return form

    def _scope_payload(self, *, term, department, form):
        return {
            'term_id': term.pk if term else None,
            'term_label': term.get_term_display() if term else None,
            'academic_year': term.year.year if term and term.year else None,
            'department_id': department.pk if department else None,
            'department_label': department.get_name_display() if department else None,
            'form_id': form.pk if form else None,
            'form_label': form.name if form else None,
        }

    def _serialize_issue(self, issue):
        teacher_name = None
        if issue['teacher']:
            teacher_name = issue['teacher'].user.get_full_name() or issue['teacher'].user.username

        student_name = None
        if issue['student']:
            student_name = issue['student'].user.get_full_name() or issue['student'].user.username

        return {
            'category': issue['category'],
            'category_label': issue['category_label'],
            'record_type': issue['record_type'],
            'record_type_label': issue['record_type_label'],
            'message': issue['message'],
            'assignment_id': issue['assignment'].pk if issue['assignment'] else None,
            'grade_result_id': issue['grade_result'].pk if issue['grade_result'] else None,
            'term_id': issue['term'].pk if issue['term'] else None,
            'term_label': issue['term'].get_term_display() if issue['term'] else None,
            'academic_year': issue['term'].year.year if issue['term'] and issue['term'].year else None,
            'department_id': issue['department'].pk if issue['department'] else None,
            'department_label': issue['department'].get_name_display() if issue['department'] else None,
            'form_id': issue['form'].pk if issue['form'] else None,
            'form_label': issue['form'].name if issue['form'] else None,
            'subject_id': issue['subject'].pk if issue['subject'] else None,
            'subject_label': issue['subject'].name if issue['subject'] else None,
            'teacher_id': issue['teacher'].pk if issue['teacher'] else None,
            'teacher_name': teacher_name,
            'student_id': issue['student'].pk if issue['student'] else None,
            'student_name': student_name,
        }

    def _as_json(self, report, *, term, department, form):
        payload = {
            'scope': self._scope_payload(term=term, department=department, form=form),
            'summary': {
                'total_issue_count': report['total_issue_count'],
                'displayed_issue_count': report['displayed_issue_count'],
                'limited': report['limited'],
                'affected_assignment_count': report['affected_assignment_count'],
                'affected_grade_count': report['affected_grade_count'],
                'record_type_counts': report['record_type_counts'],
                'category_counts': report['category_counts'],
            },
            'issues': [self._serialize_issue(issue) for issue in report['issues']],
        }
        return json.dumps(payload, indent=2)

    def _as_csv(self, report):
        buffer = StringIO()
        fieldnames = [
            'category',
            'category_label',
            'record_type',
            'record_type_label',
            'message',
            'assignment_id',
            'grade_result_id',
            'term_id',
            'term_label',
            'academic_year',
            'department_id',
            'department_label',
            'form_id',
            'form_label',
            'subject_id',
            'subject_label',
            'teacher_id',
            'teacher_name',
            'student_id',
            'student_name',
        ]
        writer = csv.DictWriter(buffer, fieldnames=fieldnames)
        writer.writeheader()
        for issue in report['issues']:
            writer.writerow(self._serialize_issue(issue))
        return buffer.getvalue().rstrip()

    def _as_text(self, report, *, term, department, form):
        lines = ['Grades Integrity Audit', '======================', '']
        scope = self._scope_payload(term=term, department=department, form=form)

        lines.append('Scope:')
        lines.append(f"- Term: {scope['term_label'] or 'All terms'}")
        lines.append(f"- Academic Year: {scope['academic_year'] or 'All academic years'}")
        lines.append(f"- Department: {scope['department_label'] or 'All departments'}")
        lines.append(f"- Form: {scope['form_label'] or 'All forms'}")
        lines.append('')

        lines.append('Summary:')
        lines.append(f"- Total issues: {report['total_issue_count']}")
        lines.append(f"- Affected assignments: {report['affected_assignment_count']}")
        lines.append(f"- Affected grade rows: {report['affected_grade_count']}")
        lines.append(f"- Assignment issue rows: {report['record_type_counts']['assignment']}")
        lines.append(f"- Grade issue rows: {report['record_type_counts']['grade']}")
        if report['limited']:
            lines.append(
                f"- Showing first {report['displayed_issue_count']} issue rows because a limit was applied"
            )
        lines.append('')

        lines.append('Categories:')
        if report['category_counts']:
            for category in report['category_counts']:
                lines.append(f"- {category['label']}: {category['count']}")
        else:
            lines.append('- None')

        lines.append('')
        lines.append('Detailed Findings:')
        if report['issues']:
            for issue in report['issues']:
                serialized = self._serialize_issue(issue)
                lines.append(
                    '- '
                    f"{serialized['category_label']} | {serialized['record_type_label']} | "
                    f"{serialized['form_label'] or 'No form'} | {serialized['subject_label'] or 'No subject'} | "
                    f"{serialized['student_name'] or serialized['teacher_name'] or 'No person'} | "
                    f"{serialized['message']}"
                )
        else:
            lines.append('- No integrity issues found.')

        return '\n'.join(lines)
