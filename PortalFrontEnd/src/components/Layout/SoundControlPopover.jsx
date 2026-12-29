import React from 'react';
import { BellRing, Volume2, VolumeX } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/DropdownMenu';
import { Switch } from '../ui/Switch';
import { useSound } from '../../hooks/useSound';

const CATEGORY_LABELS = [
  { key: 'ui', label: 'UI & Navigation' },
  { key: 'feedback', label: 'Success & Alerts' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'learning', label: 'AI & Practice' },
];

export default function SoundControlPopover() {
  const { isMuted, toggleMute, volume, setVolume, categories, setCategoryEnabled, playSelect } = useSound();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={isMuted ? 'Sound muted — open audio settings' : 'Sound enabled — open audio settings'}
          className="gn-neu-btn gn-neu-btn--icon text-fg-secondary hover:text-fg-primary"
        >
          {isMuted ? (
            <VolumeX className="h-[18px] w-[18px] text-fg-muted" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Volume2 className="h-[18px] w-[18px] text-accent" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        collisionPadding={10}
        className="w-72 max-h-[min(calc(100dvh-76px),var(--radix-dropdown-menu-content-available-height,calc(100dvh-76px)))] overflow-y-auto p-3.5"
      >
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <DropdownMenuLabel className="p-0 tracking-[0.09em]">Sound Feedback</DropdownMenuLabel>
          <Switch
            checked={!isMuted}
            onCheckedChange={(checked) => {
              if (checked === isMuted) toggleMute();
            }}
            aria-label="Toggle all sound effects"
          />
        </div>

        <div className="gn-neu-recessed mb-3 space-y-2 rounded-[var(--gn-radius-sm)] p-3">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span className="font-medium">Master Volume</span>
            <span className="gn-tabular-nums font-mono font-semibold text-fg-primary">
              {isMuted ? 'Muted' : `${Math.round(volume * 100)}%`}
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={isMuted ? 0 : volume}
            disabled={isMuted}
            onChange={(e) => setVolume(parseFloat(e.target.value))}
            aria-label="Master sound volume"
            className="gn-range-slider w-full disabled:opacity-40"
          />
        </div>

        <DropdownMenuSeparator className="bg-[var(--gn-glass-border)]" />

        <div className="mt-2.5 space-y-2.5">
          {CATEGORY_LABELS.map(({ key, label }) => (
            <div key={key} className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-medium text-fg-secondary">{label}</span>
              <Switch
                checked={Boolean(categories?.[key])}
                disabled={isMuted}
                onCheckedChange={(checked) => setCategoryEnabled(key, checked)}
                aria-label={`Toggle ${label} sounds`}
              />
            </div>
          ))}
        </div>

        <DropdownMenuSeparator className="my-3 bg-[var(--gn-glass-border)]" />

        <button
          type="button"
          disabled={isMuted}
          onClick={() => playSelect()}
          className="gn-neu-btn w-full min-h-10 text-xs"
        >
          <BellRing className="h-3.5 w-3.5 text-accent" strokeWidth={2} aria-hidden="true" />
          <span>Test chime</span>
        </button>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
