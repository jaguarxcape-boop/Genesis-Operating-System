import { AlertTriangle, Check, X } from 'lucide-react';
import NoteText from '../NoteText';

export default function MisconceptionCompare({ section }) {
  const items = Array.isArray(section?.misconceptions) ? section.misconceptions : [];
  if (!items.length) return null;

  return (
    <article id={section.id} className="lns-card lns-misconception-card" tabIndex={-1}>
      <header className="lns-section-header">
        <div className="lns-section-title-group">
          <span className="lns-section-icon is-warning" aria-hidden="true">
            <AlertTriangle size={18} />
          </span>
          <div>
            <span className="lns-eyebrow">Watch out for this</span>
            <h2><NoteText value={section.heading || 'Common misconceptions'} /></h2>
          </div>
        </div>
      </header>

      <div className="lns-misconception-list">
        {items.map((item, idx) => (
          item.wrong ? (
            <div key={idx} className="lns-compare-pair">
              <div className="lns-compare-side is-wrong">
                <span className="lns-compare-badge">
                  <X size={14} aria-hidden="true" /> Common mistake
                </span>
                <p><NoteText value={item.wrong} /></p>
              </div>
              <div className="lns-compare-side is-right">
                <span className="lns-compare-badge">
                  <Check size={14} aria-hidden="true" /> Accurate idea
                </span>
                <p><NoteText value={item.right} /></p>
              </div>
            </div>
          ) : (
            <div key={idx} className="lns-inline-misconception">
              <AlertTriangle size={17} aria-hidden="true" />
              <div><NoteText value={item.right || item.raw} /></div>
            </div>
          )
        ))}
      </div>
    </article>
  );
}
