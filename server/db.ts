import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
import { getDailyPeriodInfo, getWeeklyPeriodInfo } from './periods.ts';

export interface RunSessionRow {
  id: string;
  mode: GameMode;
  challenges_json: string;
  period_key: string;
  started_at_ms: number;
  expires_at_ms: number;
  status: 'active' | 'completed' | 'expired';
}

export interface LeaderboardRowDto {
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

export type RecordRunOutcome =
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

export type PlayerAuthOutcome =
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

export function hashPlayerToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function hashPin(nicknameLower: string, pin: string): string {
  return crypto.createHash('sha256').update(`tak-zero-pin-v1:${nicknameLower}:${pin}`).digest('hex');
}

export class TakDatabase {
  public readonly db: DatabaseSync;

  constructor(dbPath: string, options?: { seedInitialData?: boolean; nowMs?: number; timeAttackHours?: number }) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();

    if (options?.seedInitialData !== false) {
      this.seedIfEmpty(options?.nowMs ?? Date.now(), options?.timeAttackHours);
    }
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS players (
        nickname_lower TEXT PRIMARY KEY,
        nickname TEXT NOT NULL,
        pin_hash TEXT NOT NULL,
        player_token_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS run_sessions (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL CHECK (mode IN ('daily_time_attack', 'weekly_relay')),
        challenges_json TEXT NOT NULL,
        period_key TEXT NOT NULL,
        started_at_ms INTEGER NOT NULL,
        expires_at_ms INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'expired'))
      );

      CREATE TABLE IF NOT EXISTS runs (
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
      );

      CREATE TABLE IF NOT EXISTS leaderboard_entries (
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
      );

      CREATE INDEX IF NOT EXISTS idx_lb_daily
        ON leaderboard_entries (mode, period_key, clear_time_ms ASC, ceremony_bonus DESC, updated_at ASC);

      CREATE INDEX IF NOT EXISTS idx_lb_weekly
        ON leaderboard_entries (mode, period_key, score DESC, clear_time_ms ASC, updated_at ASC);
    `);
  }

  private seedIfEmpty(nowMs: number, timeAttackHours?: number): void {
    const cnt = (this.db.prepare('SELECT COUNT(*) AS cnt FROM leaderboard_entries').get() as { cnt: number }).cnt;
    if (cnt > 0) return;

    const daily = getDailyPeriodInfo(nowMs, timeAttackHours);
    const weekly = getWeeklyPeriodInfo(nowMs);
    const todayChallenge = getDailyChallengeId(daily.periodKey);
    const prevChallenge = getDailyChallengeId(daily.previousPeriodKey);

    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO leaderboard_entries (
        player_token_hash, nickname, nickname_lower, mode, period_key, challenge_id,
        clear_time_ms, score, ceremony_shape, ceremony_tier, ceremony_symbol,
        ceremony_title, ceremony_quote, ceremony_bonus, run_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const nowIso = new Date(nowMs - 1000 * 60 * 14).toISOString();
    const prevIso = new Date(nowMs - 1000 * 60 * 60 * 28).toISOString();

    const dailySeeds: Array<{ nickname: string; ms: number; shapes: CeremonyShape[] }> = [
      { nickname: '방구석광속손', ms: 342, shapes: ['circle', 'crown', 'spiral'] },
      { nickname: '스톱워치파괴자', ms: 418, shapes: ['lightning', 'v_trophy'] },
      { nickname: '칼퇴각', ms: 486, shapes: ['crown', 'circle'] },
      { nickname: '볼펜장인', ms: 563, shapes: ['circle'] },
      { nickname: '월급루팡', ms: 691, shapes: ['v_trophy', 'slash'] },
      { nickname: '커피식기전에', ms: 845, shapes: ['slash'] },
    ];

    dailySeeds.forEach((s, idx) => {
      const tokenHash = hashPlayerToken(`demo-bot:${s.nickname}`);
      const cer = evaluateCeremonyShapes(s.shapes, s.ms);
      insert.run(
        tokenHash, s.nickname, s.nickname.toLowerCase(), 'daily_time_attack', daily.periodKey, todayChallenge,
        s.ms, 1200 + cer.bonusScore, cer.shape, cer.tier, cer.symbol,
        cer.title, cer.quote, cer.bonusScore, `seed-d-${idx}`, nowIso,
      );
      if (idx < 4) {
        const prevCer = evaluateCeremonyShapes(s.shapes, s.ms + 35);
        insert.run(
          tokenHash, s.nickname, s.nickname.toLowerCase(), 'daily_time_attack', daily.previousPeriodKey, prevChallenge,
          s.ms + 35, 1150 + prevCer.bonusScore, prevCer.shape, prevCer.tier, prevCer.symbol,
          prevCer.title, prevCer.quote, prevCer.bonusScore, `seed-pd-${idx}`, prevIso,
        );
      }
    });

    const weeklySeeds: Array<{ nickname: string; totalMs: number; score: number; shapes: CeremonyShape[] }> = [
      { nickname: '방구석광속손', totalMs: 2680, score: 7480, shapes: ['circle', 'crown', 'lightning', 'spiral'] },
      { nickname: '도형소환사', totalMs: 2940, score: 6920, shapes: ['lightning', 'crown', 'v_trophy'] },
      { nickname: '스톱워치파괴자', totalMs: 3210, score: 6410, shapes: ['crown', 'circle'] },
      { nickname: '모기헌터K', totalMs: 3650, score: 5890, shapes: ['v_trophy', 'circle'] },
      { nickname: '월급루팡', totalMs: 4120, score: 5340, shapes: ['v_trophy'] },
      { nickname: '느긋한고양이', totalMs: 4880, score: 4590, shapes: ['slash'] },
    ];

    weeklySeeds.forEach((s, idx) => {
      const tokenHash = hashPlayerToken(`demo-bot:${s.nickname}`);
      const cer = evaluateCeremonyShapes(s.shapes, Math.round(s.totalMs / 5));
      insert.run(
        tokenHash, s.nickname, s.nickname.toLowerCase(), 'weekly_relay', weekly.periodKey, null,
        s.totalMs, s.score, cer.shape, cer.tier, cer.symbol,
        cer.title, cer.quote, cer.bonusScore, `seed-w-${idx}`, nowIso,
      );
      if (idx < 4) {
        insert.run(
          tokenHash, s.nickname, s.nickname.toLowerCase(), 'weekly_relay', weekly.previousPeriodKey, null,
          s.totalMs + 180, s.score - 210, cer.shape, cer.tier, cer.symbol,
          cer.title, cer.quote, cer.bonusScore, `seed-pw-${idx}`, prevIso,
        );
      }
    });
  }

  public createSession(params: {
    id: string;
    mode: GameMode;
    challenges: ChallengeId[];
    periodKey: string;
    startedAtMs: number;
    expiresAtMs: number;
  }): void {
    this.db
      .prepare(
        `INSERT INTO run_sessions (id, mode, challenges_json, period_key, started_at_ms, expires_at_ms, status)
         VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      )
      .run(
        params.id,
        params.mode,
        JSON.stringify(params.challenges),
        params.periodKey,
        params.startedAtMs,
        params.expiresAtMs,
      );
  }

  public getSession(id: string): RunSessionRow | undefined {
    return this.db
      .prepare('SELECT id, mode, challenges_json, period_key, started_at_ms, expires_at_ms, status FROM run_sessions WHERE id = ?')
      .get(id) as RunSessionRow | undefined;
  }

  public markSessionCompleted(id: string): boolean {
    const res = this.db
      .prepare(`UPDATE run_sessions SET status = 'completed' WHERE id = ? AND status = 'active'`)
      .run(id);
    return Number(res.changes) === 1;
  }

  public isNicknameOwnedByAnother(params: {
    playerTokenHash: string;
    nickname: string;
    mode: GameMode;
    periodKey: string;
  }): boolean {
    const lower = params.nickname.toLowerCase();
    const row = this.db
      .prepare(
        `SELECT player_token_hash FROM leaderboard_entries
         WHERE nickname_lower = ? AND mode = ? AND period_key = ?`,
      )
      .get(lower, params.mode, params.periodKey) as { player_token_hash: string } | undefined;

    return Boolean(row && row.player_token_hash !== params.playerTokenHash);
  }

  public hasRegisteredPlayer(nickname: string): boolean {
    const row = this.db
      .prepare(`SELECT 1 AS ok FROM players WHERE nickname_lower = ?`)
      .get(nickname.toLowerCase()) as { ok: number } | undefined;
    return Boolean(row);
  }

  public authenticateOrRegisterPlayer(params: {
    nickname: string;
    pin: string;
    nowMs: number;
    timeAttackHours?: number;
  }): PlayerAuthOutcome {
    const lower = params.nickname.toLowerCase();
    const pinHash = hashPin(lower, params.pin);
    const nowIso = new Date(params.nowMs).toISOString();
    const dailyKey = getDailyPeriodInfo(params.nowMs, params.timeAttackHours).periodKey;
    const weeklyKey = getWeeklyPeriodInfo(params.nowMs).periodKey;

    const existing = this.db
      .prepare(`SELECT nickname, pin_hash, player_token_hash FROM players WHERE nickname_lower = ?`)
      .get(lower) as { nickname: string; pin_hash: string; player_token_hash: string } | undefined;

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
      this.db
        .prepare(`UPDATE players SET updated_at = ? WHERE nickname_lower = ?`)
        .run(nowIso, lower);
    } else {
      const legacy = this.db
        .prepare(`SELECT player_token_hash FROM leaderboard_entries WHERE nickname_lower = ? LIMIT 1`)
        .get(lower) as { player_token_hash: string } | undefined;

      accountHash = legacy?.player_token_hash ?? hashPlayerToken(`account:${crypto.randomUUID()}`);
      canonicalNickname = params.nickname;
      status = 'registered';

      this.db
        .prepare(
          `INSERT INTO players (nickname_lower, nickname, pin_hash, player_token_hash, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(lower, canonicalNickname, pinHash, accountHash, nowIso, nowIso);

      if (legacy) {
        this.db
          .prepare(`UPDATE leaderboard_entries SET player_token_hash = ? WHERE nickname_lower = ?`)
          .run(accountHash, lower);
      }
    }

    const dailyRow = this.db
      .prepare(
        `SELECT clear_time_ms FROM leaderboard_entries
         WHERE player_token_hash = ? AND mode = 'daily_time_attack' AND period_key = ?`,
      )
      .get(accountHash, dailyKey) as { clear_time_ms: number } | undefined;

    const weeklyRow = this.db
      .prepare(
        `SELECT score FROM leaderboard_entries
         WHERE player_token_hash = ? AND mode = 'weekly_relay' AND period_key = ?`,
      )
      .get(accountHash, weeklyKey) as { score: number } | undefined;

    return {
      ok: true,
      status,
      nickname: canonicalNickname,
      accountHash,
      dailyBestMs: dailyRow?.clear_time_ms ?? null,
      weeklyBestScore: weeklyRow?.score ?? null,
    };
  }

  public recordVerifiedRun(params: {
    runId: string;
    sessionId: string;
    playerTokenHash: string;
    nickname: string;
    periodKey: string;
    metrics: VerifiedDailyMetrics | VerifiedRelayMetrics;
    nowMs: number;
  }): RecordRunOutcome {
    const nowIso = new Date(params.nowMs).toISOString();
    const { runId, sessionId, playerTokenHash, nickname, periodKey, metrics } = params;
    const lower = nickname.toLowerCase();

    if (
      this.isNicknameOwnedByAnother({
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

    this.db
      .prepare(
        `INSERT INTO runs (
          id, session_id, player_token_hash, nickname, mode, period_key, challenge_id,
          clear_time_ms, score, ceremony_shape, ceremony_tier, ceremony_symbol,
          ceremony_title, ceremony_quote, ceremony_bonus, stage_times_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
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
      );

    const existing = this.db
      .prepare(
        `SELECT id, clear_time_ms, score
         FROM leaderboard_entries
         WHERE player_token_hash = ? AND mode = ? AND period_key = ?`,
      )
      .get(playerTokenHash, metrics.mode, periodKey) as
      | { id: number; clear_time_ms: number; score: number }
      | undefined;

    let isNewPersonalBest = false;

    if (!existing) {
      isNewPersonalBest = true;
      this.db
        .prepare(
          `INSERT INTO leaderboard_entries (
            player_token_hash, nickname, nickname_lower, mode, period_key, challenge_id,
            clear_time_ms, score, ceremony_shape, ceremony_tier, ceremony_symbol,
            ceremony_title, ceremony_quote, ceremony_bonus, run_id, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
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
        );
    } else {
      const isBetter =
        metrics.mode === 'daily_time_attack'
          ? clearTimeMs < existing.clear_time_ms
          : metrics.score > existing.score ||
            (metrics.score === existing.score && clearTimeMs < existing.clear_time_ms);

      if (isBetter) {
        isNewPersonalBest = true;
        this.db
          .prepare(
            `UPDATE leaderboard_entries
             SET nickname = ?, nickname_lower = ?, challenge_id = ?, clear_time_ms = ?, score = ?,
                 ceremony_shape = ?, ceremony_tier = ?, ceremony_symbol = ?,
                 ceremony_title = ?, ceremony_quote = ?, ceremony_bonus = ?,
                 run_id = ?, updated_at = ?
             WHERE id = ?`,
          )
          .run(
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
          );
      } else {
        // Still allow the owner to update their display nickname cleanly
        this.db
          .prepare(`UPDATE leaderboard_entries SET nickname = ?, nickname_lower = ? WHERE id = ?`)
          .run(nickname, lower, existing.id);
      }
    }

    const board = this.getLeaderboard(metrics.mode, periodKey, 500);
    const idx = board.findIndex((e) => e.nickname.toLowerCase() === lower);
    return {
      ok: true,
      isNewPersonalBest,
      rank: idx >= 0 ? idx + 1 : board.length,
      totalPlayers: board.length,
      periodKey,
    };
  }

  public getLeaderboard(mode: GameMode, periodKey: string, limit: number = 30): LeaderboardRowDto[] {
    const orderBy =
      mode === 'daily_time_attack'
        ? 'clear_time_ms ASC, ceremony_bonus DESC, updated_at ASC'
        : 'score DESC, clear_time_ms ASC, updated_at ASC';

    const rows = this.db
      .prepare(
        `SELECT nickname, mode, period_key, challenge_id, clear_time_ms, score,
                ceremony_shape, ceremony_tier, ceremony_symbol, ceremony_title, ceremony_quote,
                ceremony_bonus, updated_at
         FROM leaderboard_entries
         WHERE mode = ? AND period_key = ?
         ORDER BY ${orderBy}
         LIMIT ?`,
      )
      .all(mode, periodKey, limit) as Array<{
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
    }>;

    return rows.map((row, idx) => ({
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

  public close(): void {
    this.db.close();
  }
}
