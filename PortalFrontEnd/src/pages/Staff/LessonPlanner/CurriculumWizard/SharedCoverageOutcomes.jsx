import { coverageOverrideKey } from '../coverageOutcomes';

export default function SharedCoverageOutcomes({ exemplars, overrides, onChange }) {
  const count = exemplars.filter((exemplar, index) => (
    overrides[coverageOverrideKey(index, exemplar)]?.trim()
  )).length;

  return (
    <div className="shared-coverage-outcomes">
      <p>The outcome above applies to all {exemplars.length} lessons unless you change one below.</p>
      <details>
        <summary>View lessons and optional changes{count > 0 ? ` (${count} changed)` : ''}</summary>
        {exemplars.map((exemplar, index) => {
          const key = coverageOverrideKey(index, exemplar);
          return (
            <label key={key} className="shared-coverage-lesson">
              <span><strong>Lesson {index + 1}:</strong> {exemplar}</span>
              <textarea
                rows={2}
                value={overrides[key] || ''}
                onChange={(event) => onChange(key, event.target.value)}
                placeholder="Uses the shared outcome"
                aria-label={`Optional outcome for lesson ${index + 1}`}
              />
            </label>
          );
        })}
      </details>
    </div>
  );
}
