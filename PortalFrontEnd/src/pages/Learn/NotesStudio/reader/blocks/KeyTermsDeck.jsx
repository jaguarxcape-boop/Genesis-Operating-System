import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Languages, Layers, RotateCw, Search } from 'lucide-react';
import NoteText from '../NoteText';

export default function KeyTermsDeck({ keyWords = [], mode = 'grid', id }) {
  const [query, setQuery] = useState('');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return keyWords;
    return keyWords.filter((kw) => (
      kw.term.toLowerCase().includes(q)
      || kw.meaning.toLowerCase().includes(q)
      || (kw.l1 && kw.l1.toLowerCase().includes(q))
    ));
  }, [keyWords, query]);

  if (!keyWords.length) {
    return mode === 'studio' ? (
      <div className="lns-panel-empty">
        <Languages size={20} aria-hidden="true" />
        <p>No key terms were included in these notes.</p>
      </div>
    ) : null;
  }

  if (mode === 'studio') {
    const safeIndex = Math.min(cardIndex, Math.max(0, filtered.length - 1));
    const current = filtered[safeIndex];

    const go = (delta) => {
      setFlipped(false);
      setCardIndex((prev) => {
        if (!filtered.length) return 0;
        return (prev + delta + filtered.length) % filtered.length;
      });
    };

    return (
      <div className="lns-terms-studio">
        <label className="lns-terms-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setCardIndex(0);
              setFlipped(false);
            }}
            placeholder={`Search ${keyWords.length} key terms...`}
            aria-label="Search key terms"
          />
        </label>

        {current ? (
          <>
            <button
              type="button"
              className={`lns-flashcard${flipped ? ' is-flipped' : ''}`}
              onClick={() => setFlipped((prev) => !prev)}
              aria-pressed={flipped}
              aria-label={flipped ? 'Show term' : 'Flip flashcard to see definition'}
            >
              <span className="lns-flashcard-top">
                <span className="lns-eyebrow">{flipped ? 'Definition' : 'Term'}</span>
                <span className="lns-flashcard-hint">
                  <RotateCw size={13} aria-hidden="true" /> Tap to flip
                </span>
              </span>
              <span className="lns-flashcard-main">
                {flipped ? (
                  <>
                    <NoteText value={current.meaning || 'No definition provided.'} />
                    {current.l1 && (
                      <span className="lns-l1-chip">L1: {current.l1}</span>
                    )}
                  </>
                ) : (
                  <strong><NoteText value={current.term} /></strong>
                )}
              </span>
            </button>

            <div className="lns-flashcard-nav">
              <button type="button" className="lns-icon-btn" onClick={() => go(-1)} aria-label="Previous term">
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <span className="lns-flashcard-count">{safeIndex + 1} / {filtered.length}</span>
              <button type="button" className="lns-icon-btn" onClick={() => go(1)} aria-label="Next term">
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>

            <ul className="lns-terms-mini-list">
              {filtered.map((kw, idx) => (
                <li key={`${kw.term}-${idx}`}>
                  <button
                    type="button"
                    className={`lns-terms-mini-btn${idx === safeIndex ? ' is-active' : ''}`}
                    onClick={() => {
                      setCardIndex(idx);
                      setFlipped(false);
                    }}
                  >
                    <strong><NoteText value={kw.term} /></strong>
                    {kw.l1 && <span className="lns-l1-chip">{kw.l1}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="lns-muted-note">No key terms match &ldquo;{query}&rdquo;.</p>
        )}
      </div>
    );
  }

  return (
    <article id={id} className="lns-card lns-terms-card" tabIndex={-1}>
      <header className="lns-section-header">
        <div className="lns-section-title-group">
          <span className="lns-section-icon is-info" aria-hidden="true">
            <Layers size={18} />
          </span>
          <div>
            <span className="lns-eyebrow">{keyWords.length} key {keyWords.length === 1 ? 'term' : 'terms'}</span>
            <h2>Words to know</h2>
          </div>
        </div>
      </header>

      <dl className="lns-terms-grid">
        {keyWords.map((kw, idx) => (
          <div key={`${kw.term}-${idx}`} className="lns-term-item">
            <dt>
              <NoteText value={kw.term} />
              {kw.l1 && <span className="lns-l1-chip">L1: {kw.l1}</span>}
            </dt>
            <dd><NoteText value={kw.meaning} /></dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
