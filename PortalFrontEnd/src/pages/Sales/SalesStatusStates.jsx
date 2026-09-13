import React from 'react';
import { FileQuestion, AlertTriangle, RefreshCw } from 'lucide-react';
import './SalesStatusStates.css';

export const SalesSkeleton = () => {
    return (
        <div className="sales-skeleton-container">
            {/* Creates 4 shimmering column placeholders */}
            {[...Array(4)].map((_, index) => (
                <div key={index} className="skeleton-column glass-panel">
                    <div className="skeleton-header shimmer"></div>
                    <div className="skeleton-card shimmer"></div>
                    <div className="skeleton-card shimmer" style={{ height: '80px' }}></div>
                    <div className="skeleton-card shimmer"></div>
                </div>
            ))}
        </div>
    );
};

export const SalesEmptyState = () => {
    return (
        <div className="sales-empty-state glass-panel">
            <div className="empty-state-icon">
                <FileQuestion size={64} strokeWidth={1} />
            </div>
            <h2>Your pipeline is empty</h2>
            <p>Leads captured from the marketing site will automatically appear here. Time to get out there!</p>
        </div>
    );
};

/**
 * Shown when the pipeline has leads but the active filters exclude every one.
 * Kept separate from `SalesEmptyState` so we never claim the pipeline is empty
 * when it is merely filtered.
 */
export const SalesNoResultsState = ({ onClearFilters }) => {
    return (
        <div className="sales-empty-state glass-panel">
            <div className="empty-state-icon">
                <FileQuestion size={64} strokeWidth={1} />
            </div>
            <h2>No leads match these filters</h2>
            <p>Try widening your search, or clear the active filters to see the whole pipeline.</p>
            <button type="button" className="btn-sales-retry" onClick={onClearFilters}>
                <RefreshCw size={18} /> Clear filters
            </button>
        </div>
    );
};

export const SalesErrorState = ({ error, onRetry }) => {
    return (
        <div className="sales-error-state glass-panel">
            <div className="error-state-icon">
                <AlertTriangle size={48} strokeWidth={1.5} />
            </div>
            <h2>Unable to load pipeline</h2>
            <p>{error || "We encountered a network issue while fetching your leads."}</p>
            <button className="btn-sales-retry" onClick={onRetry}>
                <RefreshCw size={18} /> Try Again
            </button>
        </div>
    );
};
