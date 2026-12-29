import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, LoaderCircle, RotateCcw } from 'lucide-react';
import { fetchCurriculumBootstrap } from '../../../../api/staff/lessons';

const LAST_LEVEL_KEY = 'genesis_notes_studio_last_level';

function readLastLevel() {
  try {
    return localStorage.getItem(LAST_LEVEL_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastLevel(level) {
  try {
    if (level) localStorage.setItem(LAST_LEVEL_KEY, level);
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export default function CurriculumBrowsePanel({ selectedIndicator, onSelectIndicator }) {
  const [trees, setTrees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedLevel, setSelectedLevel] = useState(() => readLastLevel());
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedStrandCode, setSelectedStrandCode] = useState('');
  const [selectedSubStrandCode, setSelectedSubStrandCode] = useState('');

  useEffect(() => {
    let active = true;
    fetchCurriculumBootstrap()
      .then((data) => {
        if (!active) return;
        const list = Object.values(data?.trees || {});
        setTrees(list);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        console.error('Failed to load curriculum classes and subjects:', err);
        setError('Could not load classes and subjects. Try searching above or reload.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const levels = useMemo(() => {
    const unique = [...new Set(trees.map((t) => t.level).filter(Boolean))];
    return unique.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [trees]);

  const activeLevel = levels.includes(selectedLevel) ? selectedLevel : (levels[0] || '');

  const subjects = useMemo(() => {
    if (!activeLevel) return [];
    return [...new Set(
      trees
        .filter((t) => t.level === activeLevel)
        .map((t) => t.subject)
        .filter(Boolean),
    )].sort((a, b) => a.localeCompare(b));
  }, [trees, activeLevel]);

  const activeSubject = subjects.includes(selectedSubject) ? selectedSubject : '';

  const activeTree = useMemo(
    () => trees.find((t) => t.level === activeLevel && t.subject === activeSubject) || null,
    [trees, activeLevel, activeSubject],
  );

  const strands = activeTree?.strands || [];
  const activeStrand = strands.find((s) => s.code === selectedStrandCode) || null;
  const subStrands = activeStrand?.sub_strands || [];
  const activeSubStrand = subStrands.find((sub) => sub.code === selectedSubStrandCode) || null;
  const standards = activeSubStrand?.content_standards || [];

  const handleChooseLevel = (level) => {
    setSelectedLevel(level);
    saveLastLevel(level);
    setSelectedSubject('');
    setSelectedStrandCode('');
    setSelectedSubStrandCode('');
  };

  const handleChooseSubject = (subject) => {
    setSelectedSubject(subject);
    setSelectedStrandCode('');
    setSelectedSubStrandCode('');
  };

  const handleReset = () => {
    setSelectedSubject('');
    setSelectedStrandCode('');
    setSelectedSubStrandCode('');
  };

  if (loading) {
    return (
      <div className="lns-browse-state">
        <LoaderCircle size={20} className="lns-spin" aria-hidden="true" />
        <span>Loading classes and subjects...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="lns-browse-state is-error" role="alert">
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="lns-browse-panel">
      {/* Level Pills */}
      <div className="lns-browse-group">
        <div className="lns-browse-label-row">
          <span className="lns-browse-step-label">1. Class / Level</span>
        </div>
        <div className="lns-pill-row" role="group" aria-label="Select class level">
          {levels.map((level) => (
            <button
              key={level}
              type="button"
              className={`lns-choice-pill${activeLevel === level ? ' is-selected' : ''}`}
              aria-pressed={activeLevel === level}
              onClick={() => handleChooseLevel(level)}
            >
              {level}
            </button>
          ))}
        </div>
      </div>

      {/* Subject Pills */}
      {activeLevel && (
        <div className="lns-browse-group">
          <div className="lns-browse-label-row">
            <span className="lns-browse-step-label">2. Subject</span>
            {activeSubject && (
              <button type="button" className="lns-link-btn" onClick={handleReset}>
                <RotateCcw size={13} aria-hidden="true" /> Change subject
              </button>
            )}
          </div>
          <div className="lns-pill-row" role="group" aria-label="Select subject">
            {subjects.map((subject) => (
              <button
                key={subject}
                type="button"
                className={`lns-choice-pill${activeSubject === subject ? ' is-selected' : ''}`}
                aria-pressed={activeSubject === subject}
                onClick={() => handleChooseSubject(subject)}
              >
                {subject}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Strand → Sub-Strand → Indicators inline explorer */}
      {activeTree && (
        <div className="lns-browse-cascade">
          <div className="lns-browse-col">
            <span className="lns-browse-step-label">3. Strand</span>
            <div className="lns-browse-list" role="radiogroup" aria-label="Strands">
              {strands.map((strand) => {
                const selected = strand.code === selectedStrandCode;
                return (
                  <button
                    key={strand.code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`lns-browse-item${selected ? ' is-selected' : ''}`}
                    onClick={() => {
                      setSelectedStrandCode(strand.code);
                      setSelectedSubStrandCode('');
                    }}
                  >
                    <span className="lns-browse-code">{strand.code}</span>
                    <span className="lns-browse-name">{strand.name}</span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lns-browse-col">
            <span className="lns-browse-step-label">4. Sub-strand</span>
            {activeStrand ? (
              <div className="lns-browse-list" role="radiogroup" aria-label="Sub-strands">
                {subStrands.map((sub) => {
                  const selected = sub.code === selectedSubStrandCode;
                  return (
                    <button
                      key={sub.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`lns-browse-item${selected ? ' is-selected' : ''}`}
                      onClick={() => setSelectedSubStrandCode(sub.code)}
                    >
                      <span className="lns-browse-code">{sub.code}</span>
                      <span className="lns-browse-name">{sub.name}</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="lns-muted-note">Select a strand to see sub-strands.</p>
            )}
          </div>
        </div>
      )}

      {/* Indicators */}
      {activeSubStrand && (
        <div className="lns-browse-group">
          <span className="lns-browse-step-label">5. Pick an indicator to generate notes</span>
          <div className="lns-indicator-list">
            {standards.map((std) => (
              <div key={std.code} className="lns-std-block">
                <p className="lns-std-caption">
                  <strong>{std.code}</strong> · {std.description}
                </p>
                {(std.indicators || []).map((ind) => {
                  const isSelected = selectedIndicator?.id && ind.id
                    ? String(selectedIndicator.id) === String(ind.id)
                    : selectedIndicator?.code === ind.code;
                  return (
                    <button
                      key={ind.id || ind.code}
                      type="button"
                      className={`lns-indicator-option${isSelected ? ' is-selected' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => {
                        saveLastLevel(activeTree.level);
                        onSelectIndicator({
                          id: ind.id,
                          code: ind.code,
                          description: ind.description,
                          subject: activeTree.subject,
                          level: activeTree.level,
                          department: activeTree.department || '',
                          strand: activeStrand.name,
                          sub_strand: activeSubStrand.name,
                          standard: std.description,
                        });
                      }}
                    >
                      <span className="lns-indicator-option-top">
                        <span className="lns-code-chip">{ind.code}</span>
                        {isSelected && (
                          <span className="lns-selected-check">
                            <Check size={14} aria-hidden="true" /> Selected
                          </span>
                        )}
                      </span>
                      <span className="lns-indicator-option-desc">{ind.description}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
