import { soundEngine } from './audio';
import { getTopScore } from './leaderboard';
import {
  ARENA_H,
  ARENA_W,
  createBossForStage,
  createBrick,
  generateStageBricks,
  isBossStage,
} from './levels';
import {
  ActivePowerUpSummary,
  Ball,
  Boss,
  BossLaserLane,
  BossProjectile,
  Brick,
  FloatingText,
  GameMode,
  GameScreenState,
  HudSnapshot,
  LaserBolt,
  Paddle,
  Particle,
  PowerUpDrop,
  PowerUpType,
  RunSummary,
  Shockwave,
} from './types';

const MAX_PARTICLES = 260;
const MAX_SHOCKWAVES = 24;
const MAX_BALLS = 12;
const PADDLE_Y = ARENA_H - 46;
const PADDLE_BASE_W = 116;
const PADDLE_H = 14;
const BALL_RADIUS = 7.5;

const POWERUP_META: Record<
  PowerUpType,
  { label: string; color: string; glow: string }
> = {
  MULTIBALL: { label: 'M', color: '#00F0FF', glow: 'rgba(0,240,255,0.65)' },
  LASER: { label: 'L', color: '#FF2A6D', glow: 'rgba(255,42,109,0.65)' },
  WIDE: { label: 'W', color: '#34D399', glow: 'rgba(52,211,153,0.65)' },
  OVERDRIVE: { label: 'F', color: '#FF7A00', glow: 'rgba(255,122,0,0.65)' },
  SHIELD: { label: 'S', color: '#818CF8', glow: 'rgba(129,140,248,0.65)' },
  LIFE: { label: '+', color: '#FB7185', glow: 'rgba(251,113,133,0.65)' },
};

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameOver: (summary: RunSummary) => void;
}

export class BrickBreakerEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private screenState: GameScreenState = 'TITLE_MENU';
  private mode: GameMode = 'ARCADE';
  private testMode = false;

  // Simulation entities
  private paddle: Paddle;
  private balls: Ball[] = [];
  private bricks: Brick[] = [];
  private powerUps: PowerUpDrop[] = [];
  private lasers: LaserBolt[] = [];
  private boss: Boss | null = null;
  private bossProjectiles: BossProjectile[] = [];
  private bossLaserLanes: BossLaserLane[] = [];
  private floatingTexts: FloatingText[] = [];
  private explosionQueue: Array<{ x: number; y: number }> = [];
  private resolvingExplosions = false;

  // Pooled FX
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];

  // Scoring & progression
  private score = 0;
  private highScore = 0;
  private stage = 1;
  private lives = 3;
  private combo = 0;
  private maxCombo = 0;
  private bricksBroken = 0;
  private bossesDefeated = 0;
  private shieldActive = false;

  // Timers & Juice
  private shakeTime = 0;
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private stageClearTimer = 0;
  private bannerTimer = 0;
  private bannerText: string | null = null;
  private bannerSub: string | null = null;
  private clock = 0;
  private hudSyncTimer = 0;

  // IDs
  private nextId = 1;

  // Input state
  private heldKeys = new Set<string>();
  private fireHeld = false;
  private pointerActive = false;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        life: 0,
        maxLife: 1,
        color: '#00F0FF',
        drag: 0.96,
      });
    }
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      this.shockwaves.push({
        active: false,
        x: 0,
        y: 0,
        radius: 0,
        maxRadius: 60,
        life: 0,
        maxLife: 0.3,
        color: '#00F0FF',
        lineWidth: 2,
      });
    }

    this.paddle = this.createInitialPaddle();
    this.highScore = getTopScore();
    this.setupAttractMode();
    this.resizeCanvas();
  }

  private createInitialPaddle(): Paddle {
    return {
      x: ARENA_W / 2,
      y: PADDLE_Y,
      w: PADDLE_BASE_W,
      baseW: PADDLE_BASE_W,
      h: PADDLE_H,
      vx: 0,
      targetX: null,
      squash: 0,
      laserTimer: 0,
      wideTimer: 0,
      overdriveTimer: 0,
      laserCooldown: 0,
      stunTimer: 0,
      invulnTimer: 0,
    };
  }

  public resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = ARENA_W * dpr;
    this.canvas.height = ARENA_H * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setScreenState(next: GameScreenState): void {
    this.screenState = next;
    if (next === 'TITLE_MENU') {
      this.setupAttractMode();
    }
    this.clearInputs();
    this.emitHud();
  }

  public clearInputs(): void {
    this.heldKeys.clear();
    this.fireHeld = false;
  }

  public handleKeyDown(code: string): void {
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'KeyA' ||
      code === 'KeyD'
    ) {
      this.heldKeys.add(code);
      this.pointerActive = false;
      this.paddle.targetX = null;
    }
    if (code === 'Space') {
      this.fireHeld = true;
      if (this.screenState === 'PLAYING') {
        this.launchStuckBalls();
      }
    }
  }

  public handleKeyUp(code: string): void {
    this.heldKeys.delete(code);
    if (code === 'Space') {
      this.fireHeld = false;
    }
  }

  public handlePointerMove(clientX: number): void {
    if (this.screenState !== 'PLAYING') return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const normX = ((clientX - rect.left) / rect.width) * ARENA_W;
    this.pointerActive = true;
    this.paddle.targetX = Math.max(
      this.paddle.w / 2 + 8,
      Math.min(ARENA_W - this.paddle.w / 2 - 8, normX)
    );
  }

  public handlePointerDown(clientX: number): void {
    soundEngine.unlock();
    this.handlePointerMove(clientX);
    if (this.screenState === 'PLAYING') {
      this.fireHeld = true;
    }
  }

  public handlePointerUp(): void {
    this.fireHeld = false;
    if (this.screenState === 'PLAYING') {
      this.launchStuckBalls();
    }
  }

  public startNewRun(mode: GameMode): void {
    soundEngine.unlock();
    this.mode = mode;
    this.score = 0;
    this.highScore = Math.max(this.highScore, getTopScore());
    this.stage = mode === 'BOSS_RUSH' ? 5 : 1;
    this.lives = 3;
    this.combo = 0;
    this.maxCombo = 0;
    this.bricksBroken = 0;
    this.bossesDefeated = 0;
    this.shieldActive = false;
    this.paddle = this.createInitialPaddle();
    this.powerUps = [];
    this.lasers = [];
    this.bossProjectiles = [];
    this.bossLaserLanes = [];
    this.floatingTexts = [];
    this.stageClearTimer = 0;
    this.hitstopTimer = 0;
    this.shakeTime = 0;
    this.screenState = 'PLAYING';
    this.loadStage(this.stage);
    this.emitHud();
  }

  public setTestMode(enabled: boolean): void {
    this.testMode = enabled;
  }

  public advanceTestStage(): void {
    if (!this.testMode || this.screenState !== 'PLAYING') return;
    this.loadStage(this.stage + (this.mode === 'BOSS_RUSH' ? 5 : 1));
  }

  private setupAttractMode(): void {
    this.paddle = this.createInitialPaddle();
    this.bricks = generateStageBricks(2);
    this.boss = null;
    this.powerUps = [];
    this.lasers = [];
    this.bossProjectiles = [];
    this.bossLaserLanes = [];
    this.floatingTexts = [];
    this.balls = [
      {
        id: this.nextId++,
        x: ARENA_W / 2,
        y: PADDLE_Y - 40,
        vx: 260,
        vy: -360,
        radius: BALL_RADIUS,
        speed: 440,
        stuckToPaddle: false,
        paddleOffset: 0,
        aimAngle: -Math.PI / 2,
        overdrive: false,
        trail: [],
      },
    ];
  }

  private loadStage(stageNum: number): void {
    this.stage = stageNum;
    this.powerUps = [];
    this.lasers = [];
    this.bossProjectiles = [];
    this.bossLaserLanes = [];
    this.stageClearTimer = 0;
    this.combo = 0;

    this.paddle.x = ARENA_W / 2;
    this.paddle.vx = 0;
    this.paddle.targetX = null;
    this.paddle.laserTimer = 0;
    this.paddle.wideTimer = 0;
    this.paddle.overdriveTimer = 0;
    this.paddle.w = this.paddle.baseW;
    this.paddle.stunTimer = 0;

    this.bricks = generateStageBricks(stageNum);

    if (isBossStage(stageNum)) {
      this.boss = createBossForStage(stageNum);
      this.bannerText = `BOSS · ${this.boss.name}`;
      this.bannerSub = `STAGE ${stageNum} · BREAK ORBITAL SHIELDS TO EXPOSE CORE`;
      this.bannerTimer = 2.6;
      soundEngine.playBossWarning();
      this.triggerShake(10, 0.35);
    } else {
      this.boss = null;
      this.bannerText = `STAGE ${stageNum}`;
      this.bannerSub =
        stageNum % 5 === 4
          ? 'BOSS ENCOUNTER NEXT STAGE'
          : 'CLEAR ALL PRISM BLOCKS';
      this.bannerTimer = 1.9;
    }

    this.spawnBallOnPaddle();
    if (this.testMode) {
      this.lives = 99;
      this.shieldActive = true;
      this.paddle.laserTimer = 15;
      this.paddle.wideTimer = 15;
      this.paddle.overdriveTimer = 15;
      this.applyPowerUp('MULTIBALL', this.paddle.x, this.paddle.y);
      this.applyPowerUp('LASER', this.paddle.x, this.paddle.y);
      this.applyPowerUp('WIDE', this.paddle.x, this.paddle.y);
      this.applyPowerUp('OVERDRIVE', this.paddle.x, this.paddle.y);
      this.applyPowerUp('SHIELD', this.paddle.x, this.paddle.y);
      this.lives = 98;
      this.applyPowerUp('LIFE', this.paddle.x, this.paddle.y);
    }
    this.emitHud();
  }

  private spawnBallOnPaddle(): void {
    const baseSpeed = Math.min(680, 455 + (this.stage - 1) * 16);
    this.balls = [
      {
        id: this.nextId++,
        x: this.paddle.x,
        y: this.paddle.y - BALL_RADIUS - 1,
        vx: 0,
        vy: 0,
        radius: BALL_RADIUS,
        speed: baseSpeed,
        stuckToPaddle: true,
        paddleOffset: 0,
        aimAngle: -Math.PI / 2 + 0.18,
        overdrive: this.paddle.overdriveTimer > 0,
        trail: [],
      },
    ];
  }

  public launchStuckBalls(): void {
    let launched = false;
    for (const ball of this.balls) {
      if (ball.stuckToPaddle) {
        ball.stuckToPaddle = false;
        const angle = ball.aimAngle;
        ball.vx = Math.cos(angle) * ball.speed;
        ball.vy = Math.sin(angle) * ball.speed;
        launched = true;
        this.spawnParticles(ball.x, ball.y, '#00F0FF', 10, 180);
      }
    }
    if (launched) {
      soundEngine.playPaddleHit(1);
      this.emitHud();
    }
  }

  private triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  private triggerHitstop(duration: number): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
  }

  private update(dt: number): void {
    this.clock += dt;

    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) {
        this.bannerText = null;
        this.bannerSub = null;
        this.emitHud();
      }
    }

    this.updateParticles(dt);
    this.updateShockwaves(dt);
    this.updateFloatingTexts(dt);

    if (this.screenState === 'TITLE_MENU') {
      this.updateAttractMode(dt);
      return;
    }

    if (this.screenState !== 'PLAYING') {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.stageClearTimer > 0) {
      this.stageClearTimer -= dt;
      if (this.stageClearTimer <= 0) {
        const nextStage =
          this.mode === 'BOSS_RUSH' ? this.stage + 5 : this.stage + 1;
        this.loadStage(nextStage);
      }
      return;
    }

    this.updatePaddle(dt);
    this.updateBrickEffects(dt);
    this.updateLasers(dt);
    this.updatePowerUps(dt);
    this.updateBoss(dt);
    this.updateBalls(dt);

    // Periodic HUD sync for timers & boss HP bar
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }
  }

  private updateAttractMode(dt: number): void {
    // Gentle AI paddle tracks the demo ball
    const ball = this.balls[0];
    if (ball) {
      const diff = ball.x - this.paddle.x;
      this.paddle.x += Math.sign(diff) * Math.min(Math.abs(diff), 420 * dt);
      this.paddle.x = Math.max(
        this.paddle.w / 2 + 10,
        Math.min(ARENA_W - this.paddle.w / 2 - 10, this.paddle.x)
      );
      this.stepBallSubtleAttract(ball, dt);
    }
    this.updateBrickEffects(dt);
  }

  private stepBallSubtleAttract(ball: Ball, dt: number): void {
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 10) ball.trail.shift();

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    if (ball.x - ball.radius < 12) {
      ball.x = 12 + ball.radius;
      ball.vx = Math.abs(ball.vx);
    } else if (ball.x + ball.radius > ARENA_W - 12) {
      ball.x = ARENA_W - 12 - ball.radius;
      ball.vx = -Math.abs(ball.vx);
    }
    if (ball.y - ball.radius < 16) {
      ball.y = 16 + ball.radius;
      ball.vy = Math.abs(ball.vy);
    }
    if (ball.y + ball.radius > ARENA_H - 16) {
      ball.y = ARENA_H - 16 - ball.radius;
      ball.vy = -Math.abs(ball.vy);
    }

    // Paddle bounce
    if (
      ball.vy > 0 &&
      ball.y + ball.radius >= this.paddle.y &&
      ball.y - ball.radius <= this.paddle.y + this.paddle.h &&
      ball.x >= this.paddle.x - this.paddle.w / 2 - ball.radius &&
      ball.x <= this.paddle.x + this.paddle.w / 2 + ball.radius
    ) {
      ball.y = this.paddle.y - ball.radius;
      const offset = (ball.x - this.paddle.x) / (this.paddle.w / 2);
      const angle = offset * (Math.PI / 3);
      ball.vx = Math.sin(angle) * ball.speed;
      ball.vy = -Math.cos(angle) * ball.speed;
      this.paddle.squash = 0.8;
      this.spawnParticles(ball.x, this.paddle.y, '#00F0FF', 6, 120);
    }

    // Bounce off bricks without destroying them permanently in attract mode (just flash!)
    for (const b of this.bricks) {
      if (this.circleRectCollide(ball, b)) {
        b.hitFlash = 1;
        b.scalePulse = 0.8;
        this.spawnParticles(ball.x, ball.y, b.color, 5, 130);
        break;
      }
    }
  }

  private updatePaddle(dt: number): void {
    const p = this.paddle;
    const prevX = p.x;

    // Timers
    if (p.squash > 0) p.squash = Math.max(0, p.squash - dt * 6);
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

    if (p.wideTimer > 0) {
      p.wideTimer = Math.max(0, p.wideTimer - dt);
    }
    const targetW = p.wideTimer > 0 ? p.baseW * 1.5 : p.baseW;
    p.w += (targetW - p.w) * Math.min(1, dt * 12);

    if (p.overdriveTimer > 0) {
      p.overdriveTimer = Math.max(0, p.overdriveTimer - dt);
      const isOverdrive = p.overdriveTimer > 0;
      for (const ball of this.balls) {
        ball.overdrive = isOverdrive;
      }
    }

    if (p.laserTimer > 0) {
      p.laserTimer = Math.max(0, p.laserTimer - dt);
      p.laserCooldown = Math.max(0, p.laserCooldown - dt);
      const interval = this.fireHeld ? 0.16 : 0.34;
      if (p.laserCooldown <= 0) {
        this.fireTwinLasers();
        p.laserCooldown = interval;
      }
    }

    // Movement
    const leftHeld =
      this.heldKeys.has('ArrowLeft') || this.heldKeys.has('KeyA');
    const rightHeld =
      this.heldKeys.has('ArrowRight') || this.heldKeys.has('KeyD');
    const stunFactor = p.stunTimer > 0 ? 0.45 : 1;

    if (leftHeld || rightHeld) {
      const dir = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
      const maxSpeed = 760 * stunFactor;
      const accel = 5200 * stunFactor;
      if (dir !== 0) {
        p.vx += dir * accel * dt;
        p.vx = Math.max(-maxSpeed, Math.min(maxSpeed, p.vx));
      } else {
        p.vx *= Math.pow(0.001, dt);
      }
      p.x += p.vx * dt;
    } else if (this.pointerActive && p.targetX !== null) {
      const diff = p.targetX - p.x;
      const maxStep = 1480 * stunFactor * dt;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), maxStep);
      p.x += step;
      p.vx = dt > 0 ? (p.x - prevX) / dt : 0;
    } else {
      p.vx *= Math.pow(0.0005, dt);
      if (Math.abs(p.vx) < 4) p.vx = 0;
      p.x += p.vx * dt;
    }

    const minX = p.w / 2 + 8;
    const maxX = ARENA_W - p.w / 2 - 8;
    if (p.x < minX) {
      p.x = minX;
      p.vx = 0;
    } else if (p.x > maxX) {
      p.x = maxX;
      p.vx = 0;
    }

    // Update stuck balls
    for (const ball of this.balls) {
      if (ball.stuckToPaddle) {
        ball.x = p.x + ball.paddleOffset;
        ball.y = p.y - ball.radius - 1;
        // Subtle oscillating aim angle influenced by paddle movement
        const sway = Math.sin(this.clock * 2.8) * 0.24;
        const english = Math.max(-0.28, Math.min(0.28, p.vx * 0.0005));
        ball.aimAngle = -Math.PI / 2 + sway + english;
      }
    }
  }

  private fireTwinLasers(): void {
    const p = this.paddle;
    const leftX = p.x - p.w / 2 + 12;
    const rightX = p.x + p.w / 2 - 12;
    this.lasers.push(
      { id: this.nextId++, x: leftX, y: p.y - 8, vy: -860, w: 4, h: 18 },
      { id: this.nextId++, x: rightX, y: p.y - 8, vy: -860, w: 4, h: 18 }
    );
    soundEngine.playLaser();
  }

  private updateLasers(dt: number): void {
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const bolt = this.lasers[i];
      bolt.y += bolt.vy * dt;
      if (bolt.y + bolt.h < 0) {
        this.lasers.splice(i, 1);
        continue;
      }

      let hit = false;

      // Check bricks
      for (let j = this.bricks.length - 1; j >= 0; j--) {
        const b = this.bricks[j];
        if (
          bolt.x + bolt.w / 2 >= b.x &&
          bolt.x - bolt.w / 2 <= b.x + b.w &&
          bolt.y <= b.y + b.h &&
          bolt.y + bolt.h >= b.y
        ) {
          this.damageBrick(b, 1, false);
          this.spawnParticles(bolt.x, bolt.y, '#FF2A6D', 5, 140);
          hit = true;
          break;
        }
      }

      if (hit) {
        this.lasers.splice(i, 1);
        continue;
      }

      // Check boss shields & boss core
      if (this.boss) {
        const bossHit = this.checkLaserAgainstBoss(bolt);
        if (bossHit) {
          this.lasers.splice(i, 1);
        }
      }
    }
  }

  private checkLaserAgainstBoss(bolt: LaserBolt): boolean {
    if (!this.boss) return false;
    const boss = this.boss;

    for (const s of boss.shields) {
      if (!s.alive) continue;
      const sx = boss.x + s.offsetX - s.w / 2;
      const sy = boss.y + s.offsetY - s.h / 2;
      if (
        bolt.x + bolt.w / 2 >= sx &&
        bolt.x - bolt.w / 2 <= sx + s.w &&
        bolt.y <= sy + s.h &&
        bolt.y + bolt.h >= sy
      ) {
        this.damageBossShield(s, 0.5);
        this.spawnParticles(bolt.x, bolt.y, '#FF2A6D', 5, 130);
        return true;
      }
    }

    const bx = boss.x - boss.w / 2;
    const by = boss.y - boss.h / 2;
    if (
      bolt.x + bolt.w / 2 >= bx &&
      bolt.x - bolt.w / 2 <= bx + boss.w &&
      bolt.y <= by + boss.h &&
      bolt.y + bolt.h >= by
    ) {
      this.damageBossCore(0.55, bolt.x, bolt.y);
      return true;
    }

    return false;
  }

  private updateBalls(dt: number): void {
    for (let bi = this.balls.length - 1; bi >= 0; bi--) {
      const ball = this.balls[bi];
      if (ball.stuckToPaddle) continue;

      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > (ball.overdrive ? 14 : 9)) {
        ball.trail.shift();
      }

      const subSteps = Math.max(2, Math.ceil((ball.speed * dt) / 5));
      const subDt = dt / subSteps;

      let removed = false;
      for (let s = 0; s < subSteps; s++) {
        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;

        // Walls
        if (ball.x - ball.radius < 8) {
          ball.x = 8 + ball.radius;
          ball.vx = Math.abs(ball.vx);
          soundEngine.playWallHit();
          this.spawnParticles(ball.x, ball.y, '#38BDF8', 4, 90);
        } else if (ball.x + ball.radius > ARENA_W - 8) {
          ball.x = ARENA_W - 8 - ball.radius;
          ball.vx = -Math.abs(ball.vx);
          soundEngine.playWallHit();
          this.spawnParticles(ball.x, ball.y, '#38BDF8', 4, 90);
        }

        if (ball.y - ball.radius < 8) {
          ball.y = 8 + ball.radius;
          ball.vy = Math.abs(ball.vy);
          soundEngine.playWallHit();
          this.spawnParticles(ball.x, ball.y, '#38BDF8', 4, 90);
        }

        // Bottom energy shield check
        if (this.shieldActive && ball.vy > 0 && ball.y + ball.radius >= ARENA_H - 14) {
          ball.y = ARENA_H - 14 - ball.radius;
          ball.vy = -Math.abs(ball.vy);
          this.shieldActive = false;
          this.triggerShake(5, 0.16);
          this.spawnShockwave(ball.x, ARENA_H - 14, '#818CF8', 95);
          this.spawnParticles(ball.x, ARENA_H - 14, '#818CF8', 18, 220);
          this.addFloatingText(ball.x, ARENA_H - 34, 'SHIELD SAVED', '#818CF8');
          soundEngine.playPowerUp();
          this.emitHud();
        }

        // Bottom pit
        if (ball.y - ball.radius > ARENA_H + 14) {
          this.balls.splice(bi, 1);
          removed = true;
          break;
        }

        // Paddle collision
        const p = this.paddle;
        if (
          ball.vy > 0 &&
          ball.y + ball.radius >= p.y &&
          ball.y - ball.radius <= p.y + p.h &&
          ball.x + ball.radius >= p.x - p.w / 2 &&
          ball.x - ball.radius <= p.x + p.w / 2
        ) {
          ball.y = p.y - ball.radius - 0.5;
          const hitNorm = Math.max(
            -1,
            Math.min(1, (ball.x - p.x) / (p.w / 2))
          );
          const englishDeg = Math.max(-14, Math.min(14, p.vx * 0.015));
          const maxAngleRad = (70 * Math.PI) / 180;
          const bounceAngle = Math.max(
            -maxAngleRad,
            Math.min(maxAngleRad, hitNorm * ((60 * Math.PI) / 180) + (englishDeg * Math.PI) / 180)
          );

          // Gently ramp ball speed slightly on clean hits up to cap
          ball.speed = Math.min(740, ball.speed + 2.5);
          ball.vx = Math.sin(bounceAngle) * ball.speed;
          ball.vy = -Math.cos(bounceAngle) * ball.speed;

          p.squash = 1;
          this.combo = 0; // Reset consecutive air combo on paddle touch
          soundEngine.playPaddleHit(ball.speed / 460);
          this.spawnParticles(ball.x, p.y, '#00F0FF', 9, 170);
          this.emitHud();
          continue;
        }

        // Brick collisions
        for (let j = this.bricks.length - 1; j >= 0; j--) {
          const b = this.bricks[j];
          if (!b) continue;
          const hitSide = this.checkCircleRectOverlap(ball, b);
          if (hitSide) {
            const willPierce =
              ball.overdrive &&
              b.kind !== 'indestructible' &&
              b.hp <= 2;

            if (!willPierce) {
              this.resolveCircleRectBounce(ball, b, hitSide);
            }

            const dmg = ball.overdrive ? 2 : 1;
            this.damageBrick(b, dmg, ball.overdrive);
            if (!willPierce) break;
          }
        }

        // Boss collisions
        if (this.boss) {
          this.checkBallAgainstBoss(ball);
        }
      }

      if (!removed) {
        // Anti-horizontal-trap safeguard
        const minVy = ball.speed * 0.24;
        if (Math.abs(ball.vy) < minVy) {
          const signY = ball.vy >= 0 ? 1 : -1;
          const signX = ball.vx >= 0 ? 1 : -1;
          ball.vy = signY * minVy;
          ball.vx = signX * Math.sqrt(Math.max(1, ball.speed * ball.speed - ball.vy * ball.vy));
        }
      }
    }

    // Check if all balls lost
    if (this.balls.length === 0) {
      this.handleLifeLost();
    }
  }

  private checkCircleRectOverlap(
    ball: Ball,
    rect: { x: number; y: number; w: number; h: number }
  ): 'x' | 'y' | null {
    const closestX = Math.max(rect.x, Math.min(ball.x, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(ball.y, rect.y + rect.h));
    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    if (dx * dx + dy * dy <= ball.radius * ball.radius) {
      const overlapX = Math.min(
        Math.abs(ball.x + ball.radius - rect.x),
        Math.abs(rect.x + rect.w - (ball.x - ball.radius))
      );
      const overlapY = Math.min(
        Math.abs(ball.y + ball.radius - rect.y),
        Math.abs(rect.y + rect.h - (ball.y - ball.radius))
      );
      return overlapX < overlapY ? 'x' : 'y';
    }
    return null;
  }

  private resolveCircleRectBounce(
    ball: Ball,
    rect: { x: number; y: number; w: number; h: number },
    axis: 'x' | 'y'
  ): void {
    if (axis === 'x') {
      if (ball.x < rect.x + rect.w / 2) {
        ball.x = rect.x - ball.radius - 0.5;
        ball.vx = -Math.abs(ball.vx);
      } else {
        ball.x = rect.x + rect.w + ball.radius + 0.5;
        ball.vx = Math.abs(ball.vx);
      }
    } else {
      if (ball.y < rect.y + rect.h / 2) {
        ball.y = rect.y - ball.radius - 0.5;
        ball.vy = -Math.abs(ball.vy);
      } else {
        ball.y = rect.y + rect.h + ball.radius + 0.5;
        ball.vy = Math.abs(ball.vy);
      }
    }
  }

  private circleRectCollide(
    ball: Ball,
    rect: { x: number; y: number; w: number; h: number }
  ): boolean {
    const axis = this.checkCircleRectOverlap(ball, rect);
    if (!axis) return false;
    this.resolveCircleRectBounce(ball, rect, axis);
    return true;
  }

  private damageBrick(
    brick: Brick,
    damage: number,
    fromOverdrive: boolean
  ): void {
    const index = this.bricks.indexOf(brick);
    if (index === -1) return;

    if (brick.kind === 'indestructible' && !fromOverdrive) {
      brick.hitFlash = 1;
      brick.scalePulse = 0.6;
      soundEngine.playArmorHit();
      this.spawnParticles(
        brick.x + brick.w / 2,
        brick.y + brick.h / 2,
        '#94A3B8',
        6,
        130
      );
      return;
    }

    brick.hp -= damage;
    brick.hitFlash = 1;
    brick.scalePulse = 1;

    if (brick.hp > 0) {
      soundEngine.playArmorHit();
      this.triggerShake(2.2, 0.08);
      this.spawnParticles(
        brick.x + brick.w / 2,
        brick.y + brick.h / 2,
        brick.color,
        7,
        150
      );
      return;
    }

    // Brick destroyed!
    this.bricks.splice(index, 1);
    this.bricksBroken += 1;
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const mult = this.getComboMultiplier();
    const gained = Math.round(brick.points * mult);
    this.score += gained;
    if (this.score > this.highScore) this.highScore = this.score;

    const cx = brick.x + brick.w / 2;
    const cy = brick.y + brick.h / 2;

    soundEngine.playBrickBreak(this.combo);
    this.spawnParticles(cx, cy, brick.color, 14, 230);
    this.spawnShockwave(cx, cy, brick.color, 44);
    this.triggerShake(brick.kind === 'armored' ? 4.5 : 2.6, 0.11);

    if (this.combo >= 4) {
      this.addFloatingText(
        cx,
        cy - 8,
        `+${gained} · ${this.combo}x`,
        brick.color
      );
    }

    // Explosive chain blast!
    if (brick.kind === 'explosive') {
      this.triggerExplosion(cx, cy);
    }

    // Power-up drop roll
    this.maybeSpawnPowerUp(cx, cy, brick.kind);

    this.checkStageClear();
  }

  private triggerExplosion(cx: number, cy: number): void {
    this.explosionQueue.push({ x: cx, y: cy });
    if (this.resolvingExplosions) return;

    this.resolvingExplosions = true;
    try {
      while (this.explosionQueue.length > 0) {
        const center = this.explosionQueue.pop();
        if (!center) continue;
        this.resolveExplosion(center.x, center.y);
      }
    } finally {
      this.resolvingExplosions = false;
    }
  }

  private resolveExplosion(cx: number, cy: number): void {
    soundEngine.playExplosion();
    this.triggerShake(11, 0.28);
    this.triggerHitstop(0.04);
    this.spawnShockwave(cx, cy, '#FF7A00', 135, 4);
    this.spawnParticles(cx, cy, '#FF4D2E', 32, 340);

    const blastRadius = 112;
    for (let i = this.bricks.length - 1; i >= 0; i--) {
      const target = this.bricks[i];
      if (target.kind === 'indestructible') continue;
      const tx = target.x + target.w / 2;
      const ty = target.y + target.h / 2;
      const dist = Math.hypot(tx - cx, ty - cy);
      if (dist <= blastRadius) {
        this.damageBrick(target, 2, true);
      }
    }

    if (this.boss) {
      const distBoss = Math.hypot(this.boss.x - cx, this.boss.y - cy);
      if (distBoss <= blastRadius + 75) {
        this.damageBossCore(2, cx, cy);
      }
    }
  }

  private maybeSpawnPowerUp(
    x: number,
    y: number,
    kind: Brick['kind']
  ): void {
    const chance =
      kind === 'prism'
        ? 1
        : kind === 'explosive' || kind === 'armored'
        ? 0.25
        : 0.14;
    if (Math.random() > chance) return;

    const type = this.pickRandomPowerUp();
    this.powerUps.push({
      id: this.nextId++,
      x,
      y,
      vy: 155,
      w: 36,
      h: 18,
      type,
      pulse: 0,
    });
  }

  private pickRandomPowerUp(): PowerUpType {
    const roll = Math.random();
    if (roll < 0.28) return 'MULTIBALL';
    if (roll < 0.56) return 'LASER';
    if (roll < 0.74) return 'WIDE';
    if (roll < 0.88) return 'OVERDRIVE';
    if (roll < 0.96) return 'SHIELD';
    return 'LIFE';
  }

  private updatePowerUps(dt: number): void {
    const p = this.paddle;
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const drop = this.powerUps[i];
      drop.y += drop.vy * dt;
      drop.pulse += dt * 6;

      if (drop.y - drop.h / 2 > ARENA_H) {
        this.powerUps.splice(i, 1);
        continue;
      }

      // Check paddle catch
      if (
        drop.x + drop.w / 2 >= p.x - p.w / 2 &&
        drop.x - drop.w / 2 <= p.x + p.w / 2 &&
        drop.y + drop.h / 2 >= p.y &&
        drop.y - drop.h / 2 <= p.y + p.h + 8
      ) {
        this.applyPowerUp(drop.type, drop.x, drop.y);
        this.powerUps.splice(i, 1);
      }
    }
  }

  private applyPowerUp(type: PowerUpType, x: number, y: number): void {
    soundEngine.playPowerUp();
    const meta = POWERUP_META[type];
    this.score += 150;
    if (this.score > this.highScore) this.highScore = this.score;

    this.spawnShockwave(x, y, meta.color, 65);
    this.spawnParticles(x, y, meta.color, 18, 220);

    switch (type) {
      case 'MULTIBALL': {
        this.addFloatingText(x, y - 16, 'MULTI-BALL!', meta.color);
        const sourceBalls = [...this.balls];
        for (const src of sourceBalls) {
          if (this.balls.length >= MAX_BALLS) break;
          if (src.stuckToPaddle) {
            src.stuckToPaddle = false;
            src.vx = Math.cos(src.aimAngle) * src.speed;
            src.vy = Math.sin(src.aimAngle) * src.speed;
          }
          const baseAngle = Math.atan2(src.vy, src.vx);
          const offsets = [-0.36, 0.36];
          for (const offset of offsets) {
            if (this.balls.length >= MAX_BALLS) break;
            const ang = baseAngle + offset;
            this.balls.push({
              id: this.nextId++,
              x: src.x,
              y: src.y,
              vx: Math.cos(ang) * src.speed,
              vy: Math.sin(ang) * src.speed,
              radius: BALL_RADIUS,
              speed: src.speed,
              stuckToPaddle: false,
              paddleOffset: 0,
              aimAngle: -Math.PI / 2,
              overdrive: this.paddle.overdriveTimer > 0,
              trail: [],
            });
          }
        }
        break;
      }
      case 'LASER':
        this.paddle.laserTimer = 14;
        this.paddle.laserCooldown = 0.05;
        this.addFloatingText(x, y - 16, 'LASER CANNONS!', meta.color);
        break;
      case 'WIDE':
        this.paddle.wideTimer = 15;
        this.addFloatingText(x, y - 16, 'WIDE PADDLE!', meta.color);
        break;
      case 'OVERDRIVE':
        this.paddle.overdriveTimer = 8.5;
        for (const ball of this.balls) ball.overdrive = true;
        this.addFloatingText(x, y - 16, 'OVERDRIVE BALL!', meta.color);
        break;
      case 'SHIELD':
        this.shieldActive = true;
        this.addFloatingText(x, y - 16, 'ENERGY SHIELD!', meta.color);
        break;
      case 'LIFE':
        this.lives = Math.min(this.testMode ? 99 : 5, this.lives + 1);
        this.addFloatingText(x, y - 16, '+1 EXTRA LIFE', meta.color);
        break;
    }

    this.emitHud();
  }

  // Boss logic
  private updateBoss(dt: number): void {
    const boss = this.boss;
    if (!boss) return;

    boss.patternClock += dt;
    boss.corePulse += dt * 4;
    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt * 5);

    // Phase checks
    const hpRatio = boss.hp / boss.maxHp;
    const nextPhase = hpRatio <= 0.34 ? 3 : hpRatio <= 0.67 ? 2 : 1;
    if (nextPhase > boss.phase) {
      boss.phase = nextPhase;
      boss.enraged = nextPhase === 3;
      this.triggerShake(12, 0.35);
      this.triggerHitstop(0.065);
      soundEngine.playExplosion();
      this.spawnShockwave(boss.x, boss.y, '#FF2A6D', 170, 4);
      this.spawnParticles(boss.x, boss.y, '#FF2A6D', 36, 360);
      this.addFloatingText(
        boss.x,
        boss.y + 42,
        `PHASE ${boss.phase}!`,
        '#FF2A6D'
      );
      // Respawn shields on phase break
      for (const s of boss.shields) {
        s.alive = true;
        s.hp = s.maxHp;
        s.respawnTimer = 0;
      }
    }

    // Horizontal patrol + archetype vertical sway
    const speedMult = boss.phase === 3 ? 1.55 : boss.phase === 2 ? 1.25 : 1;
    boss.x += boss.vx * speedMult * dt;
    if (boss.x - boss.w / 2 < 56) {
      boss.x = 56 + boss.w / 2;
      boss.vx = Math.abs(boss.vx);
    } else if (boss.x + boss.w / 2 > ARENA_W - 56) {
      boss.x = ARENA_W - 56 - boss.w / 2;
      boss.vx = -Math.abs(boss.vx);
    }

    if (boss.archetype === 'HYDRA') {
      boss.y = 156 + Math.sin(boss.patternClock * 2.1) * 26;
    } else if (boss.archetype === 'OVERLORD') {
      boss.y = 152 + Math.sin(boss.patternClock * 1.4) * 16;
    }

    // Update orbiting shields
    const orbitSpeed =
      (boss.archetype === 'OVERLORD' ? 1.45 : 1.15) * speedMult;
    for (const s of boss.shields) {
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt * 5);
      if (!s.alive) {
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) {
          s.alive = true;
          s.hp = s.maxHp;
          this.spawnParticles(
            boss.x + s.offsetX,
            boss.y + s.offsetY,
            '#38BDF8',
            8,
            120
          );
        }
      }
      s.angle += orbitSpeed * dt;
      s.offsetX = Math.cos(s.angle) * s.orbitRadius;
      s.offsetY = Math.sin(s.angle) * (s.orbitRadius * 0.5);
    }

    // Telegraphed attacks
    if (boss.telegraphTimer > 0) {
      boss.telegraphTimer -= dt;
      if (boss.telegraphTimer <= 0) {
        this.executeBossAttack(boss);
        boss.telegraphType = 'NONE';
      }
    } else {
      boss.attackTimer -= dt;
      if (boss.attackTimer <= 0) {
        this.beginBossTelegraph(boss);
      }
    }

    // Update boss projectiles
    for (let i = this.bossProjectiles.length - 1; i >= 0; i--) {
      const proj = this.bossProjectiles[i];
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      if (proj.y - proj.radius > ARENA_H + 16 || proj.x < -20 || proj.x > ARENA_W + 20) {
        this.bossProjectiles.splice(i, 1);
        continue;
      }

      // Check hit against paddle
      const p = this.paddle;
      if (
        proj.x + proj.radius >= p.x - p.w / 2 &&
        proj.x - proj.radius <= p.x + p.w / 2 &&
        proj.y + proj.radius >= p.y &&
        proj.y - proj.radius <= p.y + p.h
      ) {
        this.bossProjectiles.splice(i, 1);
        this.hitPaddleWithHazard(proj.x, p.y);
      }
    }

    // Update boss laser lanes
    for (let i = this.bossLaserLanes.length - 1; i >= 0; i--) {
      const lane = this.bossLaserLanes[i];
      if (lane.windup > 0) {
        lane.windup -= dt;
        if (lane.windup <= 0) {
          soundEngine.playBossBeam();
          this.triggerShake(6, 0.2);
        }
      } else {
        lane.activeDuration -= dt;
        // Check paddle intersection during active beam
        const p = this.paddle;
        if (
          !lane.firedHit &&
          p.x + p.w / 2 >= lane.x - lane.width / 2 &&
          p.x - p.w / 2 <= lane.x + lane.width / 2
        ) {
          lane.firedHit = true;
          this.hitPaddleWithHazard(p.x, p.y);
        }
        if (lane.activeDuration <= 0) {
          this.bossLaserLanes.splice(i, 1);
        }
      }
    }
  }

  private beginBossTelegraph(boss: Boss): void {
    const roll = Math.random();
    if (boss.archetype === 'SENTINEL') {
      boss.telegraphType = roll < 0.72 ? 'ORB_VOLLEY' : 'SUMMON';
    } else if (boss.archetype === 'HYDRA') {
      boss.telegraphType = roll < 0.55 ? 'ORB_VOLLEY' : 'LASER_LANE';
    } else {
      boss.telegraphType =
        roll < 0.45 ? 'ORB_VOLLEY' : roll < 0.85 ? 'LASER_LANE' : 'SUMMON';
    }

    boss.telegraphTimer = boss.telegraphType === 'LASER_LANE' ? 0.45 : 0.85;
    boss.attackTimer = boss.phase === 3 ? 2.4 : boss.phase === 2 ? 3.0 : 3.6;

    if (boss.telegraphType === 'LASER_LANE') {
      const laneCount = boss.phase === 3 ? 3 : boss.phase === 2 ? 2 : 1;
      for (let i = 0; i < laneCount; i++) {
        const targetX =
          i === 0
            ? this.paddle.x
            : Math.max(80, Math.min(ARENA_W - 80, Math.random() * ARENA_W));
        this.bossLaserLanes.push({
          id: this.nextId++,
          x: targetX,
          width: 44,
          windup: 1.15,
          maxWindup: 1.15,
          activeDuration: 0.36,
          firedHit: false,
        });
      }
    }
  }

  private executeBossAttack(boss: Boss): void {
    if (boss.telegraphType === 'ORB_VOLLEY') {
      const count = boss.phase === 3 ? 5 : boss.phase === 2 ? 3 : 2;
      const baseAngle = Math.atan2(
        this.paddle.y - boss.y,
        this.paddle.x - boss.x
      );
      const spread = 0.24;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * spread;
        const ang = baseAngle + offset;
        const spd = 250 + boss.phase * 35;
        this.bossProjectiles.push({
          id: this.nextId++,
          x: boss.x,
          y: boss.y + boss.h / 2,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          radius: 7,
          color: '#FF2A6D',
        });
      }
      this.spawnParticles(boss.x, boss.y + boss.h / 2, '#FF2A6D', 12, 190);
      soundEngine.playLaser();
    } else if (boss.telegraphType === 'SUMMON') {
      // Summon up to 2 tactical bricks in mid-field if fewer than 10 bricks exist
      if (this.bricks.length < 10) {
        const cols = [3, 8];
        for (const col of cols) {
          const kind = Math.random() < 0.4 ? 'prism' : 'standard';
          this.bricks.push(createBrick(4, col, kind, this.stage));
        }
        this.spawnParticles(boss.x, boss.y + 40, '#00F0FF', 16, 180);
      }
    }
  }

  private hitPaddleWithHazard(x: number, y: number): void {
    if (this.paddle.invulnTimer > 0) return;

    if (this.shieldActive) {
      this.shieldActive = false;
      this.paddle.invulnTimer = 0.8;
      this.triggerShake(6, 0.18);
      this.spawnShockwave(x, y, '#818CF8', 80);
      this.addFloatingText(x, y - 18, 'SHIELD BLOCKED!', '#818CF8');
      soundEngine.playArmorHit();
      this.emitHud();
      return;
    }

    this.paddle.stunTimer = 1.1;
    this.paddle.invulnTimer = 1.4;
    this.combo = 0;
    this.triggerShake(9, 0.26);
    this.spawnParticles(x, y, '#FF2A6D', 20, 240);
    this.addFloatingText(x, y - 20, 'EMP SHOCK!', '#FF2A6D');
    soundEngine.playBossHit();
    this.emitHud();
  }

  private checkBallAgainstBoss(ball: Ball): void {
    const boss = this.boss;
    if (!boss) return;

    // Shields first
    for (const s of boss.shields) {
      if (!s.alive) continue;
      const rect = {
        x: boss.x + s.offsetX - s.w / 2,
        y: boss.y + s.offsetY - s.h / 2,
        w: s.w,
        h: s.h,
      };
      const axis = this.checkCircleRectOverlap(ball, rect);
      if (axis) {
        this.resolveCircleRectBounce(ball, rect, axis);
        this.damageBossShield(s, ball.overdrive ? 2 : 1);
        return;
      }
    }

    // Boss core
    const coreRect = {
      x: boss.x - boss.w / 2,
      y: boss.y - boss.h / 2,
      w: boss.w,
      h: boss.h,
    };
    const axis = this.checkCircleRectOverlap(ball, coreRect);
    if (axis) {
      this.resolveCircleRectBounce(ball, coreRect, axis);
      this.damageBossCore(ball.overdrive ? 2 : 1, ball.x, ball.y);
    }
  }

  private damageBossShield(s: Boss['shields'][number], dmg: number): void {
    if (!this.boss) return;
    s.hp -= dmg;
    s.hitFlash = 1;
    const sx = this.boss.x + s.offsetX;
    const sy = this.boss.y + s.offsetY;

    if (s.hp <= 0) {
      s.alive = false;
      s.respawnTimer = 9;
      this.score += 300;
      soundEngine.playBrickBreak(this.combo + 2);
      this.spawnShockwave(sx, sy, '#38BDF8', 56);
      this.spawnParticles(sx, sy, '#38BDF8', 16, 220);
      this.triggerShake(5, 0.16);
      if (Math.random() < 0.45) {
        const type = Math.random() < 0.5 ? 'LASER' : 'MULTIBALL';
        this.powerUps.push({
          id: this.nextId++,
          x: sx,
          y: sy,
          vy: 155,
          w: 36,
          h: 18,
          type,
          pulse: 0,
        });
      }
    } else {
      soundEngine.playArmorHit();
      this.spawnParticles(sx, sy, '#38BDF8', 6, 120);
    }
  }

  private damageBossCore(dmg: number, hitX: number, hitY: number): void {
    const boss = this.boss;
    if (!boss) return;

    boss.hp = Math.max(0, boss.hp - dmg);
    boss.hitFlash = 1;
    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const gained = Math.round(180 * this.getComboMultiplier());
    this.score += gained;
    if (this.score > this.highScore) this.highScore = this.score;

    soundEngine.playBossHit();
    this.triggerShake(5.5, 0.14);
    this.spawnParticles(hitX, hitY, '#FF2A6D', 14, 240);
    this.spawnShockwave(hitX, hitY, '#FF2A6D', 48);

    if (boss.hp <= 0) {
      this.defeatBoss();
    } else {
      this.emitHud();
    }
  }

  private defeatBoss(): void {
    const boss = this.boss;
    if (!boss) return;

    this.bossesDefeated += 1;
    const bonus = 2500 * Math.max(1, Math.floor(this.stage / 5));
    this.score += bonus;
    if (this.score > this.highScore) this.highScore = this.score;

    this.bossProjectiles = [];
    this.bossLaserLanes = [];
    this.bricks = [];
    this.boss = null;

    soundEngine.playExplosion();
    soundEngine.playStageClear();
    this.triggerShake(16, 0.55);
    this.triggerHitstop(0.08);
    this.spawnShockwave(boss.x, boss.y, '#00F0FF', 260, 5);
    this.spawnShockwave(boss.x, boss.y, '#FF2A6D', 180, 4);
    this.spawnParticles(boss.x, boss.y, '#00F0FF', 48, 420);
    this.spawnParticles(boss.x, boss.y, '#FF2A6D', 48, 360);
    this.addFloatingText(boss.x, boss.y, `BOSS DEFEATED +${bonus}`, '#FACC15');

    this.bannerText = 'BOSS NEUTRALIZED';
    this.bannerSub = `+${bonus.toLocaleString()} BONUS POINTS`;
    this.bannerTimer = 2.0;
    this.stageClearTimer = 2.1;
    this.emitHud();
  }

  private checkStageClear(): void {
    if (this.boss) return; // Boss stage clears when boss is defeated
    const remainingBreakable = this.bricks.some(
      (b) => b.kind !== 'indestructible'
    );
    if (!remainingBreakable && this.stageClearTimer <= 0) {
      const clearBonus = 500 + this.stage * 150;
      this.score += clearBonus;
      if (this.score > this.highScore) this.highScore = this.score;
      soundEngine.playStageClear();
      this.triggerHitstop(0.045);
      this.bannerText = `STAGE ${this.stage} CLEARED`;
      this.bannerSub = `+${clearBonus.toLocaleString()} STAGE BONUS`;
      this.bannerTimer = 1.7;
      this.stageClearTimer = 1.75;
      this.emitHud();
    }
  }

  private handleLifeLost(): void {
    if (this.testMode) {
      this.lives = 99;
      this.spawnBallOnPaddle();
      this.emitHud();
      return;
    }

    this.lives -= 1;
    this.combo = 0;
    this.paddle.laserTimer = 0;
    this.paddle.wideTimer = 0;
    this.paddle.overdriveTimer = 0;
    this.paddle.w = this.paddle.baseW;
    this.powerUps = [];
    this.lasers = [];
    this.bossProjectiles = [];

    soundEngine.playLifeLost();
    this.triggerShake(10, 0.32);

    if (this.lives <= 0) {
      this.screenState = 'GAME_OVER';
      this.emitHud();
      this.callbacks.onGameOver({
        score: this.score,
        stage: this.stage,
        maxCombo: this.maxCombo,
        bricksBroken: this.bricksBroken,
        bossesDefeated: this.bossesDefeated,
        mode: this.mode,
      });
      return;
    }

    this.spawnBallOnPaddle();
    this.emitHud();
  }

  private getComboMultiplier(): number {
    return Math.min(8, 1 + Math.floor(this.combo / 3) * 0.5);
  }

  private updateBrickEffects(dt: number): void {
    for (const b of this.bricks) {
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 6);
      if (b.scalePulse > 0) b.scalePulse = Math.max(0, b.scalePulse - dt * 7);
    }
  }

  // Particle & FX pool helpers
  private spawnParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    maxSpeed: number
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * maxSpeed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = 2 + Math.random() * 3;
      p.maxLife = 0.25 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.color = color;
      p.drag = 0.94;
      spawned++;
    }
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  private spawnShockwave(
    x: number,
    y: number,
    color: string,
    maxRadius: number,
    lineWidth = 2.5
  ): void {
    for (const sw of this.shockwaves) {
      if (sw.active) continue;
      sw.active = true;
      sw.x = x;
      sw.y = y;
      sw.radius = 6;
      sw.maxRadius = maxRadius;
      sw.maxLife = 0.28;
      sw.life = sw.maxLife;
      sw.color = color;
      sw.lineWidth = lineWidth;
      return;
    }
  }

  private updateShockwaves(dt: number): void {
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      sw.radius = 6 + (sw.maxRadius - 6) * (1 - Math.pow(1 - progress, 3));
    }
  }

  private addFloatingText(
    x: number,
    y: number,
    text: string,
    color: string
  ): void {
    this.floatingTexts.push({
      id: this.nextId++,
      x: Math.max(70, Math.min(ARENA_W - 70, x)),
      y,
      vy: -46,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private emitHud(): void {
    const activePowerUps: ActivePowerUpSummary[] = [];
    if (this.paddle.laserTimer > 0) {
      activePowerUps.push({
        type: 'LASER',
        remaining: this.paddle.laserTimer,
        duration: 14,
      });
    }
    if (this.paddle.wideTimer > 0) {
      activePowerUps.push({
        type: 'WIDE',
        remaining: this.paddle.wideTimer,
        duration: 15,
      });
    }
    if (this.paddle.overdriveTimer > 0) {
      activePowerUps.push({
        type: 'OVERDRIVE',
        remaining: this.paddle.overdriveTimer,
        duration: 8.5,
      });
    }

    this.callbacks.onHudUpdate({
      score: this.score,
      highScore: this.highScore,
      stage: this.stage,
      lives: this.lives,
      combo: this.combo,
      multiplier: this.getComboMultiplier(),
      maxCombo: this.maxCombo,
      isBossStage: Boolean(this.boss),
      bossName: this.boss ? this.boss.name : null,
      bossHp: this.boss ? this.boss.hp : 0,
      bossMaxHp: this.boss ? this.boss.maxHp : 1,
      bossPhase: this.boss ? this.boss.phase : 1,
      shieldActive: this.shieldActive,
      activePowerUps,
      stageBannerText: this.bannerText,
      stageBannerSub: this.bannerSub,
      ballWaitingLaunch: this.balls.some((b) => b.stuckToPaddle),
      mode: this.mode,
    });
  }

  // ==================== RENDERING ====================
  private render(): void {
    const ctx = this.ctx;
    ctx.save();

    // Background obsidian arena
    ctx.fillStyle = '#090D18';
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Camera shake offset
    if (this.shakeTime > 0 && this.shakeIntensity > 0) {
      const mag = this.shakeIntensity * Math.min(1, this.shakeTime / 0.15);
      const sx = (Math.random() * 2 - 1) * mag;
      const sy = (Math.random() * 2 - 1) * mag;
      ctx.translate(sx, sy);
    }

    this.renderArenaGrid(ctx);
    this.renderBossLaserLanes(ctx);
    this.renderBricks(ctx);
    this.renderBoss(ctx);
    this.renderPowerUps(ctx);
    this.renderLasers(ctx);
    this.renderBossProjectiles(ctx);
    this.renderShieldBarrier(ctx);
    this.renderPaddle(ctx);
    this.renderBalls(ctx);
    this.renderShockwaves(ctx);
    this.renderParticles(ctx);
    this.renderFloatingTexts(ctx);

    // Arena inner neon frame
    ctx.strokeStyle = this.boss ? 'rgba(255, 42, 109, 0.35)' : 'rgba(0, 240, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, ARENA_W - 10, ARENA_H - 10);

    ctx.restore();
  }

  private renderArenaGrid(ctx: CanvasRenderingContext2D): void {
    // Subtle deep perspective-feel vector grid
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.42)';
    ctx.lineWidth = 1;
    const step = 42;
    ctx.beginPath();
    for (let x = step; x < ARENA_W; x += step) {
      ctx.moveTo(x, 8);
      ctx.lineTo(x, ARENA_H - 8);
    }
    for (let y = step; y < ARENA_H; y += step) {
      ctx.moveTo(8, y);
      ctx.lineTo(ARENA_W - 8, y);
    }
    ctx.stroke();

    // Subtle radial arena center glow
    const grad = ctx.createRadialGradient(
      ARENA_W / 2,
      ARENA_H * 0.35,
      40,
      ARENA_W / 2,
      ARENA_H * 0.45,
      440
    );
    grad.addColorStop(
      0,
      this.boss ? 'rgba(255, 42, 109, 0.07)' : 'rgba(0, 240, 255, 0.055)'
    );
    grad.addColorStop(1, 'rgba(9, 13, 24, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  }

  private renderBricks(ctx: CanvasRenderingContext2D): void {
    for (const b of this.bricks) {
      ctx.save();
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const scale = 1 + b.scalePulse * 0.14;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      const hw = b.w / 2;
      const hh = b.h / 2;

      // Subtle glow
      ctx.shadowColor = b.glowColor;
      ctx.shadowBlur = b.kind === 'prism' || b.kind === 'explosive' ? 12 : 7;

      // Body
      if (b.kind === 'prism') {
        const hueShift = (this.clock * 90 + b.col * 25) % 360;
        ctx.fillStyle = `hsl(${hueShift}, 95%, 56%)`;
      } else if (b.hitFlash > 0.25) {
        ctx.fillStyle = '#FFFFFF';
      } else {
        ctx.fillStyle = b.color;
      }

      this.roundRect(ctx, -hw, -hh, b.w, b.h, 4);
      ctx.fill();

      // Top specular highlight bevel
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fillRect(-hw + 3, -hh + 2, b.w - 6, 3);

      // Kind markings
      if (b.kind === 'armored') {
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.5;
        this.roundRect(ctx, -hw + 1, -hh + 1, b.w - 2, b.h - 2, 3);
        ctx.stroke();
        // Damage cracks
        if (b.hp < b.maxHp) {
          ctx.strokeStyle = '#090D18';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-10, -hh + 2);
          ctx.lineTo(-2, 0);
          ctx.lineTo(-8, hh - 2);
          if (b.hp === 1 && b.maxHp >= 3) {
            ctx.moveTo(10, -hh + 2);
            ctx.lineTo(4, 2);
            ctx.lineTo(12, hh - 2);
          }
          ctx.stroke();
        }
      } else if (b.kind === 'explosive') {
        // Pulsing core diamond
        const pulse = 0.65 + Math.sin(this.clock * 8 + b.id) * 0.35;
        ctx.fillStyle = `rgba(255, 255, 255, ${pulse})`;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(6, 0);
        ctx.lineTo(0, 6);
        ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.fill();
      } else if (b.kind === 'prism') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(-10, -2, 20, 4);
      } else if (b.kind === 'indestructible') {
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-hw + 5, -hh + 4);
        ctx.lineTo(hw - 5, hh - 4);
        ctx.moveTo(hw - 5, -hh + 4);
        ctx.lineTo(-hw + 5, hh - 4);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private renderBoss(ctx: CanvasRenderingContext2D): void {
    const boss = this.boss;
    if (!boss) return;

    ctx.save();
    ctx.translate(boss.x, boss.y);

    // Telegraph ring
    if (boss.telegraphTimer > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 28);
      ctx.strokeStyle = `rgba(255, 42, 109, ${0.45 + pulse * 0.5})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, boss.w * 0.68, boss.h * 0.85, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Core hull
    ctx.shadowColor = boss.enraged ? '#FF2A6D' : '#F43F5E';
    ctx.shadowBlur = 20;
    ctx.fillStyle = boss.hitFlash > 0.2 ? '#FFFFFF' : boss.enraged ? '#FF1E56' : '#1E293B';
    ctx.strokeStyle = '#FF2A6D';
    ctx.lineWidth = 2.5;

    const hw = boss.w / 2;
    const hh = boss.h / 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 14, -hh);
    ctx.lineTo(hw - 14, -hh);
    ctx.lineTo(hw, 0);
    ctx.lineTo(hw - 14, hh);
    ctx.lineTo(-hw + 14, hh);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner Reactor Prism
    const coreR = 12 + Math.sin(boss.corePulse) * 2.5;
    ctx.fillStyle = boss.hitFlash > 0.2 ? '#00F0FF' : '#FF2A6D';
    ctx.beginPath();
    ctx.moveTo(0, -coreR);
    ctx.lineTo(coreR * 1.35, 0);
    ctx.lineTo(0, coreR);
    ctx.lineTo(-coreR * 1.35, 0);
    ctx.closePath();
    ctx.fill();

    // Orbiting shield nodes
    for (const s of boss.shields) {
      if (!s.alive) continue;
      ctx.save();
      ctx.translate(s.offsetX, s.offsetY);
      ctx.shadowColor = '#00F0FF';
      ctx.shadowBlur = 10;
      ctx.fillStyle = s.hitFlash > 0.2 ? '#FFFFFF' : '#0EA5E9';
      this.roundRect(ctx, -s.w / 2, -s.h / 2, s.w, s.h, 4);
      ctx.fill();
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private renderBossLaserLanes(ctx: CanvasRenderingContext2D): void {
    for (const lane of this.bossLaserLanes) {
      ctx.save();
      if (lane.windup > 0) {
        const progress = 1 - lane.windup / lane.maxWindup;
        const alpha = 0.14 + progress * 0.25;
        ctx.fillStyle = `rgba(255, 42, 109, ${alpha})`;
        ctx.fillRect(lane.x - lane.width / 2, 10, lane.width, ARENA_H - 20);

        ctx.strokeStyle = `rgba(255, 42, 109, ${0.45 + progress * 0.55})`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        ctx.moveTo(lane.x - lane.width / 2, 10);
        ctx.lineTo(lane.x - lane.width / 2, ARENA_H - 10);
        ctx.moveTo(lane.x + lane.width / 2, 10);
        ctx.lineTo(lane.x + lane.width / 2, ARENA_H - 10);
        ctx.stroke();
      } else {
        ctx.shadowColor = '#FF2A6D';
        ctx.shadowBlur = 24;
        ctx.fillStyle = 'rgba(255, 42, 109, 0.78)';
        ctx.fillRect(lane.x - lane.width / 2, 10, lane.width, ARENA_H - 20);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(lane.x - lane.width * 0.22, 10, lane.width * 0.44, ARENA_H - 20);
      }
      ctx.restore();
    }
  }

  private renderBossProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const proj of this.bossProjectiles) {
      ctx.save();
      ctx.shadowColor = proj.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderPowerUps(ctx: CanvasRenderingContext2D): void {
    for (const drop of this.powerUps) {
      const meta = POWERUP_META[drop.type];
      ctx.save();
      ctx.translate(drop.x, drop.y);
      const pulse = 1 + Math.sin(drop.pulse) * 0.06;
      ctx.scale(pulse, pulse);

      ctx.shadowColor = meta.glow;
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#0F172A';
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2;
      this.roundRect(ctx, -drop.w / 2, -drop.h / 2, drop.w, drop.h, 5);
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = meta.color;
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.label, 0, 1);
      ctx.restore();
    }
  }

  private renderLasers(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.shadowColor = '#FF2A6D';
    ctx.shadowBlur = 12;
    for (const bolt of this.lasers) {
      ctx.fillStyle = '#FF2A6D';
      ctx.fillRect(bolt.x - bolt.w / 2, bolt.y, bolt.w, bolt.h);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bolt.x - 1, bolt.y + 2, 2, bolt.h - 4);
    }
    ctx.restore();
  }

  private renderShieldBarrier(ctx: CanvasRenderingContext2D): void {
    if (!this.shieldActive) return;
    ctx.save();
    const alpha = 0.6 + Math.sin(this.clock * 8) * 0.2;
    ctx.shadowColor = '#818CF8';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = `rgba(129, 140, 248, ${alpha})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(14, ARENA_H - 12);
    ctx.lineTo(ARENA_W - 14, ARENA_H - 12);
    ctx.stroke();
    ctx.restore();
  }

  private renderPaddle(ctx: CanvasRenderingContext2D): void {
    const p = this.paddle;
    ctx.save();
    ctx.translate(p.x, p.y + p.h / 2);

    // Squash-and-stretch on ball hit
    const scaleX = 1 + p.squash * 0.08;
    const scaleY = 1 - p.squash * 0.22;
    ctx.scale(scaleX, scaleY);

    if (p.invulnTimer > 0 && Math.floor(this.clock * 20) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    const hw = p.w / 2;
    const hh = p.h / 2;

    const mainColor =
      p.stunTimer > 0
        ? '#FF2A6D'
        : p.laserTimer > 0
        ? '#F43F5E'
        : p.overdriveTimer > 0
        ? '#FF7A00'
        : p.wideTimer > 0
        ? '#34D399'
        : '#00F0FF';

    ctx.shadowColor = mainColor;
    ctx.shadowBlur = 16;

    // Paddle core
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 2.5;
    this.roundRect(ctx, -hw, -hh, p.w, p.h, 7);
    ctx.fill();
    ctx.stroke();

    // Inner neon energy bar
    ctx.shadowBlur = 0;
    ctx.fillStyle = mainColor;
    this.roundRect(ctx, -hw + 12, -2, p.w - 24, 4, 2);
    ctx.fill();

    // Laser emitter tips when active
    if (p.laserTimer > 0) {
      ctx.fillStyle = '#FF2A6D';
      ctx.fillRect(-hw + 9, -hh - 6, 6, 7);
      ctx.fillRect(hw - 15, -hh - 6, 6, 7);
    }

    ctx.restore();

    // Aim trajectory preview if ball is stuck
    for (const ball of this.balls) {
      if (!ball.stuckToPaddle) continue;
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.48)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y);
      ctx.lineTo(
        ball.x + Math.cos(ball.aimAngle) * 76,
        ball.y + Math.sin(ball.aimAngle) * 76
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderBalls(ctx: CanvasRenderingContext2D): void {
    for (const ball of this.balls) {
      const color = ball.overdrive ? '#FF7A00' : '#00F0FF';

      // Motion trail
      for (let i = 0; i < ball.trail.length; i++) {
        const pt = ball.trail[i];
        const t = (i + 1) / (ball.trail.length + 1);
        ctx.fillStyle = ball.overdrive
          ? `rgba(255, 122, 0, ${t * 0.35})`
          : `rgba(0, 240, 255, ${t * 0.28})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, ball.radius * t * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = ball.overdrive ? 18 : 12;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.radius * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private renderShockwaves(ctx: CanvasRenderingContext2D): void {
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha * 0.75;
      ctx.lineWidth = sw.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  private renderFloatingTexts(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      const alpha = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}
