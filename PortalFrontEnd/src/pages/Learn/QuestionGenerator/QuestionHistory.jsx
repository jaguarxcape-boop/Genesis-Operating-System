import React, { useMemo, useState } from 'react';
import {
  Archive, ArrowLeft, BookOpenText, Check, Clock3, FileStack, Pencil, Search, Trash2, X,
} from 'lucide-react';
import { formatRelativeTime } from '../../../utils/publicQuestionMemory';
import './QuestionHistory.css';

function formatName(value) {
  return value === 'subjective' ? 'Written response' : 'Multiple choice';
}

function displayDate(value) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function QuestionHistory({
  summaries = [],
  loading = false,
  onBack,
  onOpen,
  onDelete,
  onClear,
  onRename,
}) {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  const subjects = useMemo(() => [...new Set(summaries.map((item) => item.subject).filter(Boolean))].sort(), [summaries]);
  const levels = useMemo(() => [...new Set(summaries
    .filter((item) => !subjectFilter || item.subject === subjectFilter)
    .map((item) => item.level).filter(Boolean))].sort(), [summaries, subjectFilter]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return summaries.filter((item) => {
      if (subjectFilter && item.subject !== subjectFilter) return false;
      if (levelFilter && item.level !== levelFilter) return false;
      if (formatFilter && item.question_format !== formatFilter) return false;
      if (!query) return true;
      return [item.title, item.subject, item.level, ...(item.indicator_codes || [])]
        .filter(Boolean).some((value) => String(value).toLowerCase().includes(query));
    });
  }, [summaries, search, subjectFilter, levelFilter, formatFilter]);

  const beginRename = (item) => {
    setRenamingId(item.history_id);
    setRenameValue(item.title || `${item.subject || 'Question set'}${item.level ? ` · ${item.level}` : ''}`);
  };

  const commitRename = async (item) => {
    const title = renameValue.trim();
    if (!title) return;
    await onRename(item.history_id, title);
    setRenamingId(null);
  };

  return (
    <section className="public-question-history" aria-labelledby="question-history-title">
      <header className="public-question-history-header">
        <div>
          <p className="public-questions-kicker">SAVED IN THIS BROWSER</p>
          <h2 id="question-history-title">Question history</h2>
          <p>Reopen past question sets, including your saved edits and generation notes.</p>
        </div>
        <div className="public-question-history-header-actions">
          {summaries.length > 0 && (
            <button type="button" className="public-question-history-clear" onClick={onClear}>
              <Trash2 size={17} aria-hidden="true" /> Clear history
            </button>
          )}
          <button type="button" className="public-question-history-back" onClick={onBack}>
            <ArrowLeft size={17} aria-hidden="true" /> Back to generator
          </button>
        </div>
      </header>

      {summaries.length > 0 && (
        <div className="public-question-history-filters" aria-label="Filter question history">
          <label className="public-question-history-search">
            <span>Search saved sets</span>
            <span className="public-question-history-search-control">
              <Search size={17} aria-hidden="true" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Subject, class, or indicator" />
            </span>
          </label>
          <label>
            <span>Subject</span>
            <select value={subjectFilter} onChange={(event) => { setSubjectFilter(event.target.value); setLevelFilter(''); }}>
              <option value="">All subjects</option>
              {subjects.map((subject) => <option key={subject} value={subject}>{subject}</option>)}
            </select>
          </label>
          <label>
            <span>Class</span>
            <select value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)}>
              <option value="">All classes</option>
              {levels.map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
          </label>
          <label>
            <span>Format</span>
            <select value={formatFilter} onChange={(event) => setFormatFilter(event.target.value)}>
              <option value="">All formats</option>
              <option value="multiple_choice">Multiple choice</option>
              <option value="subjective">Written response</option>
            </select>
          </label>
        </div>
      )}

      {loading ? (
        <div className="public-question-history-empty" role="status">Loading saved question sets…</div>
      ) : summaries.length === 0 ? (
        <div className="public-question-history-empty">
          <span className="public-question-history-empty-icon"><Archive size={25} aria-hidden="true" /></span>
          <h3>Your question history will appear here</h3>
          <p>Each question set you generate will be saved here, so a new set won’t replace an earlier one.</p>
          <button type="button" className="primary" onClick={onBack}>Create questions</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="public-question-history-empty" role="status">
          <h3>No saved sets match these filters</h3>
          <p>Change your search or clear one of the filters to see more history.</p>
          <button type="button" onClick={() => { setSearch(''); setSubjectFilter(''); setLevelFilter(''); setFormatFilter(''); }}>Clear filters</button>
        </div>
      ) : (
        <div className="public-question-history-list" aria-label={`${filtered.length} saved question sets`}>
          {filtered.map((item) => (
            <article className="public-question-history-card" key={item.history_id}>
              <div className="public-question-history-card-main">
                <div className="public-question-history-card-title-row">
                  <span className="public-question-history-format-icon" aria-hidden="true">
                    {item.question_format === 'subjective' ? <BookOpenText size={19} /> : <FileStack size={19} />}
                  </span>
                  {renamingId === item.history_id ? (
                    <form className="public-question-history-rename" onSubmit={(event) => { event.preventDefault(); commitRename(item); }}>
                      <label className="public-questions-sr-only" htmlFor={`history-title-${item.history_id}`}>Question set name</label>
                      <input id={`history-title-${item.history_id}`} autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} maxLength={100} />
                      <button type="submit" aria-label="Save name"><Check size={17} aria-hidden="true" /></button>
                      <button type="button" aria-label="Cancel rename" onClick={() => setRenamingId(null)}><X size={17} aria-hidden="true" /></button>
                    </form>
                  ) : (
                    <div className="public-question-history-title-copy">
                      <h3>{item.title || [item.subject || 'Question set', item.level].filter(Boolean).join(' · ')}</h3>
                      <p>{item.subject}{item.level ? ` · ${item.level}` : ''}</p>
                    </div>
                  )}
                </div>
                <div className="public-question-history-meta">
                  <span><Clock3 size={14} aria-hidden="true" /> <time dateTime={item.created_at}>{displayDate(item.created_at)}</time> · {formatRelativeTime(item.created_at)}</span>
                  <span>{item.question_count} question{item.question_count === 1 ? '' : 's'}</span>
                  <span>{formatName(item.question_format)}</span>
                  <span className={`public-question-history-status ${item.generation_status === 'partial' ? 'is-partial' : ''}`}>
                    {item.generation_status === 'partial' ? 'Partial' : 'Complete'}
                  </span>
                  {item.has_edits && <span>Edited</span>}
                </div>
                {item.indicator_codes?.length > 0 && (
                  <p className="public-question-history-indicators">
                    {item.indicator_codes.slice(0, 5).join(', ')}{item.indicator_codes.length > 5 ? ` +${item.indicator_codes.length - 5} more` : ''}
                  </p>
                )}
              </div>
              <div className="public-question-history-card-actions">
                <button type="button" className="primary" onClick={() => onOpen(item.history_id)}>Open set</button>
                {renamingId !== item.history_id && (
                  <button type="button" aria-label={`Rename ${item.title || item.subject || 'question set'}`} onClick={() => beginRename(item)}>
                    <Pencil size={16} aria-hidden="true" /><span className="public-questions-sr-only">Rename</span>
                  </button>
                )}
                <button type="button" className="public-question-history-delete" aria-label={`Delete ${item.title || item.subject || 'question set'}`} onClick={() => onDelete(item.history_id)}>
                  <Trash2 size={16} aria-hidden="true" /><span className="public-questions-sr-only">Delete</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
