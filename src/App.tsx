import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameOverModal } from './components/GameOverModal';
import { HudBar } from './components/HudBar';
import { LeaderboardModal } from './components/LeaderboardModal';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import { soundEngine } from './game/audio';
import { BrickBreakerEngine } from './game/engine';
import {
  clearLeaderboard,
  getLeaderboard,
  getTopScore,
  saveLeaderboardScore,
} from './game/leaderboard';
import {
  GameMode,
  GameScreenState,
  HudSnapshot,
  LeaderboardEntry,
  RunSummary,
} from './game/types';

const TEST_CHEAT_CODE = 'PRISMTEST';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  highScore: 0,
  stage: 1,
  lives: 3,
  combo: 0,
  multiplier: 1,
  maxCombo: 0,
  isBossStage: false,
  bossName: null,
  bossHp: 0,
  bossMaxHp: 1,
  bossPhase: 1,
  shieldActive: false,
  activePowerUps: [],
  stageBannerText: null,
  stageBannerSub: null,
  ballWaitingLaunch: false,
  mode: 'ARCADE',
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BrickBreakerEngine | null>(null);

  const [screenState, setScreenState] = useState<GameScreenState>('TITLE_MENU');
  const [mode, setMode] = useState<GameMode>('ARCADE');
  const [testMode, setTestMode] = useState(false);
  const [arenaSize, setArenaSize] = useState<{ w: number; h: number }>({
    w: 840,
    h: 760,
  });
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    highScore: getTopScore(),
  }));
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    getLeaderboard()
  );
  const [muted, setMuted] = useState(() => soundEngine.isMuted());

  const screenRef = useRef(screenState);
  screenRef.current = screenState;
  const leaderboardOpenRef = useRef(showLeaderboard);
  leaderboardOpenRef.current = showLeaderboard;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const testModeRef = useRef(testMode);
  testModeRef.current = testMode;
  const testCodeBufferRef = useRef('');

  // Measure available arena container so canvas keeps exact 840:760 aspect ratio on mobile, tablet, or desktop
  useEffect(() => {
    const host = arenaHostRef.current;
    if (!host) return;

    const updateSize = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const targetAspect = 840 / 760;
      const containerAspect = rect.width / rect.height;
      if (containerAspect > targetAspect) {
        const h = Math.floor(rect.height);
        const w = Math.floor(h * targetAspect);
        setArenaSize({ w, h });
      } else {
        const w = Math.floor(rect.width);
        const h = Math.floor(w / targetAspect);
        setArenaSize({ w, h });
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(host);
    window.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  // Mount isolated 60fps canvas engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new BrickBreakerEngine(canvas, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onGameOver: (summary) => {
        setRunSummary(summary);
        setScreenState('GAME_OVER');
      },
    });

    engineRef.current = engine;
    engine.startLoop();

    const handleResize = () => engine.resizeCanvas();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      engine.stopLoop();
      engineRef.current = null;
    };
  }, []);

  const startRun = useCallback((selectedMode?: GameMode) => {
    const activeMode = selectedMode ?? modeRef.current;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setShowLeaderboard(false);
    setRunSummary(null);
    setScreenState('PLAYING');
    engineRef.current?.startNewRun(activeMode);
  }, []);

  const pauseGame = useCallback(() => {
    if (screenRef.current !== 'PLAYING') return;
    setScreenState('PAUSED');
    engineRef.current?.setScreenState('PAUSED');
  }, []);

  const resumeGame = useCallback(() => {
    if (screenRef.current !== 'PAUSED') return;
    setScreenState('PLAYING');
    engineRef.current?.setScreenState('PLAYING');
  }, []);

  const exitToTitle = useCallback(() => {
    setShowLeaderboard(false);
    setRunSummary(null);
    setScreenState('TITLE_MENU');
    engineRef.current?.setScreenState('TITLE_MENU');
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  }, []);

  // Global keyboard & blur controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (screenRef.current === 'TITLE_MENU' && /^Key[A-Z]$/.test(e.code)) {
        const letter = e.code.slice(3);
        const entered = `${testCodeBufferRef.current}${letter}`.slice(
          -TEST_CHEAT_CODE.length
        );
        testCodeBufferRef.current = TEST_CHEAT_CODE.startsWith(entered)
          ? entered
          : letter === TEST_CHEAT_CODE[0]
            ? letter
            : '';

        if (testCodeBufferRef.current === TEST_CHEAT_CODE) {
          const enabled = !testModeRef.current;
          testModeRef.current = enabled;
          setTestMode(enabled);
          engineRef.current?.setTestMode(enabled);
          testCodeBufferRef.current = '';
          return;
        }
      }

      if (
        testModeRef.current &&
        screenRef.current === 'PLAYING' &&
        e.code === 'KeyN'
      ) {
        e.preventDefault();
        engineRef.current?.advanceTestStage();
        return;
      }

      if (
        e.code === 'Space' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        if (target?.tagName !== 'BUTTON') {
          e.preventDefault();
        }
      }

      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (leaderboardOpenRef.current) {
          setShowLeaderboard(false);
          return;
        }
        if (screenRef.current === 'PLAYING') {
          pauseGame();
        } else if (screenRef.current === 'PAUSED') {
          resumeGame();
        }
        return;
      }

      if (
        (e.code === 'Enter' || e.code === 'Space') &&
        screenRef.current === 'TITLE_MENU' &&
        !leaderboardOpenRef.current
      ) {
        if (target?.tagName === 'BUTTON') return;
        startRun();
        return;
      }

      engineRef.current?.handleKeyDown(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engineRef.current?.handleKeyUp(e.code);
    };

    const onBlur = () => {
      engineRef.current?.clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [pauseGame, resumeGame, startRun, toggleMute]);

  const handleSaveScore = (playerName: string) => {
    if (!runSummary) return;
    const updated = saveLeaderboardScore({
      name: playerName,
      score: runSummary.score,
      stage: runSummary.stage,
      maxCombo: runSummary.maxCombo,
      mode: runSummary.mode,
    });
    setLeaderboard(updated);
    setHud((prev) => ({ ...prev, highScore: getTopScore() }));
  };

  const handleClearLeaderboard = () => {
    clearLeaderboard();
    setLeaderboard([]);
    setHud((prev) => ({ ...prev, highScore: 0 }));
  };

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#06080f] flex flex-col items-center justify-between px-2 sm:px-4">
      {/* Perimeter Top HUD (visible during gameplay & pause) */}
      {screenState !== 'TITLE_MENU' ? (
        <HudBar
          hud={hud}
          muted={muted}
          onToggleMute={toggleMute}
          onPause={pauseGame}
        />
      ) : (
        <div className="h-2 shrink-0" />
      )}

      {/* Isolated 60fps Canvas Arena */}
      <div
        ref={arenaHostRef}
        className="relative flex-1 w-full flex items-center justify-center min-h-0 py-1"
      >
        <div
          className="relative flex items-center justify-center max-w-full max-h-full"
          style={{ width: `${arenaSize.w}px`, height: `${arenaSize.h}px` }}
        >
          <canvas
            ref={canvasRef}
            onPointerMove={(e) => engineRef.current?.handlePointerMove(e.clientX)}
            onPointerDown={(e) => {
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore if unsupported
              }
              engineRef.current?.handlePointerDown(e.clientX);
            }}
            onPointerUp={(e) => {
              try {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              } catch {
                // ignore
              }
              engineRef.current?.handlePointerUp();
            }}
            onPointerCancel={() => engineRef.current?.handlePointerUp()}
            className="w-full h-full block rounded-lg shadow-[0_0_50px_rgba(0,240,255,0.08)] touch-none cursor-crosshair"
          />

          {/* Non-occluding transient Stage / Boss Banner & Launch Hint */}
          {screenState === 'PLAYING' && hud.stageBannerText && (
            <div className="pointer-events-none absolute inset-x-0 top-1/3 flex flex-col items-center text-center px-4">
              <div
                className={`text-xl sm:text-3xl font-bold tracking-wider drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] ${
                  hud.isBossStage ? 'text-rose-400' : 'text-cyan-300'
                }`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {hud.stageBannerText}
              </div>
              {hud.stageBannerSub && (
                <div className="text-[11px] sm:text-xs font-medium tracking-wide text-slate-200 mt-1 drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
                  {hud.stageBannerSub}
                </div>
              )}
            </div>
          )}

          {screenState === 'PLAYING' &&
            hud.ballWaitingLaunch &&
            !hud.stageBannerText && (
              <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center">
                <span className="text-xs font-medium tracking-wide text-cyan-200/85">
                  Tap, Click, or Press Space to Launch
                </span>
              </div>
            )}
        </div>
      </div>

      {/* Subtle bottom control bar during active play */}
      <footer className="h-7 shrink-0 flex items-center justify-center text-[11px] text-slate-500 tracking-wide text-center px-2">
        {screenState !== 'TITLE_MENU' && (
          <span>
            Drag, Mouse, or A/D Move · Tap or Space Launch &amp; Fire · Esc Pause
          </span>
        )}
      </footer>

      {/* Title Screen */}
      {screenState === 'TITLE_MENU' && (
        <TitleOverlay
          mode={mode}
          onChangeMode={setMode}
          onStart={() => startRun(mode)}
          onOpenLeaderboard={() => {
            setLeaderboard(getLeaderboard());
            setShowLeaderboard(true);
          }}
          topScore={hud.highScore}
          muted={muted}
          onToggleMute={toggleMute}
        />
      )}

      {/* Pause Modal */}
      {screenState === 'PAUSED' && (
        <PauseModal
          stage={hud.stage}
          score={hud.score}
          muted={muted}
          onResume={resumeGame}
          onRestart={() => startRun(mode)}
          onExitToTitle={exitToTitle}
          onToggleMute={toggleMute}
        />
      )}

      {/* Game Over Modal */}
      {screenState === 'GAME_OVER' && runSummary && (
        <GameOverModal
          summary={runSummary}
          onSaveScore={handleSaveScore}
          onPlayAgain={() => startRun(runSummary.mode)}
          onOpenLeaderboard={() => {
            setLeaderboard(getLeaderboard());
            setShowLeaderboard(true);
          }}
          onExitToTitle={exitToTitle}
        />
      )}

      {/* Local Leaderboard Modal */}
      {showLeaderboard && (
        <LeaderboardModal
          entries={leaderboard}
          onClose={() => setShowLeaderboard(false)}
          onClear={handleClearLeaderboard}
        />
      )}
    </main>
  );
}
