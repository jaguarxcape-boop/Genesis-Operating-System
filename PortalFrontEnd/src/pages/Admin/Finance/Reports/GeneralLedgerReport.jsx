import React from 'react';
import TrialBalance from './TrialBalance';

export default function GeneralLedgerReport() {
    // The General Ledger Report at a summary level is functionally equivalent to the Trial Balance
    // For detailed line items per account, users are directed to Account Schedules
    // This wrapper allows us to use the Trial Balance component under a different name if needed,
    // or we can extend it later to include expandable rows.
    
    return <TrialBalance />;
}
