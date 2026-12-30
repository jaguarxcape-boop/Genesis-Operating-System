import { useCallback, useMemo, useRef, useState } from 'react';
import { updateSavedLessonPlan } from '../../../api/staff/lessons';
import { updatePublicPlan } from '../../../utils/publicLessonStorage';
import {
  EDITABLE_LIST_PATHS,
  EDITABLE_NOTE_PATHS,
  EDITABLE_SCALAR_PATHS,
  editableKind,
  isRichHtmlEmpty,
  normaliseNoteShape,
  originalList,
  originalText,
  plainTextToRichHtml,
  readPath,
} from './richText';

const formatPath = (segments) =>
  segments.reduce(
    (acc, segment) =>
      typeof segment === 'number'
        ? `${acc}[${segment}]`
        : acc
          ? `${acc}.${segment}`
          : String(segment),
    '',
  );

const readSegments = (data, segments) =>
  segments.reduce(
    (acc, segment) => (acc === null || acc === undefined ? undefined : acc[segment]),
    data,
  );

/**
 * Expands the editable path templates against a document into the concrete paths
 * it actually has: `phases.phase_2_main_activities[*].title` becomes one path per
 * step that exists. This is how the draft is seeded without the editor having to
 * know the shape of either artifact.
 */
export function expandEditablePaths(planData) {
  const paths = [];

  [...EDITABLE_SCALAR_PATHS, ...EDITABLE_LIST_PATHS, ...EDITABLE_NOTE_PATHS].forEach(
    (template) => {
      let branches = [[]];

      template.split('.').forEach((part) => {
        const wildcard = part.endsWith('[*]');
        const key = wildcard ? part.slice(0, -3) : part;
        const next = [];

        branches.forEach((segments) => {
          const container = readSegments(planData, segments);
          if (!container || typeof container !== 'object' || !(key in container)) return;

          if (!wildcard) {
            next.push([...segments, key]);
            return;
          }

          const items = container[key];
          if (!Array.isArray(items)) return;
          items.forEach((_item, index) => next.push([...segments, key, index]));
        });

        branches = next;
      });

      branches.forEach((segments) => paths.push(formatPath(segments)));
    },
  );

  if (planData && planData.doc_type !== 'learner_notes') {
    paths.push('lesson_overview.date');
    if (!Array.isArray(planData.exemplar_lessons) || planData.exemplar_lessons.length <= 1) {
      paths.push('lesson_overview.core_competencies');
    }
  }

  return Array.from(new Set(paths));
}

/**
 * The editing state behind both the GES lesson note and the learner notes.
 *
 * One hook for both sheets on purpose: the two documents have already drifted
 * apart once (the learner-notes artifact exists because of it), and editing is
 * exactly the kind of feature that would drift again if it were written twice.
 *
 * Values are read through `value`/`list` by field path. Each resolves in this
 * order — the unsaved draft, then the saved edit, then the engine's own text — so
 * what a teacher sees while editing is what they will get when they save.
 */
export default function usePlanEditor({ planData, planId, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  // The seeded draft, so "unsaved changes" means "differs from what was loaded"
  // rather than "editing mode is open".
  const baseline = useRef('');

  const edits = useMemo(() => planData?.edits || {}, [planData]);
  const editedCount = Object.keys(edits).length;

  const value = useCallback(
    (path, fallbackText = '') => {
      const fromDraft = draft[path];
      if (typeof fromDraft === 'string') return fromDraft;
      // A list-shaped field may be shown as one block of prose (the detailed
      // learner notes are), so its draft can arrive either way.
      if (Array.isArray(fromDraft)) return fromDraft.filter(Boolean).join('');

      const stored = edits[path];
      if (typeof stored === 'string') return stored;
      if (Array.isArray(stored)) return stored.filter(Boolean).join('');

      const original = originalText(planData, path);
      return plainTextToRichHtml(original || fallbackText || '');
    },
    [draft, edits, planData],
  );

  const list = useCallback(
    (path, fallback = []) => {
      const fromDraft = draft[path];
      if (Array.isArray(fromDraft)) return fromDraft;
      if (typeof fromDraft === 'string') return [fromDraft];

      const stored = edits[path];
      if (Array.isArray(stored)) return stored;
      if (typeof stored === 'string') return [stored];

      const original = originalList(planData, path);
      const source = original.length ? original : fallback;
      return source.map((item) => plainTextToRichHtml(String(item ?? '')));
    },
    [draft, edits, planData],
  );

  const isEdited = useCallback((path) => edits[path] !== undefined, [edits]);
  const canEdit = useCallback(
    (path) => path === 'custom_document_html' || editableKind(path) !== null,
    [],
  );

  const setValue = useCallback((path, html) => {
    setDraft((current) => ({ ...current, [path]: html }));
  }, []);

  const setList = useCallback((path, items) => {
    setDraft((current) => ({ ...current, [path]: items }));
  }, []);

  /**
   * The board note as `{title, sections}`, resolving in the usual order: the
   * unsaved draft, then the saved edit, then whatever the engine produced — which
   * may be the structured shape or a legacy markdown string.
   */
  const note = useCallback(
    (path, fallback = { title: '', sections: [] }) => {
      const fromDraft = draft[path];
      if (fromDraft && typeof fromDraft === 'object' && !Array.isArray(fromDraft)) {
        return fromDraft;
      }
      const stored = edits[path];
      if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
        return normaliseNoteShape(stored);
      }
      const original = readPath(planData, path);
      if (original === null || original === undefined) {
        return normaliseNoteShape(fallback);
      }
      return normaliseNoteShape(original);
    },
    [draft, edits, planData],
  );

  const setNote = useCallback((path, value) => {
    setDraft((current) => ({ ...current, [path]: value }));
  }, []);

  const begin = useCallback(() => {
    const seed = {};
    expandEditablePaths(planData).forEach((path) => {
      const kind = editableKind(path);
      // A note is one object, a list is an array, everything else is markup.
      seed[path] = kind === 'note'
        ? note(path)
        : kind === 'list'
          ? list(
              path,
              path === 'lesson_overview.core_competencies'
                ? planData?.lesson_overview?.core_competencies || planData?.curriculum_metadata?.core_competencies || []
                : [],
            )
          : value(path, path === 'lesson_overview.date' ? planData?.created_on || '' : '');
    });
    if (typeof edits.custom_document_html === 'string' && edits.custom_document_html.trim()) {
      seed.custom_document_html = edits.custom_document_html;
    }
    baseline.current = JSON.stringify(seed);
    setDraft(seed);
    setNotice(null);
    setEditing(true);
  }, [list, note, planData, value]);

  const discard = useCallback(() => {
    setDraft({});
    baseline.current = '';
    setNotice(null);
    setEditing(false);
  }, []);

  /** Persists the draft, remembering which teacher changed it and when. */
  const save = useCallback(async () => {
    if (!planId) {
      setNotice({
        tone: 'error',
        message: 'This document has no saved record yet, so edits cannot be stored.',
      });
      return false;
    }

    setSaving(true);
    try {
      const editsBody = {};
      Object.entries(draft).forEach(([path, entry]) => {
        // Blank list rows are dropped rather than stored as empty bullets.
        editsBody[path] = Array.isArray(entry)
          ? entry.filter((item) => !isRichHtmlEmpty(item))
          : entry;
      });

      let envelope;
      if (String(planId).startsWith('local_')) {
        envelope = updatePublicPlan(planId, { edits: editsBody, replace: true });
        setNotice({ tone: 'success', message: 'Changes saved to local storage.' });
      } else {
        envelope = await updateSavedLessonPlan(planId, {
          edits: editsBody,
          replace: true,
          expected_version: planData?.version,
        });
        const rejected = envelope?.rejected_fields || [];
        if (rejected.length) {
          setNotice({
            tone: 'warning',
            message: `Saved, but ${rejected.length} field(s) are not editable and were left as generated.`,
          });
        } else {
          setNotice({ tone: 'success', message: 'Changes saved to this note.' });
        }
      }

      setDraft({});
      baseline.current = '';
      setEditing(false);
      if (onSaved) onSaved(envelope);
      return true;
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error?.message || 'Could not save your changes.',
        action: { label: 'Retry save', onClick: () => save() },
      });
      return false;
    } finally {
      setSaving(false);
    }
  }, [draft, onSaved, planData?.version, planId]);

  /** Hands the document back to the engine's own wording. */
  const reset = useCallback(async () => {
    if (!planId || !editedCount) return false;
    setSaving(true);
    try {
      let envelope;
      if (String(planId).startsWith('local_')) {
        envelope = updatePublicPlan(planId, { edits: {}, replace: true });
      } else {
        envelope = await updateSavedLessonPlan(planId, {
          edits: {},
          replace: true,
          expected_version: planData?.version,
        });
      }
      setDraft({});
      baseline.current = '';
      setEditing(false);
      setNotice({ tone: 'success', message: 'Reverted to the generated text.' });
      if (onSaved) onSaved(envelope);
      return true;
    } catch (error) {
      setNotice({
        tone: 'error',
        message: error?.message || 'Could not revert this note.',
        action: { label: 'Retry revert', onClick: () => reset() },
      });
      return false;
    } finally {
      setSaving(false);
    }
  }, [editedCount, onSaved, planData?.version, planId]);

  return {
    editing,
    saving,
    notice,
    editedCount,
    subject: planData?.curriculum_metadata?.subject || '',
    languageVariant: planData?.curriculum_metadata?.language_variant || '',
    dirty: editing && JSON.stringify(draft) !== baseline.current,
    begin,
    discard,
    save,
    reset,
    value,
    list,
    note,
    setNote,
    setValue,
    setList,
    canEdit,
    isEdited,
    clearNotice: () => setNotice(null),
  };
}
