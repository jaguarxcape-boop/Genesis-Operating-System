from django.test import SimpleTestCase

from portal.services.grade_analytics_service import (
    _change,
    _change_label,
    _percentage,
)


class GradeAnalyticsMetricTests(SimpleTestCase):
    def test_percentage_returns_none_for_missing_or_zero_maximum(self):
        self.assertIsNone(_percentage(None, 100))
        self.assertIsNone(_percentage(50, 0))

    def test_percentage_is_rounded(self):
        self.assertEqual(_percentage(2, 3), 66.67)

    def test_change_labels_use_five_point_threshold(self):
        self.assertEqual(_change(72.5, 65), 7.5)
        self.assertEqual(_change_label(5), 'IMPROVING')
        self.assertEqual(_change_label(-5), 'DECLINING')
        self.assertEqual(_change_label(4.99), 'STABLE')

    def test_missing_comparison_has_no_label(self):
        self.assertIsNone(_change(70, None))
        self.assertIsNone(_change_label(None))