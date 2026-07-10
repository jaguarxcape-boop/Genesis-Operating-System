# TODO — Mark Sheet pivot view for AcademicArchiveTab

## Step 1 — Backend pivot endpoint
- [ ] Add `ArchivePivotGradesView` in `Website_Portal/academics/archive_views.py`
- [ ] Add route in `Website_Portal/academics/archive_urls.py` as `/<year_id>/pivot-grades/`
- [ ] Implement unpaginated cohort query filtered by `term_id` + `form_id`
- [ ] Compute `average` using `Decimal` (server-side)
- [ ] Compute `position` using standard competition ranking with explicit tie handling
- [ ] Add serializer(s) in `Website_Portal/academics/archive_serializers.py` for pivot response

## Step 2 — Frontend API client
- [x] Add `getPivotGrades` to `PortalFrontEnd/src/api/admin/archives.js`

## Step 3 — Frontend mark sheet components
- [x] Add `PortalFrontEnd/src/utils/gradeColors.js` with `getGradeColor(grade)`
- [x] Add `PortalFrontEnd/src/components/Admin/Archives/MarkSheetTable.jsx`
  - [x] Fetch pivot data on mount/prop change
  - [ ] Render sticky identity columns
  - [ ] Dynamic subject columns
  - [ ] Summary columns (Average, Position)
  - [ ] Grade chip + clipboard copy TSV per row
  - [ ] Skeleton + empty states

## Step 4 — AcademicArchiveTab toggle + ledger improvements
- [x] Update `PortalFrontEnd/src/components/Admin/Archives/AcademicArchiveTab.jsx`
  - [x] Add `academicViewMode` state + segmented control
  - [x] Prompt when Mark Sheet is selected with no specific form selected
  - [x] Ledger ditto-grouping by contiguous `student_id`
  - [x] Sticky current-student strip (IntersectionObserver) for long lists

## Step 5 — CSS updates
- [x] Extend `PortalFrontEnd/src/pages/Admin/AdminArchives.css` with required classes/tokens

## Step 6 — Verification
- [ ] Manual check pivot renders one row per student and correct columns
- [ ] Verify Average/Position tie behavior matches mark-sheet conventions
- [ ] Verify ledger ditto grouping + gold rule at group boundaries
- [ ] Verify sticky strip updates correctly for long lists
- [ ] Clipboard copies correct TSV into spreadsheet

