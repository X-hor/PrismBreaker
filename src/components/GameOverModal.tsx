import React, { useState } from 'react';
import { RotateCcw, Trophy } from 'lucide-react';
import { getSavedCallsign, isQualifyingScore } from '../game/leaderboard';
import { RunSummary } from '../game/types';

interface GameOverModalProps {
  summary: RunSummary;
  onSaveScore: (name: string) => void;
  onPlayAgain: () => void;
  onOpenLeaderboard: () => void;
  onExitToTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  onSaveScore,
  onPlayAgain,
  onOpenLeaderboard,
  onExitToTitle,
}) => {
  const [name, setName] = useState(() => getSavedCallsign() || 'ACE');
  const [saved, setSaved] = useState(false);
  const qualifies = isQualifyingScore(summary.score);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saved) return;
    onSaveScore(name);
    setSaved(true);
  };

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#06080f]/88 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Game Over"
    >
      <div className="w-full max-w-md max-h-full overflow-y-auto rounded-xl border border-slate-800 bg-[#0d121f] p-5 sm:p-6 shadow-2xl">
        <div className="text-center border-b border-slate-800 pb-4">
          <h2
            className="text-2xl font-bold text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Run Complete
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {summary.mode === 'BOSS_RUSH' ? 'Boss Rush' : 'Arcade Run'} · Stage{' '}
            {summary.stage}
          </p>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-3 my-5">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
            <div className="text-[11px] font-medium text-slate-400">
              Final Score
            </div>
            <div
              className="text-xl font-bold text-cyan-300 tabular-nums mt-0.5"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {summary.score.toLocaleString()}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
            <div className="text-[11px] font-medium text-slate-400">
              Max Combo
            </div>
            <div
              className="text-xl font-bold text-amber-300 tabular-nums mt-0.5"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {summary.maxCombo}x
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
            <div className="text-[11px] font-medium text-slate-400">
              Bricks Broken
            </div>
            <div
              className="text-lg font-bold text-slate-100 tabular-nums mt-0.5"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {summary.bricksBroken}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
            <div className="text-[11px] font-medium text-slate-400">
              Bosses Defeated
            </div>
            <div
              className="text-lg font-bold text-rose-400 tabular-nums mt-0.5"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {summary.bossesDefeated}
            </div>
          </div>
        </div>

        {/* High score entry */}
        {qualifies && (
          <form onSubmit={handleSubmit} className="mb-5">
            <label
              htmlFor="player-callsign"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              {saved ? 'Score saved to local leaderboard' : 'Enter name for local leaderboard'}
            </label>
            <div className="flex gap-2">
              <input
                id="player-callsign"
                type="text"
                maxLength={12}
                value={name}
                disabled={saved}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="flex-1 h-10 px-3 rounded-lg border border-slate-700 bg-slate-950 text-sm text-slate-100 focus:outline-none focus:border-cyan-400 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={saved}
                className="h-10 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-emerald-500 disabled:text-slate-950 text-slate-950 font-bold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {saved ? 'Saved' : 'Save Score'}
              </button>
            </div>
          </form>
        )}

        {/* Primary actions */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onPlayAgain}
            className="h-11 w-full rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Play Again</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="h-10 rounded-lg border border-slate-700 bg-slate-900 hover:border-slate-500 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span>High Scores</span>
            </button>

            <button
              type="button"
              onClick={onExitToTitle}
              className="h-10 rounded-lg border border-slate-800 bg-slate-900/60 hover:border-slate-600 text-slate-300 font-medium text-xs transition-colors cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
