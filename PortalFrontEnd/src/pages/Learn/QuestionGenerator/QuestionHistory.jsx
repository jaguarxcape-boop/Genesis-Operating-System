import React, { useMemo, useRef, useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  ChevronDown,
  MoreVertical,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Card, CardContent } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/Dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/DropdownMenu';
import { fadeSlideUp, staggerContainer, staggerItem } from '../../../motion/presets';
import { cn } from '../../../lib/utils';

function formatName(value) {
  return value === 'subjective' ? 'Written response' : 'Multiple choice';
}

function displayDate(value) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function displayTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export default function QuestionHistory({
  summaries = [],
  loading = false,
  onBack,
  onOpen,
  onReuse,
  onDelete,
  onClear,
  onRename,
}) {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [dateSort, setDateSort] = useState('newest');

  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);

  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  const moreFiltersRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (moreFiltersRef.current && !moreFiltersRef.current.contains(e.target)) {
        setMoreFiltersOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setMoreFiltersOpen(false);
        setShowClearModal(false);
        setRenamingId(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const subjects = useMemo(
    () => [...new Set(summaries.map((item) => item.subject).filter(Boolean))].sort(),
    [summaries]
  );

  const levels = useMemo(
    () =>
      [
        ...new Set(
          summaries
            .filter((item) => !subjectFilter || item.subject === subjectFilter)
            .map((item) => item.level)
            .filter(Boolean)
        ),
      ].sort(),
    [summaries, subjectFilter]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = summaries.filter((item) => {
      if (subjectFilter && item.subject !== subjectFilter) return false;
      if (levelFilter && item.level !== levelFilter) return false;
      if (formatFilter && item.question_format !== formatFilter) return false;
      if (!query) return true;
      return [item.title, item.subject, item.level, ...(item.indicator_codes || [])]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(query));
    });

    if (dateSort === 'oldest') return [...list].reverse();
    return list;
  }, [summaries, search, subjectFilter, levelFilter, formatFilter, dateSort]);

  const anyFilterActive = Boolean(
    subjectFilter || levelFilter || formatFilter || search || dateSort !== 'newest'
  );

  const resetAllFilters = () => {
    setSearch('');
    setSubjectFilter('');
    setLevelFilter('');
    setFormatFilter('');
    setDateSort('newest');
    setMoreFiltersOpen(false);
  };

  const beginRename = (item) => {
    setRenamingId(item.history_id);
    setRenameValue(
      item.title || `${item.subject || 'Question set'}${item.level ? ` – ${item.level}` : ''}`
    );
  };

  const commitRename = async (item) => {
    const title = renameValue.trim();
    if (!title) return;
    await onRename?.(item.history_id, title);
    setRenamingId(null);
  };

  const hasExtraFilters = Boolean(formatFilter || dateSort !== 'newest');

  return (
    <motion.section
      variants={fadeSlideUp}
      initial="initial"
      animate="animate"
      aria-labelledby="qh-page-title"
      className="mx-auto w-full max-w-4xl space-y-5"
    >
      {/* Top Navigation */}
      <div className="flex items-center justify-between gap-3">
        {onBack ? (
          <Button variant="secondary" size="sm" onClick={onBack} aria-label="Back to generator">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Generator</span>
          </Button>
        ) : (
          <div />
        )}

        {summaries.length > 0 && onClear && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="History options">
                <MoreVertical className="h-4 w-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem destructive onSelect={() => setShowClearModal(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Clear history</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Page Header */}
      <header className="space-y-1">
        <h1
          id="qh-page-title"
          className="font-display text-2xl font-bold tracking-tight text-fg-primary sm:text-3xl"
        >
          Question History
        </h1>
        <p className="text-sm text-fg-muted">Access and reuse your previous question sets.</p>
      </header>

      {/* Search Bar */}
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by subject, class or topic..."
          aria-label="Search question history"
          className="pl-10 pr-10"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Clear search query"
            className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[var(--radius-sm)] text-fg-muted hover:bg-surface-raised hover:text-fg-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter history">
        <Button
          variant={!anyFilterActive ? 'primary' : 'outline'}
          size="sm"
          onClick={resetAllFilters}
        >
          All ({summaries.length})
        </Button>

        <div className="relative">
          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setLevelFilter('');
            }}
            aria-label="Filter by subject"
            className={cn(
              'min-h-10 appearance-none rounded-[var(--radius-md)] border px-3 pr-8 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent md:min-h-8',
              subjectFilter
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface text-fg-secondary hover:bg-surface-raised'
            )}
          >
            <option value="">Subject</option>
            {subjects.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
        </div>

        <div className="relative">
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            aria-label="Filter by class"
            className={cn(
              'min-h-10 appearance-none rounded-[var(--radius-md)] border px-3 pr-8 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent md:min-h-8',
              levelFilter
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface text-fg-secondary hover:bg-surface-raised'
            )}
          >
            <option value="">Class</option>
            {levels.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
        </div>

        <div className="relative" ref={moreFiltersRef}>
          <Button
            variant={hasExtraFilters ? 'soft' : 'outline'}
            size="sm"
            onClick={() => setMoreFiltersOpen((v) => !v)}
            aria-expanded={moreFiltersOpen}
            aria-haspopup="true"
          >
            <span>More filters</span>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>

          {moreFiltersOpen && (
            <div
              role="dialog"
              aria-label="Extra filters"
              className="absolute left-0 top-full z-30 mt-2 w-64 space-y-3 rounded-[var(--radius-lg)] border border-border-subtle bg-surface-raised p-4 shadow-overlay"
            >
              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                  Question Format
                </span>
                <div className="flex flex-col gap-1">
                  {[
                    { value: '', label: 'All formats' },
                    { value: 'multiple_choice', label: 'Multiple choice' },
                    { value: 'subjective', label: 'Written response' },
                  ].map((opt) => (
                    <button
                      key={opt.value || 'all'}
                      type="button"
                      onClick={() => setFormatFilter(opt.value)}
                      className={cn(
                        'rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
                        formatFilter === opt.value
                          ? 'bg-accent-soft text-accent'
                          : 'text-fg-secondary hover:bg-surface'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-fg-muted">
                  Order
                </span>
                <div className="flex flex-col gap-1">
                  {[
                    { value: 'newest', label: 'Newest first' },
                    { value: 'oldest', label: 'Oldest first' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDateSort(opt.value)}
                      className={cn(
                        'rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
                        dateSort === opt.value
                          ? 'bg-accent-soft text-accent'
                          : 'text-fg-secondary hover:bg-surface'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {hasExtraFilters && (
                <div className="border-t border-border-subtle pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setFormatFilter('');
                      setDateSort('newest');
                    }}
                  >
                    Reset
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Results Counter */}
      <div className="flex items-center justify-between text-xs text-fg-muted" aria-live="polite">
        <span>
          {filtered.length} {filtered.length === 1 ? 'question set' : 'question sets'}
        </span>
        {anyFilterActive && (
          <button
            type="button"
            className="font-semibold text-accent hover:underline"
            onClick={resetAllFilters}
          >
            Clear filters
          </button>
        )}
      </div>

      {/* List / Empty States */}
      {loading ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-fg-muted" role="status">
            Loading saved question sets…
          </CardContent>
        </Card>
      ) : summaries.length === 0 ? (
        <EmptyState
          icon={RotateCcw}
          title="Your question history will appear here"
          description="Each question set you generate is stored in this browser so you can revisit and reuse it at any time."
          action={
            onBack && (
              <Button onClick={onBack}>Create Questions Now</Button>
            )
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No question sets match your filters"
          description="Try clearing your search query or choosing another subject/class."
          action={
            <Button variant="secondary" onClick={resetAllFilters}>
              Reset Filters
            </Button>
          }
        />
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="initial"
          animate="animate"
          className="space-y-3"
        >
          {filtered.map((item) => {
            const isEditing = renamingId === item.history_id;
            const isPartial = item.generation_status === 'partial';

            return (
              <motion.article key={item.history_id} variants={staggerItem}>
                <Card interactive>
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-accent">
                        {item.subject ? item.subject.toUpperCase() : 'GENERAL'}
                      </span>

                      <div className="flex items-center gap-2">
                        <Badge variant={isPartial ? 'warning' : 'success'}>
                          {isPartial ? 'Partial' : 'Completed'}
                        </Badge>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Question set options"
                            >
                              <MoreVertical className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => beginRename(item)}>
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                              <span>Rename</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              destructive
                              onSelect={() => onDelete?.(item.history_id)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                              <span>Delete</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>

                    {isEditing ? (
                      <form
                        className="flex items-center gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitRename(item);
                        }}
                      >
                        <Input
                          autoFocus
                          type="text"
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          maxLength={120}
                          aria-label="Rename question set"
                        />
                        <Button type="submit" size="icon" aria-label="Save title">
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => setRenamingId(null)}
                          aria-label="Cancel rename"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </form>
                    ) : (
                      <div className="space-y-0.5">
                        <h2 className="font-display text-base font-semibold text-fg-primary">
                          {item.title ||
                            [item.subject || 'Question Set', item.level]
                              .filter(Boolean)
                              .join(' – ')}
                        </h2>
                        {item.title && (item.subject || item.level) && (
                          <p className="text-xs text-fg-muted">
                            {[item.subject, item.level].filter(Boolean).join(' – ')}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-fg-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {displayDate(item.created_at)}
                          {displayTime(item.created_at) ? ` · ${displayTime(item.created_at)}` : ''}
                        </span>
                      </span>
                      <span>
                        {item.question_count} {item.question_count === 1 ? 'question' : 'questions'}{' '}
                        · {formatName(item.question_format)}
                      </span>
                    </div>

                    {item.indicator_codes?.length > 0 && (
                      <p className="text-xs text-fg-secondary">
                        <span className="font-semibold text-fg-muted">Curriculum: </span>
                        <span className="font-mono">
                          {item.indicator_codes.slice(0, 3).join(', ')}
                          {item.indicator_codes.length > 3
                            ? ` +${item.indicator_codes.length - 3} more`
                            : ''}
                        </span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onOpen?.(item.history_id)}
                      >
                        View Questions
                      </Button>

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          onReuse ? onReuse(item.history_id) : onOpen?.(item.history_id)
                        }
                      >
                        <span>Different questions</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.article>
            );
          })}
        </motion.div>
      )}

      <footer className="pt-2 text-center text-xs text-fg-muted">
        <p className="mx-auto max-w-[68ch]">
          Your saved question sets are stored in this browser. Clearing browser data will remove
          them.
        </p>
      </footer>

      <Dialog open={showClearModal} onOpenChange={setShowClearModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear question history?</DialogTitle>
            <DialogDescription>
              This will permanently remove all {summaries.length} saved question sets from this
              browser. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowClearModal(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setShowClearModal(false);
                onClear?.();
              }}
            >
              Clear History
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.section>
  );
}
