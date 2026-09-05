import React, { useState, useRef } from 'react';
import { ArrowRight, Copy, CheckCircle, FileText, Upload, AlertTriangle } from 'lucide-react';
import PremiumButton from '../Common/PremiumButton';
import PremiumModal from '../Common/PremiumModal';
import { bulkImportStudents, bulkImportStaff } from '../../api/admin/people';
import { useAuthStore } from '../../store/authStore';
import * as XLSX from 'xlsx';
import './BatchOnboardingModal.css';

const IMPORT_BATCH_SIZE = 2;
export default function BatchOnboardingModal({ isOpen, onClose, onSuccess, targetRole, departments = [], forms = [] }) {
  const [role, setRole] = useState(targetRole || 'STUDENT');
  const [file, setFile] = useState(null);
  const [parsedRows, setParsedRows] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [hasCriticalErrors, setHasCriticalErrors] = useState(false);

  React.useEffect(() => {
    if (isOpen && targetRole) {
      setRole(targetRole);
    }
  }, [isOpen, targetRole]);

  const [processedCount, setProcessedCount] = useState(0);
  const [activeIngesting, setActiveIngesting] = useState(null);
  const [queuedIngesting, setQueuedIngesting] = useState(null);
  const { hasSubscriptionFeature } = useAuthStore();
  const [premiumUpsellModalOpen, setPremiumUpsellModalOpen] = useState(false);

  // Client-side convenience layer for specialization aliasing.
  // Backend remains authoritative.
  const SPECIALIZATION_ALIASES = {
    '': 'OTHER',
    'OTHER': 'OTHER',
    'OTHERS': 'OTHER',
    'NONE': 'OTHER',
    'N/A': 'OTHER',
    'NA': 'OTHER',

    'MATHS': 'MATHEMATICS',
    'MATH': 'MATHEMATICS',

    'SOCIAL STUDIES': 'SOCIAL_STUDIES',
    'SOCIALSTUDIES': 'SOCIAL_STUDIES',

    'ENGLISH LANGUAGE': 'ENGLISH',
    'ENGLISHLANGUAGE': 'ENGLISH',
    'ENG': 'ENGLISH',

    'INTEGRATED SCIENCE': 'SCIENCE',
    'INTEGRATEDSCIENCE': 'SCIENCE',
    'BIOLOGY': 'SCIENCE',
    'PHYSICS': 'SCIENCE',
    'CHEMISTRY': 'SCIENCE',

    'ICT': 'COMPUTING',
    'IT': 'COMPUTING',
    'INFORMATION TECHNOLOGY': 'COMPUTING',
    'INFORMATIONTECHNOLOGY': 'COMPUTING',
    'INFO TECH': 'COMPUTING',
    'COMPUTING SCIENCE': 'COMPUTING',

    'RELIGIOUS AND MORAL EDUCATION': 'RME',
    'RELIGIOUS EDUCATION': 'RME',
    'MORAL EDUCATION': 'RME',
    'RELIGIOUSEDUCATION': 'RME',

    'PRIMARY': 'GENERAL',
    'GENERAL EDUCATION': 'GENERAL',
    'GENERALEDUCATION': 'GENERAL',
  };

  const mapSpecializationAlias = (raw) => {
    if (raw === null || raw === undefined) return 'OTHER';
    const str = String(raw).trim();
    if (!str) return 'OTHER';

    const normalized = str.replace(/\s+/g, ' ').trim().toUpperCase();

    // exact (with spaces)
    if (Object.prototype.hasOwnProperty.call(SPECIALIZATION_ALIASES, normalized)) {
      return SPECIALIZATION_ALIASES[normalized];
    }

    // try without spaces
    const noSpace = normalized.replace(/\s+/g, '');
    if (Object.prototype.hasOwnProperty.call(SPECIALIZATION_ALIASES, noSpace)) {
      return SPECIALIZATION_ALIASES[noSpace];
    }

    // punctuation-stripped fallback
    const stripped = normalized.replace(/[\-\.]/g, '');
    if (Object.prototype.hasOwnProperty.call(SPECIALIZATION_ALIASES, stripped)) {
      return SPECIALIZATION_ALIASES[stripped];
    }

    return 'OTHER';
  };

  const cleanText = (val) => (val || '').toString().trim().replace(/\s+/g, ' ');

  const formatPhoneNumber = (val) => {
    let str = (val || '').toString().trim().replace(/\s+/g, '');
    if (!str) return '';
    if ((str.startsWith('2') || str.startsWith('5')) && str.length === 9) {
      return '0' + str;
    }
    if (str.startsWith('233') && str.length === 12) {
      return '+' + str;
    }
    return str;
  };

  const [step, setStep] = useState(1); // 1: Upload & Map, 2: Importing, 3: Completed Summary
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState([]);
  const [apiWarnings, setApiWarnings] = useState([]);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [expandedErrorRow, setExpandedErrorRow] = useState(null);
  const fileInputRef = useRef(null);

  const downloadTemplate = (targetRole) => {
    const deptNames = departments.map(d => d.name).join(' | ');
    const formNames = forms.map(f => f.name).join(' | ');

    // Get first actual department/form for sample data (tenant-aware)
    const firstDept = departments.length > 0 ? departments[0] : null;
    const firstForm = forms.length > 0 ? forms[0] : null;
    const firstDeptName = firstDept?.name || '[NO DEPARTMENTS CONFIGURED]';
    const firstFormName = firstForm?.name || '[NO FORMS CONFIGURED]';

    const studentHeaders = [
      'first_name', 'last_name', 'other_names', 'email', 'gender', 'date_of_birth',
      'enrollment_type', 'department', 'form', 'guardian_name', 'guardian_phone',
      'residential_address', 'previous_school'
    ];
    const studentHints = [
      '[HINT] John (Required)', 'Doe (Required)', 'Kofi (Optional)', 'john.doe@example.com (Required, Unique)', 'MALE or FEMALE (Required)', 'DD/MM/YYYY or YYYY-MM-DD',
      'DAY or BOARDING (Required)', `REQUIRED - Choose from: ${deptNames || 'None configured'}`, `REQUIRED - Choose from: ${formNames || 'None configured'}`, 'Parent/Guardian Name', 'Parent Phone +233...',
      'Home Address', 'Name of Previous School'
    ];
    const studentSample = [
      '[SAMPLE] John', 'Doe', 'Kofi', 'john.doe@example.com', 'MALE', '2010-05-15',
      'DAY', firstDeptName, firstFormName, 'Robert Doe', '0240000000',
      '123 Genesis St', 'Legacy Prep'
    ];

    const teacherHeaders = [
      'first_name', 'last_name', 'other_names', 'email', 'gender', 'date_of_birth', 'staff_category',
      'nationality', 'national_id', 'marital_status', 'designation', 'class_designation', 'employment_type',
      'qualification', 'specialization', 'department', 'emergency_contact_name', 'emergency_contact_phone', 'teaching_assignments'
    ];
    const teacherHints = [
      '[HINT] Jane (Required)', 'Smith (Required)', 'Ama (Optional)', 'jane.smith@example.com (Required, Unique)', 'MALE or FEMALE (Required)', 'DD/MM/YYYY or YYYY-MM-DD',
      'TEACHING or NON_TEACHING (Required)', 'GHANAIAN or other (Required)', 'UNIQUE - Ghana Card or Passport (Required)', 'SINGLE or MARRIED', 'SUBJECT_TEACHER, ADMIN_STAFF, etc', `Required if CLASS_TEACHER: ${formNames || 'None configured'}`, 'FULL_TIME or PART_TIME',
      'DEGREE or DIPLOMA', 'Subject area e.g., MATHEMATICS', `REQUIRED - Choose from: ${deptNames || 'None configured'}`, 'Emergency Contact Name', 'Emergency Contact Phone +233...', 'Format: Subject: Class | Subject: Class'
    ];
    const teacherSample = [
      '[SAMPLE] Jane', 'Smith', 'Ama', 'jane.smith@example.com', 'FEMALE', '1985-09-20', 'TEACHING',
      'GHANAIAN', 'GHA-123456-7', 'MARRIED', 'CLASS_TEACHER', firstFormName, 'FULL_TIME',
      'DEGREE', 'MATHEMATICS', firstDeptName, 'John Smith', '0240000001', 'Mathematics: Basic 1 | Science: Basic 2'
    ];

    const headers = targetRole === 'STUDENT' ? studentHeaders : teacherHeaders;
    const hints = targetRole === 'STUDENT' ? studentHints : teacherHints;
    const sample = targetRole === 'STUDENT' ? studentSample : teacherSample;

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, hints, sample]);
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, `${targetRole.toLowerCase()}_onboarding_template.xlsx`);
  };

  const parseSmartDate = (dateStr) => {
    if (!dateStr) return null;
    
    // Check if it's already a Date object (parsed by xlsx)
    if (dateStr instanceof Date) {
      if (isNaN(dateStr.getTime())) return null;
      return dateStr.toISOString().split('T')[0];
    }
    
    const clean = String(dateStr).trim().replace(/\//g, '-');

    // YYYY-MM-DD
    if (/^\d{4}-\d{1,2}-\d{1,2}$/.test(clean)) {
      const [y, m, d] = clean.split('-');
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }

    // DD-MM-YYYY or MM-DD-YYYY
    if (/^\d{1,2}-\d{1,2}-\d{4}$/.test(clean)) {
      let [p1, p2, y] = clean.split('-');
      let day, month;

      if (parseInt(p2, 10) > 12) {
        month = p1;
        day = p2;
      } else if (parseInt(p1, 10) > 12) {
        day = p1;
        month = p2;
      } else {
        // Ambiguous, assume DD-MM-YYYY for UK/Ghana locale
        day = p1;
        month = p2;
      }
      return `${y}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    }

    return null;
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;
    setFile(selectedFile);
    processFile(selectedFile);
  };

  const processFile = (selectedFile) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const data = new Uint8Array(event.target.result);
      const workbook = XLSX.read(data, { type: 'array', cellDates: true });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      // Generate array of arrays
      const parsed = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
      
      if (parsed.length <= 1) {
        setWarnings(["The selected Excel/CSV file appears to be empty or contains only headers."]);
        return;
      }

      const rawHeaders = (parsed[0] || []).map(h => String(h).trim().toLowerCase());
      const rawRows = parsed.slice(1).filter(row => {
        if (!row || !row.some(cell => cell !== null && cell !== undefined && String(cell).trim() !== '')) return false;
        const firstCell = String(row[0] || '').trim().toUpperCase();
        if (firstCell.startsWith('[HINT]') || firstCell.startsWith('[SAMPLE]')) return false;
        return true;
      });

      const requiredFields = role === 'STUDENT'
        ? ['first_name', 'last_name', 'department', 'form']
        : ['first_name', 'last_name', 'department'];

      const missing = requiredFields.filter(field => !rawHeaders.includes(field));
      if (missing.length > 0) {
        setWarnings([`Validation Error: Missing required columns: ${missing.join(', ')}`]);
        setParsedRows([]);
        return;
      }

      // Pre-validation and lookup resolution
      const resolvedRows = [];
      const currentWarnings = [];
      let criticalErrorFound = false;

      rawRows.forEach((row, index) => {
        const item = {};
        rawHeaders.forEach((header, colIdx) => {
          item[header] = row[colIdx] !== undefined && row[colIdx] !== null ? row[colIdx] : '';
        });

        const rowNum = index + 2; // Index is 2-based (1-based + header)

        // Find matching Department ID
        let resolvedDept = '';
        if (item.department) {
          const itemDeptStr = cleanText(item.department).toLowerCase();
          const deptMatch = departments.find(d => cleanText(d.name).toLowerCase() === itemDeptStr);
          if (deptMatch) {
            resolvedDept = deptMatch.id;
          } else {
            currentWarnings.push(`Row ${rowNum}: Department "${item.department}" could not be matched. Please fix and re-upload.`);
            criticalErrorFound = true;
          }
        } else {
          currentWarnings.push(`Row ${rowNum}: Department is empty. This is a required field.`);
          criticalErrorFound = true;
        }

        // Find matching Form ID (if student)
        let resolvedForm = '';
        if (role === 'STUDENT') {
          if (item.form) {
            const itemFormStr = cleanText(item.form).toLowerCase();
            const formMatch = forms.find(f => cleanText(f.name).toLowerCase() === itemFormStr);
            if (formMatch) {
              resolvedForm = formMatch.id;
            } else {
              currentWarnings.push(`Row ${rowNum}: Form/Class "${item.form}" could not be matched. Please fix and re-upload.`);
              criticalErrorFound = true;
            }
          } else {
            currentWarnings.push(`Row ${rowNum}: Form/Class is empty. This is a required field for Students.`);
            criticalErrorFound = true;
          }
        }

        let resolvedClassDesignation = '';
        if (role === 'STAFF') {
          if (item.designation && String(item.designation).trim().toUpperCase() === 'CLASS_TEACHER') {
            if (item.class_designation) {
              const classDesStr = cleanText(item.class_designation).toLowerCase();
              const formMatch = forms.find(f => cleanText(f.name).toLowerCase() === classDesStr);
              if (formMatch) {
                resolvedClassDesignation = formMatch.id;
              } else {
                currentWarnings.push(`Row ${rowNum}: Class "${item.class_designation}" could not be matched for CLASS_TEACHER. Please fix and re-upload.`);
                criticalErrorFound = true;
              }
            } else {
              currentWarnings.push(`Row ${rowNum}: Class designation is required for CLASS_TEACHER.`);
              criticalErrorFound = true;
            }
          }
        }

        // Validate Date of Birth if provided
        let resolvedDateOfBirth = '';
        if (item.date_of_birth) {
          const smartDate = parseSmartDate(item.date_of_birth);
          if (!smartDate) {
            currentWarnings.push(`Row ${rowNum}: Date of Birth "${item.date_of_birth}" is an invalid format. Use DD/MM/YYYY or YYYY-MM-DD.`);
            criticalErrorFound = true;
          } else {
            resolvedDateOfBirth = smartDate;
          }
        }

        // Format student or staff payload structure
        const mapped = {};
        if (role === 'STUDENT') {
          mapped.user_first_name = String(item.first_name || '').trim();
          mapped.user_last_name = String(item.last_name || '').trim();
          mapped.user_other_names = String(item.other_names || '').trim();
          mapped.user_email = String(item.email || '').trim();
          mapped.other_names = String(item.other_names || '').trim();
          mapped.gender = (String(item.gender || 'MALE')).toUpperCase();
          mapped.date_of_birth = resolvedDateOfBirth;
          mapped.enrollment_type = (String(item.enrollment_type || 'DAY')).toUpperCase();
          mapped.department = resolvedDept;
          mapped.form = resolvedForm;
          mapped.guardian_title = 'Mr.';
          mapped.guardian_name = String(item.guardian_name || 'Guardian').trim();
          mapped.guardian_relationship = 'GUARDIAN';
          mapped.guardian_phone = formatPhoneNumber(item.guardian_phone);
          mapped.residential_address = String(item.residential_address || '').trim();
          mapped.previous_school = String(item.previous_school || '').trim();
          mapped.formName = String(item.form || '').trim();
        } else {
          mapped.user_first_name = String(item.first_name || '').trim();
          mapped.user_last_name = String(item.last_name || '').trim();
          mapped.user_other_names = String(item.other_names || '').trim();
          mapped.user_email = String(item.email || '').trim();
          mapped.gender = (String(item.gender || 'MALE')).toUpperCase();
          mapped.date_of_birth = resolvedDateOfBirth;
          mapped.nationality = (String(item.nationality || 'GHANAIAN')).toUpperCase();
          mapped.national_id = String(item.national_id || '').trim();
          mapped.marital_status = (String(item.marital_status || 'SINGLE')).toUpperCase();
          mapped.designation = (String(item.designation || 'SUBJECT_TEACHER')).toUpperCase();
          mapped.class_designation = resolvedClassDesignation;
          mapped.qualification = (String(item.qualification || 'DEGREE')).toUpperCase();
          mapped.staff_category = (String(item.staff_category || 'TEACHING')).toUpperCase();
          if (mapped.staff_category === 'TEACHING') {
            mapped.specialization = (String(item.specialization || 'GENERAL')).toUpperCase();
          } else {
            mapped.specialization = 'OTHER'; // Default for non-teaching
          }
          mapped.specialization = mapSpecializationAlias(item.specialization || 'GENERAL');
          mapped.department = resolvedDept;
          mapped.emergency_contact_name = String(item.emergency_contact_name || 'Emergency Contact').trim();
          mapped.emergency_contact_phone = formatPhoneNumber(item.emergency_contact_phone);
          mapped.employment_type = (String(item.employment_type || 'FULL_TIME')).toUpperCase();
          mapped.teaching_assignments = cleanText(item.teaching_assignments);
          mapped.formName = String(item.class_designation || '').trim();
        }

        resolvedRows.push(mapped);
      });

      setWarnings(currentWarnings);
      setParsedRows(resolvedRows);
      setHasCriticalErrors(criticalErrorFound);
    };
    reader.readAsArrayBuffer(selectedFile);
  };

  const handleStartImport = async () => {
    if (parsedRows.length === 0) return;
    setIsImporting(true);
    setStep(2);
    setProgress(0);
    setProcessedCount(0);
    setActiveIngesting(null);
    setQueuedIngesting(null);

    const batchSize = IMPORT_BATCH_SIZE;
    const allResults = [];

    const totalBatches = Math.ceil(parsedRows.length / batchSize);

    for (let i = 0; i < totalBatches; i++) {
      const start = i * batchSize;
      const end = Math.min(start + batchSize, parsedRows.length);
      const batch = parsedRows.slice(start, end);

      const firstActiveItem = batch[0];
      if (firstActiveItem) {
        const activeName = `${firstActiveItem.user_first_name || ''} ${firstActiveItem.user_last_name || ''}`.trim()
          || firstActiveItem.user_email
          || 'Unnamed Record';
        setActiveIngesting({
          name: activeName,
          class: firstActiveItem.formName || 'General'
        });
      }

      const nextStart = (i + 1) * batchSize;
      if (nextStart < parsedRows.length) {
        const firstQueuedItem = parsedRows[nextStart];
        const queuedName = `${firstQueuedItem.user_first_name || ''} ${firstQueuedItem.user_last_name || ''}`.trim()
          || firstQueuedItem.user_email
          || 'Unnamed Record';
        setQueuedIngesting({
          name: queuedName,
          class: firstQueuedItem.formName || 'General'
        });
      } else {
        setQueuedIngesting(null);
      }

      try {
        const importApi = role === 'STUDENT' ? bulkImportStudents : bulkImportStaff;
        const response = await importApi(batch, false); // Explicitly pass sendEmail = false to prevent Brevo overhead

        // Collate results + soft warnings
        const batchResults = response.results || [];
        const batchWarnings = response.warnings || [];
        if (batchWarnings.length > 0) {
          setApiWarnings(prev => [...prev, ...batchWarnings]);
        }
        batchResults.forEach(res => {
          allResults.push({
            name: res.name || 'Unknown',
            success: res.success,
            username: res.username || '',
            password: res.password || '',
            error: res.error || ''
          });
        });
      } catch (err) {
        // Entire batch request failed
        batch.forEach(item => {
          allResults.push({
            name: `${item.user_first_name} ${item.user_last_name}`,
            success: false,
            username: '',
            password: '',
            error: err.message || 'Network batch request failed.'
          });
        });
      }

      const calculatedProgress = Math.round(((i + 1) / totalBatches) * 100);
      setProgress(calculatedProgress);
      setProcessedCount(allResults.length);
      // Brief sleep to yield CPU and throttle requests slightly
      await new Promise(resolve => setTimeout(resolve, 200));
    }

    setResults(allResults);
    setIsImporting(false);
    setStep(3);
    if (onSuccess) onSuccess();
  };

  const downloadCredentialsReport = () => {
    if (results.length === 0) return;
    const headers = ['Full Name', 'Role', 'Username', 'Temporary Password', 'Status', 'Message'];
    const rows = results.map(r => [
      r.name,
      role,
      r.username || '',
      r.password || '',
      r.success ? 'SUCCESS' : 'FAILED',
      r.error || ''
    ]);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    XLSX.utils.book_append_sheet(wb, ws, 'Credentials');
    XLSX.writeFile(wb, `Imported_${role.toLowerCase()}s_credentials_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const downloadFailedRowsOnly = () => {
    const failedResults = results.map((r, i) => ({ result: r, index: i })).filter(x => !x.result.success);
    if (failedResults.length === 0) return;

    // Get the headers used for the parsed template
    const headers = role === 'STUDENT'
      ? ['first_name', 'last_name', 'other_names', 'email', 'gender', 'date_of_birth', 'enrollment_type', 'department', 'form', 'guardian_name', 'guardian_phone', 'residential_address', 'previous_school']
      : ['first_name', 'last_name', 'other_names', 'email', 'gender', 'date_of_birth', 'staff_category', 'nationality', 'national_id', 'marital_status', 'designation', 'class_designation', 'employment_type', 'qualification', 'specialization', 'department', 'emergency_contact_name', 'emergency_contact_phone', 'teaching_assignments'];

    const rows = failedResults.map(({ index }) => {
      const origin = parsedRows[index];
      if (role === 'STUDENT') {
        return [
          origin.user_first_name, origin.user_last_name, origin.user_other_names, origin.user_email,
          origin.gender, origin.date_of_birth, origin.enrollment_type,
          departments.find(d => d.id === origin.department)?.name || '',
          forms.find(f => f.id === origin.form)?.name || '',
          origin.guardian_name, origin.guardian_phone, origin.residential_address, origin.previous_school
        ];
      } else {
        return [
          origin.user_first_name, origin.user_last_name, origin.user_other_names, origin.user_email,
          origin.gender, origin.date_of_birth, origin.staff_category, origin.nationality, origin.national_id, origin.marital_status,
          origin.designation, forms.find(f => f.id === origin.class_designation)?.name || '', origin.employment_type, origin.qualification, origin.specialization,
          departments.find(d => d.id === origin.department)?.name || '',
          origin.emergency_contact_name, origin.emergency_contact_phone, origin.teaching_assignments
        ];
      }
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    XLSX.utils.book_append_sheet(wb, ws, 'Failed Rows');
    XLSX.writeFile(wb, `Failed_Onboarding_Rows_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  const resetState = () => {
    setFile(null);
    setParsedRows([]);
    setWarnings([]);
    setHasCriticalErrors(false);
    setResults([]);
    setApiWarnings([]);
    setStep(1);
    setProgress(0);
    setExpandedErrorRow(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (isImporting) return;
    resetState();
    onClose();
  };

  const successCount = results.filter(r => r.success).length;
  const failureCount = results.filter(r => !r.success).length;

  return (
    <PremiumModal
      isOpen={isOpen}
      onClose={handleClose}
      title={`Batch Onboard ${role === 'STUDENT' ? 'Students' : 'Staff'}`}
      maxWidth="750px"
      closeOnOverlayClick={false}
    >
      <div className="batch-progress-indicators">
        <div className={`progress-bar-segment ${step >= 1 ? 'active' : ''}`} />
        <div className={`progress-bar-segment ${step >= 2 ? 'active' : ''}`} />
        <div className={`progress-bar-segment ${step >= 3 ? 'active' : ''}`} />
      </div> 
      {step === 1 && (
        <div className="batch-step-container step-slide-in">
          <div className="role-selector-group">
            <button
              type="button"
              disabled={file !== null}
              onClick={() => { setRole('STUDENT'); resetState(); }}
              className={`role-tab-btn ${role === 'STUDENT' ? 'active' : ''}`}
            >
              Student Batch
            </button>
            <button
              type="button"
              disabled={file !== null}
              onClick={() => { setRole('STAFF'); resetState(); }}
              className={`role-tab-btn ${role === 'STAFF' ? 'active' : ''}`}
            >
              Teacher/Staff Batch
            </button>
          </div>

          <div className="batch-instructions-card">
            <h4 className="card-title">Institutional Formatting Rules</h4>
            <p className="card-desc">
              Prepare an Excel (.xlsx) file according to the template columns. The template includes <strong>[HINT]</strong> and <strong>[SAMPLE]</strong> rows with valid options for departments and classes—you can safely leave them in, the system will ignore them!
            </p>
            <PremiumButton type="button" variant="glass" size="sm" onClick={() => downloadTemplate(role)}>
              <FileText className="icon-sm u-mr-2" /> Download Sample Template Excel
            </PremiumButton>
          </div>

          <div className="template-validation-guide">
            <h4 className="guide-title">✓ Template Field Validation Guide</h4>
            <div className="guide-sections">
              {role === 'STUDENT' ? (
                <>
                  <div className="guide-section">
                    <span className="section-header">Required Fields:</span>
                    <ul className="guide-list">
                      <li><strong>First Name</strong> - Student's given name (e.g., John)</li>
                      <li><strong>Last Name</strong> - Student's family name (e.g., Doe)</li>
                      <li><strong>Email</strong> - Unique email address (e.g., john.doe@example.com)</li>
                      <li><strong>Gender</strong> - Must be MALE or FEMALE</li>
                      <li><strong>Department</strong> - Must match exactly: {departments.map(d => d.name).join(' | ') || 'None configured'}</li>
                      <li><strong>Form/Class</strong> - Must match exactly: {forms.map(f => f.name).join(' | ') || 'None configured'}</li>
                    </ul>
                  </div>
                  <div className="guide-section">
                    <span className="section-header">Optional Fields:</span>
                    <ul className="guide-list">
                      <li><strong>Date of Birth</strong> - Use DD/MM/YYYY or YYYY-MM-DD format</li>
                      <li><strong>Guardian Name</strong> - Parent or guardian's full name</li>
                      <li><strong>Guardian Phone</strong> - Phone number with country code (e.g., +233240000000)</li>
                      <li><strong>Residential Address</strong> - Student's home address</li>
                    </ul>
                  </div>
                  <div className="guide-section">
                    <span className="section-header">Common Errors to Avoid:</span>
                    <ul className="guide-list error-list">
                      <li>✗ Typos in Department or Form names (must match EXACTLY)</li>
                      <li>✗ Invalid date formats (use DD/MM/YYYY or YYYY-MM-DD)</li>
                      <li>✗ Duplicate emails (each email must be unique)</li>
                      <li>✗ Missing required fields (leave no blanks in required columns)</li>
                      <li>✗ Gender values other than MALE or FEMALE</li>
                    </ul>
                  </div>
                </>
              ) : (
                <>
                  <div className="guide-section">
                    <span className="section-header">Required Fields:</span>
                    <ul className="guide-list">
                      <li><strong>First Name</strong> - Staff member's given name (e.g., Jane)</li>
                      <li><strong>Last Name</strong> - Staff member's family name (e.g., Smith)</li>
                      <li><strong>Email</strong> - Unique email address (e.g., jane.smith@example.com)</li>
                      <li><strong>Gender</strong> - Must be MALE or FEMALE</li>
                      <li><strong>Department</strong> - Must match exactly: {departments.map(d => d.name).join(' | ') || 'None configured'}</li>
                      <li><strong>National ID / Ghana Card</strong> - <em style={{ color: '#FFB800' }}>UNIQUE identifier per staff member</em> (e.g., GHA-123456-7 or passport number)</li>
                    </ul>
                  </div>
                  <div className="guide-section">
                    <span className="section-header">Optional/Enumerated Fields:</span>
                    <ul className="guide-list">
                      <li><strong>Date of Birth</strong> - Use DD/MM/YYYY or YYYY-MM-DD format</li>
                      <li><strong>Marital Status</strong> - SINGLE or MARRIED (default: SINGLE)</li>
                      <li><strong>Designation</strong> - SUBJECT_TEACHER, CLASS_TEACHER, etc.</li>
                      <li><strong>Employment Type</strong> - FULL_TIME or PART_TIME (default: FULL_TIME)</li>
                      <li><strong>Qualification</strong> - DEGREE, DIPLOMA, etc. (default: DEGREE)</li>
                      <li><strong>Specialization</strong> - Subject area (e.g., MATHEMATICS, ENGLISH)</li>
                    </ul>
                  </div>
                  <div className="guide-section">
                    <span className="section-header">Common Errors to Avoid:</span>
                    <ul className="guide-list error-list">
                      <li>✗ Typos in Department name (must match EXACTLY)</li>
                      <li>✗ Invalid date formats (use DD/MM/YYYY or YYYY-MM-DD)</li>
                      <li>✗ Duplicate emails (each email must be unique)</li>
                      <li>✗ <strong>Duplicate Ghana Cards / National IDs</strong> (each staff member must have a UNIQUE National ID)</li>
                      <li>✗ Missing required fields (leave no blanks in required columns)</li>
                      <li>✗ Invalid enumerated values (check Gender, Marital Status, Employment Type)</li>
                    </ul>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="csv-upload-zone">
            <input
              ref={fileInputRef}
              type="file"
              id="csv-file-upload"
              accept=".xlsx,.csv"
              onChange={handleFileChange}
              hidden
              disabled={!hasSubscriptionFeature('enrollment_excel')}
            />
            <label 
              htmlFor={hasSubscriptionFeature('enrollment_excel') ? "csv-file-upload" : undefined}
              className={`upload-drop-zone ${file ? 'has-file' : ''}`}
              onClick={() => {
                if (!hasSubscriptionFeature('enrollment_excel')) {
                  setPremiumUpsellModalOpen(true);
                }
              }}
              style={!hasSubscriptionFeature('enrollment_excel') ? { filter: 'grayscale(0.8)', opacity: 0.8, cursor: 'pointer' } : {}}
            >
              <Upload className="upload-icon-pulse" size={32} />
              <span>{file ? `File Ready: ${file.name}` : (hasSubscriptionFeature('enrollment_excel') ? 'Drag & Drop Excel/CSV File here or Click to Browse' : 'Excel Upload (Premium Required) 🔒')}</span>
            </label>
          </div>

          <PremiumModal
            isOpen={premiumUpsellModalOpen}
            onClose={() => setPremiumUpsellModalOpen(false)}
            title="Upgrade to Convenience Plan"
            size="medium"
            closeOnOverlayClick={true}
            footer={(
              <div className="u-flex u-justify-end u-gap-2">
                <button
                  className="btn-premium"
                  onClick={() => setPremiumUpsellModalOpen(false)}
                  type="button"
                >
                  Close
                </button>
              </div>
            )}
          >
            <div className="u-flex u-flex-col u-gap-2">
              <p>
                The <strong>Excel Bulk Onboarding</strong> feature is not included in your current subscription plan.
              </p>
              <div style={{ padding: '12px', backgroundColor: 'var(--surface-2)', borderRadius: '8px', borderLeft: '3px solid #3b82f6', margin: '8px 0' }}>
                <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  <em>💡 Sneak Peek: With Excel Onboarding, you can upload a single spreadsheet to register hundreds of students or staff members into Genesis OS instantly, rather than typing their details one by one!</em>
                </p>
              </div>
              <p>
                Please contact your school administrator to upgrade to the <strong>Convenience</strong> or <strong>Super Intelligence</strong> package.
              </p>
            </div>
          </PremiumModal>

          {warnings.length > 0 && (
            <div className="warnings-display-box">
              <div className="warnings-header u-flex u-items-center u-gap-2">
                <AlertTriangle size={18} className="u-text-accent-gold" />
                <span className="u-text-sm u-font-bold u-uppercase">Validation & Parsing Diagnostics</span>
              </div>
              <ul className="warnings-list">
                {warnings.slice(0, 5).map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
                {warnings.length > 5 && (
                  <li className="more-warnings">...and {warnings.length - 5} more diagnostic warnings.</li>
                )}
              </ul>
            </div>
          )}

          <div className="modal-action-row u-mt-6">
            <PremiumButton type="button" variant="glass" style={{ flex: 1 }} onClick={handleClose}>
              Cancel
            </PremiumButton>
            <PremiumButton
              type="button"
              variant="primary"
              style={{ flex: 2 }}
              disabled={parsedRows.length === 0 || hasCriticalErrors}
              onClick={handleStartImport}
            >
              Start Import ({parsedRows.length} Records) <ArrowRight className="u-ml-2 icon-sm" />
            </PremiumButton>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="batch-step-container step-slide-in u-text-center">
          <div className="batch-step-label">STEP 2 OF 3 &bull; INGESTING RECORDS</div>

         

        

          <div className="batch-live-counter-section">
            <div className="live-counter-value">{processedCount} / {parsedRows.length}</div>
            <div className="live-counter-label">RECORDS PROCESSED</div>
          </div>

          <div className="batch-activity-ticker">
            {activeIngesting ? (
              <div className="ticker-line active">
                <span className="ticker-bullet active"></span>
                <span className="ticker-text">
                  Processing: <span className="u-text-white u-font-bold">{activeIngesting.name}</span> {activeIngesting.class ? `(${activeIngesting.class})` : ''}
                </span>
              </div>
            ) : (
              <div className="ticker-line inactive">
                <span className="ticker-bullet inactive"></span>
                <span className="ticker-text">Preparing records...</span>
              </div>
            )}
            
            {queuedIngesting ? (
              <div className="ticker-line queued">
                <span className="ticker-bullet queued"></span>
                <span className="ticker-text">
                  Queued: <span className="u-text-secondary">{queuedIngesting.name}</span> {queuedIngesting.class ? `(${queuedIngesting.class})` : ''}
                </span>
              </div>
            ) : (
              <div className="ticker-line queued">
                <span className="ticker-bullet queued" style={{ background: 'rgba(255,255,255,0.15)' }}></span>
                <span className="ticker-text" style={{ color: 'var(--text-muted)' }}>Queue empty</span>
              </div>
            )}
          </div>

     
          <div className="batch-footer-divider"></div>
         
        </div>
      )}

      {step === 3 && (
        <div className="batch-step-container step-slide-in">
          {apiWarnings.length > 0 && (
            <div className="batch-api-warnings-banner" style={{ background: 'rgba(255, 184, 0, 0.12)', border: '1px solid rgba(255, 184, 0, 0.35)', padding: '10px 14px', borderRadius: 10, marginBottom: 16 }}>
              <div className="u-flex u-items-center u-gap-2">
                <AlertTriangle size={16} className="u-text-accent-gold" />
                <div className="u-font-bold u-text-sm">Warnings</div>
              </div>
              <ul style={{ marginTop: 8, marginBottom: 0, paddingLeft: 18 }}>
                {apiWarnings.slice(0, 10).map((w, idx) => (
                  <li key={idx} style={{ marginBottom: 4 }}>
                    Row {w.row}: {w.original_value} → {w.mapped_to}. Review teacher profile.
                  </li>
                ))}
                {apiWarnings.length > 10 && <li>...and {apiWarnings.length - 10} more.</li>}
              </ul>
            </div>
          )}

          <div className="import-success-header u-text-center u-mb-6">
            <CheckCircle className="u-text-green-500 u-w-16 u-h-16 u-mx-auto u-mb-4" />
            <h3 className="u-text-xl u-font-bold u-text-white">Onboarding Execution Completed</h3>
            <p className="u-text-sm u-text-text-muted u-mb-4">
              The batch ingestion process finished processing all CSV records.
            </p>
          </div>

          <div className="results-counters-summary">
            <div className="counter-stat-card success-card">
              <div className="counter-stat-label">Successful Registrations</div>
              <div className="counter-stat-val">{successCount}</div>
            </div>
            <div className="counter-stat-card failure-card">
              <div className="counter-stat-label">Reported Errors</div>
              <div className="counter-stat-val">{failureCount}</div>
            </div>
          </div>

          {failureCount > 0 && (
            <div className="error-troubleshooting-box">
              <h4 className="troubleshooting-title">🔍 Common Issues & Solutions</h4>
              <div className="troubleshooting-items">
                <div className="troubleshooting-item">
                  <span className="issue-label">Ghana Card / National ID already exists</span>
                  <span className="solution-label">→ Each staff member's National ID must be unique. Verify the Ghana Card is not already registered.</span>
                </div>
                <div className="troubleshooting-item">
                  <span className="issue-label">Email already exists</span>
                  <span className="solution-label">→ Email must be unique. Use a different email address.</span>
                </div>
                <div className="troubleshooting-item">
                  <span className="issue-label">Department not matched</span>
                  <span className="solution-label">→ Department name must match exactly (check spelling & case). Download template to see valid departments.</span>
                </div>
                <div className="troubleshooting-item">
                  <span className="issue-label">Form/Class not matched</span>
                  <span className="solution-label">→ Form name must match exactly. For students, this field is required.</span>
                </div>
                <div className="troubleshooting-item">
                  <span className="issue-label">Invalid date format</span>
                  <span className="solution-label">→ Use DD/MM/YYYY or YYYY-MM-DD format for dates (e.g., 15/05/2010 or 2010-05-15).</span>
                </div>
              </div>
            </div>
          )}

          {successCount > 0 && (
            <div className="credentials-action-bar u-flex-between u-gap-4 u-mb-4 u-p-3 u-bg-white-5 u-rounded">
              <span className="u-text-xs u-font-bold u-text-accent-gold u-uppercase">Auto-Generated Credentials Vault</span>
              <PremiumButton type="button" variant="primary" size="sm" onClick={downloadCredentialsReport}>
                <FileText className="icon-sm u-mr-2" /> Download Credentials List Excel
              </PremiumButton>
            </div>
          )}

          <div className="results-grid-table-container">
            <table className="results-grid-table">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Name</th>
                  <th>Username</th>
                  <th>Temporary Password</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {results.map((res, idx) => (
                  <React.Fragment key={idx}>
                    <tr className={res.success ? 'row-success' : 'row-error'} style={{ cursor: !res.success ? 'pointer' : 'default' }} onClick={() => !res.success && setExpandedErrorRow(expandedErrorRow === idx ? null : idx)}>
                      <td className="u-text-center u-font-mono">{idx + 2}</td>
                      <td className="u-font-semibold">{res.name}</td>
                      <td className="u-font-mono u-text-xs">{res.success ? res.username : '—'}</td>
                      <td className="u-font-mono u-text-xs">
                        {res.success ? (
                          <div className="u-flex u-items-center u-gap-1">
                            <span>{res.password}</span>
                            <button type="button" className="inline-copy-btn" onClick={() => copyToClipboard(res.password)}>
                              {copyFeedback ? <CheckCircle className="u-text-green-500" size={12} /> : <Copy size={12} />}
                            </button>
                          </div>
                        ) : '—'}
                      </td>
                      <td>
                        {res.success ? (
                          <span className="badge success">Onboarded</span>
                        ) : (
                          <span className="badge error" title={res.error}>{expandedErrorRow === idx ? '▼ Show Details' : '▶ Show Details'}</span>
                        )}
                      </td>
                    </tr>
                    {!res.success && expandedErrorRow === idx && (
                      <tr className="error-detail-row">
                        <td colSpan="5">
                          <div className="error-detail-container">
                            <div className="error-label u-mb-2">Error Details:</div>
                            <div className="error-message-box">{res.error}</div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>

          <div className="modal-action-row u-mt-6">
            {failureCount > 0 && (
              <PremiumButton type="button" variant="glass" style={{ flex: 1 }} onClick={downloadFailedRowsOnly}>
                <AlertTriangle className="icon-sm u-mr-2 u-text-accent-gold" /> Download Failed Rows Excel
              </PremiumButton>
            )}
            <PremiumButton type="button" variant="primary" style={{ flex: 2 }} onClick={handleClose}>
              Close & Finish
            </PremiumButton>
          </div>
        </div>
      )}
    </PremiumModal>
  );
}
