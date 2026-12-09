import React, { useState } from 'react';
import { Trash2, Trophy, X } from 'lucide-react';
import { LeaderboardEntry } from '../game/types';

interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  onClose: () => void;
  onClear: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  entries,
  onClose,
  onClear,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#06080f]/88 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Local High-Score Leaderboard"
    >
      <div className="w-full max-w-lg max-h-full overflow-y-auto rounded-xl border border-slate-800 bg-[#0d121f] p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h2
              className="text-xl font-bold text-slate-50"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Local High Scores
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="h-9 w-9 flex items-center justify-center rounded-md border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {entries.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-slate-300">No high scores recorded yet.</p>
            <p className="text-xs text-slate-500 mt-1">
              Complete a run to claim the top spot on this device.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-semibold text-slate-400">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 px-2">Player</th>
                  <th className="py-2 px-2 text-right">Score</th>
                  <th className="py-2 px-2 text-right">Stage</th>
                  <th className="py-2 px-2 text-right">Combo</th>
                  <th className="py-2 pl-2 text-right">Mode</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-sm">
                {entries.map((entry, idx) => (
                  <tr key={entry.id} className="hover:bg-slate-900/50">
                    <td
                      className={`py-2.5 pr-2 font-bold tabular-nums ${
                        idx === 0
                          ? 'text-amber-300'
                          : idx === 1
                          ? 'text-slate-200'
                          : idx === 2
                          ? 'text-orange-300'
                          : 'text-slate-500'
                      }`}
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-2 font-semibold text-slate-100 max-w-[120px] truncate">
                      {entry.name}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-bold text-cyan-300 tabular-nums"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {entry.score.toLocaleString()}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right text-slate-300 tabular-nums"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {entry.stage}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right text-slate-300 tabular-nums"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {entry.maxCombo}x
                    </td>
                    <td className="py-2.5 pl-2 text-right text-xs text-slate-400">
                      {entry.mode === 'BOSS_RUSH' ? 'Boss Rush' : 'Arcade'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-800 pt-4 mt-5">
          {entries.length > 0 ? (
            confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    setConfirmClear(false);
                  }}
                  className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  Confirm Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-1.5 rounded-md border border-slate-700 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Scores</span>
              </button>
            )
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
