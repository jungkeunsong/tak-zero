export type NudgePlayTab = 'daily_time_attack' | 'weekly_relay' | 'practice';

export interface PlayCounts {
  daily_time_attack: number;
  weekly_relay: number;
  practice: number;
}

export interface ModeNudge {
  id: string;
  targetTab: NudgePlayTab;
  badge: string;
  title: string;
  body: string;
  ctaLabel: string;
}

const COUNTS_KEY = 'takzero_mode_play_counts_v1';
const SHOWN_KEY = 'takzero_mode_nudges_shown_v1';

function loadPlayCounts(): PlayCounts {
  try {
    const raw = localStorage.getItem(COUNTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayCounts>;
      return {
        daily_time_attack: Number(parsed.daily_time_attack) || 0,
        weekly_relay: Number(parsed.weekly_relay) || 0,
        practice: Number(parsed.practice) || 0,
      };
    }
  } catch {
    // ignore storage restrictions
  }
  return { daily_time_attack: 0, weekly_relay: 0, practice: 0 };
}

function savePlayCounts(counts: PlayCounts): void {
  try {
    localStorage.setItem(COUNTS_KEY, JSON.stringify(counts));
  } catch {
    // ignore
  }
}

function loadShownIds(): Set<string> {
  try {
    const raw = localStorage.getItem(SHOWN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return new Set(parsed.filter((v): v is string => typeof v === 'string'));
      }
    }
  } catch {
    // ignore
  }
  return new Set();
}

function markShown(id: string): void {
  try {
    const shown = loadShownIds();
    shown.add(id);
    localStorage.setItem(SHOWN_KEY, JSON.stringify([...shown]));
  } catch {
    // ignore
  }
}

/**
 * Records a completed run for the given tab and returns a gentle cross-mode recommendation
 * nudge when the player reaches a natural milestone (without spamming every single round).
 */
export function recordPlayAndGetNudge(
  tab: NudgePlayTab,
  timeAttackHours: number = 3,
): ModeNudge | null {
  const counts = loadPlayCounts();
  counts[tab] += 1;
  savePlayCounts(counts);

  const shown = loadShownIds();
  const timeAttackLabel = timeAttackHours < 24 ? `${timeAttackHours}시간 타임어택` : '일간 타임어택';

  if (tab === 'daily_time_attack') {
    const n = counts.daily_time_attack;
    if (n === 5 && !shown.has('daily_5_to_weekly')) {
      markShown('daily_5_to_weekly');
      return {
        id: 'daily_5_to_weekly',
        targetTab: 'weekly_relay',
        badge: '🔥 5판 달성 추천',
        title: `${timeAttackLabel} 벌써 5판 클리어!`,
        body: '5개 종목을 연속으로 깨는 「주간 · 5종 릴레이」도 있어요~ 이번 주 종합 랭킹에도 도전해 보시겠어요?',
        ctaLabel: '주간 5종 릴레이 도전! →',
      };
    }
    if (n === 10 && counts.weekly_relay === 0 && !shown.has('daily_10_to_weekly')) {
      markShown('daily_10_to_weekly');
      return {
        id: 'daily_10_to_weekly',
        targetTab: 'weekly_relay',
        badge: '🏆 숨은 꿀잼 모드',
        title: '손이 완전 풀리셨는데요?!',
        body: '이번 주 5개 팩에서 뽑힌 5종목 연속 챌린지 「주간 · 5종 릴레이」로 한 번에 점수 뽑아보실래요?',
        ctaLabel: '5종 릴레이 가기 →',
      };
    }
    if (n === 12 && counts.practice === 0 && !shown.has('daily_12_to_practice')) {
      markShown('daily_12_to_practice');
      return {
        id: 'daily_12_to_practice',
        targetTab: 'practice',
        badge: '🎯 22종 도감 안내',
        title: '다른 종목들도 궁금하지 않으세요?',
        body: '편의점 간식·2단 콤보·하드 변형까지 총 22개 종목이 「22종 연습」에 준비돼 있어요~',
        ctaLabel: '22종 구경하러 가기 →',
      };
    }
  }

  if (tab === 'weekly_relay') {
    const n = counts.weekly_relay;
    if (n === 2 && !shown.has('weekly_2_to_practice')) {
      markShown('weekly_2_to_practice');
      return {
        id: 'weekly_2_to_practice',
        targetTab: 'practice',
        badge: '🎯 릴레이 2판 완주!',
        title: '주간 5종 릴레이 2판 완주 축하해요!',
        body: '책상·편의점·하드 변형까지 총 22개 종목을 골라 연습할 수 있는 「22종 연습」도 있어요~ 도전해 보실래요?',
        ctaLabel: '22종 연습 구경하기 →',
      };
    }
    if (n === 5 && !shown.has('weekly_5_to_daily')) {
      markShown('weekly_5_to_daily');
      return {
        id: 'weekly_5_to_daily',
        targetTab: 'daily_time_attack',
        badge: '⚡ 단판 스피드 추천',
        title: '릴레이 장인이시네요! 5판 완주!',
        body: `지금 열려 있는 「${timeAttackLabel}」에서 0.001초 단판 기록도 한 번 찍어보시겠어요?`,
        ctaLabel: `${timeAttackLabel} 도전! →`,
      };
    }
  }

  if (tab === 'practice') {
    const n = counts.practice;
    if (n === 5 && !shown.has('practice_5_to_daily')) {
      markShown('practice_5_to_daily');
      return {
        id: 'practice_5_to_daily',
        targetTab: 'daily_time_attack',
        badge: '⚡ 실전 랭킹 추천',
        title: '연습 5판으로 감 잡으셨죠?!',
        body: `이제 「${timeAttackLabel}」 공식 라운드에서 실제 랭킹에 이름을 올려보시겠어요?`,
        ctaLabel: '공식 타임어택 도전! →',
      };
    }
    if (n === 10 && !shown.has('practice_10_to_weekly')) {
      markShown('practice_10_to_weekly');
      return {
        id: 'practice_10_to_weekly',
        targetTab: 'weekly_relay',
        badge: '🏆 5종 릴레이 추천',
        title: '연습 10판 돌파! 실전 가볼까요?',
        body: '5개 테마 종목을 한 번에 이어 깨는 「주간 · 5종 릴레이」에도 도전해 보세요~',
        ctaLabel: '주간 5종 릴레이 도전! →',
      };
    }
  }

  return null;
}
