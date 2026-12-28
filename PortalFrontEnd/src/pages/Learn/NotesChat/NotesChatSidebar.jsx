import { Moon, PanelLeftClose, SquarePen, Sun } from 'lucide-react';

export default function NotesChatSidebar({
  isOpen = true,
  meta = {},
  timeline = [],
  lessonMinutes = 40,
  activeSectionId = '',
  recentNotes = [],
  activePlanKey = '',
  theme = 'dark',
  onToggleTheme,
  onClose,
  onNewNotes,
  onSelectSection,
  onSelectRecentNote,
  onSwitchToClassic,
}) {
  const curriculumLine = [meta.level, meta.subject].filter(Boolean).join(' · ');

  return (
    <>
      {isOpen && (
        <div
          className="gptn-sidebar-backdrop"
          role="presentation"
          onClick={onClose}
        />
      )}

      <aside
        className={`gptn-sidebar${isOpen ? ' is-open' : ' is-closed'}`}
        aria-label="Notes sidebar"
      >
        <div className="gptn-sidebar-top">
          <button
            type="button"
            className="gptn-icon-btn"
            onClick={onClose}
            aria-label="Close sidebar"
            title="Close sidebar"
          >
            <PanelLeftClose size={19} strokeWidth={1.8} aria-hidden="true" />
          </button>

          {onNewNotes && (
            <button
              type="button"
              className="gptn-icon-btn"
              onClick={onNewNotes}
              aria-label="New notes"
              title="New notes"
            >
              <SquarePen size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}
        </div>

        <nav className="gptn-sidebar-scroll" aria-label="Lesson navigation and saved notes">
          {timeline.length > 0 && (
            <div className="gptn-sidebar-group">
              <div className="gptn-sidebar-label">Lesson timeline ({lessonMinutes}m)</div>
              <ul className="gptn-sidebar-list">
                {timeline.map((item) => {
                  const isActive = activeSectionId === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`gptn-sidebar-item${isActive ? ' is-active' : ''}`}
                        onClick={() => onSelectSection?.(item.id)}
                      >
                        <span className="gptn-sidebar-item-label">{item.label}</span>
                        <span className="gptn-sidebar-item-time">{item.timeRange}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {recentNotes.length > 0 && (
            <div className="gptn-sidebar-group">
              <div className="gptn-sidebar-label">Recent notes</div>
              <ul className="gptn-sidebar-list">
                {recentNotes.map((entry) => {
                  const isActive = activePlanKey && activePlanKey === entry.key;
                  return (
                    <li key={entry.key}>
                      <button
                        type="button"
                        className={`gptn-sidebar-item${isActive ? ' is-active' : ''}`}
                        onClick={() => onSelectRecentNote?.(entry)}
                        title={entry.title}
                      >
                        <span className="gptn-sidebar-item-label">{entry.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </nav>

        <footer className="gptn-sidebar-footer">
          <div className="gptn-sidebar-caption">
            {curriculumLine && <span className="gptn-sidebar-caption-line">{curriculumLine}</span>}
            <span className="gptn-sidebar-caption-meta">
              {meta.indicatorCode && <span className="gptn-code-plain">{meta.indicatorCode}</span>}
              {meta.indicatorCode && <span aria-hidden="true">·</span>}
              <span>NaCCA Grounded</span>
            </span>
          </div>

          <div className="gptn-sidebar-footer-actions">
            <button
              type="button"
              className="gptn-footer-action-btn"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? (
                <Moon size={16} strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Sun size={16} strokeWidth={1.8} aria-hidden="true" />
              )}
              <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
            </button>

            {onSwitchToClassic && (
              <button
                type="button"
                className="gptn-footer-action-btn"
                onClick={onSwitchToClassic}
              >
                <span>Classic View</span>
              </button>
            )}
          </div>
        </footer>
      </aside>
    </>
  );
}
