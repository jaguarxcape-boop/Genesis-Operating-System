import React from 'react';
import useSalesStore from '../../store/salesStore';
import { hasActiveFilters } from './salesConstants';

const PAGE_SIZES = [25, 50, 100];

const SalesPagination = () => {
    const pagination = useSalesStore((state) => state.pagination);
    const query = useSalesStore((state) => state.query);
    const setPage = useSalesStore((state) => state.setPage);
    const setQuery = useSalesStore((state) => state.setQuery);
    const isLoading = useSalesStore((state) => state.isLoading);

    const { count, page, totalPages, pageSize } = pagination;
    const filtersActive = hasActiveFilters(query);

    // Hide the footer only when the pipeline is genuinely empty — when filters
    // are active we keep it visible so "0 of 0" still reads as "you filtered".
    if (count === 0 && !filtersActive) return null;

    const firstItem = count === 0 ? 0 : (page - 1) * pageSize + 1;
    const lastItem = Math.min(page * pageSize, count);

    return (
        <nav className="sales-pagination" aria-label="Pipeline pagination">
            <span className="sales-pagination-summary">
                {count === 0 ? (
                    'No leads to show'
                ) : (
                    <>
                        Showing <strong>{firstItem}-{lastItem}</strong> of{' '}
                        <strong>{count}</strong> leads
                    </>
                )}
            </span>

            <div className="sales-pagination-controls">
                <label className="sales-pagination-size">
                    Rows
                    <select
                        className="sales-input"
                        value={query.page_size}
                        onChange={(event) => setQuery({ page_size: Number(event.target.value) })}
                        aria-label="Rows per page"
                    >
                        {PAGE_SIZES.map((size) => (
                            <option key={size} value={size}>{size}</option>
                        ))}
                    </select>
                </label>

                <button
                    type="button"
                    className="sales-btn-secondary"
                    onClick={() => setPage(page - 1)}
                    disabled={page <= 1 || isLoading}
                >
                    Previous
                </button>

                <span className="sales-pagination-page" aria-live="polite">
                    Page {page} of {totalPages}
                </span>

                <button
                    type="button"
                    className="sales-btn-secondary"
                    onClick={() => setPage(page + 1)}
                    disabled={page >= totalPages || isLoading}
                >
                    Next
                </button>
            </div>
        </nav>
    );
};

export default SalesPagination;
