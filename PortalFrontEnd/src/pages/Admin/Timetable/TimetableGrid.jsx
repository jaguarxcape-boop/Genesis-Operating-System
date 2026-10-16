import React from 'react';
import { AlertCircle, CalendarCog, Info, Loader2 } from 'lucide-react';
import PremiumButton from '../../../components/Common/PremiumButton';
import TimetableGridCell from './TimetableGridCell';
import { WEEK_DAYS, isLessonPeriod, periodWindow, slotKey } from './timetableSlots';

/**
 * The weekly timetable itself — the hero of the page.
 *
 * Days run across the top, the school's own periods (ordered by `order`, then
 * `start_time` by the API) run down the left, and lessons sit inside the cells.
 * Nothing here is hardcoded to "Period 1": row labels come from `periods`, so a
 * school that names its blocks differently sees its own structure.
 *
 * Break and assembly periods cannot hold lessons, so they are drawn as one row
 * spanning the whole week instead of five identical empty cells.
 *
 * `cellViews` maps a `slotKey(day, period)` to an array of lessons, because a
 * single cell can legitimately hold several classes when "All classes" is the
 * active scope.
 */
export default function TimetableGrid({
  title = 'Weekly timetable',
  subtitle = '',
  lessonsThisWeek = 0,
  days = WEEK_DAYS,
  periods = [],
  cellViews,
  clashWarnings = {},
  loading = false,
  unscheduledCount = 0,
  showFormInCells = false,
  onOpenCell,
  onOpenConfig,
}) {
  const clashCount = Object.keys(clashWarnings).length;

  if (loading) {
    return (
      <div className="tt-empty">
        <Loader2 size={22} className="tt-spin" />
        <p>Loading the weekly grid…</p>
      </div>
    );
  }

  if (!periods.length) {
    return (
      <div className="tt-empty">
        <CalendarCog size={26} />
        <h3>No periods configured yet</h3>
        <p>
          The timetable is built from your school&apos;s periods (the blocks of the school day).
          Add at least one period — plus any breaks — to start scheduling lessons.
        </p>
        <PremiumButton variant="primary" size="sm" onClick={onOpenConfig}>
          <CalendarCog size={14} className="u-mr-2" /> Set periods &amp; breaks
        </PremiumButton>
      </div>
    );
  }

  return (
    <section className="tt-page" aria-label={`${title} — weekly timetable`}>
      <div className="tt-grid-card">
        <header className="tt-grid-head">
          <div className="tt-grid-head-main">
            <h2 className="tt-grid-title">{title}</h2>
            {subtitle ? <p className="tt-grid-subtitle">{subtitle}</p> : null}
          </div>
          <span className="tt-grid-meta">
            {lessonsThisWeek} lesson{lessonsThisWeek === 1 ? '' : 's'} this week
          </span>
        </header>

        <div className="tt-grid-wrap">
          <table className="tt-grid">
            <thead>
              <tr>
                <th scope="col" className="tt-grid-corner">Period</th>
                {days.map((day) => (
                  <th key={day.value} scope="col" className="tt-grid-day">{day.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {periods.map((period) => (
                isLessonPeriod(period) ? (
                  <tr key={period.id} className="tt-grid-row">
                    <th scope="row" className="tt-period-cell">
                      <span className="tt-period-name">{period.name}</span>
                      <span className="tt-period-time">{periodWindow(period)}</span>
                    </th>
                    {days.map((day) => {
                      const key = slotKey(day.value, period.id);
                      return (
                        <TimetableGridCell
                          key={key}
                          period={period}
                          day={day.value}
                          views={cellViews ? cellViews.get(key) : undefined}
                          warning={clashWarnings[key]}
                          onOpen={onOpenCell}
                          showForm={showFormInCells}
                        />
                      );
                    })}
                  </tr>
                ) : (
                  <tr key={period.id} className="tt-grid-break">
                    <th scope="row" colSpan={days.length + 1} className="tt-break-cell">
                      <span className="tt-break-name">{period.name}</span>
                      <span className="tt-break-time">{periodWindow(period)}</span>
                    </th>
                  </tr>
                )
              ))}
            </tbody>
          </table>
        </div>

        <footer className="tt-grid-foot">
          <span className="tt-grid-foot-note">
            Periods and breaks come from your school&apos;s setup ({periods.length} block
            {periods.length === 1 ? '' : 's'}).
          </span>
          <PremiumButton variant="glass" size="sm" onClick={onOpenConfig}>
            <CalendarCog size={14} className="u-mr-2" /> Periods &amp; breaks
          </PremiumButton>
        </footer>
      </div>

      {unscheduledCount > 0 ? (
        <div className="tt-banner tt-banner--info">
          <Info size={15} />
          <span>
            {unscheduledCount} saved lesson{unscheduledCount === 1 ? '' : 's'} are not linked to a
            period and therefore cannot be shown in this grid. Edit them and choose a period to place
            them.
          </span>
        </div>
      ) : null}

      {clashCount > 0 ? (
        <div className="tt-banner tt-banner--warning">
          <AlertCircle size={15} />
          <span>
            {clashCount} slot{clashCount === 1 ? '' : 's'} currently report a clash. Review the
            highlighted cells before publishing.
          </span>
        </div>
      ) : null}
    </section>
  );
}
