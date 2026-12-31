import {
  recognizeOneStrokeShapes,
  type CeremonyShape,
  type StrokePoint,
} from './shapeRecognizer.ts';

export type { CeremonyShape, StrokePoint, SummonedShape } from './shapeRecognizer.ts';
export { compactStroke, recognizeCeremonyShape, recognizeOneStrokeShapes } from './shapeRecognizer.ts';
export { containsProfanity } from './profanity.ts';

export type GameMode = 'daily_time_attack' | 'weekly_relay';

export type ChallengePack = 'desk' | 'desk_plus' | 'snack' | 'combo' | 'hard';

export type ChallengeId =
  // Pack 1: Desk Basic (5)
  | 'fold_bill'
  | 'pull_tissue'
  | 'click_pen'
  | 'cap_pen'
  | 'swat_mosquito'
  // Pack 2: Desk Plus (5)
  | 'open_can'
  | 'power_strip'
  | 'stop_alarm'
  | 'peel_postit'
  | 'sweep_eraser'
  // Pack 3: Convenience Store / Snack (5)
  | 'cup_ramen'
  | 'poke_straw'
  | 'twist_cap'
  | 'peel_banana'
  | 'crack_egg'
  // Pack 4: 2-Step Combos (4)
  | 'plug_usb'
  | 'bill_envelope'
  | 'dip_teabag'
  | 'ramen_soup'
  // Pack 5: Hard Variants (3)
  | 'click_pen_hard'
  | 'swat_mosquito_hard'
  | 'fold_bill_hard';

export type CeremonyTier = 'shy' | 'smug' | 'hype' | 'legend';

export interface ChallengeDef {
  id: ChallengeId;
  pack: ChallengePack;
  title: string;
  shortTitle: string;
  gestureHint: string;
  instruction: string;
  difficulty: '초간단' | '간단' | '2단 콤보' | '하드';
  minPlausibleMs: number;
  parMs: number;
  maxStageMs: number;
  minActionCount?: number;
}

export const PACK_META: Record<ChallengePack, { label: string; emoji: string }> = {
  desk: { label: '책상 기본', emoji: '📝' },
  desk_plus: { label: '책상 확장', emoji: '⏰' },
  snack: { label: '편의점 간식', emoji: '🍜' },
  combo: { label: '2단 콤보', emoji: '🔌' },
  hard: { label: '하드 변형', emoji: '🔥' },
};

export const PACK_ORDER: ChallengePack[] = ['desk', 'desk_plus', 'snack', 'combo', 'hard'];

export const CHALLENGES: Record<ChallengeId, ChallengeDef> = {
  // 1. Desk Basic
  fold_bill: {
    id: 'fold_bill',
    pack: 'desk',
    title: '지폐 반 접기',
    shortTitle: '지폐 접기',
    gestureHint: '오른쪽 → 왼쪽 휙!',
    instruction: '지폐 오른쪽 끝을 잡아 왼쪽으로 반 접은 뒤 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 130,
    parMs: 650,
    maxStageMs: 25_000,
  },
  pull_tissue: {
    id: 'pull_tissue',
    pack: 'desk',
    title: '휴지 한 장 쏙 뽑기',
    shortTitle: '휴지 뽑기',
    gestureHint: '위로 휙! 뽑기',
    instruction: '곽티슈에서 휴지를 위로 쭉 끌어올려 뽑고 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 130,
    parMs: 620,
    maxStageMs: 25_000,
  },
  click_pen: {
    id: 'click_pen',
    pack: 'desk',
    title: '볼펜 딸깍 3연타',
    shortTitle: '볼펜 3연타',
    gestureHint: '버튼 광속 3연타!',
    instruction: '볼펜 왼쪽 노란 노크 버튼을 3번 딸깍거린 뒤 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 160,
    parMs: 750,
    maxStageMs: 25_000,
    minActionCount: 3,
  },
  cap_pen: {
    id: 'cap_pen',
    pack: 'desk',
    title: '펜 뚜껑 딱 꽂기',
    shortTitle: '뚜껑 꽂기',
    gestureHint: '뚜껑을 펜 끝에 드래그!',
    instruction: '열려 있는 뚜껑을 펜 끝으로 끌어다 딱 꽂고 STOP!',
    difficulty: '간단',
    minPlausibleMs: 160,
    parMs: 850,
    maxStageMs: 25_000,
  },
  swat_mosquito: {
    id: 'swat_mosquito',
    pack: 'desk',
    title: '모기 한 방 잡기',
    shortTitle: '모기 잡기',
    gestureHint: '날아다니는 모기 짝!',
    instruction: '책상 위를 맴도는 모기를 정확히 한 방에 잡고 STOP!',
    difficulty: '간단',
    minPlausibleMs: 140,
    parMs: 950,
    maxStageMs: 25_000,
  },

  // 2. Desk Plus
  open_can: {
    id: 'open_can',
    pack: 'desk_plus',
    title: '캔 음료 치익! 따기',
    shortTitle: '캔 따기',
    gestureHint: '고리를 위로 휙 젖히기!',
    instruction: '탄산캔 따개 고리를 위로 쭉 당겨 치익! 딴 뒤 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 130,
    parMs: 640,
    maxStageMs: 25_000,
  },
  power_strip: {
    id: 'power_strip',
    pack: 'desk_plus',
    title: '멀티탭 3개 다닥 끄기',
    shortTitle: '멀티탭 끄기',
    gestureHint: '빨간 스위치 3개 OFF!',
    instruction: '켜져 있는 빨간 멀티탭 스위치 3개를 모두 눌러 끄고 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 170,
    parMs: 780,
    maxStageMs: 25_000,
    minActionCount: 3,
  },
  stop_alarm: {
    id: 'stop_alarm',
    pack: 'desk_plus',
    title: '모닝 알람 끄기',
    shortTitle: '알람 끄기',
    gestureHint: '슬라이더 오른쪽 끝까지!',
    instruction: '울리는 07:00 알람 슬라이더를 오른쪽 끝까지 휙 밀고 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 130,
    parMs: 650,
    maxStageMs: 25_000,
  },
  peel_postit: {
    id: 'peel_postit',
    pack: 'desk_plus',
    title: '포스트잇 휙 뜯기',
    shortTitle: '포스트잇',
    gestureHint: '메모지 오른쪽 위로 휙!',
    instruction: '책상에 붙은 노란 포스트잇을 위로 휙 떼어낸 뒤 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 130,
    parMs: 620,
    maxStageMs: 25_000,
  },
  sweep_eraser: {
    id: 'sweep_eraser',
    pack: 'desk_plus',
    title: '지우개 가루 훅 쓸기',
    shortTitle: '지우개 가루',
    gestureHint: '가루 위로 쓱쓱 쓸어내기!',
    instruction: '책상 위 지우개 가루 6조각을 손으로 쓱쓱 털어낸 뒤 STOP!',
    difficulty: '간단',
    minPlausibleMs: 180,
    parMs: 920,
    maxStageMs: 25_000,
    minActionCount: 6,
  },

  // 3. Convenience Store / Snack
  cup_ramen: {
    id: 'cup_ramen',
    pack: 'snack',
    title: '컵라면 뚜껑 뜯기',
    shortTitle: '컵라면 뚜껑',
    gestureHint: '손잡이 위로 쭉 뜯기!',
    instruction: '컵라면 뚜껑 손잡이를 표시선까지 쭉 잡아당겨 열고 STOP!',
    difficulty: '간단',
    minPlausibleMs: 140,
    parMs: 720,
    maxStageMs: 25_000,
  },
  poke_straw: {
    id: 'poke_straw',
    pack: 'snack',
    title: '요구르트 빨대 푹 꽂기',
    shortTitle: '빨대 꽂기',
    gestureHint: '빨대 아래로 푹!',
    instruction: '빨대를 아래로 푹! 끌어내려 요구르트 뚜껑을 뚫고 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 130,
    parMs: 640,
    maxStageMs: 25_000,
  },
  twist_cap: {
    id: 'twist_cap',
    pack: 'snack',
    title: '병뚜껑 돌려 뽕! 따기',
    shortTitle: '병뚜껑 따기',
    gestureHint: '뚜껑을 왼쪽→오른쪽 휙!',
    instruction: '음료수 병뚜껑을 3칸 돌릴 때까지 휙 돌려 뽕! 딴 뒤 STOP!',
    difficulty: '간단',
    minPlausibleMs: 160,
    parMs: 840,
    maxStageMs: 25_000,
  },
  peel_banana: {
    id: 'peel_banana',
    pack: 'snack',
    title: '바나나 껍질 쓱쓱 까기',
    shortTitle: '바나나 까기',
    gestureHint: '좌우 껍질 아래로 쓱쓱!',
    instruction: '바나나 왼쪽·오른쪽 껍질을 각각 아래로 까서 열매가 나오면 STOP!',
    difficulty: '간단',
    minPlausibleMs: 180,
    parMs: 920,
    maxStageMs: 25_000,
    minActionCount: 2,
  },
  crack_egg: {
    id: 'crack_egg',
    pack: 'snack',
    title: '계란 톡톡 탁! 깨기',
    shortTitle: '계란 깨기',
    gestureHint: '3번 탭해 노른자 퐁당!',
    instruction: '계란을 톡-톡-탁! 3번 두드려 그릇에 깔끔하게 깨뜨리고 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 160,
    parMs: 740,
    maxStageMs: 25_000,
    minActionCount: 3,
  },

  // 4. 2-Step Combos
  plug_usb: {
    id: 'plug_usb',
    pack: 'combo',
    title: 'USB 뒤집어 꽂기',
    shortTitle: 'USB 꽂기',
    gestureHint: '① 탭해 뒤집기 → ② 푹 꽂기!',
    instruction: '① 거꾸로 된 USB를 탭해서 뒤집고 → ② 왼쪽 포트에 푹 꽂은 뒤 STOP!',
    difficulty: '2단 콤보',
    minPlausibleMs: 220,
    parMs: 1150,
    maxStageMs: 25_000,
    minActionCount: 2,
  },
  bill_envelope: {
    id: 'bill_envelope',
    pack: 'combo',
    title: '지폐 접어 봉투 넣기',
    shortTitle: '봉투 넣기',
    gestureHint: '① 반 접기 → ② 봉투에 쏙!',
    instruction: '① 지폐를 왼쪽으로 반 접은 뒤 → ② 오른쪽 봉투로 쏙 넣고 STOP!',
    difficulty: '2단 콤보',
    minPlausibleMs: 240,
    parMs: 1250,
    maxStageMs: 25_000,
    minActionCount: 2,
  },
  dip_teabag: {
    id: 'dip_teabag',
    pack: 'combo',
    title: '티백 3번 우리고 꺼내기',
    shortTitle: '티백 우리기',
    gestureHint: '① 3번 퐁당 → ② 위로 쏙!',
    instruction: '① 티백을 컵에 3번 퐁당퐁당 우린 뒤 → ② 위로 쏙 꺼내고 STOP!',
    difficulty: '2단 콤보',
    minPlausibleMs: 260,
    parMs: 1300,
    maxStageMs: 25_000,
    minActionCount: 4,
  },
  ramen_soup: {
    id: 'ramen_soup',
    pack: 'combo',
    title: '라면 스프 뜯어 붓기',
    shortTitle: '스프 붓기',
    gestureHint: '① 윗면 뜯기 → ② 라면에 붓기!',
    instruction: '① 스프 봉지 절취선을 오른쪽으로 뜯고 → ② 라면 위로 끌어다 부은 뒤 STOP!',
    difficulty: '2단 콤보',
    minPlausibleMs: 240,
    parMs: 1280,
    maxStageMs: 25_000,
    minActionCount: 2,
  },

  // 5. Hard Variants
  click_pen_hard: {
    id: 'click_pen_hard',
    pack: 'hard',
    title: '볼펜 광속 5연타 (HARD)',
    shortTitle: '볼펜 5연타',
    gestureHint: '노크 버튼 광속 5연타!!',
    instruction: '하드 모드! 볼펜 노란 노크 버튼을 광속으로 5번 딸깍거리고 STOP!',
    difficulty: '하드',
    minPlausibleMs: 240,
    parMs: 1050,
    maxStageMs: 25_000,
    minActionCount: 5,
  },
  swat_mosquito_hard: {
    id: 'swat_mosquito_hard',
    pack: 'hard',
    title: '모기 2마리 쌍잡기 (HARD)',
    shortTitle: '모기 2마리',
    gestureHint: '두 마리 모두 짝! 짝!',
    instruction: '하드 모드! 엇갈려 날아다니는 모기 2마리를 전부 잡고 STOP!',
    difficulty: '하드',
    minPlausibleMs: 220,
    parMs: 1350,
    maxStageMs: 25_000,
    minActionCount: 2,
  },
  fold_bill_hard: {
    id: 'fold_bill_hard',
    pack: 'hard',
    title: '지폐 2번 접기 (HARD)',
    shortTitle: '지폐 2번접기',
    gestureHint: '① 왼쪽 반 접기 → ② 위로 반 접기!',
    instruction: '하드 모드! 지폐를 왼쪽으로 한 번, 위로 한 번 총 2번 접고 STOP!',
    difficulty: '하드',
    minPlausibleMs: 240,
    parMs: 1180,
    maxStageMs: 25_000,
    minActionCount: 2,
  },
};

export const CHALLENGE_LIST: ChallengeId[] = Object.keys(CHALLENGES) as ChallengeId[];

export function getChallengesByPack(pack: ChallengePack): ChallengeId[] {
  return CHALLENGE_LIST.filter((id) => CHALLENGES[id].pack === pack);
}

export interface CeremonyRecipe {
  shape: Exclude<CeremonyShape, 'none'>;
  symbol: string;
  itemName: string;
  shortLabel: string;
  tier: CeremonyTier;
  bonusScore: number;
  hidden?: boolean;
}

export const CEREMONY_RECIPES: CeremonyRecipe[] = [
  { shape: 'circle', symbol: '🕶️', itemName: '썬글라스 강림', shortLabel: '◯ 썬글라스', tier: 'smug', bonusScore: 200 },
  { shape: 'v_trophy', symbol: '🏆', itemName: '황금 트로피', shortLabel: 'V 트로피', tier: 'smug', bonusScore: 180 },
  { shape: 'crown', symbol: '👑', itemName: '방구석 황제 왕관', shortLabel: '^ 왕관', tier: 'hype', bonusScore: 240 },
  { shape: 'lightning', symbol: '⚡', itemName: '번개 각성 · 책상 쾅!', shortLabel: '⚡ 번개 쾅', tier: 'hype', bonusScore: 300 },
  { shape: 'slash', symbol: '🎤', itemName: '쿨한 마이크 드롭', shortLabel: '━ 마이크', tier: 'smug', bonusScore: 140 },
  { shape: 'spiral', symbol: '🛸', itemName: '히든! UFO 납치', shortLabel: '🌀 히든?', tier: 'legend', bonusScore: 380, hidden: true },
];

export const RECIPE_BY_SHAPE: Record<Exclude<CeremonyShape, 'none'>, CeremonyRecipe> = {
  circle: CEREMONY_RECIPES[0],
  v_trophy: CEREMONY_RECIPES[1],
  crown: CEREMONY_RECIPES[2],
  lightning: CEREMONY_RECIPES[3],
  slash: CEREMONY_RECIPES[4],
  spiral: CEREMONY_RECIPES[5],
};

export const TAK_CONFIG = {
  CEREMONY_IDLE_TIMEOUT_MS: 8000,
  CEREMONY_MAX_DRAW_TIMEOUT_MS: 10000,
  CEREMONY_REVEAL_DURATION_MS: 1650,
  MAX_CEREMONY_STROKES: 4,
  MAX_POINTS_PER_STROKE: 160,
  CLOCK_TOLERANCE_MS: 2500,
} as const;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyChallengeId(dailyKey: string): ChallengeId {
  // For sub-daily slot keys (YYYY-MM-DD-HXX), walk a coprime stride (7) across all 22 challenges
  // so consecutive rounds never repeat and rotate across all 5 themed packs evenly.
  const slotMatch = /^(\d{4})-(\d{2})-(\d{2})-H(\d{2})$/.exec(dailyKey);
  if (slotMatch) {
    const year = Number(slotMatch[1]);
    const month = Number(slotMatch[2]) - 1;
    const day = Number(slotMatch[3]);
    const hour = Number(slotMatch[4]);
    const dayIndex = Math.floor(Date.UTC(year, month, day) / 86_400_000);
    const slotIndex = dayIndex * 8 + Math.floor(hour / 3);
    const idx = ((slotIndex * 7 + 3) % CHALLENGE_LIST.length + CHALLENGE_LIST.length) % CHALLENGE_LIST.length;
    return CHALLENGE_LIST[idx];
  }

  const hash = hashString(`daily:${dailyKey}`);
  return CHALLENGE_LIST[hash % CHALLENGE_LIST.length];
}

/**
 * Deterministically builds a balanced 5-event Weekly Relay (1 from each pack: desk, desk_plus, snack, combo, hard).
 */
export function getWeeklyRelayOrder(weeklyKey: string): ChallengeId[] {
  let seed = hashString(`weekly-v2:${weeklyKey}`);
  const pickFrom = (pack: ChallengePack): ChallengeId => {
    const pool = getChallengesByPack(pack);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return pool[seed % pool.length];
  };

  // Escalating fun curve: 3 quickies -> 1 two-step combo -> 1 hard finale!
  return [
    pickFrom('desk'),
    pickFrom('desk_plus'),
    pickFrom('snack'),
    pickFrom('combo'),
    pickFrom('hard'),
  ];
}

export interface CeremonySummary {
  shape: CeremonyShape;
  shapes: Array<Exclude<CeremonyShape, 'none'>>;
  totalSummons: number;
  tier: CeremonyTier;
  symbol: string;
  title: string;
  quote: string;
  bonusScore: number;
}

const SHAPE_PRIORITY: Record<Exclude<CeremonyShape, 'none'>, number> = {
  spiral: 6,
  lightning: 5,
  crown: 4,
  circle: 3,
  v_trophy: 2,
  slash: 1,
};

export function evaluateCeremonyShapes(rawShapes: CeremonyShape[], referenceMs: number): CeremonySummary {
  const valid = rawShapes.filter((s): s is Exclude<CeremonyShape, 'none'> => s !== 'none');
  const secStr = `${(referenceMs / 1000).toFixed(2)}초`;

  if (valid.length === 0) {
    return {
      shape: 'none',
      shapes: [],
      totalSummons: 0,
      tier: 'shy',
      symbol: '😐',
      title: '세레모니 깜빡함',
      quote: '어... 그리는 걸 까먹었다',
      bonusScore: 0,
    };
  }

  const unique: Array<Exclude<CeremonyShape, 'none'>> = [];
  for (const s of valid) {
    if (!unique.includes(s)) unique.push(s);
  }

  const primary = [...unique].sort((a, b) => SHAPE_PRIORITY[b] - SHAPE_PRIORITY[a])[0];

  let bonusScore = 0;
  for (const s of unique) {
    bonusScore += RECIPE_BY_SHAPE[s].bonusScore;
  }
  const repeats = valid.length - unique.length;
  bonusScore += repeats * 35;

  const comboBonusTable = [0, 0, 120, 260, 420, 620, 900];
  bonusScore += comboBonusTable[Math.min(comboBonusTable.length - 1, unique.length)];
  bonusScore = Math.min(2000, bonusScore);

  const symbol = unique.map((s) => RECIPE_BY_SHAPE[s].symbol).join('');

  if (unique.length === 1) {
    const single = unique[0];
    const recipe = RECIPE_BY_SHAPE[single];
    const quoteMap: Record<Exclude<CeremonyShape, 'none'>, string> = {
      spiral: `인간의 속도가 아니라 외계로 납치됨 (${secStr})`,
      lightning: referenceMs < 750 ? '이게 손이냐 레이저냐?!' : `책상 부서질 뻔한 ${secStr} 컷!`,
      crown: `세계신기록 (방구석 한정 · ${secStr})`,
      circle: referenceMs < 650 ? `방금 뭐 지나갔냐? (${secStr})` : '눈부시니 선글라스 좀 쓸게',
      v_trophy: `응~ ${secStr} 컷! 트로피 받아라`,
      slash: `더 이상 설명은 생략한다 (${secStr})`,
    };
    return {
      shape: single,
      shapes: unique,
      totalSummons: valid.length,
      tier: recipe.tier,
      symbol,
      title: recipe.itemName,
      quote: quoteMap[single],
      bonusScore,
    };
  }

  if (unique.length >= 6) {
    return {
      shape: primary,
      shapes: unique,
      totalSummons: valid.length,
      tier: 'legend',
      symbol,
      title: '전설의 6종 풀합체 강림!',
      quote: `방구석의 신이 깨어났다 (${secStr} 컷)`,
      bonusScore,
    };
  }

  if (unique.length >= 4) {
    return {
      shape: primary,
      shapes: unique,
      totalSummons: valid.length,
      tier: 'legend',
      symbol,
      title: `${unique.length}종 초호화 풀세팅!`,
      quote: unique.includes('spiral')
        ? `장비 다 챙겨서 우주 진출 (${secStr})`
        : `이 정도면 방구석 올림픽 금메달 (${secStr})`,
      bonusScore,
    };
  }

  if (unique.length === 3) {
    return {
      shape: primary,
      shapes: unique,
      totalSummons: valid.length,
      tier: unique.includes('spiral') ? 'legend' : 'hype',
      symbol,
      title: '3종 콤보 대폭발!',
      quote: `세레모니에 진심인 편 (${secStr} 컷)`,
      bonusScore,
    };
  }

  const shortComboName: Record<Exclude<CeremonyShape, 'none'>, string> = {
    circle: '썬글라스',
    v_trophy: '트로피',
    crown: '왕관',
    lightning: '번개',
    slash: '마이크',
    spiral: 'UFO',
  };
  const names = unique.map((s) => shortComboName[s]).join(' + ');
  return {
    shape: primary,
    shapes: unique,
    totalSummons: valid.length,
    tier: unique.includes('spiral') ? 'legend' : 'hype',
    symbol,
    title: `2종 합체 · ${names}`,
    quote: `하나로는 성에 안 차지 (${secStr})`,
    bonusScore,
  };
}

export interface StageRunPayload {
  challengeId: ChallengeId;
  actionCompletedAtMs: number;
  stopAtMs: number;
  actionCount: number;
}

export interface VerifiedDailyMetrics {
  mode: 'daily_time_attack';
  challengeId: ChallengeId;
  clearTimeMs: number;
  actionCompletedAtMs: number;
  stopDelayMs: number;
  score: number;
  ceremony: CeremonySummary;
}

export interface VerifiedRelayMetrics {
  mode: 'weekly_relay';
  stageTimesMs: number[];
  totalTimeMs: number;
  speedScore: number;
  score: number;
  ceremony: CeremonySummary;
}

export type VerifySubmissionResult =
  | { ok: true; metrics: VerifiedDailyMetrics | VerifiedRelayMetrics }
  | { ok: false; code: string; message: string };

export function calculateStageSpeedScore(challengeId: ChallengeId, stopAtMs: number): number {
  const def = CHALLENGES[challengeId];
  const ratio = def.parMs / Math.max(def.minPlausibleMs, stopAtMs);
  const raw = Math.round(1000 * Math.pow(Math.min(1.85, ratio), 0.72));
  return Math.max(250, Math.min(1650, raw));
}

export function verifySubmission(params: {
  mode: GameMode;
  expectedChallenges: ChallengeId[];
  stages: StageRunPayload[];
  ceremonyStrokes: StrokePoint[][];
  serverElapsedMs: number;
}): VerifySubmissionResult {
  const { mode, expectedChallenges, stages, ceremonyStrokes, serverElapsedMs } = params;

  if (!Array.isArray(stages) || stages.length !== expectedChallenges.length) {
    return { ok: false, code: 'STAGE_COUNT_MISMATCH', message: '진행한 종목 수가 올바르지 않습니다.' };
  }

  if (!Array.isArray(ceremonyStrokes) || ceremonyStrokes.length > TAK_CONFIG.MAX_CEREMONY_STROKES) {
    return { ok: false, code: 'INVALID_CEREMONY', message: '세레모니 드로잉 데이터 개수가 허용 범위를 초과했습니다.' };
  }

  for (const stroke of ceremonyStrokes) {
    if (!Array.isArray(stroke) || stroke.length > TAK_CONFIG.MAX_POINTS_PER_STROKE) {
      return { ok: false, code: 'INVALID_CEREMONY', message: '세레모니 드로잉 궤적 데이터가 올바르지 않습니다.' };
    }
  }

  let totalTimeMs = 0;
  let speedScore = 0;
  const stageTimesMs: number[] = [];

  for (let i = 0; i < expectedChallenges.length; i++) {
    const expectedId = expectedChallenges[i];
    const stage = stages[i];
    if (!stage || stage.challengeId !== expectedId) {
      return { ok: false, code: 'CHALLENGE_MISMATCH', message: '종목 순서가 서버 세션과 일치하지 않습니다.' };
    }

    const def = CHALLENGES[expectedId];
    const actionAt = Math.round(stage.actionCompletedAtMs);
    const stopAt = Math.round(stage.stopAtMs);

    if (!Number.isFinite(actionAt) || !Number.isFinite(stopAt) || actionAt <= 0 || stopAt <= 0) {
      return { ok: false, code: 'INVALID_TIMING', message: '측정 시간이 유효하지 않습니다.' };
    }

    if (stopAt < actionAt) {
      return { ok: false, code: 'FOUL_EARLY_STOP', message: '동작 완료 전에 STOP이 눌린 실격 기록입니다.' };
    }

    if (def.minActionCount && stage.actionCount < def.minActionCount) {
      return { ok: false, code: 'INCOMPLETE_ACTION', message: `${def.title} 동작이 완료되지 않았습니다.` };
    }

    if (stopAt < def.minPlausibleMs || actionAt < Math.round(def.minPlausibleMs * 0.6)) {
      return { ok: false, code: 'IMPOSSIBLE_SPEED', message: '인간의 반응속도 한계를 초과한 기록은 등록할 수 없습니다.' };
    }

    if (stopAt > def.maxStageMs) {
      return { ok: false, code: 'STAGE_TIMEOUT', message: '종목당 최대 허용 시간을 초과했습니다.' };
    }

    totalTimeMs += stopAt;
    stageTimesMs.push(stopAt);
    speedScore += calculateStageSpeedScore(expectedId, stopAt);
  }

  if (serverElapsedMs + TAK_CONFIG.CLOCK_TOLERANCE_MS < totalTimeMs) {
    return { ok: false, code: 'CLOCK_MISMATCH', message: '서버 경과 시간과 제출된 기록이 일치하지 않습니다.' };
  }

  const recognizedShapes = ceremonyStrokes.flatMap((stroke) => recognizeOneStrokeShapes(stroke));

  if (mode === 'daily_time_attack') {
    const onlyStage = stages[0];
    const clearTimeMs = Math.round(onlyStage.stopAtMs);
    const actionCompletedAtMs = Math.round(onlyStage.actionCompletedAtMs);
    const ceremony = evaluateCeremonyShapes(recognizedShapes, clearTimeMs);
    const infoScore = speedScore + ceremony.bonusScore;

    return {
      ok: true,
      metrics: {
        mode: 'daily_time_attack',
        challengeId: expectedChallenges[0],
        clearTimeMs,
        actionCompletedAtMs,
        stopDelayMs: Math.max(0, clearTimeMs - actionCompletedAtMs),
        score: infoScore,
        ceremony,
      },
    };
  }

  const avgStageMs = Math.round(totalTimeMs / expectedChallenges.length);
  const ceremony = evaluateCeremonyShapes(recognizedShapes, avgStageMs);
  const totalScore = speedScore + ceremony.bonusScore;

  return {
    ok: true,
    metrics: {
      mode: 'weekly_relay',
      stageTimesMs,
      totalTimeMs,
      speedScore,
      score: totalScore,
      ceremony,
    },
  };
}
