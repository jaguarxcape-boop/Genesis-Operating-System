export const SETTINGS_KEY = 'questionProjectionSettings';

export const DEFAULT_PROJECTION_SETTINGS = {
  soundOnSelect: true,
  soundVolume: 0.85,
  autoReadOnNext: true,
  defaultExpandExplanation: true,
  maxWidth: 'standard',
  defaultMode: 'interactive',
  timedDuration: 60,
  textSize: 1.5,
  contrastMode: 'medium',
  colorBlindnessMode: 'none',
};

export function loadSavedProjectionSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_PROJECTION_SETTINGS;

    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PROJECTION_SETTINGS,
      ...parsed,
      textSize: typeof parsed.textSize === 'number'
        ? Math.min(2, Math.max(1, parsed.textSize))
        : DEFAULT_PROJECTION_SETTINGS.textSize,
      soundOnSelect: typeof parsed.soundOnSelect === 'boolean'
        ? parsed.soundOnSelect
        : DEFAULT_PROJECTION_SETTINGS.soundOnSelect,
      autoReadOnNext: typeof parsed.autoReadOnNext === 'boolean'
        ? parsed.autoReadOnNext
        : DEFAULT_PROJECTION_SETTINGS.autoReadOnNext,
      soundVolume: typeof parsed.soundVolume === 'number'
        ? Math.min(1, Math.max(0, parsed.soundVolume))
        : DEFAULT_PROJECTION_SETTINGS.soundVolume,
      defaultExpandExplanation: typeof parsed.defaultExpandExplanation === 'boolean'
        ? parsed.defaultExpandExplanation
        : DEFAULT_PROJECTION_SETTINGS.defaultExpandExplanation,
      defaultMode: ['interactive', 'test', 'timed'].includes(parsed.defaultMode)
        ? parsed.defaultMode
        : DEFAULT_PROJECTION_SETTINGS.defaultMode,
      timedDuration: typeof parsed.timedDuration === 'number'
        ? parsed.timedDuration
        : DEFAULT_PROJECTION_SETTINGS.timedDuration,
    };
  } catch (error) {
    console.error('Error loading projection settings:', error);
    return DEFAULT_PROJECTION_SETTINGS;
  }
}
