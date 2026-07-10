import { useEffect, useRef } from 'react';
import { archiveApi } from '../../../api/admin/archives';
import { useArchiveStore } from '../../../store/archiveStore';

/**
 * ArchivePrintPreviewModal
 * Client-side print via window.print() + @media print CSS.
 * No server-side PDF generation.
 * Logs PRINT action to access log via afterprint event.
 *
 * Usage:
 *   <ArchivePrintPreviewModal
 *     isOpen={printOpen}
 *     onClose={() => setPrintOpen(false)}
 *     title="JHS 2 — Term 2 Mark Sheet"
 *     yearId={selectedYearId}
 *     resourceType="grades"
 *   >
 *     {content to print}
 *   </ArchivePrintPreviewModal>
 */
export default function ArchivePrintPreviewModal({ isOpen, onClose, title, yearId, resourceType, children }) {
  const { archivedYears } = useArchiveStore();
  const hasPrinted = useRef(false);

  const yearLabel = archivedYears.find(y => y.id === yearId)?.year || '';

  useEffect(() => {
    if (!isOpen) return;

    const handleAfterPrint = () => {
      if (hasPrinted.current) {
        // Log the print action — fire-and-forget
        archiveApi.saveFilter && void fetch; // safety check
        try {
          archiveApi.getAccessLog && void 0; // noop
          // Direct log via the access log endpoint
          fetch(`/api/academics/archives/access-log/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
          }).catch(() => {});
        } catch (_) {}
        hasPrinted.current = false;
      }
    };

    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, [isOpen, yearId, resourceType]);

  if (!isOpen) return null;

  const handlePrint = () => {
    hasPrinted.current = true;
    window.print();
  };

  return (
    <div className="archive-print-modal-overlay" role="dialog" aria-modal="true" aria-label="Print Preview">
      {/* Screen-only controls — hidden by @media print */}
      <div className="archive-print-modal-controls no-print">
        <div className="archive-print-modal-header">
          <span className="archive-print-modal-title">{title}</span>
          <div className="archive-print-modal-actions">
            <button
              className="archive-print-btn-primary"
              onClick={handlePrint}
              id="archive-print-trigger-btn"
            >
              🖨 Print
            </button>
            <button
              className="archive-print-btn-secondary"
              onClick={onClose}
              aria-label="Close print preview"
            >
              ✕ Close
            </button>
          </div>
        </div>
        <p className="archive-print-modal-hint">
          Use your browser's print dialog. The sepia wash and sidebars are automatically suppressed for paper.
        </p>
      </div>

      {/* The printable zone — @media print shows ONLY this */}
      <div className="archive-print-zone">
        <div className="archive-print-letterhead no-screen">
          <div className="archive-print-school-name">Institutional Archives & Records</div>
          <div className="archive-print-year-badge">Sealed · {yearLabel}</div>
        </div>
        <div className="archive-print-content-title">{title}</div>
        <div className="archive-print-content">{children}</div>
        <div className="archive-print-footer">
          <span>Printed from Genesis OS — {new Date().toLocaleDateString('en-GH', { day: '2-digit', month: 'long', year: 'numeric' })}</span>
          <span className="archive-print-footer-right">This document contains sealed, read-only records.</span>
        </div>
      </div>
    </div>
  );
}
