import React, { useCallback, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  LoaderCircle,
  School,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { API_BASE_URL } from '../../../api/config';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { fadeSlideUp } from '../../../motion/presets';
import { SPRING } from '../../../motion/tokens';
import { cn } from '../../../lib/utils';

const EXTRACT_ENDPOINT = `${API_BASE_URL}/ai-coach/question-generator/public/source-material/extract/`;

const MAX_PDF_TOTAL_BYTES = 10 * 1024 * 1024;
const MAX_PDF_COUNT = 30;
const MAX_IMAGE_COUNT = 20;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 100_000;

const LEVEL_GROUPS = [
  {
    id: 'primary',
    label: 'Primary',
    subtitle: 'Basic 1 – Basic 6',
    icon: BookOpen,
    classes: ['Basic 1', 'Basic 2', 'Basic 3', 'Basic 4', 'Basic 5', 'Basic 6'],
    requiresClass: true,
  },
  {
    id: 'jhs',
    label: 'Junior High (JHS)',
    subtitle: 'JHS 1 – JHS 3',
    icon: School,
    classes: ['JHS', 'JHS 1', 'JHS 2', 'JHS 3'],
    requiresClass: false,
  },
  {
    id: 'shs',
    label: 'Senior High (SHS)',
    subtitle: 'SHS 1 – SHS 3',
    icon: GraduationCap,
    classes: ['SHS', 'SHS 1', 'SHS 2', 'SHS 3'],
    requiresClass: false,
  },
];

const FALLBACK_SUBJECTS = [
  'English Language',
  'Ghanaian Language',
  'Mathematics',
  'Science',
  'Social Studies',
  'Computing',
  'Religious and Moral Education',
  'Creative Arts',
  'Career Technology',
];

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(name = '') {
  const parts = String(name).toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : '';
}

async function compressImageIfNeeded(file) {
  const ext = getFileExtension(file.name);
  if (!['jpg', 'jpeg', 'png'].includes(ext)) return file;
  if (file.size <= 1.5 * 1024 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, '');
          resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.85,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function inferLevelGroup(levelValue = '') {
  const normalized = String(levelValue).trim().toLowerCase();
  if (normalized.startsWith('basic')) return 'primary';
  if (normalized.startsWith('jhs')) return 'jhs';
  if (normalized.startsWith('shs')) return 'shs';
  return '';
}

export default function MaterialUploadStep({
  headingRef,
  subjects = [],
  subject,
  setSubject,
  level,
  setLevel,
  uploadedSource,
  setUploadedSource,
  focusNote,
  setFocusNote,
  showRequiredErrors = false,
  playSelect,
  playSuccess,
  playError,
}) {
  const fileInputRef = useRef(null);
  const levelSectionRef = useRef(null);
  const uploadSectionRef = useRef(null);
  const [queuedFiles, setQueuedFiles] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [fileError, setFileError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [customSubjectMode, setCustomSubjectMode] = useState(false);
  const [levelGroup, setLevelGroup] = useState(() => inferLevelGroup(level));

  const subjectOptions = useMemo(() => {
    const merged = Array.from(new Set([...(subjects || []), ...FALLBACK_SUBJECTS])).filter(Boolean);
    return merged;
  }, [subjects]);

  const activeGroup = useMemo(
    () => LEVEL_GROUPS.find((g) => g.id === levelGroup) || null,
    [levelGroup],
  );

  const scrollToSection = useCallback((sectionRef) => {
    const el = sectionRef?.current;
    if (!el) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.requestAnimationFrame(() => {
      el.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    });
  }, []);

  const scrollAfterSubjectSelection = useCallback(() => {
    if (!level?.trim()) {
      scrollToSection(levelSectionRef);
    } else if (!uploadedSource?.content && queuedFiles.length === 0) {
      scrollToSection(uploadSectionRef);
    }
  }, [level, uploadedSource, queuedFiles.length, scrollToSection]);

  const pdfFiles = useMemo(
    () => queuedFiles.filter((item) => item.kind === 'pdf'),
    [queuedFiles],
  );
  const imageFiles = useMemo(
    () => queuedFiles.filter((item) => item.kind === 'image'),
    [queuedFiles],
  );
  const totalPdfBytes = useMemo(
    () => pdfFiles.reduce((sum, item) => sum + item.file.size, 0),
    [pdfFiles],
  );

  const handleSelectGroup = (group) => {
    setLevelGroup(group.id);
    if (group.requiresClass) {
      if (!group.classes.includes(level)) {
        setLevel('');
      }
    } else if (!group.classes.includes(level)) {
      setLevel(group.classes[0]);
    }
    playSelect?.();
  };

  const handleFilesAdded = useCallback(
    async (incomingList) => {
      const incoming = Array.from(incomingList || []);
      if (!incoming.length) return;
      setFileError('');

      const nextItems = [...queuedFiles];
      const errors = [];

      for (const rawFile of incoming) {
        const ext = getFileExtension(rawFile.name);
        const isPdf = ext === 'pdf';
        const isImage = ['jpg', 'jpeg', 'png'].includes(ext);

        if (!isPdf && !isImage) {
          errors.push(`${rawFile.name} is not supported. Use PDF, JPG, or PNG.`);
          continue;
        }

        const duplicate = nextItems.some(
          (item) => item.file.name === rawFile.name && item.file.size === rawFile.size,
        );
        if (duplicate) continue;

        if (isPdf) {
          const currentPdfs = nextItems.filter((item) => item.kind === 'pdf');
          if (currentPdfs.length >= MAX_PDF_COUNT) {
            errors.push(`You can upload up to ${MAX_PDF_COUNT} PDFs at a time.`);
            continue;
          }
          const currentPdfBytes = currentPdfs.reduce((sum, item) => sum + item.file.size, 0);
          if (currentPdfBytes + rawFile.size > MAX_PDF_TOTAL_BYTES) {
            errors.push(`Adding ${rawFile.name} exceeds the 10 MB total PDF limit.`);
            continue;
          }
          nextItems.push({
            id: `${rawFile.name}-${rawFile.size}-${Math.random().toString(36).slice(2, 8)}`,
            file: rawFile,
            kind: 'pdf',
            status: 'pending',
            error: '',
          });
        } else {
          const currentImages = nextItems.filter((item) => item.kind === 'image');
          if (currentImages.length >= MAX_IMAGE_COUNT) {
            errors.push(`You can upload up to ${MAX_IMAGE_COUNT} images at a time.`);
            continue;
          }
          const processed = await compressImageIfNeeded(rawFile);
          if (processed.size > MAX_IMAGE_BYTES) {
            errors.push(`${rawFile.name} is larger than 2 MB even after compression.`);
            continue;
          }
          nextItems.push({
            id: `${processed.name}-${processed.size}-${Math.random().toString(36).slice(2, 8)}`,
            file: processed,
            kind: 'image',
            status: 'pending',
            error: '',
          });
        }
      }

      if (errors.length) {
        setFileError(errors[0]);
        playError?.();
      } else {
        playSelect?.();
      }

      setQueuedFiles(nextItems);
      // Mark previously extracted content stale if new files were added
      if (nextItems.length !== queuedFiles.length && uploadedSource?.content) {
        setUploadedSource(null);
      }
    },
    [queuedFiles, uploadedSource, setUploadedSource, playError, playSelect],
  );

  const handleRemoveFile = (id) => {
    const next = queuedFiles.filter((item) => item.id !== id);
    setQueuedFiles(next);
    setFileError('');
    if (uploadedSource?.content) {
      setUploadedSource(null);
    }
    playSelect?.();
  };

  const handleExtractMaterials = async () => {
    if (!queuedFiles.length || extracting) return;
    setExtracting(true);
    setFileError('');
    setQueuedFiles((prev) =>
      prev.map((item) => ({ ...item, status: 'extracting', error: '' })),
    );

    try {
      const formData = new FormData();
      queuedFiles.forEach((item) => {
        formData.append('files', item.file);
      });

      const response = await fetch(EXTRACT_ENDPOINT, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || 'Could not read your uploaded materials. Please check the files and try again.');
      }

      const sourceMap = new Map(
        (data.sources || []).map((src) => [src.index, src]),
      );

      setQueuedFiles((prev) =>
        prev.map((item, idx) => {
          const matched = sourceMap.get(idx);
          if (!matched) return { ...item, status: 'ready', error: '' };
          return {
            ...item,
            status: matched.status === 'failed' ? 'failed' : 'ready',
            error: matched.error || '',
          };
        }),
      );

      if (!data.content || !data.content.trim()) {
        throw new Error('No readable content could be extracted from the uploaded files.');
      }

      setUploadedSource({
        content: data.content,
        files: data.files || [],
        total_characters: data.total_characters || data.content.length,
        sources: data.sources || [],
      });
      playSuccess?.();
    } catch (err) {
      setFileError(err.message || 'Could not read your uploaded materials.');
      setQueuedFiles((prev) =>
        prev.map((item) =>
          item.status === 'extracting' ? { ...item, status: 'pending' } : item,
        ),
      );
      playError?.();
    } finally {
      setExtracting(false);
    }
  };

  const hasPendingExtraction =
    queuedFiles.length > 0 && (!uploadedSource?.content || queuedFiles.some((f) => f.status === 'pending'));
  const charRatio = Math.min(100, Math.round(((uploadedSource?.total_characters || 0) / MAX_EXTRACTED_CHARS) * 100));
  const pdfSizeRatio = Math.min(100, Math.round((totalPdfBytes / MAX_PDF_TOTAL_BYTES) * 100));

  return (
    <motion.div
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      className="mx-auto w-full max-w-4xl space-y-6"
    >
      {/* Header */}
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Step 1 of 3 · Material Studio
        </span>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-2xl font-bold tracking-tight text-fg-primary focus:outline-none sm:text-3xl"
        >
          Upload your teaching materials
        </h2>
        <p className="text-sm text-fg-secondary">
          Choose the subject and learner level, then drop in your PDFs or page photos. All WAEC &amp; NaCCA quality checks stay active.
        </p>
      </div>

      {/* Step 1A: Subject Selection */}
      <section className="rounded-[var(--radius-xl)] border-2 border-b-4 border-border-subtle bg-surface p-5 shadow-surface space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-fg-primary">
              1. Which subject is this for?
            </h3>
            <p className="text-xs text-fg-muted">
              Guides subject-specific reasoning rules and distractors.
            </p>
          </div>
          {subject && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {subject}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {subjectOptions.map((item) => {
            const selected = !customSubjectMode && subject === item;
            return (
              <motion.button
                key={item}
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97, y: 1 }}
                transition={SPRING.snappy}
                onClick={() => {
                  setCustomSubjectMode(false);
                  setSubject(item);
                  playSelect?.();
                  scrollAfterSubjectSelection();
                }}
                className={cn(
                  'min-h-[40px] rounded-2xl border-2 px-3.5 py-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-accent sm:text-sm',
                  selected
                    ? 'border-accent border-b-4 bg-accent text-fg-inverse shadow-sm'
                    : 'border-border-subtle border-b-[3px] bg-surface-raised text-fg-primary hover:border-accent/50 hover:bg-accent-soft/50',
                )}
              >
                {item}
              </motion.button>
            );
          })}
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97, y: 1 }}
            transition={SPRING.snappy}
            onClick={() => {
              setCustomSubjectMode(true);
              if (subjectOptions.includes(subject)) setSubject('');
              playSelect?.();
            }}
            className={cn(
              'min-h-[40px] rounded-2xl border-2 px-3.5 py-2 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-accent sm:text-sm',
              customSubjectMode
                ? 'border-accent border-b-4 bg-accent text-fg-inverse shadow-sm'
                : 'border-border-subtle border-b-[3px] bg-surface-raised text-fg-secondary hover:border-accent/50',
            )}
          >
            Other subject
          </motion.button>
        </div>

        {customSubjectMode && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="max-w-sm pt-1"
          >
            <Input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && subject?.trim()) {
                  e.preventDefault();
                  scrollAfterSubjectSelection();
                }
              }}
              placeholder="e.g., Economics, Biology, History..."
              aria-label="Custom subject name"
              className="text-base"
            />
          </motion.div>
        )}

        {showRequiredErrors && !subject?.trim() && (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-danger">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Choose or enter a subject to continue.
          </p>
        )}
      </section>

      {/* Step 1B: Participant Level & Class */}
      <section
        ref={levelSectionRef}
        className="scroll-mt-24 rounded-[var(--radius-xl)] border-2 border-b-4 border-border-subtle bg-surface p-5 shadow-surface space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-fg-primary">
              2. Who will answer these questions?
            </h3>
            <p className="text-xs text-fg-muted">
              Calibrates reading level, vocabulary, and question complexity.
            </p>
          </div>
          {level && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {level}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {LEVEL_GROUPS.map((group) => {
            const Icon = group.icon;
            const isSelected = levelGroup === group.id;
            return (
              <motion.button
                key={group.id}
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98, y: 1 }}
                transition={SPRING.snappy}
                onClick={() => handleSelectGroup(group)}
                className={cn(
                  'flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                  isSelected
                    ? 'border-accent border-b-4 bg-accent-soft text-fg-primary'
                    : 'border-border-subtle border-b-[3px] bg-surface-raised text-fg-secondary hover:border-accent/40',
                )}
              >
                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                    isSelected ? 'bg-accent text-fg-inverse' : 'bg-surface-sunken text-fg-muted',
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <strong className="block font-display text-sm font-bold text-fg-primary">
                    {group.label}
                  </strong>
                  <span className="block text-xs text-fg-muted">{group.subtitle}</span>
                </div>
              </motion.button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {activeGroup && (
            <motion.div
              key={activeGroup.id}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="rounded-2xl border border-border-subtle bg-surface-sunken/70 p-3.5 space-y-2.5">
                <span className="block text-xs font-bold uppercase tracking-wider text-fg-secondary">
                  {activeGroup.requiresClass
                    ? 'Select Primary class (required)'
                    : `Select ${activeGroup.label} class`}
                </span>
                <div className="flex flex-wrap gap-2">
                  {activeGroup.classes.map((cls) => {
                    const selected = level === cls;
                    const displayLabel =
                      cls === 'JHS' ? 'All JHS' : cls === 'SHS' ? 'All SHS' : cls;
                    return (
                      <motion.button
                        key={cls}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          setLevel(cls);
                          playSelect?.();
                          if (!uploadedSource?.content && queuedFiles.length === 0) {
                            scrollToSection(uploadSectionRef);
                          }
                        }}
                        className={cn(
                          'min-h-[38px] rounded-xl border-2 px-3.5 py-1.5 text-xs font-bold transition-colors',
                          selected
                            ? 'border-accent border-b-[3px] bg-accent text-fg-inverse'
                            : 'border-border-subtle border-b-[3px] bg-surface text-fg-primary hover:border-accent/50',
                        )}
                      >
                        {displayLabel}
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {showRequiredErrors && !level?.trim() && (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-danger">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {levelGroup === 'primary'
              ? 'Select the Primary class (Basic 1–Basic 6) to continue.'
              : 'Select the participant level to continue.'}
          </p>
        )}
      </section>

      {/* Step 1C: Drag & Drop Material Upload */}
      <section
        ref={uploadSectionRef}
        className="scroll-mt-24 rounded-[var(--radius-xl)] border-2 border-b-4 border-border-subtle bg-surface p-5 shadow-surface space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-fg-primary">
              3. Upload PDFs or photos
            </h3>
            <p className="text-xs text-fg-muted">
              Multiple-choice questions will be generated directly from these materials.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className="rounded-full border border-border-subtle bg-surface-raised px-2.5 py-1 text-fg-secondary">
              PDFs: up to 10 MB total
            </span>
            <span className="rounded-full border border-border-subtle bg-surface-raised px-2.5 py-1 text-fg-secondary">
              Images: up to 20 (2 MB each)
            </span>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          onChange={(e) => {
            handleFilesAdded(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
          aria-label="Upload PDF or image files"
        />

        <motion.div
          role="button"
          tabIndex={0}
          whileHover={{ scale: 1.005 }}
          whileTap={{ scale: 0.995 }}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFilesAdded(e.dataTransfer?.files);
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-dashed p-7 text-center transition-colors focus-visible:outline-2 focus-visible:outline-accent',
            dragActive
              ? 'border-accent bg-accent-soft/70'
              : 'border-border-subtle bg-surface-sunken/50 hover:border-accent/60 hover:bg-surface-raised',
          )}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <UploadCloud className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="font-display text-sm font-bold text-fg-primary">
              Drop PDFs or photos here, or <span className="text-accent underline">browse files</span>
            </p>
            <p className="text-xs text-fg-muted">
              Supports selectable-text PDFs (up to 10 MB total) and JPG/PNG photos (up to 20 images, 2 MB each).
            </p>
          </div>
        </motion.div>

        {fileError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-semibold text-danger"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{fileError}</span>
          </div>
        )}

        {/* Queued Files List */}
        {queuedFiles.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-fg-secondary">
              <span>
                <strong>{pdfFiles.length}</strong> PDF{pdfFiles.length === 1 ? '' : 's'} ({formatBytes(totalPdfBytes)} / 10 MB) ·{' '}
                <strong>{imageFiles.length}</strong> / {MAX_IMAGE_COUNT} images
              </span>
              {pdfFiles.length > 0 && (
                <div className="h-2 w-32 overflow-hidden rounded-full bg-surface-sunken">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-300"
                    style={{ width: `${pdfSizeRatio}%` }}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <AnimatePresence>
                {queuedFiles.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94 }}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs',
                      item.status === 'failed'
                        ? 'border-danger/40 bg-danger/5'
                        : item.status === 'ready'
                        ? 'border-accent/30 bg-accent-soft/40'
                        : 'border-border-subtle bg-surface-raised',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-sunken text-fg-secondary">
                        {item.kind === 'pdf' ? (
                          <FileText className="h-4 w-4 text-accent" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="h-4 w-4 text-gold" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-fg-primary">{item.file.name}</p>
                        <p className="text-[11px] text-fg-muted">
                          {formatBytes(item.file.size)} ·{' '}
                          {item.status === 'extracting'
                            ? 'Reading...'
                            : item.status === 'ready'
                            ? 'Ready'
                            : item.status === 'failed'
                            ? item.error || 'Could not read'
                            : 'Queued'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveFile(item.id)}
                      disabled={extracting}
                      aria-label={`Remove ${item.file.name}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <Button
                type="button"
                variant={hasPendingExtraction ? 'primary' : 'secondary'}
                size="md"
                onClick={handleExtractMaterials}
                disabled={extracting || !queuedFiles.length}
                className="border-b-4 font-bold active:translate-y-0.5"
              >
                {extracting ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Reading materials...</span>
                  </>
                ) : uploadedSource?.content && !hasPendingExtraction ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Materials ready ({uploadedSource.total_characters.toLocaleString()} chars)</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Read &amp; prepare materials</span>
                  </>
                )}
              </Button>

              {uploadedSource?.content && (
                <button
                  type="button"
                  onClick={() => setPreviewOpen((open) => !open)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
                >
                  {previewOpen ? (
                    <>
                      <span>Hide extracted text</span>
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      <span>Preview extracted text ({charRatio}% of limit)</span>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        <AnimatePresence>
          {previewOpen && uploadedSource?.content && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="max-h-56 overflow-y-auto rounded-xl border border-border-subtle bg-surface-sunken p-3 font-mono text-xs leading-relaxed text-fg-secondary whitespace-pre-wrap">
                {uploadedSource.content}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Optional Focus Note */}
        <div className="border-t border-border-subtle pt-4 space-y-1.5">
          <label htmlFor="material-focus-note" className="block text-xs font-bold text-fg-secondary">
            Focus note (optional)
          </label>
          <Input
            id="material-focus-note"
            type="text"
            maxLength={300}
            value={focusNote}
            onChange={(e) => setFocusNote(e.target.value)}
            placeholder="e.g., Focus on photosynthesis and leaf structure on pages 2–4"
            className="text-base"
          />
        </div>

        {showRequiredErrors && !uploadedSource?.content && (
          <p className="flex items-center gap-1.5 text-xs font-semibold text-danger">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {queuedFiles.length
              ? 'Click "Read & prepare materials" so we can extract the text before continuing.'
              : 'Upload at least one PDF or image to continue.'}
          </p>
        )}
      </section>
    </motion.div>
  );
}
