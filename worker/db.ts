import {
  evaluateCeremonyShapes,
  getDailyChallengeId,
  type CeremonyShape,
  type CeremonyTier,
  type ChallengeId,
  type GameMode,
  type VerifiedDailyMetrics,
  type VerifiedRelayMetrics,
} from '../shared/challenges.ts';
import { getDailyPeriodInfo, getWeeklyPeriodInfo } from '../server/periods.ts';

export interface D1RunResult {
  success: boolean;
  meta?: {
    changes?: number;
  };
}

export interface D1AllResult<T> {
  results: T[];
  success: boolean;
}

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1AllResult<T>>;
  run(): Promise<D1RunResult>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]>;
}

export interface WorkerRunSessionRow {
  id: string;
  mode: GameMode;
  challenges_json: string;
  period_key: string;
  started_at_ms: number;
  expires_at_ms: number;
  status: 'active' | 'completed' | 'expired';
}

export interface WorkerLeaderboardRowDto {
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

export type WorkerRecordRunOutcome =
  | {
      ok: true;
      isNewPersonalBest: boolean;
      rank: number;
      totalPlayers: number;
      periodKey: string;
    }
  | {
      ok: false;
      code: 'NICKNAME_TAKEN';
      message: string;
    };

export type WorkerPlayerAuthOutcome =
  | {
      ok: true;
      status: 'registered' | 'verified';
      nickname: string;
      accountHash: string;
      dailyBestMs: number | null;
      weeklyBestScore: number | null;
    }
  | {
      ok: false;
      code: 'INVALID_PIN';
      message: string;
    };

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPin(nicknameLower: string, pin: string): Promise<string> {
  return sha256Hex(`tak-zero-pin-v1:${nicknameLower}:${pin}`);
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS players (
    nickname_lower TEXT PRIMARY KEY,
    nickname TEXT NOT NULL,
    pin_hash TEXT NOT NULL,
    player_token_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS run_sessions (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL CHECK (mode IN ('daily_time_attack', 'weekly_relay')),
    challenges_json TEXT NOT NULL,
    period_key TEXT NOT NULL,
    started_at_ms INTEGER NOT NULL,
    expires_at_ms INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'expired'))
  )`,
  `CREATE TABLE IF NOT EXISTS runs (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    player_token_hash TEXT NOT NULL,
    nickname TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('daily_time_attack', 'weekly_relay')),
    period_key TEXT NOT NULL,
    challenge_id TEXT,
    clear_time_ms INTEGER NOT NULL,
    score INTEGER NOT NULL,
    ceremony_shape TEXT NOT NULL,
    ceremony_tier TEXT NOT NULL,
    ceremony_symbol TEXT NOT NULL,
    ceremony_title TEXT NOT NULL,
    ceremony_quote TEXT NOT NULL,
    ceremony_bonus INTEGER NOT NULL,
    stage_times_json TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS leaderboard_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    player_token_hash TEXT NOT NULL,
    nickname TEXT NOT NULL,
    nickname_lower TEXT NOT NULL,
    mode TEXT NOT NULL CHECK (mode IN ('daily_time_attack', 'weekly_relay')),
    period_key TEXT NOT NULL,
    challenge_id TEXT,
    clear_time_ms INTEGER NOT NULL,
    score INTEGER NOT NULL,
    ceremony_shape TEXT NOT NULL,
    ceremony_tier TEXT NOT NULL,
    ceremony_symbol TEXT NOT NULL,
    ceremony_title TEXT NOT NULL,
    ceremony_quote TEXT NOT NULL,
    ceremony_bonus INTEGER NOT NULL,
    run_id TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(player_token_hash, mode, period_key),
    UNIQUE(nickname_lower, mode, period_key)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_lb_daily
    ON leaderboard_entries (mode, period_key, clear_time_ms ASC, ceremony_bonus DESC, updated_at ASC)`,
  `CREATE INDEX IF NOT EXISTS idx_lb_weekly
    ON leaderboard_entries (mode, period_key, score DESC, clear_time_ms ASC, updated_at ASC)`,
];

const initializedDbs = new WeakMap<object, Promise<void>>();

export class D1TakDatabase {
  private readonly db: D1DatabaseLike;

  constructor(db: D1DatabaseLike) {
    this.db = db;
  }

  public async ensureReady(options: { seedDemo: boolean; nowMs: number; timeAttackHours?: number }): Promise<void> {
    let initPromise = initializedDbs.get(this.db as unknown as object);
    if (!initPromise) {
      initPromise = (async () => {
        await this.db.batch(SCHEMA_STATEMENTS.map((sql) => this.db.prepare(sql)));
        if (options.seedDemo) {
          await this.seedIfEmpty(options.nowMs, options.timeAttackHours);
        }
      })().catch((err) => {
        initializedDbs.delete(this.db as unknown as object);
        throw err;
      });
      initializedDbs.set(this.db as unknown as object, initPromise);
    }
    await initPromise;
  }

  private async seedIfEmpty(nowMs: number, timeAttackHours?: number): Promise<void> {
    const countRow = await this.db
      .prepare('SELECT COUNT(*) AS cnt FROM leaderboard_entries')
      .first<{ cnt: number }>();
    if ((countRow?.cnt ?? 0) > 0) return;

    const daily = getDailyPeriodInfo(nowMs, timeAttackHours);
    const weekly = getWeeklyPeriodInfo(nowMs);
    const todayChallenge = getDailyChallengeId(daily.periodKey);
    const prevChallenge = getDailyChallengeId(daily.previousPeriodKey);

    const insertSql = `
      INSERT OR IGNORE INTO leaderboard_entries (
        player_token_hash, nickname, nickname_lower, mode, period_key, challenge_id,
        clear_time_ms, score, ceremony_shape, ceremony_tier, ceremony_symbol,
        ceremony_title, ceremony_quote, ceremony_bonus, run_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const nowIso = new Date(nowMs - 1000 * 60 * 14).toISOString();
    const prevIso = new Date(nowMs - 1000 * 60 * 60 * 28).toISOString();
    const stmts: D1PreparedStatementLike[] = [];

    const dailySeeds: Array<{ nickname: string; ms: number; shapes: CeremonyShape[] }> = [
      { nickname: '방구석광속손', ms: 342, shapes: ['circle', 'crown', 'spiral'] },
      { nickname: '스톱워치파괴자', ms: 418, shapes: ['lightning', 'v_trophy'] },
      { nickname: '칼퇴각', ms: 486, shapes: ['crown', 'circle'] },
      { nickname: '볼펜장인', ms: 563, shapes: ['circle'] },
      { nickname: '월급루팡', ms: 691, shapes: ['v_trophy', 'slash'] },
      { nickname: '커피식기전에', ms: 845, shapes: ['slash'] },
    ];

    for (let idx = 0; idx < dailySeeds.length; idx++) {
      const s = dailySeeds[idx];
      const tokenHash = await sha256Hex(`demo-bot:${s.nickname}`);
      const cer = evaluateCeremonyShapes(s.shapes, s.ms);
      stmts.push(
        this.db.prepare(insertSql).bind(
          tokenHash, s.nickname, s.nickname.toLowerCase(), 'daily_time_attack', daily.periodKey, todayChallenge,
          s.ms, 1200 + cer.bonusScore, cer.shape, cer.tier, cer.symbol,
          cer.title, cer.quote, cer.bonusScore, `seed-d-${idx}`, nowIso,
        ),
      );
      if (idx < 4) {
        const prevCer = evaluateCeremonyShapes(s.shapes, s.ms + 35);
        stmts.push(
          this.db.prepare(insertSql).bind(
            tokenHash, s.nickname, s.nickname.toLowerCase(), 'daily_time_attack', daily.previousPeriodKey, prevChallenge,
            s.ms + 35, 1150 + prevCer.bonusScore, prevCer.shape, prevCer.tier, prevCer.symbol,
            prevCer.title, prevCer.quote, prevCer.bonusScore, `seed-pd-${idx}`, prevIso,
          ),
        );
      }
    }

    const weeklySeeds: Array<{ nickname: string; totalMs: number; score: number; shapes: CeremonyShape[] }> = [
      { nickname: '방구석광속손', totalMs: 2680, score: 7480, shapes: ['circle', 'crown', 'lightning', 'spiral'] },
      { nickname: '도형소환사', totalMs: 2940, score: 6920, shapes: ['lightning', 'crown', 'v_trophy'] },
      { nickname: '스톱워치파괴자', totalMs: 3210, score: 6410, shapes: ['crown', 'circle'] },
      { nickname: '모기헌터K', totalMs: 3650, score: 5890, shapes: ['v_trophy', 'circle'] },
      { nickname: '월급루팡', totalMs: 4120, score: 5340, shapes: ['v_trophy'] },
      { nickname: '느긋한고양이', totalMs: 4880, score: 4590, shapes: ['slash'] },
    ];

    for (let idx = 0; idx < weeklySeeds.length; idx++) {
      const s = weeklySeeds[idx];
      const tokenHash = await sha256Hex(`demo-bot:${s.nickname}`);
      const cer = evaluateCeremonyShapes(s.shapes, Math.round(s.totalMs / 5));
      stmts.push(
        this.db.prepare(insertSql).bind(
          tokenHash, s.nickname, s.nickname.toLowerCase(), 'weekly_relay', weekly.periodKey, null,
          s.totalMs, s.score, cer.shape, cer.tier, cer.symbol,
          cer.title, cer.quote, cer.bonusScore, `seed-w-${idx}`, nowIso,
        ),
      );
      if (idx < 4) {
        stmts.push(
          this.db.prepare(insertSql).bind(
            tokenHash, s.nickname, s.nickname.toLowerCase(), 'weekly_relay', weekly.previousPeriodKey, null,
            s.totalMs + 180, s.score - 210, cer.shape, cer.tier, cer.symbol,
            cer.title, cer.quote, cer.bonusScore, `seed-pw-${idx}`, prevIso,
          ),
        );
      }
    }

    if (stmts.length > 0) {
      await this.db.batch(stmts);
    }
  }

  public async createSession(params: {
    id: string;
    mode: GameMode;
    challenges: ChallengeId[];
    periodKey: string;
    startedAtMs: number;
    expiresAtMs: number;
  }): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO run_sessions (id, mode, challenges_json, period_key, started_at_ms, expires_at_ms, status)
         VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      )
      .bind(
        params.id,
        params.mode,
        JSON.stringify(params.challenges),
        params.periodKey,
        params.startedAtMs,
        params.expiresAtMs,
      )
      .run();
  }

  public async getSession(id: string): Promise<WorkerRunSessionRow | null> {
    return this.db
      .prepare('SELECT id, mode, challenges_json, period_key, started_at_ms, expires_at_ms, status FROM run_sessions WHERE id = ?')
      .bind(id)
      .first<WorkerRunSessionRow>();
  }

  public async markSessionCompleted(id: string): Promise<boolean> {
    const res = await this.db
      .prepare(`UPDATE run_sessions SET status = 'completed' WHERE id = ? AND status = 'active'`)
      .bind(id)
      .run();
    return Number(res.meta?.changes ?? 0) === 1;
  }

  public async isNicknameOwnedByAnother(params: {
    playerTokenHash: string;
    nickname: string;
    mode: GameMode;
    periodKey: string;
  }): Promise<boolean> {
    const lower = params.nickname.toLowerCase();
    const row = await this.db
      .prepare(
        `SELECT player_token_hash FROM leaderboard_entries
         WHERE nickname_lower = ? AND mode = ? AND period_key = ?`,
      )
      .bind(lower, params.mode, params.periodKey)
      .first<{ player_token_hash: string }>();

    return Boolean(row && row.player_token_hash !== params.playerTokenHash);
  }

  public async hasRegisteredPlayer(nickname: string): Promise<boolean> {
    const row = await this.db
      .prepare(`SELECT 1 AS ok FROM players WHERE nickname_lower = ?`)
      .bind(nickname.toLowerCase())
      .first<{ ok: number }>();
    return Boolean(row);
  }

  public async authenticateOrRegisterPlayer(params: {
    nickname: string;
    pin: string;
    nowMs: number;
    timeAttackHours?: number;
  }): Promise<WorkerPlayerAuthOutcome> {
    const lower = params.nickname.toLowerCase();
    const pinHash = await hashPin(lower, params.pin);
    const nowIso = new Date(params.nowMs).toISOString();
    const dailyKey = getDailyPeriodInfo(params.nowMs, params.timeAttackHours).periodKey;
    const weeklyKey = getWeeklyPeriodInfo(params.nowMs).periodKey;

    const existing = await this.db
      .prepare(`SELECT nickname, pin_hash, player_token_hash FROM players WHERE nickname_lower = ?`)
      .bind(lower)
      .first<{ nickname: string; pin_hash: string; player_token_hash: string }>();

    let status: 'registered' | 'verified';
    let canonicalNickname: string;
    let accountHash: string;

    if (existing) {
      if (existing.pin_hash !== pinHash) {
        return {
          ok: false,
          code: 'INVALID_PIN',
          message: '이미 등록된 닉네임입니다. 본인이라면 4자리 PIN 번호를 정확히 입력해주세요.',
        };
      }
      status = 'verified';
      canonicalNickname = existing.nickname;
      accountHash = existing.player_token_hash;
      await this.db
        .prepare(`UPDATE players SET updated_at = ? WHERE nickname_lower = ?`)
        .bind(nowIso, lower)
        .run();
    } else {
      const legacy = await this.db
        .prepare(`SELECT player_token_hash FROM leaderboard_entries WHERE nickname_lower = ? LIMIT 1`)
        .bind(lower)
        .first<{ player_token_hash: string }>();

      accountHash = legacy?.player_token_hash ?? (await sha256Hex(`account:${crypto.randomUUID()}`));
      canonicalNickname = params.nickname;
      status = 'registered';

      await this.db
        .prepare(
          `INSERT INTO players (nickname_lower, nickname, pin_hash, player_token_hash, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(lower, canonicalNickname, pinHash, accountHash, nowIso, nowIso)
        .run();

      if (legacy) {
        await this.db
          .prepare(`UPDATE leaderboard_entries SET player_token_hash = ? WHERE nickname_lower = ?`)
          .bind(accountHash, lower)
          .run();
      }
    }

    const dailyRow = await this.db
      .prepare(
        `SELECT clear_time_ms FROM leaderboard_entries
         WHERE player_token_hash = ? AND mode = 'daily_time_attack' AND period_key = ?`,
      )
      .bind(accountHash, dailyKey)
      .first<{ clear_time_ms: number }>();

    const weeklyRow = await this.db
      .prepare(
        `SELECT score FROM leaderboard_entries
         WHERE player_token_hash = ? AND mode = 'weekly_relay' AND period_key = ?`,
      )
      .bind(accountHash, weeklyKey)
      .first<{ score: number }>();

    return {
      ok: true,
      status,
      nickname: canonicalNickname,
      accountHash,
      dailyBestMs: dailyRow?.clear_time_ms ?? null,
      weeklyBestScore: weeklyRow?.score ?? null,
    };
  }

  public async recordVerifiedRun(params: {
    runId: string;
    sessionId: string;
    playerTokenHash: string;
    nickname: string;
    periodKey: string;
    metrics: VerifiedDailyMetrics | VerifiedRelayMetrics;
    nowMs: number;
  }): Promise<WorkerRecordRunOutcome> {
    const nowIso = new Date(params.nowMs).toISOString();
    const { runId, sessionId, playerTokenHash, nickname, periodKey, metrics } = params;
    const lower = nickname.toLowerCase();

    if (
      await this.isNicknameOwnedByAnother({
        playerTokenHash,
        nickname,
        mode: metrics.mode,
        periodKey,
      })
    ) {
      return {
        ok: false,
        code: 'NICKNAME_TAKEN',
        message: '이미 다른 플레이어가 사용 중인 닉네임입니다. 다른 닉네임을 입력해주세요.',
      };
    }

    const clearTimeMs = metrics.mode === 'daily_time_attack' ? metrics.clearTimeMs : metrics.totalTimeMs;
    const challengeId = metrics.mode === 'daily_time_attack' ? metrics.challengeId : null;
    const stageTimesJson = metrics.mode === 'weekly_relay' ? JSON.stringify(metrics.stageTimesMs) : null;

    await this.db
      .prepare(
        `INSERT INTO runs (
          id, session_id, player_token_hash, nickname, mode, period_key, challenge_id,
          clear_time_ms, score, ceremony_shape, ceremony_tier, ceremony_symbol,
          ceremony_title, ceremony_quote, ceremony_bonus, stage_times_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        runId,
        sessionId,
        playerTokenHash,
        nickname,
        metrics.mode,
        periodKey,
        challengeId,
        clearTimeMs,
        metrics.score,
        metrics.ceremony.shape,
        metrics.ceremony.tier,
        metrics.ceremony.symbol,
        metrics.ceremony.title,
        metrics.ceremony.quote,
        metrics.ceremony.bonusScore,
        stageTimesJson,
        nowIso,
      )
      .run();

    const existing = await this.db
      .prepare(
        `SELECT id, clear_time_ms, score
         FROM leaderboard_entries
         WHERE player_token_hash = ? AND mode = ? AND period_key = ?`,
      )
      .bind(playerTokenHash, metrics.mode, periodKey)
      .first<{ id: number; clear_time_ms: number; score: number }>();

    let isNewPersonalBest = false;

    if (!existing) {
      isNewPersonalBest = true;
      await this.db
        .prepare(
          `INSERT INTO leaderboard_entries (
            player_token_hash, nickname, nickname_lower, mode, period_key, challenge_id,
            clear_time_ms, score, ceremony_shape, ceremony_tier, ceremony_symbol,
            ceremony_title, ceremony_quote, ceremony_bonus, run_id, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          playerTokenHash,
          nickname,
          lower,
          metrics.mode,
          periodKey,
          challengeId,
          clearTimeMs,
          metrics.score,
          metrics.ceremony.shape,
          metrics.ceremony.tier,
          metrics.ceremony.symbol,
          metrics.ceremony.title,
          metrics.ceremony.quote,
          metrics.ceremony.bonusScore,
          runId,
          nowIso,
        )
        .run();
    } else {
      const isBetter =
        metrics.mode === 'daily_time_attack'
          ? clearTimeMs < existing.clear_time_ms
          : metrics.score > existing.score ||
            (metrics.score === existing.score && clearTimeMs < existing.clear_time_ms);

      if (isBetter) {
        isNewPersonalBest = true;
        await this.db
          .prepare(
            `UPDATE leaderboard_entries
             SET nickname = ?, nickname_lower = ?, challenge_id = ?, clear_time_ms = ?, score = ?,
                 ceremony_shape = ?, ceremony_tier = ?, ceremony_symbol = ?,
                 ceremony_title = ?, ceremony_quote = ?, ceremony_bonus = ?,
                 run_id = ?, updated_at = ?
             WHERE id = ?`,
          )
          .bind(
            nickname,
            lower,
            challengeId,
            clearTimeMs,
            metrics.score,
            metrics.ceremony.shape,
            metrics.ceremony.tier,
            metrics.ceremony.symbol,
            metrics.ceremony.title,
            metrics.ceremony.quote,
            metrics.ceremony.bonusScore,
            runId,
            nowIso,
            existing.id,
          )
          .run();
      } else {
        await this.db
          .prepare(`UPDATE leaderboard_entries SET nickname = ?, nickname_lower = ? WHERE id = ?`)
          .bind(nickname, lower, existing.id)
          .run();
      }
    }

    const board = await this.getLeaderboard(metrics.mode, periodKey, 500);
    const idx = board.findIndex((e) => e.nickname.toLowerCase() === lower);
    return {
      ok: true,
      isNewPersonalBest,
      rank: idx >= 0 ? idx + 1 : board.length,
      totalPlayers: board.length,
      periodKey,
    };
  }

  public async getLeaderboard(mode: GameMode, periodKey: string, limit: number = 30): Promise<WorkerLeaderboardRowDto[]> {
    const orderBy =
      mode === 'daily_time_attack'
        ? 'clear_time_ms ASC, ceremony_bonus DESC, updated_at ASC'
        : 'score DESC, clear_time_ms ASC, updated_at ASC';

    const { results } = await this.db
      .prepare(
        `SELECT nickname, mode, period_key, challenge_id, clear_time_ms, score,
                ceremony_shape, ceremony_tier, ceremony_symbol, ceremony_title, ceremony_quote,
                ceremony_bonus, updated_at
         FROM leaderboard_entries
         WHERE mode = ? AND period_key = ?
         ORDER BY ${orderBy}
         LIMIT ?`,
      )
      .bind(mode, periodKey, limit)
      .all<{
        nickname: string;
        mode: GameMode;
        period_key: string;
        challenge_id: ChallengeId | null;
        clear_time_ms: number;
        score: number;
        ceremony_shape: CeremonyShape;
        ceremony_tier: CeremonyTier;
        ceremony_symbol: string;
        ceremony_title: string;
        ceremony_quote: string;
        ceremony_bonus: number;
        updated_at: string;
      }>();

    return results.map((row, idx) => ({
      rank: idx + 1,
      nickname: row.nickname,
      mode: row.mode,
      periodKey: row.period_key,
      challengeId: row.challenge_id,
      clearTimeMs: row.clear_time_ms,
      score: row.score,
      ceremonyShape: row.ceremony_shape,
      ceremonyTier: row.ceremony_tier,
      ceremonySymbol: row.ceremony_symbol,
      ceremonyTitle: row.ceremony_title,
      ceremonyQuote: row.ceremony_quote,
      ceremonyBonus: row.ceremony_bonus,
      updatedAt: row.updated_at,
    }));
  }
}
