import { Boss, BossArchetype, BossShieldNode, Brick, BrickKind } from './types';

export const ARENA_W = 840;
export const ARENA_H = 760;

const COLS = 12;
const BRICK_W = 60;
const BRICK_H = 22;
const GAP_X = 6;
const GAP_Y = 7;
const GRID_LEFT = (ARENA_W - (COLS * BRICK_W + (COLS - 1) * GAP_X)) / 2;
const GRID_TOP = 74;

interface PalettePair {
  color: string;
  glow: string;
}

const ROW_PALETTE: PalettePair[] = [
  { color: '#FF2A6D', glow: 'rgba(255, 42, 109, 0.45)' },  // Crimson Neon
  { color: '#FF7A00', glow: 'rgba(255, 122, 0, 0.45)' },   // Plasma Orange
  { color: '#FACC15', glow: 'rgba(250, 204, 21, 0.45)' },  // Arc Yellow
  { color: '#34D399', glow: 'rgba(52, 211, 153, 0.45)' },  // Emerald Pulse
  { color: '#00F0FF', glow: 'rgba(0, 240, 255, 0.45)' },   // Electric Cyan
  { color: '#818CF8', glow: 'rgba(129, 140, 248, 0.45)' }, // Neon Indigo
  { color: '#E879F9', glow: 'rgba(232, 121, 249, 0.45)' }, // Orchid
];

// Legend:
// '.' = empty
// '1' = standard brick
// 'A' = armored brick (2-3 HP)
// 'E' = explosive brick (chain blast)
// 'P' = prism brick (guaranteed power-up)
// 'X' = indestructible chrome obstacle
const STAGE_TEMPLATES: string[][] = [
  // Stage 1: Neon Gate (fast, punchy intro with immediate explosions & power-ups)
  [
    '111111111111',
    '11P11EE11P11',
    '.11A1111A11.',
    '..11111111..',
    '...11PP11...',
  ],
  // Stage 2: Prism Matrix
  [
    'A1A1A1A1A1A1',
    '1P11E11E11P1',
    '11A111111A11',
    '1E11P11P11E1',
    'A1111AA1111A',
    '.1111111111.',
  ],
  // Stage 3: Twin Bastions
  [
    'AAAA.PP.AAAA',
    'A11A.11.A11A',
    'A1EA.11.AE1A',
    'A11A.EE.A11A',
    '1111.11.1111',
    '1P1X.11.X1P1',
  ],
  // Stage 4: Reactor Core
  [
    '...11AA11...',
    '..11AEEA11..',
    '.11A1PP1A11.',
    '11A1E11E1A11',
    '.11A1PP1A11.',
    '..11A11A11..',
    '...X1111X...',
  ],
  // Stage 6 (after Boss 1): Orbital Rings
  [
    'AA111PP111AA',
    'A1E111111E1A',
    '111AAXXAA111',
    '1P1A1EE1A1P1',
    '111AA11AA111',
    'A1111PP1111A',
    '111111111111',
  ],
  // Stage 7: Cyber Chevron
  [
    '1..........1',
    '1A........A1',
    '1AE..PP..EA1',
    '111A1111A111',
    '.111AEEA111.',
    '..11P11P11..',
    '...A1111A...',
  ],
  // Stage 8: Laser Trench
  [
    'AAAAAAAAAAAA',
    '11P11EE11P11',
    'X11A1111A11X',
    '11E11PP11E11',
    '1A11A11A11A1',
    '111111111111',
    '.X11P11P11X.',
  ],
  // Stage 9: Citadel Wall
  [
    'AAXAA..AAXAA',
    'A1E1A..A1E1A',
    'A1P1AAAA1P1A',
    '1111E11E1111',
    '1A111PP111A1',
    '111A1111A111',
    '111111111111',
  ],
];

let nextBrickId = 1;

export function isBossStage(stage: number): boolean {
  return stage > 0 && stage % 5 === 0;
}

export function createBrick(
  row: number,
  col: number,
  kind: BrickKind,
  stage: number,
  customX?: number,
  customY?: number
): Brick {
  const x = customX ?? GRID_LEFT + col * (BRICK_W + GAP_X);
  const y = customY ?? GRID_TOP + row * (BRICK_H + GAP_Y);
  const palette = ROW_PALETTE[row % ROW_PALETTE.length];

  let hp = 1;
  let color = palette.color;
  let glowColor = palette.glow;
  let points = 100 + Math.min(200, (stage - 1) * 15);

  if (kind === 'armored') {
    hp = stage >= 7 ? 3 : 2;
    color = '#94A3B8';
    glowColor = 'rgba(148, 163, 184, 0.45)';
    points = 220 + stage * 20;
  } else if (kind === 'explosive') {
    hp = 1;
    color = '#FF4D2E';
    glowColor = 'rgba(255, 77, 46, 0.6)';
    points = 260;
  } else if (kind === 'prism') {
    hp = 1;
    color = '#00F0FF';
    glowColor = 'rgba(0, 240, 255, 0.6)';
    points = 200;
  } else if (kind === 'indestructible') {
    hp = 9999;
    color = '#334155';
    glowColor = 'rgba(71, 85, 105, 0.35)';
    points = 50;
  }

  return {
    id: nextBrickId++,
    x,
    y,
    w: BRICK_W,
    h: BRICK_H,
    kind,
    hp,
    maxHp: hp,
    color,
    glowColor,
    points,
    hitFlash: 0,
    scalePulse: 0,
    row,
    col,
  };
}

export function generateStageBricks(stage: number): Brick[] {
  if (isBossStage(stage)) {
    // Light tactical escort bricks on boss stages for combos & power-up drops
    const escort: Brick[] = [];
    const positions = [
      { row: 4, col: 0, kind: 'prism' as BrickKind },
      { row: 4, col: 1, kind: 'standard' as BrickKind },
      { row: 4, col: 10, kind: 'standard' as BrickKind },
      { row: 4, col: 11, kind: 'prism' as BrickKind },
      { row: 5, col: 0, kind: 'explosive' as BrickKind },
      { row: 5, col: 11, kind: 'explosive' as BrickKind },
    ];
    for (const p of positions) {
      escort.push(createBrick(p.row, p.col, p.kind, stage));
    }
    return escort;
  }

  // Map non-boss stages (1,2,3,4, 6,7,8,9, 11...) cleanly
  const nonBossIndex = stage - Math.floor(stage / 5) - 1;
  const bricks: Brick[] = [];

  if (nonBossIndex < STAGE_TEMPLATES.length) {
    const template = STAGE_TEMPLATES[nonBossIndex];
    for (let r = 0; r < template.length; r++) {
      const line = template[r];
      for (let c = 0; c < Math.min(COLS, line.length); c++) {
        const ch = line[c];
        if (ch === '.') continue;
        let kind: BrickKind = 'standard';
        if (ch === 'A') kind = 'armored';
        else if (ch === 'E') kind = 'explosive';
        else if (ch === 'P') kind = 'prism';
        else if (ch === 'X') kind = 'indestructible';
        bricks.push(createBrick(r, c, kind, stage));
      }
    }
    return bricks;
  }

  // Procedural symmetric layout for stages 11+
  const rows = Math.min(8, 6 + Math.floor((stage - 10) / 5));
  const seed = stage * 73 + 19;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < COLS / 2; c++) {
      const hash = Math.abs(Math.sin(seed + r * 17 + c * 31) * 1000) % 100;
      if (hash < 18) continue; // gap for air channels
      let kind: BrickKind = 'standard';
      if (hash > 92) kind = 'explosive';
      else if (hash > 84) kind = 'prism';
      else if (hash > 62) kind = 'armored';
      else if (hash > 58 && r >= 2 && r <= rows - 2 && c > 0 && c < 5) {
        kind = 'indestructible';
      }
      bricks.push(createBrick(r, c, kind, stage));
      bricks.push(createBrick(r, COLS - 1 - c, kind, stage));
    }
  }
  return bricks;
}

export function createBossForStage(stage: number): Boss {
  const tier = Math.max(1, Math.floor(stage / 5));
  const cycle = (tier - 1) % 3;
  let archetype: BossArchetype = 'SENTINEL';
  let name = 'SENTINEL CORE';
  let w = 128;
  let h = 48;
  let shieldCount = 4;
  let orbitRadius = 92;

  if (cycle === 1) {
    archetype = 'HYDRA';
    name = 'TESSERACT HYDRA';
    w = 140;
    h = 52;
    shieldCount = 4;
    orbitRadius = 104;
  } else if (cycle === 2) {
    archetype = 'OVERLORD';
    name = 'OVERLORD NEXUS';
    w = 156;
    h = 56;
    shieldCount = 6;
    orbitRadius = 114;
  }

  const maxHp = 22 + (tier - 1) * 14;
  const shields: BossShieldNode[] = [];
  for (let i = 0; i < shieldCount; i++) {
    const angle = (Math.PI * 2 * i) / shieldCount;
    shields.push({
      id: i + 1,
      offsetX: Math.cos(angle) * orbitRadius,
      offsetY: Math.sin(angle) * (orbitRadius * 0.52),
      angle,
      orbitRadius,
      w: 44,
      h: 16,
      hp: 2 + Math.floor(tier / 2),
      maxHp: 2 + Math.floor(tier / 2),
      hitFlash: 0,
      alive: true,
      respawnTimer: 0,
    });
  }

  return {
    name: tier > 3 ? `${name} MK.${Math.ceil(tier / 3)}` : name,
    archetype,
    stage,
    x: ARENA_W / 2,
    y: 158,
    w,
    h,
    vx: 135 + tier * 18,
    vy: 0,
    hp: maxHp,
    maxHp,
    phase: 1,
    hitFlash: 0,
    attackTimer: 2.2,
    telegraphTimer: 0,
    telegraphType: 'NONE',
    enraged: false,
    shields,
    corePulse: 0,
    patternClock: 0,
  };
}
