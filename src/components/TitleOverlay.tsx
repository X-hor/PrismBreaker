import React from 'react';
import { Trophy, Volume2, VolumeX } from 'lucide-react';
import { GameMode } from '../game/types';

interface TitleOverlayProps {
  mode: GameMode;
  onChangeMode: (mode: GameMode) => void;
  onStart: () => void;
  onOpenLeaderboard: () => void;
  topScore: number;
  muted: boolean;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  mode,
  onChangeMode,
  onStart,
  onOpenLeaderboard,
  topScore,
  muted,
  onToggleMute,
}) => {
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-between p-4 sm:p-8 bg-[#06080f]/82 overflow-y-auto">
      {/* Top utility corner */}
      <div className="w-full max-w-[840px] flex items-center justify-between shrink-0">
        <div className="text-xs font-medium text-slate-400 tabular-nums">
          <div>
            {topScore > 0 ? (
              <span>
                Local Best{' '}
                <span
                  className="text-cyan-300 font-semibold ml-1"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {topScore.toLocaleString()}
                </span>
              </span>
            ) : (
              <span>Neon Brick-Breaker Arcade</span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="h-10 px-3 flex items-center gap-2 rounded-md border border-slate-800 bg-slate-900/90 text-xs font-medium text-slate-300 hover:text-cyan-300 hover:border-slate-700 transition-colors cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{muted ? 'Muted' : 'Sound On'}</span>
        </button>
      </div>

      {/* Center Lockup over calm negative space */}
      <div className="flex flex-col items-center text-center max-w-lg my-auto py-4">
        <svg
          viewBox="0 0 460 112"
          className="w-full max-w-[380px] sm:max-w-[420px] h-auto mb-3 sm:mb-4"
          aria-label="Prism Breaker"
          role="img"
        >
          <defs>
            <linearGradient id="prismTitleGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#00F0FF" />
              <stop offset="55%" stopColor="#E2E8F0" />
              <stop offset="100%" stopColor="#FF2A6D" />
            </linearGradient>
          </defs>
          {/* Geometric prism emblem */}
          <polygon
            points="230,4 252,20 230,36 208,20"
            fill="none"
            stroke="#00F0FF"
            strokeWidth="2.5"
          />
          <polygon
            points="230,11 241,20 230,29 219,20"
            fill="#FF2A6D"
            opacity="0.9"
          />
          <text
            x="230"
            y="78"
            textAnchor="middle"
            fill="url(#prismTitleGrad)"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="48"
            letterSpacing="4"
          >
            PRISM BREAKER
          </text>
          <line
            x1="76"
            y1="94"
            x2="384"
            y2="94"
            stroke="#1E293B"
            strokeWidth="1.5"
          />
          <line
            x1="175"
            y1="94"
            x2="285"
            y2="94"
            stroke="#00F0FF"
            strokeWidth="2.5"
          />
        </svg>

        <p className="text-sm sm:text-base text-slate-300 max-w-md mb-6 leading-relaxed">
          Deflect energy orbs, trigger multi-ball cascades and twin lasers, and
          shatter orbital bosses every five stages.
        </p>

        {/* Mode selector */}
        <div
          className="inline-flex items-center p-1 bg-slate-900 border border-slate-800 rounded-lg mb-5"
          role="group"
          aria-label="Game mode"
        >
          <button
            type="button"
            onClick={() => onChangeMode('ARCADE')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'ARCADE'
                ? 'bg-cyan-400 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Arcade Run
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('BOSS_RUSH')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'BOSS_RUSH'
                ? 'bg-rose-500 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Boss Rush
          </button>
        </div>

        {/* Primary CTA + Leaderboard */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="h-12 px-8 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm tracking-wide transition-transform active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_24px_rgba(0,240,255,0.3)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Start Game
          </button>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="h-12 px-5 rounded-lg border border-slate-700 bg-slate-900/90 hover:border-slate-500 text-slate-100 font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>High Scores</span>
          </button>
        </div>
      </div>

      {/* Single flat control-hint line */}
      <div className="text-xs text-slate-400 tracking-wide text-center shrink-0 pt-2">
        Drag, Mouse, or A/D Move · Tap or Space Launch &amp; Fire · Esc Pause
      </div>
    </div>
  );
};
