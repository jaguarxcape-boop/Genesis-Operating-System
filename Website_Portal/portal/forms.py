"""
Teacher Portal Forms
====================
Django forms for grade entry, profile management, and password changes.
All forms include server-side validation for security and data integrity.
"""

from django import forms
from django.contrib.auth.forms import PasswordChangeForm

from .models import ClassTeacherRemark, GradeResult


class GradeEntryForm(forms.ModelForm):
    """
    Form for entering individual grade components (CA and Exam).
    
    Server-side validation:
    - test_1, group_work, test_2, project_work: 0-15 each
    - exam_score: 0-100
    - Prevents invalid decimal values
    - Prevents out-of-range values
    
    Used in formset for bulk entry in AssignmentGradeEntryView.
    Important: Formset uses prefix='grades' to prevent form collision.
    """
    
    class Meta:
        model = GradeResult
        fields = ['test_1', 'group_work', 'test_2', 'project_work', 'exam_score']
        widgets = {
            'test_1': forms.NumberInput(
                attrs={
                    'class': 'form-control grade-input',
                    'step': '0.01',
                    'min': '0',
                    'max': '15',
                    'placeholder': '0-15',
                }
            ),
            'group_work': forms.NumberInput(
                attrs={
                    'class': 'form-control grade-input',
                    'step': '0.01',
                    'min': '0',
                    'max': '15',
                    'placeholder': '0-15',
                }
            ),
            'test_2': forms.NumberInput(
                attrs={
                    'class': 'form-control grade-input',
                    'step': '0.01',
                    'min': '0',
                    'max': '15',
                    'placeholder': '0-15',
                }
            ),
            'project_work': forms.NumberInput(
                attrs={
                    'class': 'form-control grade-input',
                    'step': '0.01',
                    'min': '0',
                    'max': '15',
                    'placeholder': '0-15',
                }
            ),
            'exam_score': forms.NumberInput(
                attrs={
                    'class': 'form-control grade-input',
                    'step': '0.01',
                    'min': '0',
                    'max': '100',
                    'placeholder': '0-100',
                }
            ),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        for field_name in self.Meta.fields:
            self.fields[field_name].required = False
            self.fields[field_name].widget.attrs.setdefault('placeholder', 'Blank if pending')
    
    def clean(self):
        """Server-side validation for all grade fields."""
        cleaned_data = super().clean()
        
        # Individual field validation (redundant but explicit)
        ca_fields = ['test_1', 'group_work', 'test_2', 'project_work']
        for field in ca_fields:
            value = cleaned_data.get(field)
            if value is not None:
                if value < 0 or value > 15:
                    self.add_error(field, f'{field} must be between 0 and 15.')
        
        exam_score = cleaned_data.get('exam_score')
        if exam_score is not None:
            if exam_score < 0 or exam_score > 100:
                self.add_error('exam_score', 'Exam score must be between 0 and 100.')
        
        return cleaned_data


class TeacherProfileForm(forms.Form):
    """
    Form for teachers to view/edit their profile information.
    Limited fields to prevent unauthorized modifications.
    """
    
    email = forms.EmailField(
        disabled=True,
        widget=forms.EmailInput(attrs={'class': 'form-control', 'readonly': 'readonly'})
    )
    first_name = forms.CharField(
        max_length=150,
        disabled=True,
        widget=forms.TextInput(attrs={'class': 'form-control', 'readonly': 'readonly'})
    )
    last_name = forms.CharField(
        max_length=150,
        disabled=True,
        widget=forms.TextInput(attrs={'class': 'form-control', 'readonly': 'readonly'})
    )
    employee_id = forms.CharField(
        max_length=50,
        disabled=True,
        widget=forms.TextInput(attrs={'class': 'form-control', 'readonly': 'readonly'})
    )
    department = forms.CharField(
        max_length=100,
        disabled=True,
        widget=forms.TextInput(attrs={'class': 'form-control', 'readonly': 'readonly'})
    )


class TeacherPasswordChangeForm(PasswordChangeForm):
    """
    Styled wrapper around Django's built-in password change form.
    Uses Django's validation rules and session-safe password workflow.
    """

    field_order = ['old_password', 'new_password1', 'new_password2']

    def __init__(self, user, *args, **kwargs):
        super().__init__(user, *args, **kwargs)

        for field_name in self.fields:
            self.fields[field_name].widget.attrs.update({'class': 'form-control'})

        self.fields['old_password'].label = 'Current Password'
        self.fields['new_password1'].label = 'New Password'
        self.fields['new_password2'].label = 'Confirm Password'


class ClassTeacherRemarkEntryForm(forms.Form):
    student_id = forms.IntegerField(widget=forms.HiddenInput())
    enrollment_id = forms.IntegerField(widget=forms.HiddenInput())
    conduct_rating = forms.ChoiceField(
        required=False,
        choices=[('', 'Select conduct')] + list(ClassTeacherRemark.ConductRating.choices),
        widget=forms.Select(attrs={'class': 'form-select form-select-sm'}),
    )
    remark = forms.CharField(
        required=False,
        widget=forms.Textarea(
            attrs={
                'class': 'form-control form-control-sm',
                'rows': 3,
                'placeholder': 'Write the class teacher remark for this student...',
            }
        ),
    )

    def clean_remark(self):
        return (self.cleaned_data.get('remark') or '').strip()
