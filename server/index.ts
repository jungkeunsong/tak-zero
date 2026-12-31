import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  CHALLENGES,
  TAK_CONFIG,
  containsProfanity,
  getDailyChallengeId,
  getWeeklyRelayOrder,
  verifySubmission,
  type ChallengeId,
  type GameMode,
  type StageRunPayload,
} from '../shared/challenges.ts';
import { TakDatabase, hashPlayerToken } from './db.ts';
import { getDailyPeriodInfo, getWeeklyPeriodInfo, normalizeTimeAttackHours } from './periods.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface CreateAppOptions {
  dbPath?: string;
  seedInitialData?: boolean;
  corsOrigins?: string[];
  timeAttackHours?: number;
  nowProvider?: () => number;
}

function isValidMode(v: unknown): v is GameMode {
  return v === 'daily_time_attack' || v === 'weekly_relay';
}

function sanitizeNickname(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2 || trimmed.length > 16) return null;
  if (!/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9 _-]+$/.test(trimmed)) return null;
  return trimmed;
}

function sanitizePlayerToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 12 || trimmed.length > 128) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) return null;
  return trimmed;
}

function sanitizePin(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) return null;
  return trimmed;
}

export function createApp(options: CreateAppOptions = {}) {
  const dbPath = options.dbPath ?? process.env.DB_PATH ?? path.resolve(__dirname, '../data/tak-zero.sqlite');
  const seedInitialData =
    options.seedInitialData !== undefined
      ? options.seedInitialData
      : process.env.SEED_DEMO !== 'false';
  const timeAttackHours = normalizeTimeAttackHours(options.timeAttackHours ?? process.env.TIME_ATTACK_HOURS);
  const now = options.nowProvider ?? (() => Date.now());
  const db = new TakDatabase(dbPath, {
    seedInitialData,
    nowMs: now(),
    timeAttackHours,
  });

  const configuredOrigins =
    options.corsOrigins ??
    (process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
      : []);

  const app = express();
  app.set('trust proxy', 1);
  app.use(
    cors(
      configuredOrigins.length > 0
        ? {
            origin: (origin, cb) => {
              if (!origin || configuredOrigins.includes(origin)) {
                cb(null, true);
              } else {
                cb(new Error('Not allowed by CORS'));
              }
            },
          }
        : undefined,
    ),
  );
  app.use(express.json({ limit: '160kb' }));

  const rateBuckets = new Map<string, number[]>();
  function allowRate(key: string, maxReq: number, windowMs: number): boolean {
    const currentMs = now();
    const list = (rateBuckets.get(key) ?? []).filter((ts) => currentMs - ts < windowMs);
    if (list.length >= maxReq) {
      rateBuckets.set(key, list);
      return false;
    }
    list.push(currentMs);
    rateBuckets.set(key, list);
    return true;
  }

  app.get('/api/health', (_req, res) => {
    const currentMs = now();
    res.json({
      ok: true,
      serverTime: new Date(currentMs).toISOString(),
      seedDemo: seedInitialData,
      timeAttackHours,
    });
  });

  app.get('/api/today', (_req, res) => {
    const currentMs = now();
    const daily = getDailyPeriodInfo(currentMs, timeAttackHours);
    const weekly = getWeeklyPeriodInfo(currentMs);
    const dailyChallengeId = getDailyChallengeId(daily.periodKey);
    const prevDailyChallengeId = getDailyChallengeId(daily.previousPeriodKey);
    const weeklyRelayOrder = getWeeklyRelayOrder(weekly.periodKey);

    res.json({
      serverTime: new Date(currentMs).toISOString(),
      ceremonyIdleTimeoutMs: TAK_CONFIG.CEREMONY_IDLE_TIMEOUT_MS,
      ceremonyMaxDrawTimeoutMs: TAK_CONFIG.CEREMONY_MAX_DRAW_TIMEOUT_MS,
      daily: {
        ...daily,
        challengeId: dailyChallengeId,
        challenge: CHALLENGES[dailyChallengeId],
        previousChallengeId: prevDailyChallengeId,
        previousChallenge: CHALLENGES[prevDailyChallengeId],
      },
      weekly: {
        ...weekly,
        relayOrder: weeklyRelayOrder,
        challenges: weeklyRelayOrder.map((id) => CHALLENGES[id]),
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip ?? 'local';
    if (!allowRate(`auth:${ip}`, 30, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: '인증 시도가 너무 많습니다. 잠시 후 다시 시도해주세요.' });
      return;
    }

    const nickname = sanitizeNickname(req.body?.nickname);
    if (!nickname) {
      res.status(400).json({
        error: 'INVALID_NICKNAME',
        message: '닉네임은 2~16자의 한글, 영문, 숫자, 공백, _, -만 가능합니다.',
      });
      return;
    }

    if (containsProfanity(nickname)) {
      res.status(400).json({
        error: 'INAPPROPRIATE_NICKNAME',
        message: '사용할 수 없는 단어가 포함된 닉네임입니다. 다른 닉네임을 입력해주세요.',
      });
      return;
    }

    const pin = sanitizePin(req.body?.pin);
    if (!pin) {
      res.status(400).json({
        error: 'INVALID_PIN_FORMAT',
        message: '본인 확인용 4자리 숫자 PIN (예: 1234)을 입력해주세요.',
      });
      return;
    }

    const auth = db.authenticateOrRegisterPlayer({
      nickname,
      pin,
      nowMs: now(),
      timeAttackHours,
    });

    if (!auth.ok) {
      res.status(401).json({ error: auth.code, message: auth.message });
      return;
    }

    res.json({
      ok: true,
      status: auth.status,
      nickname: auth.nickname,
      dailyBestMs: auth.dailyBestMs,
      weeklyBestScore: auth.weeklyBestScore,
    });
  });

  app.post('/api/runs/start', (req, res) => {
    const ip = req.ip ?? 'local';
    if (!allowRate(`start:${ip}`, 90, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: '너무 빠르게 요청하고 있습니다. 잠시 후 시도해주세요.' });
      return;
    }

    const mode = req.body?.mode;
    if (!isValidMode(mode)) {
      res.status(400).json({ error: 'INVALID_MODE', message: '지원하지 않는 모드입니다.' });
      return;
    }

    const currentMs = now();
    const daily = getDailyPeriodInfo(currentMs, timeAttackHours);
    const weekly = getWeeklyPeriodInfo(currentMs);

    const periodKey = mode === 'daily_time_attack' ? daily.periodKey : weekly.periodKey;
    const challenges: ChallengeId[] =
      mode === 'daily_time_attack'
        ? [getDailyChallengeId(daily.periodKey)]
        : getWeeklyRelayOrder(weekly.periodKey);

    const runId = crypto.randomUUID();
    const expiresAtMs = currentMs + 5 * 60 * 1000;

    db.createSession({
      id: runId,
      mode,
      challenges,
      periodKey,
      startedAtMs: currentMs,
      expiresAtMs,
    });

    res.status(201).json({
      runId,
      mode,
      periodKey,
      challenges,
      startedAtMs: currentMs,
      ceremonyIdleTimeoutMs: TAK_CONFIG.CEREMONY_IDLE_TIMEOUT_MS,
      ceremonyMaxDrawTimeoutMs: TAK_CONFIG.CEREMONY_MAX_DRAW_TIMEOUT_MS,
    });
  });

  app.post('/api/runs/submit', (req, res) => {
    const ip = req.ip ?? 'local';
    if (!allowRate(`submit:${ip}`, 45, 60_000)) {
      res.status(429).json({ error: 'RATE_LIMITED', message: '제출 요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' });
      return;
    }

    const { runId, nickname: rawNickname, pin: rawPin, playerToken: rawToken, stages, ceremonyStrokes, ceremonyStroke } =
      req.body ?? {};
    if (typeof runId !== 'string' || !runId) {
      res.status(400).json({ error: 'MISSING_RUN_ID', message: '세션 ID가 필요합니다.' });
      return;
    }

    const nickname = sanitizeNickname(rawNickname);
    if (!nickname) {
      res.status(400).json({
        error: 'INVALID_NICKNAME',
        message: '닉네임은 2~16자의 한글, 영문, 숫자, 공백, _, -만 가능합니다.',
      });
      return;
    }

    if (containsProfanity(nickname)) {
      res.status(400).json({
        error: 'INAPPROPRIATE_NICKNAME',
        message: '사용할 수 없는 단어가 포함된 닉네임입니다. 다른 닉네임을 입력해주세요.',
      });
      return;
    }

    const playerToken = sanitizePlayerToken(rawToken);
    if (!playerToken) {
      res.status(400).json({
        error: 'INVALID_PLAYER_TOKEN',
        message: '기기 식별 토큰이 유효하지 않습니다. 새로고침 후 다시 시도해주세요.',
      });
      return;
    }

    const session = db.getSession(runId);
    if (!session) {
      res.status(404).json({ error: 'RUN_NOT_FOUND', message: '유효하지 않은 게임 세션입니다.' });
      return;
    }

    if (session.status !== 'active') {
      res.status(409).json({ error: 'RUN_ALREADY_SUBMITTED', message: '이미 등록된 플레이 기록입니다.' });
      return;
    }

    const currentMs = now();
    if (currentMs > session.expires_at_ms) {
      res.status(410).json({ error: 'RUN_EXPIRED', message: '세션 유효 시간이 만료되었습니다.' });
      return;
    }

    let effectiveTokenHash = hashPlayerToken(playerToken);
    let canonicalNickname = nickname;

    if (rawPin !== undefined && rawPin !== null && String(rawPin).trim() !== '') {
      const pin = sanitizePin(rawPin);
      if (!pin) {
        res.status(400).json({
          error: 'INVALID_PIN_FORMAT',
          message: '본인 확인용 4자리 숫자 PIN (예: 1234)을 입력해주세요.',
        });
        return;
      }
      const auth = db.authenticateOrRegisterPlayer({
        nickname,
        pin,
        nowMs: currentMs,
        timeAttackHours,
      });
      if (!auth.ok) {
        res.status(401).json({ error: auth.code, message: auth.message });
        return;
      }
      effectiveTokenHash = auth.accountHash;
      canonicalNickname = auth.nickname;
    } else if (db.hasRegisteredPlayer(nickname)) {
      res.status(401).json({
        error: 'PIN_REQUIRED',
        message: '4자리 PIN으로 보호된 닉네임입니다. PIN 번호를 입력해주세요.',
      });
      return;
    }

    // Check nickname ownership BEFORE completing session so user can immediately retry with a different nickname!
    if (
      db.isNicknameOwnedByAnother({
        playerTokenHash: effectiveTokenHash,
        nickname: canonicalNickname,
        mode: session.mode,
        periodKey: session.period_key,
      })
    ) {
      res.status(409).json({
        error: 'NICKNAME_TAKEN',
        message: '이미 다른 플레이어가 사용 중인 닉네임입니다. 다른 닉네임을 입력해주세요.',
      });
      return;
    }

    const expectedChallenges = JSON.parse(session.challenges_json) as ChallengeId[];
    const serverElapsedMs = Math.max(0, currentMs - session.started_at_ms);

    const normalizedStrokes = Array.isArray(ceremonyStrokes)
      ? ceremonyStrokes
      : Array.isArray(ceremonyStroke) && ceremonyStroke.length > 0
        ? [ceremonyStroke]
        : [];

    const verification = verifySubmission({
      mode: session.mode,
      expectedChallenges,
      stages: stages as StageRunPayload[],
      ceremonyStrokes: normalizedStrokes,
      serverElapsedMs,
    });

    if (!verification.ok) {
      res.status(400).json({ error: verification.code, message: verification.message });
      return;
    }

    if (!db.markSessionCompleted(runId)) {
      res.status(409).json({ error: 'RUN_ALREADY_SUBMITTED', message: '이미 등록된 플레이 기록입니다.' });
      return;
    }

    const savedRunId = crypto.randomUUID();
    const recorded = db.recordVerifiedRun({
      runId: savedRunId,
      sessionId: runId,
      playerTokenHash: effectiveTokenHash,
      nickname: canonicalNickname,
      periodKey: session.period_key,
      metrics: verification.metrics,
      nowMs: currentMs,
    });

    if (!recorded.ok) {
      res.status(409).json({ error: recorded.code, message: recorded.message });
      return;
    }

    res.status(201).json({
      verified: true,
      runId: savedRunId,
      nickname: canonicalNickname,
      metrics: verification.metrics,
      ranking: {
        isNewPersonalBest: recorded.isNewPersonalBest,
        rank: recorded.rank,
        totalPlayers: recorded.totalPlayers,
        periodKey: recorded.periodKey,
      },
    });
  });

  app.get('/api/leaderboard', (req, res) => {
    const modeParam = req.query.mode;
    const scopeParam = req.query.scope === 'previous' ? 'previous' : 'current';
    const limitParam = Number(req.query.limit ?? 30);
    const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(100, Math.round(limitParam))) : 30;

    if (!isValidMode(modeParam)) {
      res.status(400).json({ error: 'INVALID_MODE', message: 'mode는 daily_time_attack 또는 weekly_relay여야 합니다.' });
      return;
    }

    const currentMs = now();
    const info =
      modeParam === 'daily_time_attack'
        ? getDailyPeriodInfo(currentMs, timeAttackHours)
        : getWeeklyPeriodInfo(currentMs);
    const activePeriodKey = scopeParam === 'previous' ? info.previousPeriodKey : info.periodKey;
    const entries = db.getLeaderboard(modeParam, activePeriodKey, limit);
    const challengeId = modeParam === 'daily_time_attack' ? getDailyChallengeId(activePeriodKey) : null;

    res.json({
      mode: modeParam,
      scope: scopeParam,
      periodKey: activePeriodKey,
      periodLabel: scopeParam === 'previous' ? info.previousLabel : info.label,
      cycleHours: info.cycleHours ?? null,
      challengeId,
      challengeTitle: challengeId ? CHALLENGES[challengeId].title : '5종 연속 릴레이',
      nextResetAt: info.nextResetAt,
      serverTime: new Date(currentMs).toISOString(),
      entries,
    });
  });

  const distDir = path.resolve(__dirname, '../client/dist');
  if (fs.existsSync(distDir)) {
    app.get('/robots.txt', (req, res) => {
      const origin = `${req.protocol}://${req.get('host')}`;
      res.type('text/plain').send(`User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
    });
    app.get('/sitemap.xml', (req, res) => {
      const origin = `${req.protocol}://${req.get('host')}`;
      const urls = [
        `  <url>\n    <loc>${origin}/</loc>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>`,
        ...Object.keys(CHALLENGES).map(
          (id) =>
            `  <url>\n    <loc>${origin}/?challenge=${id}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>0.7</priority>\n  </url>`,
        ),
      ].join('\n');
      res
        .type('application/xml')
        .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
    });
    app.get('/favicon.ico', (_req, res) => {
      const svgFavicon = path.join(distDir, 'favicon.svg');
      if (fs.existsSync(svgFavicon)) {
        res.type('image/svg+xml').sendFile(svgFavicon);
      } else {
        res.status(204).end();
      }
    });
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return { app, db };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  const PORT = Number(process.env.PORT ?? 3001);
  const { app } = createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[TAK! 0.XX API] listening on http://0.0.0.0:${PORT}`);
  });
}
