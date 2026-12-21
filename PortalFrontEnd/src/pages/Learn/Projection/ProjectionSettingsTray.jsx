import { useState } from 'react';
import {
  HelpCircle,
  Sliders,
  Keyboard,
  RotateCcw,
  X,
  Check,
  Sparkles,
  Volume2,
  Volume1,
  VolumeX
} from 'lucide-react';
import { playSound } from '../../../utils/soundEngine';

export default function ProjectionSettingsTray({
  isOpen,
  onClose,
  settings,
  onUpdateSetting,
  onResetSettings
}) {
  const [activeTab, setActiveTab] = useState('questions');

  if (!isOpen) return null;

  const {
    // Group 1: Question Flow & Behavior
    soundOnSelect = true,
    soundVolume = 0.85,
    autoReadOnNext = true,
    defaultExpandExplanation = true,
    maxWidth = 'standard',
    defaultMode = 'interactive',
    timedDuration = 45,

    // Group 2: Display & Vision
    textSize = 1.5,
    contrastMode = 'medium',
    colorBlindnessMode = 'none'
  } = settings;

  const volumePresets = [
    { label: 'Soft (40%)', value: 0.4 },
    { label: 'Medium (65%)', value: 0.65 },
    { label: 'Classroom (85%)', value: 0.85 },
    { label: 'Max (100%)', value: 1.0 }
  ];

  const textPresets = [
    { label: 'Compact', value: 1.0 },
    { label: 'Normal', value: 1.25 },
    { label: 'Classroom', value: 1.5 },
    { label: 'Large IFP', value: 1.75 },
    { label: 'Hall', value: 2.0 }
  ];

  return (
    <aside className="projection-settings-tray" aria-label="Projection Settings Drawer">
      <div className="projection-settings-backdrop" onClick={onClose} aria-hidden="true" />

      <div className="projection-settings-panel">
        {/* Tray Header */}
        <div className="projection-settings-header">
          <div className="projection-settings-title-group">
            <h3 className="projection-settings-title">Presentation HUD &amp; Settings</h3>
            <span className="projection-settings-subtitle">Classroom Display &amp; Question Delivery Controls</span>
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

        {/* Tab Navigation — Grouped by Function */}
        <nav className="projection-settings-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'questions'}
            className={`projection-settings-tab ${activeTab === 'questions' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('questions')}
            title="Question Delivery & Answer Flow"
          >
            <HelpCircle size={15} />
            <span>Question Flow</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'display'}
            className={`projection-settings-tab ${activeTab === 'display' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('display')}
            title="Display & Visual Comfort"
          >
            <Sliders size={15} />
            <span>Display &amp; Vision</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'shortcuts'}
            className={`projection-settings-tab ${activeTab === 'shortcuts' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('shortcuts')}
            title="Clicker & Keyboard Shortcuts"
          >
            <Keyboard size={15} />
            <span>Shortcuts</span>
          </button>
        </nav>

        {/* Tab Content */}
        <div className="projection-settings-body">
          {/* TAB 1: GROUPED QUESTION-RELATED SETTINGS */}
          {activeTab === 'questions' && (
            <div className="projection-tab-content">
              {/* Sub-Group: Duolingo-Style Answer Feedback */}
              <div className="projection-settings-subgroup">
                <div className="projection-subgroup-header">
                  <Sparkles size={14} className="projection-subgroup-icon" />
                  <h4>Answer Evaluation &amp; Audio</h4>
                </div>

                <div className="projection-toggles-list">
                  <label className="projection-toggle-item highlight-duo">
                    <input
                      type="checkbox"
                      checked={soundOnSelect}
                      onChange={(e) => onUpdateSetting('soundOnSelect', e.target.checked)}
                    />
                    <div className="projection-toggle-text">
                      <div className="projection-toggle-title-row">
                        <strong>Duolingo-style audio feedback</strong>
                        <span className="projection-tag-badge">Duolingo Style</span>
                      </div>
                      <span>Plays an encouraging audio chime only after selecting an answer upon reveal (cheerful bell on correct, gentle tone on incorrect)</span>
                    </div>
                  </label>

                  <label className="projection-toggle-item">
                    <input
                      type="checkbox"
                      checked={autoReadOnNext}
                      onChange={(e) => onUpdateSetting('autoReadOnNext', e.target.checked)}
                    />
                    <div className="projection-toggle-text">
                      <strong>Auto-read next question</strong>
                      <span>After tapping Read aloud once, automatically read each new question as you move to the next one</span>
                    </div>
                  </label>
                </div>

                {/* Volume Slider & Classroom Presets */}
                <div className={`projection-volume-control-block ${!soundOnSelect ? 'is-disabled' : ''}`}>
                  <div className="projection-volume-header">
                    <div className="projection-volume-label-group">
                      {soundVolume === 0 || !soundOnSelect ? (
                        <VolumeX size={16} className="projection-volume-icon is-muted" />
                      ) : soundVolume < 0.5 ? (
                        <Volume1 size={16} className="projection-volume-icon" />
                      ) : (
                        <Volume2 size={16} className="projection-volume-icon" />
                      )}
                      <span className="projection-volume-title">Chime Volume Level</span>
                    </div>
                    <span className="projection-volume-percentage">
                      {Math.round(soundVolume * 100)}%
                      {soundVolume >= 0.85 && <span className="projection-volume-tag">Classroom Loud</span>}
                    </span>
                  </div>

                  <div className="projection-volume-slider-row">
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={Math.round(soundVolume * 100)}
                      onChange={(e) => {
                        const val = Number(e.target.value) / 100;
                        onUpdateSetting('soundVolume', val);
                      }}
                      disabled={!soundOnSelect}
                      className="projection-volume-slider"
                      aria-label="Chime Volume Percentage"
                      style={{
                        background: `linear-gradient(to right, var(--qproj-accent) 0%, var(--qproj-accent) ${Math.round(soundVolume * 100)}%, var(--qproj-border) ${Math.round(soundVolume * 100)}%, var(--qproj-border) 100%)`
                      }}
                    />
                  </div>

                  {/* Volume Presets */}
                  <div className="projection-volume-presets" role="group" aria-label="Volume level presets">
                    {volumePresets.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        className={`projection-preset-chip ${Math.abs(soundVolume - preset.value) < 0.04 ? 'is-active' : ''}`}
                        onClick={() => {
                          onUpdateSetting('soundVolume', preset.value);
                          playSound('tap');
                        }}
                        disabled={!soundOnSelect}
                        title={`Set chime volume to ${preset.label}`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {/* Live Sound Previews for Testing Loudness */}
                  <div className="projection-volume-test-actions">
                    <div className="projection-volume-test-label-row">
                      <span className="projection-volume-test-hint">Test Audio Output</span>
                      <span className="projection-volume-test-subtext">Click to preview in room</span>
                    </div>
                    <div className="projection-volume-test-grid">
                      <button
                        type="button"
                        className="projection-sound-test-btn is-correct"
                        onClick={() => playSound('duo_correct')}
                        disabled={!soundOnSelect}
                        title="Test loud correct chime"
                      >
                        <Check size={14} strokeWidth={2.5} />
                        <span>Preview Correct</span>
                      </button>
                      <button
                        type="button"
                        className="projection-sound-test-btn is-incorrect"
                        onClick={() => playSound('duo_incorrect')}
                        disabled={!soundOnSelect}
                        title="Test loud incorrect chime"
                      >
                        <X size={14} strokeWidth={2.5} />
                        <span>Preview Incorrect</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sub-Group: Question Disclosure & Explanations */}
              <div className="projection-settings-subgroup">
                <div className="projection-subgroup-header">
                  <HelpCircle size={14} className="projection-subgroup-icon" />
                  <h4>Answer Disclosure &amp; Explanations</h4>
                </div>

                <div className="projection-toggles-list">
                  <label className="projection-toggle-item">
                    <input
                      type="checkbox"
                      checked={defaultExpandExplanation}
                      onChange={(e) => onUpdateSetting('defaultExpandExplanation', e.target.checked)}
                    />
                    <div className="projection-toggle-text">
                      <strong>Auto-expand explanation upon reveal</strong>
                      <span>Automatically unfolds pedagogical explanation when the answer is revealed</span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Sub-Group: Question Progression & Stage Layout */}
              <div className="projection-settings-subgroup">
                <div className="projection-subgroup-header">
                  <Sliders size={14} className="projection-subgroup-icon" />
                  <h4>Question Progression &amp; Layout</h4>
                </div>

                <p className="projection-settings-note">Question progression is teacher controlled. Use the Next button when the class is ready.</p>

                <div className="projection-setting-row" style={{ marginTop: '0.75rem' }}>
                  <div className="projection-setting-info">
                    <label>Stage Canvas Width</label>
                    <p>Focused reading card (860px) vs widescreen grid (1100px)</p>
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

                {/* Default Mode Preference */}
                <div className="projection-setting-row column" style={{ marginTop: '0.75rem' }}>
                  <div className="projection-setting-info">
                    <label>Default Projection Mode</label>
                    <p>Default format when launching the classroom projector</p>
                  </div>
                  <div className="projection-chips-row">
                    {[
                      { id: 'interactive', label: 'Interactive Stage' },
                      { id: 'test', label: 'Test & Assessment' },
                      { id: 'timed', label: 'Timed Challenge' }
                    ].map((modeOpt) => (
                      <button
                        key={modeOpt.id}
                        type="button"
                        className={`projection-chip ${defaultMode === modeOpt.id ? 'is-active' : ''}`}
                        onClick={() => onUpdateSetting('defaultMode', modeOpt.id)}
                      >
                        {modeOpt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Timed Challenge Question Limit */}
                <div className="projection-setting-row column" style={{ marginTop: '0.75rem' }}>
                  <div className="projection-setting-info">
                    <label>Timed Challenge Pace (Per Question)</label>
                    <p>Countdown timer allotted before answering each question</p>
                  </div>
                  <div className="projection-chips-row">
                    {[30, 45, 60, 90].map((dur) => (
                      <button
                        key={dur}
                        type="button"
                        className={`projection-chip ${timedDuration === dur ? 'is-active' : ''}`}
                        onClick={() => onUpdateSetting('timedDuration', dur)}
                      >
                        {dur} seconds
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Display & Vision (Hardware & Physical Environment) */}
          {activeTab === 'display' && (
            <div className="projection-tab-content">
              {/* Typography Scale Factor */}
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

              {/* Contrast Profile */}
              <div className="projection-setting-row column" style={{ marginTop: '1rem' }}>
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

              {/* Color Vision Assist */}
              <div className="projection-setting-row column" style={{ marginTop: '1rem' }}>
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

          {/* TAB 3: Clicker & Shortcuts */}
          {activeTab === 'shortcuts' && (
            <div className="projection-tab-content">
              <div className="projection-shortcuts-grid">
                {[
                  { key: 'PageDown / → / Space', action: 'Next question (standard presentation clicker forward)' },
                  { key: 'PageUp / ←', action: 'Previous question (clicker back)' },
                  { key: '1, 2, 3, 4', action: 'Select option A, B, C, or D' },
                  { key: 'Enter', action: 'Check & reveal answer (Interactive mode) / Submit test' },
                  { key: 'K', action: 'Toggle "I don\'t know the answer" (Skip) in Test Mode' },
                  { key: 'M', action: 'Cycle projection modes (Interactive → Test → Timed)' },
                  { key: 'Alt + 1, 2, 3', action: 'Jump directly to Interactive (1), Test (2), or Timed (3)' },
                  { key: 'Ctrl + Enter', action: 'Submit completed test in Test Mode' },
                  { key: 'B or .', action: 'Curtain / Blackout screen for whiteboard focus' },
                  { key: 'F', action: 'Toggle full-screen projection' },
                  { key: 'S', action: 'Toggle this Settings HUD tray' },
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
