export default function VennDiagramVisual({ visual }) {
  const { sets, labels, regions, shaded = [], universal_label: uLabel = 'U', title } = visual;
  const shadedSet = new Set(shaded);
  const isTwo = sets === 2;

  return (
    <figure className="question-visual">
      {title && <figcaption className="question-visual-title">{title}</figcaption>}
      <svg
        className="question-visual-svg question-visual-venn"
        viewBox={isTwo ? '0 0 380 230' : '0 0 380 270'}
        role="img"
        aria-label={`Venn diagram with ${sets} sets: ${labels.join(', ')}`}
      >
        {/* Universal set box */}
        <rect
          x="12"
          y="12"
          width="356"
          height={isTwo ? 206 : 246}
          rx="8"
          className={`qv-frame ${shadedSet.has('outside') ? 'qv-shaded-soft' : ''}`}
        />
        <text x="24" y="34" className="qv-label-bold">{uLabel}</text>

        {isTwo ? (
          <>
            {/* Two overlapping circles: A center (145, 118), B center (235, 118), r=72 */}
            <defs>
              <clipPath id="qv-venn2-a"><circle cx="145" cy="118" r="72" /></clipPath>
              <clipPath id="qv-venn2-b"><circle cx="235" cy="118" r="72" /></clipPath>
            </defs>
            {shadedSet.has('a_only') && (
              <circle cx="145" cy="118" r="72" className="qv-shaded-accent" />
            )}
            {shadedSet.has('b_only') && (
              <circle cx="235" cy="118" r="72" className="qv-shaded-accent" />
            )}
            {shadedSet.has('ab') && (
              <circle cx="235" cy="118" r="72" clipPath="url(#qv-venn2-a)" className="qv-shaded-strong" />
            )}
            <circle cx="145" cy="118" r="72" className="qv-circle-outline" />
            <circle cx="235" cy="118" r="72" className="qv-circle-outline" />

            {/* Set labels */}
            <text x="90" y="42" textAnchor="middle" className="qv-label-bold">{labels[0]}</text>
            <text x="290" y="42" textAnchor="middle" className="qv-label-bold">{labels[1]}</text>

            {/* Region values */}
            {regions.a_only != null && (
              <text x="112" y="123" textAnchor="middle" className="qv-value">{regions.a_only}</text>
            )}
            {regions.ab != null && (
              <text x="190" y="123" textAnchor="middle" className="qv-value">{regions.ab}</text>
            )}
            {regions.b_only != null && (
              <text x="268" y="123" textAnchor="middle" className="qv-value">{regions.b_only}</text>
            )}
            {regions.outside != null && (
              <text x="336" y="202" textAnchor="end" className="qv-value">{regions.outside}</text>
            )}
          </>
        ) : (
          <>
            {/* Three overlapping circles: A(148,108), B(232,108), C(190,176), r=66 */}
            <defs>
              <clipPath id="qv-venn3-a"><circle cx="148" cy="108" r="66" /></clipPath>
              <clipPath id="qv-venn3-b"><circle cx="232" cy="108" r="66" /></clipPath>
              <clipPath id="qv-venn3-c"><circle cx="190" cy="176" r="66" /></clipPath>
            </defs>
            {shadedSet.has('a_only') && <circle cx="148" cy="108" r="66" className="qv-shaded-accent" />}
            {shadedSet.has('b_only') && <circle cx="232" cy="108" r="66" className="qv-shaded-accent" />}
            {shadedSet.has('c_only') && <circle cx="190" cy="176" r="66" className="qv-shaded-accent" />}
            {shadedSet.has('ab') && <circle cx="232" cy="108" r="66" clipPath="url(#qv-venn3-a)" className="qv-shaded-strong" />}
            {shadedSet.has('ac') && <circle cx="190" cy="176" r="66" clipPath="url(#qv-venn3-a)" className="qv-shaded-strong" />}
            {shadedSet.has('bc') && <circle cx="190" cy="176" r="66" clipPath="url(#qv-venn3-b)" className="qv-shaded-strong" />}
            {shadedSet.has('abc') && (
              <g clipPath="url(#qv-venn3-a)">
                <circle cx="232" cy="108" r="66" clipPath="url(#qv-venn3-c)" className="qv-shaded-strong" />
              </g>
            )}

            <circle cx="148" cy="108" r="66" className="qv-circle-outline" />
            <circle cx="232" cy="108" r="66" className="qv-circle-outline" />
            <circle cx="190" cy="176" r="66" className="qv-circle-outline" />

            {/* Set labels */}
            <text x="86" y="42" textAnchor="middle" className="qv-label-bold">{labels[0]}</text>
            <text x="294" y="42" textAnchor="middle" className="qv-label-bold">{labels[1]}</text>
            <text x="190" y="253" textAnchor="middle" className="qv-label-bold">{labels[2]}</text>

            {/* Region values */}
            {regions.a_only != null && <text x="122" y="96" textAnchor="middle" className="qv-value">{regions.a_only}</text>}
            {regions.b_only != null && <text x="258" y="96" textAnchor="middle" className="qv-value">{regions.b_only}</text>}
            {regions.c_only != null && <text x="190" y="210" textAnchor="middle" className="qv-value">{regions.c_only}</text>}
            {regions.ab != null && <text x="190" y="94" textAnchor="middle" className="qv-value">{regions.ab}</text>}
            {regions.ac != null && <text x="148" y="156" textAnchor="middle" className="qv-value">{regions.ac}</text>}
            {regions.bc != null && <text x="232" y="156" textAnchor="middle" className="qv-value">{regions.bc}</text>}
            {regions.abc != null && <text x="190" y="136" textAnchor="middle" className="qv-value">{regions.abc}</text>}
            {regions.outside != null && <text x="348" y="244" textAnchor="end" className="qv-value">{regions.outside}</text>}
          </>
        )}
      </svg>
    </figure>
  );
}
