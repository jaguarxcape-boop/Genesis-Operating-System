import { Table2 } from 'lucide-react';
import NoteText from '../NoteText';

export default function ComparisonTableCard({ section }) {
  const table = section?.table;
  if (!table?.columns?.length || !table?.rows?.length) return null;

  return (
    <article id={section.id} className="lns-card lns-table-card" tabIndex={-1}>
      <header className="lns-section-header">
        <div className="lns-section-title-group">
          <span className="lns-section-icon is-info" aria-hidden="true">
            <Table2 size={18} />
          </span>
          <div>
            <span className="lns-eyebrow">Comparison</span>
            <h2><NoteText value={table.caption || section.heading || 'Compare them'} /></h2>
          </div>
        </div>
      </header>

      <div className="lns-table-scroll" role="region" aria-label={table.caption || section.heading || 'Comparison table'} tabIndex={0}>
        <table className="lns-comparison-table">
          <thead>
            <tr>
              {table.columns.map((col, idx) => (
                <th key={idx} scope="col"><NoteText value={col} /></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {table.columns.map((_, colIdx) => (
                  <td key={colIdx}><NoteText value={row[colIdx] ?? ''} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
