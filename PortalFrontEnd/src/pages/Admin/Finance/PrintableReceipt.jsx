import React from 'react';
import { QrCode } from 'lucide-react';
import '../AdminFinance.css';
import './StudentLedger.css';

// Simple helper to convert number to words (for enterprise feel)
function numberToWords(num) {
  const a = ['','One ','Two ','Three ','Four ', 'Five ','Six ','Seven ','Eight ','Nine ','Ten ','Eleven ','Twelve ','Thirteen ','Fourteen ','Fifteen ','Sixteen ','Seventeen ','Eighteen ','Nineteen '];
  const b = ['', '', 'Twenty','Thirty','Forty','Fifty', 'Sixty','Seventy','Eighty','Ninety'];

  if ((num = num.toString()).length > 9) return 'overflow';
  const n = ('000000000' + num).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return; 
  let str = '';
  str += (n[1] != 0) ? (a[Number(n[1])] || b[n[1][0]] + ' ' + a[n[1][1]]) + 'Crore ' : '';
  str += (n[2] != 0) ? (a[Number(n[2])] || b[n[2][0]] + ' ' + a[n[2][1]]) + 'Lakh ' : '';
  str += (n[3] != 0) ? (a[Number(n[3])] || b[n[3][0]] + ' ' + a[n[3][1]]) + 'Thousand ' : '';
  str += (n[4] != 0) ? (a[Number(n[4])] || b[n[4][0]] + ' ' + a[n[4][1]]) + 'Hundred ' : '';
  str += (n[5] != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n[5])] || b[n[5][0]] + ' ' + a[n[5][1]]) : '';
  return str.trim();
}

function convertGhsToWords(amount) {
  const parts = parseFloat(amount).toFixed(2).split('.');
  const cedis = parseInt(parts[0], 10);
  const pesewas = parseInt(parts[1], 10);
  
  let words = numberToWords(cedis) + ' Ghana Cedis';
  if (pesewas > 0) {
    words += ' and ' + numberToWords(pesewas) + ' Pesewas';
  }
  return words + ' Only';
}


export default function PrintableReceipt({ receiptData, ledgerData }) {
  if (!receiptData || !ledgerData) return null;

  const {
    student_name,
    admission_number,
    account_number,
    currency,
    school_info,
    student_info
  } = ledgerData;

  const {
    date,
    ref_no,
    credit,
    balance,
    method,
    created_by
  } = receiptData;

  // We only print receipts for payments (credit > 0)
  if (parseFloat(credit) <= 0) return null;

  return (
    <div className="printable-receipt" style={{ fontFamily: '"Inter", sans-serif', color: '#0f172a' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #e2e8f0', paddingBottom: '1.5rem', marginBottom: '2rem' }}>
        <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
          {school_info.logo ? (
            <img src={school_info.logo} alt="School Logo" style={{ width: '80px', height: '80px', objectFit: 'contain' }} />
          ) : (
            <div style={{ width: '80px', height: '80px', backgroundColor: '#f1f5f9', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', color: '#94a3b8' }}>LOGO</div>
          )}
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: '800', margin: '0 0 0.25rem 0', color: '#0f172a' }}>{school_info.name}</h1>
            <p style={{ margin: 0, fontSize: '0.875rem', color: '#64748b' }}>{school_info.address}</p>
            <p style={{ margin: 0, fontSize: '0.875rem', color: '#64748b' }}>{school_info.phone} | {school_info.email}</p>
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <h2 style={{ fontSize: '1.75rem', fontWeight: '900', margin: '0 0 0.5rem 0', color: '#3b82f6', letterSpacing: '-0.5px' }}>OFFICIAL RECEIPT</h2>
          <table style={{ marginLeft: 'auto', fontSize: '0.875rem', textAlign: 'left' }}>
            <tbody>
              <tr><td style={{ color: '#64748b', paddingRight: '1rem', paddingBottom: '0.25rem' }}>Receipt No:</td><td style={{ fontWeight: 'bold' }}>{ref_no}</td></tr>
              <tr><td style={{ color: '#64748b', paddingRight: '1rem', paddingBottom: '0.25rem' }}>Date:</td><td style={{ fontWeight: '600' }}>{new Date(date).toLocaleString('en-GB')}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Student Details */}
      <div style={{ backgroundColor: '#f8fafc', padding: '1.5rem', borderRadius: '8px', marginBottom: '2rem', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between' }}>
        <div>
          <p style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b', fontWeight: '700', margin: '0 0 0.25rem 0' }}>Received From</p>
          <h3 style={{ fontSize: '1.125rem', fontWeight: '700', margin: '0 0 0.25rem 0', color: '#0f172a' }}>{student_name}</h3>
          <p style={{ margin: 0, fontSize: '0.875rem', color: '#475569' }}>Admission No: <strong>{admission_number}</strong></p>
          <p style={{ margin: 0, fontSize: '0.875rem', color: '#475569' }}>Class: <strong>{student_info.class_name}</strong></p>
        </div>
        <div style={{ textAlign: 'right' }}>
           <p style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: '#64748b', fontWeight: '700', margin: '0 0 0.25rem 0' }}>Account Details</p>
           <p style={{ margin: 0, fontSize: '0.875rem', color: '#475569' }}>Account No: <strong>{account_number}</strong></p>
           <p style={{ margin: 0, fontSize: '0.875rem', color: '#475569' }}>Currency: <strong>{currency}</strong></p>
        </div>
      </div>

      {/* Transaction Details */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '2rem' }}>
        <thead>
          <tr>
            <th style={{ backgroundColor: '#f1f5f9', padding: '0.75rem 1rem', textAlign: 'left', fontSize: '0.875rem', color: '#475569', borderTop: '2px solid #cbd5e1', borderBottom: '2px solid #cbd5e1' }}>Description</th>
            <th style={{ backgroundColor: '#f1f5f9', padding: '0.75rem 1rem', textAlign: 'right', fontSize: '0.875rem', color: '#475569', borderTop: '2px solid #cbd5e1', borderBottom: '2px solid #cbd5e1' }}>Amount Paid</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style={{ padding: '1.5rem 1rem', borderBottom: '1px solid #e2e8f0', fontSize: '1rem', color: '#0f172a' }}>
              <strong>School Fees Payment</strong><br/>
              <span style={{ fontSize: '0.875rem', color: '#64748b' }}>Payment Method: {method || receiptData.type}</span>
            </td>
            <td style={{ padding: '1.5rem 1rem', borderBottom: '1px solid #e2e8f0', fontSize: '1.25rem', color: '#0f172a', fontWeight: '800', textAlign: 'right' }}>
              {currency} {parseFloat(credit).toFixed(2)}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Amount in Words */}
      <div style={{ backgroundColor: '#f8fafc', padding: '1rem 1.5rem', borderRadius: '4px', borderLeft: '4px solid #3b82f6', marginBottom: '2.5rem' }}>
        <p style={{ margin: 0, fontSize: '0.875rem', color: '#64748b', fontStyle: 'italic' }}>
          Amount in words: <strong style={{ color: '#0f172a', fontStyle: 'normal' }}>{convertGhsToWords(credit)}</strong>
        </p>
      </div>

      {/* Footer & Signatures */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: '4rem' }}>
        
        {/* Balances */}
        <div style={{ flex: '1', maxWidth: '300px' }}>
          <table style={{ width: '100%', fontSize: '0.875rem' }}>
            <tbody>
              <tr>
                <td style={{ padding: '0.25rem 0', color: '#64748b' }}>Amount Paid:</td>
                <td style={{ padding: '0.25rem 0', textAlign: 'right', fontWeight: 'bold' }}>{currency} {parseFloat(credit).toFixed(2)}</td>
              </tr>
              <tr>
                <td style={{ padding: '0.25rem 0', color: '#64748b', borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem' }}>Outstanding Balance:</td>
                <td style={{ padding: '0.25rem 0', textAlign: 'right', fontWeight: 'bold', color: parseFloat(balance) > 0 ? '#ef4444' : '#10b981', borderTop: '1px solid #e2e8f0', paddingTop: '0.5rem' }}>
                  {currency} {parseFloat(balance).toFixed(2)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Auth */}
        <div style={{ display: 'flex', gap: '2rem', alignItems: 'center' }}>
           <div style={{ textAlign: 'center' }}>
             <QrCode size={48} style={{ color: '#94a3b8', margin: '0 auto 0.5rem auto' }} />
             <p style={{ margin: 0, fontSize: '0.65rem', color: '#94a3b8' }}>Scan to Verify</p>
           </div>
           <div style={{ textAlign: 'center', width: '200px' }}>
              <div style={{ borderBottom: '1px dashed #cbd5e1', marginBottom: '0.5rem', height: '40px', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                {created_by === 'System' || !created_by ? (
                  <span style={{ fontFamily: 'monospace', color: '#3b82f6', fontSize: '1rem', fontStyle: 'italic' }}>Verified Online</span>
                ) : (
                  <span style={{ fontFamily: 'monospace', color: '#475569', fontSize: '1rem', fontStyle: 'italic' }}>{created_by}</span>
                )}
              </div>
              <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b', fontWeight: '600' }}>Authorized Signature</p>
           </div>
        </div>
      </div>

      <div style={{ textAlign: 'center', marginTop: '3rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
        <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: '600', color: '#0f172a' }}>Thank you for your payment!</p>
        <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.75rem', color: '#94a3b8' }}>This is a computer-generated document. No signature is required for online transactions.</p>
      </div>

    </div>
  );
}
