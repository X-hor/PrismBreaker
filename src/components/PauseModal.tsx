import React from 'react';
import { Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface PauseModalProps {
  stage: number;
  score: number;
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onExitToTitle: () => void;
  onToggleMute: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  stage,
  score,
  muted,
  onResume,
  onRestart,
  onExitToTitle,
  onToggleMute,
}) => {
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#06080f]/86 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Game Paused"
    >
      <div className="w-full max-w-sm rounded-xl border border-slate-800 bg-[#0d121f] p-6 shadow-2xl text-center">
        <h2
          className="text-2xl font-bold text-slate-50"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Paused
        </h2>
        <p className="text-xs text-slate-400 mt-1 tabular-nums">
          Stage {stage} · Score {score.toLocaleString()}
        </p>

        <div className="flex flex-col gap-2.5 mt-6">
          <button
            type="button"
            onClick={onResume}
            className="h-11 w-full rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="h-10 w-full rounded-lg border border-slate-700 bg-slate-900 hover:border-slate-500 text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Run</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="h-10 w-full rounded-lg border border-slate-800 bg-slate-900/60 hover:border-slate-600 text-slate-300 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? 'Unmute Sound' : 'Mute Sound'}</span>
          </button>

          <button
            type="button"
            onClick={onExitToTitle}
            className="h-10 w-full rounded-lg text-slate-400 hover:text-slate-200 font-medium text-xs transition-colors cursor-pointer mt-1"
          >
            Exit to Title Screen
          </button>
        </div>
      </div>
    </div>
  );
};
