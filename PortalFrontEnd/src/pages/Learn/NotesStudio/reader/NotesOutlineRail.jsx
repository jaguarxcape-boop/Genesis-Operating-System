import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  ShieldCheck,
  X,
} from 'lucide-react';

export default function NotesOutlineRail({
  meta,
  outline = [],
  timeline = [],
  lessonMinutes = 40,
  activeSectionId,
  scrollProgress = 0,
  onSelectSection,
  onClose,
}) {
  const [groundingExpanded, setGroundingExpanded] = useState(false);
  const navItems = timeline.length ? timeline : outline;

  return (
    <aside className="lns-outline-rail" aria-label="Sources and note outline">
      {onClose && (
        <div className="lns-mobile-drawer-head">
          <strong>Sources &amp; Outline</strong>
          <button type="button" className="lns-icon-btn" onClick={onClose} aria-label="Close outline">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* NaCCA Grounding Sources Card */}
      <section className="lns-source-card" aria-label="Curriculum grounding sources">
        <div className="lns-source-card-head">
          <span className="lns-source-badge lns-source-badge--silent">
            <ShieldCheck size={14} aria-hidden="true" />
            NaCCA Grounded
          </span>
          {meta.week && <span className="lns-source-week">Week {meta.week}</span>}
        </div>

        <div className="lns-source-meta">
          {meta.level && <span>{meta.level}</span>}
          {meta.subject && <span>{meta.subject}</span>}
        </div>

        {meta.indicatorCode && (
          <div className="lns-indicator-pill">{meta.indicatorCode}</div>
        )}

        <button
          type="button"
          className="lns-source-expand-btn"
          aria-expanded={groundingExpanded}
          onClick={() => setGroundingExpanded((prev) => !prev)}
        >
          <span>{groundingExpanded ? 'Hide curriculum details' : 'View official indicator'}</span>
          {groundingExpanded ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
        </button>

        {groundingExpanded && (
          <div className="lns-source-details">
            {meta.strandName && (
              <div>
                <span className="lns-source-detail-label">Strand</span>
                <p>{meta.strandCode ? `${meta.strandCode}: ` : ''}{meta.strandName}</p>
              </div>
            )}
            {meta.subStrandName && (
              <div>
                <span className="lns-source-detail-label">Sub-Strand</span>
                <p>{meta.subStrandCode ? `${meta.subStrandCode}: ` : ''}{meta.subStrandName}</p>
              </div>
            )}
            {meta.contentStandardDescription && (
              <div>
                <span className="lns-source-detail-label">Content Standard</span>
                <p>{meta.contentStandardCode ? `${meta.contentStandardCode}: ` : ''}{meta.contentStandardDescription}</p>
              </div>
            )}
            {meta.indicatorDescription && (
              <div>
                <span className="lns-source-detail-label">Official Indicator</span>
                <p>{meta.indicatorDescription}</p>
              </div>
            )}
          </div>
        )}

        {meta.uploadedSources?.length > 0 && (
          <div className="lns-attached-sources">
            <span className="lns-source-detail-label">Attached sources</span>
            <ul>
              {meta.uploadedSources.map((src, idx) => (
                <li key={idx}>
                  <FileText size={13} aria-hidden="true" />
                  <span>{src}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Scroll-Spy Outline */}
      {navItems.length > 0 && (
        <nav className="lns-toc" aria-label="Note sections">
          <div className="lns-toc-head">
            <span className="lns-eyebrow">Timeline</span>
            <span className="lns-reading-time">
              <Clock size={13} aria-hidden="true" />
              {lessonMinutes} min class
            </span>
          </div>

          <div className="lns-progress-track" aria-hidden="true">
            <div className="lns-progress-fill" style={{ width: `${Math.round(scrollProgress * 100)}%` }} />
          </div>

          <ol className="lns-toc-list">
            {navItems.map((item) => {
              const isActive = activeSectionId === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`lns-toc-link${isActive ? ' is-active' : ''}`}
                    aria-current={isActive ? 'location' : undefined}
                    onClick={() => onSelectSection(item.id)}
                  >
                    {item.timeRange ? (
                      <span className="lns-toc-time">{item.timeRange}</span>
                    ) : (
                      <span className="lns-toc-dot" aria-hidden="true" />
                    )}
                    <span className="lns-toc-label">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
    </aside>
  );
}
