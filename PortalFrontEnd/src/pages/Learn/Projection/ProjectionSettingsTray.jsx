import { useState } from 'react';
import {
  Type,
  Clock,
  Eye,
  Keyboard,
  RotateCcw,
  X,
  Check
} from 'lucide-react';

export default function ProjectionSettingsTray({
  isOpen,
  onClose,
  settings,
  onUpdateSetting,
  onResetSettings
}) {
  const [activeTab, setActiveTab] = useState('display');

  if (!isOpen) return null;

  const {
    textSize,
    contrastMode,
    colorBlindnessMode,
    timerDuration,
    autoStartNext,
    revealOnExpire,
    autoAdvance,
    isMuted,
    maxWidth
  } = settings;

  const textPresets = [
    { label: 'Compact', value: 1.0 },
    { label: 'Normal', value: 1.25 },
    { label: 'Classroom', value: 1.5 },
    { label: 'Large IFP', value: 1.75 },
    { label: 'Hall', value: 2.0 }
  ];

  const timerPresets = [15, 30, 45, 60, 90];

  return (
    <aside className="projection-settings-tray" aria-label="Projection Settings Drawer">
      <div className="projection-settings-backdrop" onClick={onClose} aria-hidden="true" />

      <div className="projection-settings-panel">
        {/* Tray Header */}
        <div className="projection-settings-header">
          <div className="projection-settings-title-group">
            <h3 className="projection-settings-title">Presentation HUD &amp; Settings</h3>
            <span className="projection-settings-subtitle">Classroom Display &amp; Automation Controls</span>
          </div>

          <div className="projection-settings-header-actions">
            <button
              type="button"
              className="projection-settings-reset-btn"
              onClick={onResetSettings}
              title="Reset all settings to defaults (Ctrl+R)"
            >
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>

            <button
              type="button"
              className="projection-settings-close-btn"
              onClick={onClose}
              aria-label="Close settings"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <nav className="projection-settings-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'display'}
            className={`projection-settings-tab ${activeTab === 'display' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('display')}
            title="Display & Sizing"
          >
            <Type size={15} />
            <span>Display</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'timer'}
            className={`projection-settings-tab ${activeTab === 'timer' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('timer')}
            title="Pacing & Timer"
          >
            <Clock size={15} />
            <span>Pacing</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'comfort'}
            className={`projection-settings-tab ${activeTab === 'comfort' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('comfort')}
            title="Contrast & Vision"
          >
            <Eye size={15} />
            <span>Contrast</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'shortcuts'}
            className={`projection-settings-tab ${activeTab === 'shortcuts' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('shortcuts')}
            title="Clicker & Keys"
          >
            <Keyboard size={15} />
            <span>Shortcuts</span>
          </button>
        </nav>

        {/* Tab Content */}
        <div className="projection-settings-body">
          {/* TAB 1: Display & Sizing */}
          {activeTab === 'display' && (
            <div className="projection-tab-content">
              <div className="projection-setting-row">
                <div className="projection-setting-info">
                  <label>Typography Scale Factor</label>
                  <p>Distance-optimized text sizing for projectors and interactive boards</p>
                </div>

                <div className="projection-scale-stepper">
                  <button
                    type="button"
                    onClick={() => onUpdateSetting('textSize', Math.max(1.0, Math.round((textSize - 0.25) * 100) / 100))}
                    disabled={textSize <= 1.0}
                    aria-label="Decrease text size"
                  >
                    -
                  </button>
                  <span className="projection-scale-val">{textSize.toFixed(2)}x</span>
                  <button
                    type="button"
                    onClick={() => onUpdateSetting('textSize', Math.min(2.0, Math.round((textSize + 0.25) * 100) / 100))}
                    disabled={textSize >= 2.0}
                    aria-label="Increase text size"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="projection-chips-row">
                {textPresets.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    className={`projection-chip ${textSize === preset.value ? 'is-active' : ''}`}
                    onClick={() => onUpdateSetting('textSize', preset.value)}
                  >
                    {preset.label} ({preset.value.toFixed(1)}x)
                  </button>
                ))}
              </div>

              <div className="projection-setting-row">
                <div className="projection-setting-info">
                  <label>Stage Canvas Width</label>
                  <p>Choose between focused card or widescreen display</p>
                </div>
                <div className="projection-segmented-control">
                  <button
                    type="button"
                    className={maxWidth === 'standard' ? 'is-active' : ''}
                    onClick={() => onUpdateSetting('maxWidth', 'standard')}
                  >
                    Standard (860px)
                  </button>
                  <button
                    type="button"
                    className={maxWidth === 'wide' ? 'is-active' : ''}
                    onClick={() => onUpdateSetting('maxWidth', 'wide')}
                  >
                    Widescreen (1100px)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Pacing & Timer */}
          {activeTab === 'timer' && (
            <div className="projection-tab-content">
              <div className="projection-setting-row">
                <div className="projection-setting-info">
                  <label>Question Thinking Duration</label>
                  <p>Default countdown seconds per multiple-choice question</p>
                </div>
                <div className="projection-chips-row compact">
                  {timerPresets.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      className={`projection-chip ${timerDuration === sec ? 'is-active' : ''}`}
                      onClick={() => onUpdateSetting('timerDuration', sec)}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              <div className="projection-toggles-list">
                <label className="projection-toggle-item">
                  <input
                    type="checkbox"
                    checked={autoStartNext}
                    onChange={(e) => onUpdateSetting('autoStartNext', e.target.checked)}
                  />
                  <div className="projection-toggle-text">
                    <strong>Auto-start timer on question advance</strong>
                    <span>Immediately starts countdown when navigating to the next question</span>
                  </div>
                </label>

                <label className="projection-toggle-item">
                  <input
                    type="checkbox"
                    checked={revealOnExpire}
                    onChange={(e) => onUpdateSetting('revealOnExpire', e.target.checked)}
                  />
                  <div className="projection-toggle-text">
                    <strong>Auto-reveal answer when time expires</strong>
                    <span>Automatically shows the correct option and explanation at 0 seconds</span>
                  </div>
                </label>

                <label className="projection-toggle-item">
                  <input
                    type="checkbox"
                    checked={autoAdvance}
                    onChange={(e) => onUpdateSetting('autoAdvance', e.target.checked)}
                  />
                  <div className="projection-toggle-text">
                    <strong>Auto-advance to next question</strong>
                    <span>Automatically transitions to the next item 3s after answer is revealed</span>
                  </div>
                </label>

                <label className="projection-toggle-item">
                  <input
                    type="checkbox"
                    checked={!isMuted}
                    onChange={(e) => onUpdateSetting('isMuted', !e.target.checked)}
                  />
                  <div className="projection-toggle-text">
                    <strong>Audible chime on timer completion</strong>
                    <span>Plays pleasant acoustic cue when thinking time runs out</span>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* TAB 3: Visual Comfort & Accessibility */}
          {activeTab === 'comfort' && (
            <div className="projection-tab-content">
              <div className="projection-setting-row column">
                <div className="projection-setting-info">
                  <label>Projection Environment Contrast</label>
                  <p>Calibrate colors for room lighting and display surface physics</p>
                </div>
                <div className="projection-cards-grid">
                  {[
                    { id: 'medium', title: 'Standard Projector', desc: 'Balanced contrast for typical classroom environments (3000+ lumens).' },
                    { id: 'high', title: 'High-Lumen Projector', desc: 'Maximum black/white contrast boost for sunlit classrooms or low-lumen lamps.' },
                    { id: 'soft', title: 'IFP Glass / Soft Glare', desc: 'Softened highlights to eliminate reflective glare on glass interactive screens.' }
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`projection-card-choice ${contrastMode === preset.id ? 'is-active' : ''}`}
                      onClick={() => onUpdateSetting('contrastMode', preset.id)}
                    >
                      <div className="projection-choice-header">
                        <strong>{preset.title}</strong>
                        {contrastMode === preset.id && <Check size={16} />}
                      </div>
                      <p>{preset.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="projection-setting-row column">
                <div className="projection-setting-info">
                  <label>Color Vision Assist (Daltonization Filters)</label>
                  <p>Spectral adaptations for color-blind learners</p>
                </div>
                <div className="projection-chips-row">
                  {[
                    { id: 'none', label: 'Standard Colors' },
                    { id: 'deuteranopia', label: 'Deuteranopia (Red-Green)' },
                    { id: 'protanopia', label: 'Protanopia (Red-Weak)' },
                    { id: 'tritanopia', label: 'Tritanopia (Blue-Yellow)' }
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      className={`projection-chip ${colorBlindnessMode === mode.id ? 'is-active' : ''}`}
                      onClick={() => onUpdateSetting('colorBlindnessMode', mode.id)}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Clicker & Shortcuts */}
          {activeTab === 'shortcuts' && (
            <div className="projection-tab-content">
              <div className="projection-shortcuts-grid">
                {[
                  { key: 'PageDown / → / Space', action: 'Next question (standard presentation clicker forward)' },
                  { key: 'PageUp / ←', action: 'Previous question (clicker back)' },
                  { key: 'Enter', action: 'Stage class choice or reveal correct answer' },
                  { key: 'B or .', action: 'Curtain / Blackout screen for whiteboard focus' },
                  { key: 'F', action: 'Toggle full-screen projection' },
                  { key: 'S', action: 'Toggle this Settings HUD tray' },
                  { key: 'T', action: 'Play / Pause countdown timer' },
                  { key: '+ or =', action: 'Add +15 seconds snooze to timer' },
                  { key: '1, 2, 3, 4', action: 'Quick-select option A, B, C, or D' },
                  { key: 'Ctrl + C', action: 'Cycle contrast profiles' },
                  { key: 'Ctrl + A', action: 'Cycle color-blindness modes' },
                  { key: 'Ctrl + R', action: 'Reset projection settings to default' },
                  { key: 'Esc', action: 'Close settings or exit projection mode' }
                ].map((item) => (
                  <div key={item.key} className="projection-shortcut-item">
                    <kbd>{item.key}</kbd>
                    <span>{item.action}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
