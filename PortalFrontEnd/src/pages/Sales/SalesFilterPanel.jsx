import React from 'react';
import {
    FOCUS_FACETS,
    INSTITUTION_LEVELS,
    LEAD_PRIORITIES,
    LEAD_SOURCES,
    LEAD_STATUSES,
} from './salesConstants';

/**
 * Toggle chip for a single facet value.
 *
 * Counts are whole-pipeline totals (see `buildFacetCounts`), so the `title`
 * spells that out instead of implying "results if you click this".
 */
const FacetChip = ({ active, count, onClick, children }) => (
    <button
        type="button"
        className={`sales-chip sales-facet-chip ${active ? 'active' : ''}`}
        aria-pressed={active}
        onClick={onClick}
    >
        <span className="sales-facet-chip-label">{children}</span>
        {typeof count === 'number' && count > 0 && (
            <span
                className="sales-facet-count"
                title={`${count} lead(s) in your pipeline`}
            >
                {count}
            </span>
        )}
    </button>
);

const FacetGroup = ({ caption, children }) => (
    <div className="sales-facet-group">
        {caption && <span className="sales-facet-caption">{caption}</span>}
        <div className="sales-facet-options">{children}</div>
    </div>
);

const FacetSection = ({ id, title, hint, children }) => (
    <section className="sales-facet-section" id={id} aria-label={title}>
        <div className="sales-facet-section-head">
            <h3>{title}</h3>
            {hint && <span className="sales-facet-hint">{hint}</span>}
        </div>
        {children}
    </section>
);

/** Toggle one value inside an array facet without disturbing its siblings. */
const toggleArray = (query, onChange, key, value) => {
    const list = query[key] || [];
    onChange({
        [key]: list.includes(value)
            ? list.filter((item) => item !== value)
            : [...list, value],
    });
};

const renderFocus = ({ query, counts, onChange }) => (
    <FacetSection id="sales-facet-focus" title="Focus" hint="What needs attention">
        <FacetGroup>
            {FOCUS_FACETS.map((facet) => (
                <FacetChip
                    key={facet.id}
                    active={facet.isActive(query)}
                    count={
                        facet.countKey
                            ? counts.needs_attention?.[facet.countKey]
                            : undefined
                    }
                    onClick={() => onChange(facet.patchFor(query))}
                >
                    {facet.label}
                </FacetChip>
            ))}
        </FacetGroup>
    </FacetSection>
);

const renderStage = ({ query, counts, onChange }) => (
    <FacetSection id="sales-facet-stage" title="Stage" hint="Pipeline lifecycle">
        <FacetGroup>
            {LEAD_STATUSES.map((status) => (
                <FacetChip
                    key={status.value}
                    active={(query.status || []).includes(status.value)}
                    count={counts.status?.[status.value]}
                    onClick={() => toggleArray(query, onChange, 'status', status.value)}
                >
                    {status.label}
                </FacetChip>
            ))}
        </FacetGroup>
    </FacetSection>
);

const renderQualify = ({ query, counts, onChange }) => (
    <FacetSection id="sales-facet-qualify" title="Qualify" hint="Priority, source and level">
        <FacetGroup caption="Priority">
            {LEAD_PRIORITIES.map((priority) => (
                <FacetChip
                    key={priority.value}
                    active={(query.priority || []).includes(priority.value)}
                    count={counts.priority?.[priority.value]}
                    onClick={() => toggleArray(query, onChange, 'priority', priority.value)}
                >
                    {priority.label}
                </FacetChip>
            ))}
        </FacetGroup>

        <FacetGroup caption="Source">
            {LEAD_SOURCES.map((source) => (
                <FacetChip
                    key={source.value}
                    active={(query.lead_source || []).includes(source.value)}
                    count={counts.lead_source?.[source.value]}
                    onClick={() => toggleArray(query, onChange, 'lead_source', source.value)}
                >
                    {source.label}
                </FacetChip>
            ))}
        </FacetGroup>

        <FacetGroup caption="Institution level">
            {INSTITUTION_LEVELS.map((level) => (
                <FacetChip
                    key={level.value}
                    active={(query.institution_level || []).includes(level.value)}
                    onClick={() =>
                        toggleArray(query, onChange, 'institution_level', level.value)
                    }
                >
                    {level.label}
                </FacetChip>
            ))}
        </FacetGroup>
    </FacetSection>
);

const RENDERERS = { focus: renderFocus, stage: renderStage, qualify: renderQualify };

/** Rail metadata, shared by the facet rail so labels cannot drift. */
export const FILTER_SECTIONS = [
    { id: 'focus', label: 'Focus' },
    { id: 'stage', label: 'Stage' },
    { id: 'qualify', label: 'Qualify' },
];

export const ALL_FILTER_SECTION_IDS = FILTER_SECTIONS.map((section) => section.id);

/**
 * Presentational facet picker.
 *
 * Holds no store access and no local state, so the desktop inline disclosure and
 * the mobile bottom sheet can share one implementation and never drift.
 *
 * @param {Object}   props
 * @param {Object}   props.query    `salesStore` query object.
 * @param {Object}   props.counts   Output of `buildFacetCounts`.
 * @param {Function} props.onChange Receives a `setQuery` patch.
 * @param {string[]} props.sections Section ids to render (default: all).
 */
const SalesFilterPanel = ({
    query,
    counts,
    onChange,
    sections = ALL_FILTER_SECTION_IDS,
}) => (
    <div className="sales-filter-panel">
        {sections.map((id) => {
            const render = RENDERERS[id];
            if (!render) return null;
            return (
                <React.Fragment key={id}>
                    {render({ query, counts, onChange })}
                </React.Fragment>
            );
        })}
    </div>
);

export default SalesFilterPanel;
