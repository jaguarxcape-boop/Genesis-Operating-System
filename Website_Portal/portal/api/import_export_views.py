from .common import *

class TeacherClassExcelExportView(APIView):
    """
    GET /api/teacher/class-students/export/?assignment_id=X&type=form|subject
    Exports a branded Excel template for grading and remarks.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def get(self, request):
        assignment_id = request.query_params.get("assignment_id")
        assignment_type = request.query_params.get("type", "form").upper()

        students_data = []
        assignment = None

        if assignment_type == "SUBJECT":
            assignment = get_object_or_404(
                SubjectAssignment, id=assignment_id, teacher__user=request.user
            )
            # Fetch students enrolled in this form for the current term
            from portal.grade_context import eligible_enrollments_for_assignment
            enrollments = eligible_enrollments_for_assignment(assignment)

            for en in enrollments:
                grade = GradeResult.objects.filter(
                    school=assignment.school,
                    student=en.student,
                    subject=assignment.subject,
                    term=assignment.term,
                ).first()
                students_data.append(
                    {
                        "admission_number": en.student.admission_number,
                        "student_name": en.student.user.get_full_name()
                        or en.student.user.username,
                        "gender": en.student.get_gender_display() or en.student.gender,
                        "test_1": grade.test_1 if grade else "",
                        "group_work": grade.group_work if grade else "",
                        "test_2": grade.test_2 if grade else "",
                        "project_work": grade.project_work if grade else "",
                        "exam_score": grade.exam_score if grade else "",
                    }
                )
        else:
            assignment = get_object_or_404(
                FormAssignment, id=assignment_id, teacher__user=request.user
            )
            from ..class_teacher_context import _active_enrollments_for_form_assignment

            enrollments = _active_enrollments_for_form_assignment(assignment)

            for en in enrollments:
                remark_obj = _get_or_create_remark_for_assignment(assignment, en)
                students_data.append(
                    {
                        "admission_number": en.student.admission_number,
                        "student_name": en.student.user.get_full_name()
                        or en.student.user.username,
                        "gender": en.student.get_gender_display() or en.student.gender,
                        "conduct": remark_obj.conduct_rating,
                        "interest": remark_obj.interest,
                        "remark": remark_obj.remark,
                    }
                )

        # Get Conduct Options
        conduct_options = PredefinedConductOption.objects.filter(
            school=assignment.school, is_active=True
        )

        # Generate Excel
        excel_file = generate_assessment_template(
            school=assignment.school,
            assignment=assignment,
            students=students_data,
            conduct_options=conduct_options,
            mode=assignment_type,
        )

        suffix = (
            "Subject"
            if assignment_type == "SUBJECT"
            else "Remarks"
            if assignment_type == "REMARKS"
            else "Class"
        )
        filename = f"{suffix}_Assessment_{assignment.form.code}_{timezone.now().strftime('%Y%m%d')}.xlsx"
        response = HttpResponse(
            excel_file.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response


class TeacherClassExcelImportView(APIView):
    """
    POST /api/teacher/class-students/import/
    Uploads a completed Excel file to bulk-update grades and remarks.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        file_obj = request.FILES.get("file")
        if not file_obj:
            return Response({"detail": "No file uploaded"}, status=400)

        try:
            wb = openpyxl.load_workbook(file_obj, data_only=True)
        except Exception as e:
            return Response({"detail": f"Invalid Excel file: {str(e)}"}, status=400)

        results = {"updated": 0, "finalized": 0, "errors": []}

        # Process sheets
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            meta_row_gen = ws.iter_rows(min_row=1, max_row=1, values_only=True)
            meta_row = next(meta_row_gen, None)

            if not meta_row or meta_row[0] != "META_TYPE":
                continue

            meta_type = meta_row[1]
            assignment_id = meta_row[3]

            # Resolve Assignment Context
            if "SUBJECT" in meta_type:
                assignment = get_object_or_404(
                    SubjectAssignment,
                    id=assignment_id,
                    teacher__user=request.user,
                )
            else:
                assignment = get_object_or_404(
                    FormAssignment,
                    id=assignment_id,
                    teacher__user=request.user,
                )

            term = assignment.term

            # Iterate student rows (start from row 4)
            for row in ws.iter_rows(min_row=4, values_only=True):
                adm_no = row[0]
                if not adm_no:
                    continue
                adm_no = str(adm_no).strip()
                if not adm_no or "certified by" in adm_no.lower():
                    continue

                if isinstance(assignment, SubjectAssignment):
                    from portal.grade_context import eligible_enrollments_for_assignment
                    enrollment = eligible_enrollments_for_assignment(assignment).filter(
                        student__admission_number=adm_no
                    ).first()
                else:
                    enrollment = StudentEnrollment.objects.filter(
                        student__admission_number=adm_no,
                        form=assignment.form,
                        academic_year=term.year,
                        is_current=True,
                    ).first()

                if not enrollment:
                    results["errors"].append(
                        f"Row {adm_no}: Student not found or not enrolled in this subject/class context."
                    )
                    continue

                if meta_type == "GRADING_SUBJECT":
                    self._process_subject_grading(
                        row, enrollment, assignment, term, results
                    )
                elif meta_type == "REMARKS":
                    self._process_remarks(row, enrollment, assignment, term, results)

        return Response(
            {
                "success": True,
                "summary": f"Updated {results['updated']} records. {results['finalized']} students finalized.",
                "errors": results["errors"],
            }
        )

    def _process_subject_grading(self, row, enrollment, assignment, term, results):
        # row: [Adm, Name, Gender, T1, G, T2, P, E]
        t1 = row[3]
        gw = row[4]
        t2 = row[5]
        pw = row[6]
        exam = row[7]

        # Fetch or create GradeResult
        grade_obj = _get_or_create_grade_for_assignment(assignment, enrollment)

        # Update fields
        grade_obj.test_1 = t1
        grade_obj.group_work = gw
        grade_obj.test_2 = t2
        grade_obj.project_work = pw
        grade_obj.exam_score = exam

        # Auto-Completion is handled by GradeResult's save() -> recalculate_totals()
        try:
            grade_obj.full_clean()
            grade_obj.save()
            if grade_obj.entry_status == GradeResult.EntryStatus.COMPLETE:
                results["finalized"] += 1
            results["updated"] += 1
        except Exception as e:
            results["errors"].append(
                f"Student {enrollment.student.admission_number}: {_validation_message(e)}"
            )

    def _process_remarks(self, row, enrollment, assignment, term, results):
        # row: [Adm, Name, Gender, Conduct, Interests, Narrative]
        conduct = row[3]
        interests = row[4]
        narrative = str(row[5] or "").strip()

        remark_obj = _get_or_create_remark_for_assignment(assignment, enrollment)

        remark_obj.conduct_rating = conduct or ""
        remark_obj.interest = interests or ""
        remark_obj.remark = narrative or ""

        # Auto-complete logic: Mark COMPLETE if both conduct and narrative are non-empty
        if remark_obj.conduct_rating and remark_obj.remark:
            remark_obj.status = ClassTeacherRemark.EntryStatus.COMPLETE
            results["finalized"] += 1
        else:
            # Recompute draft status using model method
            remark_obj.recompute_status()

        try:
            remark_obj.save()
            results["updated"] += 1
        except Exception as e:
            msg = str(e)
            if hasattr(e, "message_dict"):
                msg = "; ".join(
                    [f"{k}: {', '.join(v)}" for k, v in e.message_dict.items()]
                )
            results["errors"].append(
                f"Student {enrollment.student.admission_number} Remarks: {msg}"
            )


# --- Vice Principal Permissions Management ---
class TeacherChunkedImportView(APIView):
    """
    POST /api/teacher/class-students/import-chunk/
    Receives chunks of student assessment data for bulk updates.
    """

    permission_classes = [IsTeacherUser, IsAcademicSessionActive]

    def post(self, request):
        data = request.data
        meta_type = data.get("meta_type")
        assignment_id = data.get("assignment_id")
        students_data = data.get("students")

        if not all([meta_type, assignment_id, students_data]):
            return Response(
                {"detail": "Missing data in payload."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        results = {"updated_count": 0, "finalized_count": 0, "errors": []}

        try:
            if "SUBJECT" in meta_type:
                assignment = get_object_or_404(
                    SubjectAssignment,
                    id=assignment_id,
                    teacher__user=request.user,
                )
            else:
                assignment = get_object_or_404(
                    FormAssignment,
                    id=assignment_id,
                    teacher__user=request.user,
                )

            term = assignment.term

            for student_row_data in students_data:
                adm_no = student_row_data.get("admission_number")
                if not adm_no:
                    results["errors"].append(
                        f"Student data missing admission_number: {student_row_data}"
                    )
                    continue
                adm_no = str(adm_no).strip()
                if not adm_no or "certified by" in adm_no.lower():
                    continue

                if isinstance(assignment, SubjectAssignment):
                    from portal.grade_context import eligible_enrollments_for_assignment
                    enrollment = eligible_enrollments_for_assignment(assignment).filter(
                        student__admission_number=adm_no
                    ).first()
                else:
                    enrollment = StudentEnrollment.objects.filter(
                        student__admission_number=adm_no,
                        form=assignment.form,
                        academic_year=term.year,
                        is_current=True,
                    ).first()

                if not enrollment:
                    results["errors"].append(
                        f"Student {adm_no}: Not found or not enrolled in this subject/class context."
                    )
                    continue

                # Adapt the row data to match the _process_subject_grading and _process_remarks expected format
                # The frontend sends an object, the old functions expect a list/tuple
                if meta_type == "GRADING_SUBJECT":
                    # Reconstruct a row-like structure for _process_subject_grading
                    row_for_processing = [
                        adm_no,  # Admission Number
                        None,  # Name (not used by processor)
                        None,  # Gender (not used by processor)
                        student_row_data.get("test_1"),
                        student_row_data.get("group_work"),
                        student_row_data.get("test_2"),
                        student_row_data.get("project_work"),
                        student_row_data.get("exam_score"),
                    ]
                    self._process_subject_grading(
                        row_for_processing, enrollment, assignment, term, results
                    )
                elif meta_type == "REMARKS":
                    # Reconstruct a row-like structure for _process_remarks
                    row_for_processing = [
                        adm_no,  # Admission Number
                        None,  # Name (not used by processor)
                        None,  # Gender (not used by processor)
                        student_row_data.get("conduct"),
                        student_row_data.get("interest"),
                        student_row_data.get("narrative"),
                    ]
                    self._process_remarks(
                        row_for_processing, enrollment, assignment, term, results
                    )

            return Response(
                {
                    "success": True,
                    "updated_count": results["updated_count"],
                    "finalized_count": results["finalized_count"],
                    "error_count": len(results["errors"]),
                    "errors": results["errors"],
                }
            )

        except Exception as e:
            return Response(
                {"detail": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def _process_subject_grading(self, row, enrollment, assignment, term, results):
        t1 = row[3]
        gw = row[4]
        t2 = row[5]
        pw = row[6]
        exam = row[7]

        grade_obj = _get_or_create_grade_for_assignment(assignment, enrollment)

        grade_obj.test_1 = t1
        grade_obj.group_work = gw
        grade_obj.test_2 = t2
        grade_obj.project_work = pw
        grade_obj.exam_score = exam

        try:
            grade_obj.full_clean()
            grade_obj.save()
            if grade_obj.entry_status == GradeResult.EntryStatus.COMPLETE:
                results["finalized_count"] += 1
            results["updated_count"] += 1
        except Exception as e:
            results["errors"].append(
                f"Student {enrollment.student.admission_number}: {_validation_message(e)}"
            )

    def _process_remarks(self, row, enrollment, assignment, term, results):
        conduct = row[3]
        interests = row[4]
        narrative = str(row[5] or "").strip()

        remark_obj = _get_or_create_remark_for_assignment(assignment, enrollment)

        remark_obj.conduct_rating = conduct or ""
        remark_obj.interest = interests or ""
        remark_obj.remark = narrative or ""

        if remark_obj.conduct_rating and remark_obj.remark:
            remark_obj.status = ClassTeacherRemark.EntryStatus.COMPLETE
            results["finalized_count"] += 1
        else:
            remark_obj.recompute_status()

        try:
            remark_obj.save()
            results["updated_count"] += 1
        except Exception as e:
            msg = str(e)
            if hasattr(e, "message_dict"):
                msg = "; ".join(
                    [f"{k}: {', '.join(v)}" for k, v in e.message_dict.items()]
                )
            results["errors"].append(
                f"Student {enrollment.student.admission_number} Remarks: {msg}"
            )



