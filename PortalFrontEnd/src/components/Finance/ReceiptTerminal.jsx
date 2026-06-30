import { FileText, Printer, CheckCircle, FileDown, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import './ReceiptTerminal.css';

const ReceiptTerminal = ({ transaction, school, onClose }) => {
  if (!transaction) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    // Triggers browser print which allows "Save as PDF"
    // In a real app, we'd use html2pdf here.
    window.print();
  };

  const drawerContent = (
    <div className="receipt-drawer-overlay" onClick={onClose}>
      <div className="receipt-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header no-print">
          <div className="header-actions">
            <button onClick={handleDownload} className="btn-drawer-action btn-primary-action">
              <FileDown size={18} />
              <span>Download PDF</span>
            </button>
            <button onClick={handlePrint} className="btn-drawer-action">
              <Printer size={18} />
              <span>Print</span>
            </button>
          </div>
          <button onClick={onClose} className="btn-close-drawer">
            <X size={24} />
          </button>
        </div>

        {/* Official Receipt Content */}
        <div className="receipt-content printable-area" id="receipt-print-target">
          {/* Official Centered Watermark */}
          <div className="receipt-watermark">
            {school?.logo && <img src={school.logo} alt="Watermark" className="watermark-image" />}
          </div>

          <div className="receipt-header">
            <div className="school-brand">
              {school?.logo && <img src={school.logo} alt={school.name} className="receipt-logo" />}
              <div className="school-identity">
                <h2>{school?.name || "Institution Name"}</h2>
                <p className="school-motto">{school?.motto || "Lead Don't Be Led"}</p>
              </div>
            </div>
            <div className="receipt-type-badge">
              <div className={`heavy-stamp ${transaction.status === 'SUCCESS' ? (transaction.transaction_type === 'PAYMENT' ? 'is-paid' : 'is-bill') : 'is-failed'}`}>
                {transaction.status === 'SUCCESS' 
                  ? (transaction.transaction_type === 'PAYMENT' ? 'SETTLED' : 'BILLED')
                  : (transaction.status === 'PENDING' ? 'PENDING' : 'FAILED')
                }
              </div>
              <p className="document-type">{transaction.transaction_type_display || "Official Document"}</p>
            </div>
          </div>

          <div className="receipt-meta-grid">
            <div className="meta-box">
              <span className="meta-label">Reference Number</span>
              <span className="meta-value highlight">{transaction.reference_number || "REF-000000"}</span>
            </div>
            <div className="meta-box">
              <span className="meta-label">Issue Date & Time</span>
              <span className="meta-value">{new Date(transaction.timestamp).toLocaleString()}</span>
            </div>
            <div className="meta-box">
              <span className="meta-label">Academic Period</span>
              <span className="meta-value">{transaction.term_name || "Active Term"}</span>
            </div>
          </div>

          <div className="receipt-section-title">
            <span>Transaction Details</span>
          </div>

          <div className="receipt-detail-table">
            <div className="detail-row">
              <span className="detail-label">Purpose / Description</span>
              <span className="detail-value">{transaction.description || "General Institutional Fee"}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Financial Category</span>
              <span className="detail-value">{transaction.category_name || "General Ledger"}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Payment / Allocation Method</span>
              <span className="detail-value">{transaction.payment_method_display || "System Allocation"}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Current Status</span>
              <span className={`status-pill ${transaction.status.toLowerCase()}`}>
                {transaction.status_display || transaction.status}
              </span>
            </div>
          </div>

          <div className="receipt-total-section">
            <div className="total-amount-box">
              <span className="total-label">{transaction.transaction_type === 'PAYMENT' ? 'TOTAL AMOUNT RECEIVED' : 'TOTAL AMOUNT DUE'}</span>
              <span className="total-value">GH₵ {(parseFloat(transaction.amount) || 0).toFixed(2)}</span>
            </div>
            <div className="verification-area">
              <div className="qr-placeholder">
                <div className="qr-code-box">
                  {/* Digital Verification Placeholder */}
                  <div className="qr-inner">QR</div>
                </div>
                <span className="qr-label">Scan to Verify</span>
              </div>
              <div className="disclosure-text">
                <p>
                  * {transaction.status === 'SUCCESS' 
                      ? (transaction.transaction_type === 'PAYMENT' 
                          ? "This amount has been fully credited to the student's institutional ledger." 
                          : "This amount represents an institutional obligation and has been debited from the ledger.")
                      : `This transaction is currently ${transaction.status}. No balance updates have been applied.`
                    }
                </p>
                <p className="authorized-signature">Authorized Signature: ______________________</p>
              </div>
            </div>
          </div>

          <div className="receipt-footer">
            <div className="contact-verification">
              <p>
                For inquiries:
                {school?.phone ? ` ${school.phone}` : ' unavailable'}
                {school?.email ? ` | ${school.email}` : ''}
              </p>
            </div>
            <p className="fine-print">
              LEGAL NOTICE: This document is an official digital record of the transaction. 
              The platform fee of GH₵ { ((transaction.amount || 0) / 50 * 0.6).toFixed(2) } is included as a convenience charge for electronic processing. 
              All payments are final and non-refundable once verified by the institutional gateway. 
              Fraudulent chargebacks will lead to immediate portal deactivation.
            </p>
            <div className="footer-seal">
              <CheckCircle size={14} />
              <span>Genesis OS | Institutional Verification Secured</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(drawerContent, document.body);
};

export default ReceiptTerminal;

