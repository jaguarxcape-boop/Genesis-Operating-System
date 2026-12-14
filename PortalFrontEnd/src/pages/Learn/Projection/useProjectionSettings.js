import { useCallback, useEffect, useState } from 'react';
import { setSoundVolume } from '../../../utils/soundEngine';
import {
  DEFAULT_PROJECTION_SETTINGS,
  SETTINGS_KEY,
  loadSavedProjectionSettings,
} from './projectionSettings';

export function useProjectionSettings(dialogRef) {
  const [settings, setSettings] = useState(loadSavedProjectionSettings);
  const [showSettings, setShowSettings] = useState(false);

  const updateSetting = useCallback((key, value) => {
    setSettings((previous) => ({ ...previous, [key]: value }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_PROJECTION_SETTINGS);
  }, []);

  const changeTextSize = useCallback((delta) => {
    setSettings((previous) => ({
      ...previous,
      textSize: Math.min(
        2,
        Math.max(1, Math.round((previous.textSize + delta) * 100) / 100),
      ),
    }));
  }, []);

  const cycleContrast = useCallback(() => {
    setSettings((previous) => {
      const cycle = { medium: 'high', high: 'soft', soft: 'medium' };
      return { ...previous, contrastMode: cycle[previous.contrastMode] || 'medium' };
    });
  }, []);

  const cycleColorBlindness = useCallback(() => {
    setSettings((previous) => {
      const cycle = {
        none: 'deuteranopia',
        deuteranopia: 'protanopia',
        protanopia: 'tritanopia',
        tritanopia: 'none',
      };
      return {
        ...previous,
        colorBlindnessMode: cycle[previous.colorBlindnessMode] || 'none',
      };
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error('Could not save projection settings:', error);
    }
    setSoundVolume(settings.soundVolume);
  }, [settings]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const contrastFilters = {
      high: 'contrast(1.5) brightness(1.1)',
      soft: 'contrast(0.8) saturate(0.9)',
      medium: 'none',
    };
    const colorFilters = {
      none: 'none',
      deuteranopia: 'saturate(0.5) hue-rotate(-60deg)',
      protanopia: 'saturate(0.5) hue-rotate(-30deg)',
      tritanopia: 'saturate(0.5) hue-rotate(15deg)',
    };

    dialog.style.setProperty('--qproj-font-size-base', `${settings.textSize}rem`);
    dialog.style.setProperty('--qproj-contrast-filter', contrastFilters[settings.contrastMode] || 'none');
    dialog.style.setProperty('--qproj-color-filter', colorFilters[settings.colorBlindnessMode] || 'none');
    dialog.style.setProperty('--qproj-max-width', settings.maxWidth === 'wide' ? '1100px' : '860px');
  }, [settings, dialogRef]);

  return {
    settings,
    showSettings,
    setShowSettings,
    updateSetting,
    resetSettings,
    changeTextSize,
    cycleContrast,
    cycleColorBlindness,
  };
}
