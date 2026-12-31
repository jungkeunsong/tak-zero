import {
  CHALLENGES,
  CHALLENGE_LIST,
  TAK_CONFIG,
  containsProfanity,
  getDailyChallengeId,
  getWeeklyRelayOrder,
  verifySubmission,
  type ChallengeId,
  type GameMode,
  type StageRunPayload,
} from '../shared/challenges.ts';
import { getDailyPeriodInfo, getWeeklyPeriodInfo, normalizeTimeAttackHours } from '../server/periods.ts';
import { D1TakDatabase, sha256Hex, type D1DatabaseLike } from './db.ts';

export interface AssetsFetcherLike {
  fetch(input: Request | string): Promise<Response>;
}

export interface WorkerEnv {
  DB?: D1DatabaseLike;
  ASSETS?: AssetsFetcherLike;
  SEED_DEMO?: string;
  CORS_ORIGINS?: string;
  TIME_ATTACK_HOURS?: string;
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

function buildCorsHeaders(request: Request, env: WorkerEnv): Record<string, string> {
  const origin = request.headers.get('Origin');
  const configured = env.CORS_ORIGINS
    ? env.CORS_ORIGINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const allowOrigin =
    configured.length === 0
      ? origin || '*'
      : origin && configured.includes(origin)
        ? origin
        : '';

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
  }
  return headers;
}

function jsonResponse(
  data: unknown,
  status: number,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders,
    },
  });
}

function buildSitemapXml(origin: string): string {
  const urls = [
    { loc: `${origin}/`, priority: '1.0', changefreq: 'daily' },
    ...CHALLENGE_LIST.map((id) => ({
      loc: `${origin}/?challenge=${id}`,
      priority: '0.7',
      changefreq: 'weekly',
    })),
  ];

  const entries = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${u.loc}</loc>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

function buildRobotsTxt(origin: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
}

export async function handleWorkerRequest(
  request: Request,
  env: WorkerEnv,
  nowProvider: () => number = () => Date.now(),
): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === '/sitemap.xml' && request.method === 'GET') {
    return new Response(buildSitemapXml(url.origin), {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  if (pathname === '/robots.txt' && request.method === 'GET') {
    return new Response(buildRobotsTxt(url.origin), {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  if (pathname === '/favicon.ico' && request.method === 'GET') {
    if (env.ASSETS) {
      const svgRes = await env.ASSETS.fetch(new Request(new URL('/favicon.svg', url.origin)));
      if (svgRes.ok) {
        return new Response(svgRes.body, {
          status: 200,
          headers: {
            'Content-Type': 'image/svg+xml',
            'Cache-Control': 'public, max-age=86400',
          },
        });
      }
    }
    return new Response(null, { status: 204 });
  }

  if (!pathname.startsWith('/api/')) {
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  }

  const corsHeaders = buildCorsHeaders(request, env);
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  const seedDemo = env.SEED_DEMO === 'true';
  const timeAttackHours = normalizeTimeAttackHours(env.TIME_ATTACK_HOURS);
  const currentMs = nowProvider();

  if (pathname === '/api/health' && request.method === 'GET') {
    return jsonResponse(
      {
        ok: true,
        runtime: 'cloudflare-workers-d1',
        dbBound: Boolean(env.DB),
        serverTime: new Date(currentMs).toISOString(),
        seedDemo,
        timeAttackHours,
      },
      200,
      corsHeaders,
    );
  }

  if (pathname === '/api/today' && request.method === 'GET') {
    const daily = getDailyPeriodInfo(currentMs, timeAttackHours);
    const weekly = getWeeklyPeriodInfo(currentMs);
    const dailyChallengeId = getDailyChallengeId(daily.periodKey);
    const prevDailyChallengeId = getDailyChallengeId(daily.previousPeriodKey);
    const weeklyRelayOrder = getWeeklyRelayOrder(weekly.periodKey);

    return jsonResponse(
      {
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
      },
      200,
      corsHeaders,
    );
  }

  if (!env.DB) {
    return jsonResponse(
      {
        error: 'DB_NOT_BOUND',
        message: 'Cloudflare D1 데이터베이스(DB)가 아직 연결되지 않았습니다. Settings → Bindings에서 DB를 연결해주세요.',
      },
      503,
      corsHeaders,
    );
  }

  const db = new D1TakDatabase(env.DB);
  await db.ensureReady({ seedDemo, nowMs: currentMs, timeAttackHours });

  if (pathname === '/api/auth/login' && request.method === 'POST') {
    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'INVALID_JSON', message: '잘못된 요청 형식입니다.' }, 400, corsHeaders);
    }

    const nickname = sanitizeNickname(body?.nickname);
    if (!nickname) {
      return jsonResponse(
        {
          error: 'INVALID_NICKNAME',
          message: '닉네임은 2~16자의 한글, 영문, 숫자, 공백, _, -만 가능합니다.',
        },
        400,
        corsHeaders,
      );
    }

    if (containsProfanity(nickname)) {
      return jsonResponse(
        {
          error: 'INAPPROPRIATE_NICKNAME',
          message: '사용할 수 없는 단어가 포함된 닉네임입니다. 다른 닉네임을 입력해주세요.',
        },
        400,
        corsHeaders,
      );
    }

    const pin = sanitizePin(body?.pin);
    if (!pin) {
      return jsonResponse(
        {
          error: 'INVALID_PIN_FORMAT',
          message: '본인 확인용 4자리 숫자 PIN (예: 1234)을 입력해주세요.',
        },
        400,
        corsHeaders,
      );
    }

    const auth = await db.authenticateOrRegisterPlayer({
      nickname,
      pin,
      nowMs: currentMs,
      timeAttackHours,
    });

    if (!auth.ok) {
      return jsonResponse({ error: auth.code, message: auth.message }, 401, corsHeaders);
    }

    return jsonResponse(
      {
        ok: true,
        status: auth.status,
        nickname: auth.nickname,
        dailyBestMs: auth.dailyBestMs,
        weeklyBestScore: auth.weeklyBestScore,
      },
      200,
      corsHeaders,
    );
  }

  if (pathname === '/api/runs/start' && request.method === 'POST') {
    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'INVALID_JSON', message: '잘못된 요청 형식입니다.' }, 400, corsHeaders);
    }

    const mode = body?.mode;
    if (!isValidMode(mode)) {
      return jsonResponse({ error: 'INVALID_MODE', message: '지원하지 않는 모드입니다.' }, 400, corsHeaders);
    }

    const daily = getDailyPeriodInfo(currentMs, timeAttackHours);
    const weekly = getWeeklyPeriodInfo(currentMs);
    const periodKey = mode === 'daily_time_attack' ? daily.periodKey : weekly.periodKey;
    const challenges: ChallengeId[] =
      mode === 'daily_time_attack'
        ? [getDailyChallengeId(daily.periodKey)]
        : getWeeklyRelayOrder(weekly.periodKey);

    const runId = crypto.randomUUID();
    const expiresAtMs = currentMs + 5 * 60 * 1000;

    await db.createSession({
      id: runId,
      mode,
      challenges,
      periodKey,
      startedAtMs: currentMs,
      expiresAtMs,
    });

    return jsonResponse(
      {
        runId,
        mode,
        periodKey,
        challenges,
        startedAtMs: currentMs,
        ceremonyIdleTimeoutMs: TAK_CONFIG.CEREMONY_IDLE_TIMEOUT_MS,
        ceremonyMaxDrawTimeoutMs: TAK_CONFIG.CEREMONY_MAX_DRAW_TIMEOUT_MS,
      },
      201,
      corsHeaders,
    );
  }

  if (pathname === '/api/runs/submit' && request.method === 'POST') {
    let body: Record<string, unknown> = {};
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: 'INVALID_JSON', message: '잘못된 요청 형식입니다.' }, 400, corsHeaders);
    }

    const { runId, nickname: rawNickname, pin: rawPin, playerToken: rawToken, stages, ceremonyStrokes, ceremonyStroke } =
      body;
    if (typeof runId !== 'string' || !runId) {
      return jsonResponse({ error: 'MISSING_RUN_ID', message: '세션 ID가 필요합니다.' }, 400, corsHeaders);
    }

    const nickname = sanitizeNickname(rawNickname);
    if (!nickname) {
      return jsonResponse(
        {
          error: 'INVALID_NICKNAME',
          message: '닉네임은 2~16자의 한글, 영문, 숫자, 공백, _, -만 가능합니다.',
        },
        400,
        corsHeaders,
      );
    }

    if (containsProfanity(nickname)) {
      return jsonResponse(
        {
          error: 'INAPPROPRIATE_NICKNAME',
          message: '사용할 수 없는 단어가 포함된 닉네임입니다. 다른 닉네임을 입력해주세요.',
        },
        400,
        corsHeaders,
      );
    }

    const playerToken = sanitizePlayerToken(rawToken);
    if (!playerToken) {
      return jsonResponse(
        {
          error: 'INVALID_PLAYER_TOKEN',
          message: '기기 식별 토큰이 유효하지 않습니다. 새로고침 후 다시 시도해주세요.',
        },
        400,
        corsHeaders,
      );
    }

    const session = await db.getSession(runId);
    if (!session) {
      return jsonResponse({ error: 'RUN_NOT_FOUND', message: '유효하지 않은 게임 세션입니다.' }, 404, corsHeaders);
    }

    if (session.status !== 'active') {
      return jsonResponse(
        { error: 'RUN_ALREADY_SUBMITTED', message: '이미 등록된 플레이 기록입니다.' },
        409,
        corsHeaders,
      );
    }

    if (currentMs > session.expires_at_ms) {
      return jsonResponse({ error: 'RUN_EXPIRED', message: '세션 유효 시간이 만료되었습니다.' }, 410, corsHeaders);
    }

    let effectiveTokenHash = await sha256Hex(playerToken);
    let canonicalNickname = nickname;

    if (rawPin !== undefined && rawPin !== null && String(rawPin).trim() !== '') {
      const pin = sanitizePin(rawPin);
      if (!pin) {
        return jsonResponse(
          {
            error: 'INVALID_PIN_FORMAT',
            message: '본인 확인용 4자리 숫자 PIN (예: 1234)을 입력해주세요.',
          },
          400,
          corsHeaders,
        );
      }
      const auth = await db.authenticateOrRegisterPlayer({
        nickname,
        pin,
        nowMs: currentMs,
        timeAttackHours,
      });
      if (!auth.ok) {
        return jsonResponse({ error: auth.code, message: auth.message }, 401, corsHeaders);
      }
      effectiveTokenHash = auth.accountHash;
      canonicalNickname = auth.nickname;
    } else if (await db.hasRegisteredPlayer(nickname)) {
      return jsonResponse(
        {
          error: 'PIN_REQUIRED',
          message: '4자리 PIN으로 보호된 닉네임입니다. PIN 번호를 입력해주세요.',
        },
        401,
        corsHeaders,
      );
    }

    if (
      await db.isNicknameOwnedByAnother({
        playerTokenHash: effectiveTokenHash,
        nickname: canonicalNickname,
        mode: session.mode,
        periodKey: session.period_key,
      })
    ) {
      return jsonResponse(
        {
          error: 'NICKNAME_TAKEN',
          message: '이미 다른 플레이어가 사용 중인 닉네임입니다. 다른 닉네임을 입력해주세요.',
        },
        409,
        corsHeaders,
      );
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
      return jsonResponse({ error: verification.code, message: verification.message }, 400, corsHeaders);
    }

    if (!(await db.markSessionCompleted(runId))) {
      return jsonResponse(
        { error: 'RUN_ALREADY_SUBMITTED', message: '이미 등록된 플레이 기록입니다.' },
        409,
        corsHeaders,
      );
    }

    const savedRunId = crypto.randomUUID();
    const recorded = await db.recordVerifiedRun({
      runId: savedRunId,
      sessionId: runId,
      playerTokenHash: effectiveTokenHash,
      nickname: canonicalNickname,
      periodKey: session.period_key,
      metrics: verification.metrics,
      nowMs: currentMs,
    });

    if (!recorded.ok) {
      return jsonResponse({ error: recorded.code, message: recorded.message }, 409, corsHeaders);
    }

    return jsonResponse(
      {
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
      },
      201,
      corsHeaders,
    );
  }

  if (pathname === '/api/leaderboard' && request.method === 'GET') {
    const modeParam = url.searchParams.get('mode');
    const scopeParam = url.searchParams.get('scope') === 'previous' ? 'previous' : 'current';
    const limitParam = Number(url.searchParams.get('limit') ?? 30);
    const limit = Number.isFinite(limitParam) ? Math.max(1, Math.min(100, Math.round(limitParam))) : 30;

    if (!isValidMode(modeParam)) {
      return jsonResponse(
        { error: 'INVALID_MODE', message: 'mode는 daily_time_attack 또는 weekly_relay여야 합니다.' },
        400,
        corsHeaders,
      );
    }

    const info =
      modeParam === 'daily_time_attack'
        ? getDailyPeriodInfo(currentMs, timeAttackHours)
        : getWeeklyPeriodInfo(currentMs);
    const activePeriodKey = scopeParam === 'previous' ? info.previousPeriodKey : info.periodKey;
    const entries = await db.getLeaderboard(modeParam, activePeriodKey, limit);
    const challengeId = modeParam === 'daily_time_attack' ? getDailyChallengeId(activePeriodKey) : null;

    return jsonResponse(
      {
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
      },
      200,
      corsHeaders,
    );
  }

  return jsonResponse({ error: 'NOT_FOUND', message: '요청한 API 경로를 찾을 수 없습니다.' }, 404, corsHeaders);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleWorkerRequest(request, env);
  },
};
