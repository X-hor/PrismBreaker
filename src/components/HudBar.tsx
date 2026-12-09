import React from 'react';
import { Pause, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot, PowerUpType } from '../game/types';

interface HudBarProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
}

const POWERUP_LABELS: Record<PowerUpType, { label: string; color: string }> = {
  MULTIBALL: { label: 'Multi-Ball', color: '#00F0FF' },
  LASER: { label: 'Lasers', color: '#FF2A6D' },
  WIDE: { label: 'Wide', color: '#34D399' },
  OVERDRIVE: { label: 'Overdrive', color: '#FF7A00' },
  SHIELD: { label: 'Shield', color: '#818CF8' },
  LIFE: { label: 'Life', color: '#FB7185' },
};

export const HudBar: React.FC<HudBarProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
}) => {
  return (
    <header className="w-full max-w-[840px] px-2 sm:px-0 pt-2 pb-1.5 shrink-0 select-none">
      <div className="flex items-center justify-between gap-4 border-b border-slate-800/90 pb-2">
        {/* Left telemetry: Score & Best */}
        <div className="flex items-baseline gap-5">
          <div>
            <div className="text-[11px] font-medium tracking-wider text-slate-400">
              Score
            </div>
            <div
              className="text-xl sm:text-2xl font-bold text-slate-50 tabular-nums leading-none mt-0.5"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {hud.score.toLocaleString()}
            </div>
          </div>

          <div className="hidden sm:block">
            <div className="text-[11px] font-medium tracking-wider text-slate-400">
              Best
            </div>
            <div
              className="text-base font-semibold text-slate-300 tabular-nums leading-none mt-0.5"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {hud.highScore.toLocaleString()}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium tracking-wider text-slate-400">
              Stage
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5 leading-none">
              <span
                className="text-lg sm:text-xl font-bold text-cyan-300 tabular-nums"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {hud.stage}
              </span>
              {hud.isBossStage && (
                <span className="text-xs font-semibold text-rose-400">
                  · Boss
                </span>
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium tracking-wider text-slate-400">
              Combo
            </div>
            <div
              className="text-base sm:text-lg font-bold text-amber-300 tabular-nums leading-none mt-0.5"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {hud.combo > 0 ? `${hud.combo} · ${hud.multiplier.toFixed(1)}x` : '1.0x'}
            </div>
          </div>
        </div>

        {/* Center active power-ups (desktop) */}
        <div className="hidden md:flex items-center gap-4">
          {hud.shieldActive && (
            <div className="flex flex-col items-start min-w-[64px]">
              <span className="text-[11px] font-medium text-indigo-300 leading-none">
                Shield
              </span>
              <div className="w-16 h-1 bg-indigo-400/90 mt-1.5 rounded-sm" />
            </div>
          )}
          {hud.activePowerUps.map((p) => {
            const meta = POWERUP_LABELS[p.type];
            const pct = Math.max(0, Math.min(100, (p.remaining / p.duration) * 100));
            return (
              <div key={p.type} className="flex flex-col items-start min-w-[68px]">
                <div className="flex items-center justify-between w-full text-[11px] font-medium leading-none">
                  <span style={{ color: meta.color }}>{meta.label}</span>
                  <span
                    className="text-slate-400 tabular-nums ml-1.5"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {Math.ceil(p.remaining)}s
                  </span>
                </div>
                <div className="w-full h-1 bg-slate-800 mt-1.5 overflow-hidden rounded-sm">
                  <div
                    className="h-full transition-[width] duration-100"
                    style={{ width: `${pct}%`, backgroundColor: meta.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Lives & Utility Controls */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5" aria-label={`Lives: ${hud.lives}`}>
            {Array.from({ length: 5 }).map((_, idx) => {
              const active = idx < hud.lives;
              if (!active && idx >= 3) return null;
              return (
                <svg
                  key={idx}
                  width="20"
                  height="8"
                  viewBox="0 0 20 8"
                  className={active ? 'opacity-100' : 'opacity-20'}
                >
                  <rect
                    x="1"
                    y="1"
                    width="18"
                    height="6"
                    rx="3"
                    fill={active ? '#00F0FF' : '#475569'}
                  />
                </svg>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              className="h-9 w-9 flex items-center justify-center rounded-md border border-slate-800 bg-slate-900/80 text-slate-300 hover:text-cyan-300 hover:border-slate-700 transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              className="h-9 w-9 flex items-center justify-center rounded-md border border-slate-800 bg-slate-900/80 text-slate-300 hover:text-cyan-300 hover:border-slate-700 transition-colors cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Compact active power-ups strip for mobile/narrow viewports */}
      {(hud.shieldActive || hud.activePowerUps.length > 0) && (
        <div className="flex md:hidden items-center gap-3 mt-1.5 overflow-x-auto">
          {hud.shieldActive && (
            <span className="text-[11px] font-medium text-indigo-300 whitespace-nowrap">
              Shield Active
            </span>
          )}
          {hud.activePowerUps.map((p) => {
            const meta = POWERUP_LABELS[p.type];
            return (
              <span
                key={p.type}
                className="text-[11px] font-medium tabular-nums whitespace-nowrap"
                style={{ color: meta.color }}
              >
                {meta.label} {Math.ceil(p.remaining)}s
              </span>
            );
          })}
        </div>
      )}

      {/* Boss Health Strip (only during Boss encounters, sits cleanly in perimeter) */}
      {hud.isBossStage && hud.bossName && (
        <div className="mt-1.5 flex items-center gap-3">
          <span
            className="text-xs font-bold tracking-wide text-rose-400 whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {hud.bossName}
          </span>
          <div className="flex-1 h-2 bg-slate-900 border border-rose-500/40 rounded-sm overflow-hidden">
            <div
              className="h-full bg-rose-500 transition-[width] duration-100"
              style={{
                width: `${Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100))}%`,
              }}
            />
          </div>
          <span
            className="text-xs font-semibold text-slate-300 tabular-nums whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            Phase {hud.bossPhase}/3 · {Math.ceil(hud.bossHp)}/{hud.bossMaxHp}
          </span>
        </div>
      )}
    </header>
  );
};
