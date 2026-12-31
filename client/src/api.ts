import type {
  CeremonyShape,
  CeremonyTier,
  ChallengeDef,
  ChallengeId,
  GameMode,
  StageRunPayload,
  StrokePoint,
  VerifiedDailyMetrics,
  VerifiedRelayMetrics,
} from '@shared/challenges';

export interface TodayResponse {
  serverTime: string;
  ceremonyIdleTimeoutMs: number;
  ceremonyMaxDrawTimeoutMs: number;
  daily: {
    periodKey: string;
    previousPeriodKey: string;
    label: string;
    previousLabel: string;
    nextResetAt: string;
    cycleHours?: number;
    challengeId: ChallengeId;
    challenge: ChallengeDef;
    previousChallengeId: ChallengeId;
    previousChallenge: ChallengeDef;
  };
  weekly: {
    periodKey: string;
    previousPeriodKey: string;
    label: string;
    previousLabel: string;
    nextResetAt: string;
    relayOrder: ChallengeId[];
    challenges: ChallengeDef[];
  };
}

export interface StartRunResponse {
  runId: string;
  mode: GameMode;
  periodKey: string;
  challenges: ChallengeId[];
  startedAtMs: number;
  ceremonyIdleTimeoutMs: number;
  ceremonyMaxDrawTimeoutMs: number;
}

export interface SubmitRunResponse {
  verified: boolean;
  runId: string;
  nickname: string;
  metrics: VerifiedDailyMetrics | VerifiedRelayMetrics;
  ranking: {
    isNewPersonalBest: boolean;
    rank: number;
    totalPlayers: number;
    periodKey: string;
  };
}

export interface LeaderboardEntryDto {
  rank: number;
  nickname: string;
  mode: GameMode;
  periodKey: string;
  challengeId: ChallengeId | null;
  clearTimeMs: number;
  score: number;
  ceremonyShape: CeremonyShape;
  ceremonyTier: CeremonyTier;
  ceremonySymbol: string;
  ceremonyTitle: string;
  ceremonyQuote: string;
  ceremonyBonus: number;
  updatedAt: string;
}

export interface LeaderboardResponse {
  mode: GameMode;
  scope: 'current' | 'previous';
  periodKey: string;
  periodLabel: string;
  cycleHours?: number | null;
  challengeId: ChallengeId | null;
  challengeTitle: string;
  nextResetAt: string;
  serverTime: string;
  entries: LeaderboardEntryDto[];
}

export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data.message || '서버 요청 처리 중 오류가 발생했습니다.',
      data.error || 'UNKNOWN_ERROR',
      res.status,
    );
  }
  return data as T;
}

export async function fetchToday(): Promise<TodayResponse> {
  const res = await fetch('/api/today');
  return parseJson<TodayResponse>(res);
}

export async function startRun(mode: GameMode): Promise<StartRunResponse> {
  const res = await fetch('/api/runs/start', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode }),
  });
  return parseJson<StartRunResponse>(res);
}

export interface AuthLoginResponse {
  ok: boolean;
  status: 'registered' | 'verified';
  nickname: string;
  dailyBestMs: number | null;
  weeklyBestScore: number | null;
}

export async function loginPlayer(payload: {
  nickname: string;
  pin: string;
}): Promise<AuthLoginResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<AuthLoginResponse>(res);
}

export async function submitRun(payload: {
  runId: string;
  nickname: string;
  pin?: string;
  playerToken: string;
  stages: StageRunPayload[];
  ceremonyStrokes: StrokePoint[][];
}): Promise<SubmitRunResponse> {
  const res = await fetch('/api/runs/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<SubmitRunResponse>(res);
}

export async function fetchLeaderboard(params: {
  mode: GameMode;
  scope?: 'current' | 'previous';
  limit?: number;
}): Promise<LeaderboardResponse> {
  const qs = new URLSearchParams({
    mode: params.mode,
    scope: params.scope ?? 'current',
    limit: String(params.limit ?? 30),
  });
  const res = await fetch(`/api/leaderboard?${qs.toString()}`);
  return parseJson<LeaderboardResponse>(res);
}
