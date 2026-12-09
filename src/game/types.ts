export type GameScreenState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type GameMode = 'ARCADE' | 'BOSS_RUSH';

export type PowerUpType =
  | 'MULTIBALL'
  | 'LASER'
  | 'WIDE'
  | 'OVERDRIVE'
  | 'SHIELD'
  | 'LIFE';

export type BrickKind =
  | 'standard'
  | 'armored'
  | 'explosive'
  | 'prism'
  | 'indestructible';

export interface Brick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: BrickKind;
  hp: number;
  maxHp: number;
  color: string;
  glowColor: string;
  points: number;
  hitFlash: number; // 0..1
  scalePulse: number; // 0..1
  row: number;
  col: number;
}

export interface BallTrailPoint {
  x: number;
  y: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  speed: number;
  stuckToPaddle: boolean;
  paddleOffset: number;
  aimAngle: number;
  overdrive: boolean;
  trail: BallTrailPoint[];
}

export interface Paddle {
  x: number; // center x
  y: number; // top y
  w: number;
  baseW: number;
  h: number;
  vx: number;
  targetX: number | null;
  squash: number; // 0..1 visual impact compression
  laserTimer: number;
  wideTimer: number;
  overdriveTimer: number;
  laserCooldown: number;
  stunTimer: number; // brief slowdown/flicker if hit by boss hazard
  invulnTimer: number;
}

export interface PowerUpDrop {
  id: number;
  x: number;
  y: number;
  vy: number;
  w: number;
  h: number;
  type: PowerUpType;
  pulse: number;
}

export interface LaserBolt {
  id: number;
  x: number;
  y: number;
  vy: number;
  w: number;
  h: number;
}

export type BossArchetype = 'SENTINEL' | 'HYDRA' | 'OVERLORD';

export interface BossShieldNode {
  id: number;
  offsetX: number;
  offsetY: number;
  angle: number;
  orbitRadius: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  alive: boolean;
  respawnTimer: number;
}

export interface BossProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  telegraph?: number;
}

export interface BossLaserLane {
  id: number;
  x: number;
  width: number;
  windup: number; // >0 means telegraphing, <=0 means active beam
  maxWindup: number;
  activeDuration: number;
  firedHit: boolean;
}

export interface Boss {
  name: string;
  archetype: BossArchetype;
  stage: number;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  phase: number; // 1, 2, 3
  hitFlash: number;
  attackTimer: number;
  telegraphTimer: number;
  telegraphType: 'NONE' | 'ORB_VOLLEY' | 'LASER_LANE' | 'SUMMON';
  enraged: boolean;
  shields: BossShieldNode[];
  corePulse: number;
  patternClock: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  drag: number;
}

export interface Shockwave {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface ActivePowerUpSummary {
  type: PowerUpType;
  remaining: number;
  duration: number;
}

export interface HudSnapshot {
  score: number;
  highScore: number;
  stage: number;
  lives: number;
  combo: number;
  multiplier: number;
  maxCombo: number;
  isBossStage: boolean;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  shieldActive: boolean;
  activePowerUps: ActivePowerUpSummary[];
  stageBannerText: string | null;
  stageBannerSub: string | null;
  ballWaitingLaunch: boolean;
  mode: GameMode;
}

export interface RunSummary {
  score: number;
  stage: number;
  maxCombo: number;
  bricksBroken: number;
  bossesDefeated: number;
  mode: GameMode;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  stage: number;
  maxCombo: number;
  mode: GameMode;
  date: string;
}
