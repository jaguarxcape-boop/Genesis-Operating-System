import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Layers,
  Printer,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import KeyTermsDeck from './blocks/KeyTermsDeck';

export default function NotesStudioPanel({
  keyWords = [],
  reviewQuestions = [],
  statusMap = {},
  isFinalized = false,
  onFinalize,
  onJumpToQuestion,
  speechSupported = false,
  isSpeakingFull = false,
  onToggleSpeakFull,
  onOpenCopilot,
  onCopyText,
  copied = false,
  hasContent = true,
  onSwitchToPrint,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState(keyWords.length ? 'terms' : reviewQuestions.length ? 'check' : 'tools');
  const [isLearnShell] = useState(
    () => typeof document !== 'undefined' && Boolean(document.querySelector('.learn-app-root')),
  );

  const masteredCount = reviewQuestions.filter((q) => statusMap[q.id] === 'got_it').length;
  const reviewAgainCount = reviewQuestions.filter((q) => statusMap[q.id] === 'review').length;
  const pct = reviewQuestions.length ? Math.round((masteredCount / reviewQuestions.length) * 100) : 0;

  return (
    <aside className="lns-studio-panel" aria-label="Study tools panel">
      <div className="lns-studio-panel-head">
        <span className="lns-eyebrow">Study Studio</span>
        {onClose && (
          <button type="button" className="lns-icon-btn" onClick={onClose} aria-label="Close study studio">
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="lns-studio-tabs" role="tablist" aria-label="Study tools">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'terms'}
          className={`lns-studio-tab${activeTab === 'terms' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('terms')}
        >
          <Layers size={15} aria-hidden="true" />
          <span>Terms</span>
          {keyWords.length > 0 && <span className="lns-tab-badge">{keyWords.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'check'}
          className={`lns-studio-tab${activeTab === 'check' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('check')}
        >
          <ClipboardCheck size={15} aria-hidden="true" />
          <span>Check</span>
          {reviewQuestions.length > 0 && <span className="lns-tab-badge">{masteredCount}/{reviewQuestions.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'tools'}
          className={`lns-studio-tab${activeTab === 'tools' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('tools')}
        >
          <Wrench size={15} aria-hidden="true" />
          <span>Tools</span>
        </button>
      </div>

      <div className="lns-studio-tab-body" role="tabpanel">
        {activeTab === 'terms' && (
          <KeyTermsDeck keyWords={keyWords} mode="studio" />
        )}

        {activeTab === 'check' && (
          reviewQuestions.length > 0 ? (
            <div className="lns-check-summary">
              <div className="lns-check-stats">
                <div>
                  <strong>{pct}%</strong>
                  <span>mastered</span>
                </div>
                <div className="lns-check-counts">
                  <span className="is-got-it"><CheckCircle2 size={13} aria-hidden="true" /> {masteredCount} got it</span>
                  <span className="is-review"><RotateCcw size={13} aria-hidden="true" /> {reviewAgainCount} review</span>
                </div>
              </div>
              <div className="lns-progress-track" aria-hidden="true">
                <div className="lns-progress-fill is-success" style={{ width: `${pct}%` }} />
              </div>

              <div className="lns-qjump-grid" role="group" aria-label="Jump to review question">
                {reviewQuestions.map((q, idx) => {
                  const status = statusMap[q.id];
                  return (
                    <button
                      key={q.id}
                      type="button"
                      className={`lns-qjump-pill${status === 'got_it' ? ' is-got-it' : status === 'review' ? ' is-review' : ''}`}
                      onClick={() => onJumpToQuestion(q.id)}
                      aria-label={`Jump to question ${idx + 1}${status ? ` (${status.replace('_', ' ')})` : ''}`}
                    >
                      Q{idx + 1}
                    </button>
                  );
                })}
              </div>
              <p className="lns-muted-note">
                Tap any question pill to jump straight to it and test your recall before revealing the answer.
              </p>
            </div>
          ) : (
            <div className="lns-panel-empty">
              <ClipboardCheck size={20} aria-hidden="true" />
              <p>
                {isFinalized
                  ? 'Generate a short understanding quiz from your finalized notes below.'
                  : "Finalize your notes when you're ready to generate a short understanding quiz."}
              </p>
              {!isFinalized && onFinalize && (
                <button
                  type="button"
                  className="lns-finalize-btn"
                  onClick={onFinalize}
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  <span>Finalize notes</span>
                </button>
              )}
            </div>
          )
        )}

        {activeTab === 'tools' && (
          <div className="lns-tools-list">
            {speechSupported && hasContent && (
              <button
                type="button"
                className={`lns-tool-action${isSpeakingFull ? ' is-active' : ''}`}
                onClick={onToggleSpeakFull}
              >
                {isSpeakingFull ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}
                <span>
                  <strong>{isSpeakingFull ? 'Stop reading aloud' : 'Listen to full notes'}</strong>
                  <small>Audio playback using your browser voice</small>
                </span>
              </button>
            )}

            {onOpenCopilot && (
              <button type="button" className="lns-tool-action" onClick={onOpenCopilot}>
                <Sparkles size={18} aria-hidden="true" />
                <span>
                  <strong>Ask AI about these notes</strong>
                  <small>Get extra examples or simpler explanations</small>
                </span>
              </button>
            )}

            {hasContent && (
              <button type="button" className="lns-tool-action" onClick={onCopyText}>
                {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                <span>
                  <strong>{copied ? 'Copied to clipboard!' : 'Copy plain text'}</strong>
                  <small>Paste cleanly into WhatsApp, Docs, or notes</small>
                </span>
              </button>
            )}

            <button type="button" className="lns-tool-action" onClick={onSwitchToPrint}>
              <Printer size={18} aria-hidden="true" />
              <span>
                <strong>Print, Edit &amp; Export</strong>
                <small>Open A4 sheet for Word (.docx), PDF &amp; editing</small>
              </span>
            </button>

            {isLearnShell && (
              <Link to="/practice" className="lns-tool-action lns-tool-action--primary">
                <Target size={18} aria-hidden="true" />
                <span>
                  <strong>Practice this topic</strong>
                  <small>Try quick NaCCA-aligned warm-up questions</small>
                </span>
              </Link>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
