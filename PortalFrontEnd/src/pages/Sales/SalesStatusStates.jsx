import React from 'react';
import { FileQuestion, AlertTriangle, RefreshCw } from 'lucide-react';
import { Button, Card, CardContent, EmptyState, Skeleton } from '../../components/ui';

export const SalesSkeleton = () => {
    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[...Array(4)].map((_, index) => (
                <Card key={index}>
                    <CardContent className="flex flex-col gap-3 p-4">
                        <Skeleton className="h-6 w-28 rounded-md" />
                        <Skeleton className="h-24 w-full rounded-xl" />
                        <Skeleton className="h-20 w-full rounded-xl" />
                        <Skeleton className="h-24 w-full rounded-xl" />
                    </CardContent>
                </Card>
            ))}
        </div>
    );
};

export const SalesEmptyState = () => {
    return (
        <Card>
            <CardContent className="p-8">
                <EmptyState
                    icon={FileQuestion}
                    title="Your pipeline is empty"
                    description="Leads captured from the marketing site will automatically appear here. Time to get out there!"
                />
            </CardContent>
        </Card>
    );
};

/**
 * Shown when the pipeline has leads but the active filters exclude every one.
 * Kept separate from `SalesEmptyState` so we never claim the pipeline is empty
 * when it is merely filtered.
 */
export const SalesNoResultsState = ({ onClearFilters }) => {
    return (
        <Card>
            <CardContent className="p-8">
                <EmptyState
                    icon={FileQuestion}
                    title="No leads match these filters"
                    description="Try widening your search, or clear the active filters to see the whole pipeline."
                    action={
                        <Button type="button" variant="outline" onClick={onClearFilters} className="gap-2">
                            <RefreshCw size={16} />
                            <span>Clear all</span>
                        </Button>
                    }
                />
            </CardContent>
        </Card>
    );
};

export const SalesErrorState = ({ error, onRetry }) => {
    return (
        <Card className="border-rose-500/30">
            <CardContent className="p-8">
                <EmptyState
                    icon={AlertTriangle}
                    title="Unable to load pipeline"
                    description={error || 'We encountered a network issue while fetching your leads.'}
                    action={
                        <Button type="button" variant="primary" onClick={onRetry} className="gap-2">
                            <RefreshCw size={16} />
                            <span>Try Again</span>
                        </Button>
                    }
                />
            </CardContent>
        </Card>
    );
};
