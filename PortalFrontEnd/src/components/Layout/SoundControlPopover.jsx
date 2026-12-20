import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';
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
  const { isMuted, toggleMute, volume, setVolume, categories, setCategoryEnabled } = useSound();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={isMuted ? 'Sound muted — open audio settings' : 'Sound enabled — open audio settings'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-border-subtle bg-surface text-fg-secondary transition-all duration-150 hover:bg-surface-raised hover:text-fg-primary active:scale-[0.92] focus-visible:outline-2 focus-visible:outline-accent"
        >
          {isMuted ? (
            <VolumeX className="h-[18px] w-[18px] text-fg-muted" strokeWidth={1.75} />
          ) : (
            <Volume2 className="h-[18px] w-[18px] text-accent" strokeWidth={1.75} />
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64 p-3">
        <div className="flex items-center justify-between gap-2 pb-2">
          <DropdownMenuLabel className="p-0">Sound Feedback</DropdownMenuLabel>
          <Switch
            checked={!isMuted}
            onCheckedChange={(checked) => {
              if (checked === isMuted) toggleMute();
            }}
            aria-label="Toggle all sound effects"
          />
        </div>

        <div className="mb-2 space-y-1.5 rounded-[var(--radius-md)] bg-surface-sunken/70 p-2.5">
          <div className="flex items-center justify-between text-xs text-fg-muted">
            <span>Master Volume</span>
            <span className="font-mono text-fg-primary">{Math.round(volume * 100)}%</span>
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
            className="h-1.5 w-full cursor-pointer accent-[var(--accent-primary)] disabled:opacity-40"
          />
        </div>

        <DropdownMenuSeparator />

        <div className="mt-2 space-y-2">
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
