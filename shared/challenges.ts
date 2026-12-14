import {
  recognizeCeremonyShape,
  type CeremonyShape,
  type StrokePoint,
} from './shapeRecognizer.ts';

export type { CeremonyShape, StrokePoint } from './shapeRecognizer.ts';
export { compactStroke, recognizeCeremonyShape } from './shapeRecognizer.ts';

export type GameMode = 'daily_time_attack' | 'weekly_relay';

export type ChallengeId =
  | 'fold_bill'
  | 'pull_tissue'
  | 'click_pen'
  | 'cap_pen'
  | 'swat_mosquito';

export type CeremonyTier = 'shy' | 'smug' | 'hype' | 'legend';

export interface ChallengeDef {
  id: ChallengeId;
  title: string;
  shortTitle: string;
  gestureHint: string;
  instruction: string;
  difficulty: '초간단' | '간단';
  minPlausibleMs: number;
  parMs: number;
  maxStageMs: number;
}

export const CHALLENGES: Record<ChallengeId, ChallengeDef> = {
  fold_bill: {
    id: 'fold_bill',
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
    title: '볼펜 딸깍 3연타',
    shortTitle: '볼펜 3연타',
    gestureHint: '버튼 광속 3연타!',
    instruction: '볼펜 왼쪽 노란 노크 버튼을 3번 딸깍거린 뒤 STOP!',
    difficulty: '초간단',
    minPlausibleMs: 160,
    parMs: 750,
    maxStageMs: 25_000,
  },
  cap_pen: {
    id: 'cap_pen',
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
    title: '모기 한 방 잡기',
    shortTitle: '모기 잡기',
    gestureHint: '날아다니는 모기 짝!',
    instruction: '책상 위를 맴도는 모기를 정확히 한 방에 잡고 STOP!',
    difficulty: '간단',
    minPlausibleMs: 140,
    parMs: 950,
    maxStageMs: 25_000,
  },
};

export const CHALLENGE_LIST: ChallengeId[] = [
  'fold_bill',
  'pull_tissue',
  'click_pen',
  'cap_pen',
  'swat_mosquito',
];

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
  CEREMONY_DRAW_DURATION_MS: 5000,
  CEREMONY_REVEAL_DURATION_MS: 1600,
  MAX_CEREMONY_STROKES: 10,
  MAX_POINTS_PER_STROKE: 80,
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
  const hash = hashString(`daily:${dailyKey}`);
  return CHALLENGE_LIST[hash % CHALLENGE_LIST.length];
}

export function getWeeklyRelayOrder(weeklyKey: string): ChallengeId[] {
  const arr = [...CHALLENGE_LIST];
  let seed = hashString(`weekly:${weeklyKey}`);
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface CeremonySummary {
  /** Primary headline shape (highest rarity among summoned shapes, or 'none') */
  shape: CeremonyShape;
  /** Unique summoned shapes in order of summoning */
  shapes: Array<Exclude<CeremonyShape, 'none'>>;
  /** Total valid strokes summoned (including repeats) */
  totalSummons: number;
  tier: CeremonyTier;
  /** Combined symbol string e.g. "🕶️👑⚡" */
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

  // Primary shape by highest drama priority
  const primary = [...unique].sort((a, b) => SHAPE_PRIORITY[b] - SHAPE_PRIORITY[a])[0];

  // Score: sum of unique item bonuses + combo bonus for multi-item synergy + small repeat hype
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

  // Single item evaluation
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

  // Multi-item combo evaluation!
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

  // 2-item combo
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

    if (expectedId === 'click_pen' && stage.actionCount < 3) {
      return { ok: false, code: 'INCOMPLETE_ACTION', message: '볼펜 3연타가 완료되지 않았습니다.' };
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

  const recognizedShapes = ceremonyStrokes.map((stroke) => recognizeCeremonyShape(stroke));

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
