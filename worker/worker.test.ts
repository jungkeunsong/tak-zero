import assert from 'node:assert/strict';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import test from 'node:test';
import { CHALLENGES, type StrokePoint } from '../shared/challenges.ts';
import type { D1DatabaseLike, D1PreparedStatementLike } from './db.ts';
import { handleWorkerRequest, type WorkerEnv } from './index.ts';

function createMockD1Database(): D1DatabaseLike {
  const sqlite = new DatabaseSync(':memory:');

  function wrapStatement(query: string, boundValues: SQLInputValue[] = []): D1PreparedStatementLike {
    return {
      bind(...values: unknown[]) {
        return wrapStatement(query, values as SQLInputValue[]);
      },
      async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
        const row = sqlite.prepare(query).get(...boundValues) as Record<string, unknown> | undefined;
        if (!row) return null;
        if (colName) return (row[colName] as T) ?? null;
        return row as T;
      },
      async all<T = Record<string, unknown>>() {
        const results = sqlite.prepare(query).all(...boundValues) as T[];
        return { results, success: true };
      },
      async run() {
        const res = sqlite.prepare(query).run(...boundValues);
        return {
          success: true,
          meta: { changes: Number(res.changes ?? 0) },
        };
      },
    };
  }

  return {
    prepare(query: string) {
      return wrapStatement(query);
    },
    async batch<T = unknown>(statements: D1PreparedStatementLike[]): Promise<T[]> {
      const results: T[] = [];
      for (const stmt of statements) {
        results.push((await stmt.run()) as T);
      }
      return results;
    },
  };
}

function makeCircleStroke(cx: number = 90, cy: number = 90, radius: number = 50): StrokePoint[] {
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= 32; i++) {
    const theta = (i / 32) * Math.PI * 2;
    pts.push({
      x: cx + Math.cos(theta) * radius,
      y: cy + Math.sin(theta) * radius,
    });
  }
  return pts;
}

function makeOneStrokeCircleAndCaret(): StrokePoint[] {
  return [
    ...makeCircleStroke(90, 90, 50),
    { x: 160, y: 135 },
    { x: 210, y: 145 },
    { x: 240, y: 85 },
    { x: 270, y: 30 },
    { x: 300, y: 85 },
    { x: 330, y: 145 },
  ];
}

test('Cloudflare Worker serves dynamic sitemap.xml, robots.txt, and /api/health', async () => {
  const env: WorkerEnv = { DB: createMockD1Database(), SEED_DEMO: 'false' };

  const healthRes = await handleWorkerRequest(new Request('https://tak-zero.example.workers.dev/api/health'), env);
  assert.equal(healthRes.status, 200);
  const health = (await healthRes.json()) as { ok: boolean; runtime: string; dbBound: boolean };
  assert.equal(health.ok, true);
  assert.equal(health.runtime, 'cloudflare-workers-d1');
  assert.equal(health.dbBound, true);

  const sitemapRes = await handleWorkerRequest(new Request('https://tak-zero.example.workers.dev/sitemap.xml'), env);
  assert.equal(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  assert.ok(sitemapXml.includes('https://tak-zero.example.workers.dev/?challenge=click_pen'));

  const robotsRes = await handleWorkerRequest(new Request('https://tak-zero.example.workers.dev/robots.txt'), env);
  assert.equal(robotsRes.status, 200);
  const robotsTxt = await robotsRes.text();
  assert.ok(robotsTxt.includes('Sitemap: https://tak-zero.example.workers.dev/sitemap.xml'));
});

test('Cloudflare Worker + D1 full lifecycle: daily run, one-stroke combo, anti-impersonation, and weekly relay', async () => {
  const db = createMockD1Database();
  const env: WorkerEnv = { DB: db, SEED_DEMO: 'false' };
  let fakeNow = Date.UTC(2026, 11, 31, 6, 0, 0);
  const now = () => fakeNow;

  // 1. Start daily run
  const startRes = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/runs/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'daily_time_attack' }),
    }),
    env,
    now,
  );
  assert.equal(startRes.status, 201);
  const startData = (await startRes.json()) as {
    runId: string;
    challenges: Array<keyof typeof CHALLENGES>;
  };

  fakeNow += 2500;
  const dailyId = startData.challenges[0];
  const dailyDef = CHALLENGES[dailyId];
  const validDoneMs = dailyDef.minPlausibleMs + 120;
  const validStopMs = validDoneMs + 110;
  const validActions = dailyDef.minActionCount ?? 1;

  // 2. Profanity rejected cleanly without burning session
  const badNickRes = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/runs/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: startData.runId,
        nickname: '시발유저',
        playerToken: 'worker-player-alpha-1234',
        stages: [{ challengeId: dailyId, actionCompletedAtMs: validDoneMs, stopAtMs: validStopMs, actionCount: validActions }],
        ceremonyStrokes: [makeOneStrokeCircleAndCaret()],
      }),
    }),
    env,
    now,
  );
  assert.equal(badNickRes.status, 400);
  const badNickJson = (await badNickRes.json()) as { error: string };
  assert.equal(badNickJson.error, 'INAPPROPRIATE_NICKNAME');

  // 3. Valid submission with one-stroke combo
  const submitRes = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/runs/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: startData.runId,
        nickname: '클플광속러',
        playerToken: 'worker-player-alpha-1234',
        stages: [{ challengeId: dailyId, actionCompletedAtMs: validDoneMs, stopAtMs: validStopMs, actionCount: validActions }],
        ceremonyStrokes: [makeOneStrokeCircleAndCaret()],
      }),
    }),
    env,
    now,
  );
  assert.equal(submitRes.status, 201);
  const submitData = (await submitRes.json()) as {
    verified: boolean;
    metrics: { ceremony: { shapes: string[]; bonusScore: number } };
    ranking: { rank: number; totalPlayers: number };
  };
  assert.equal(submitData.verified, true);
  assert.ok(submitData.metrics.ceremony.shapes.length >= 2);
  assert.equal(submitData.ranking.rank, 1);

  // 4. Another player attempting same nickname gets 409 NICKNAME_TAKEN
  const start2 = (await (
    await handleWorkerRequest(
      new Request('https://tak-zero.example.workers.dev/api/runs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'daily_time_attack' }),
      }),
      env,
      now,
    )
  ).json()) as { runId: string; challenges: Array<keyof typeof CHALLENGES> };

  fakeNow += 2500;
  const hijackRes = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/runs/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: start2.runId,
        nickname: '클플광속러',
        playerToken: 'worker-player-beta-9999',
        stages: [{ challengeId: start2.challenges[0], actionCompletedAtMs: validDoneMs, stopAtMs: validStopMs, actionCount: CHALLENGES[start2.challenges[0]].minActionCount ?? 1 }],
        ceremonyStrokes: [makeCircleStroke()],
      }),
    }),
    env,
    now,
  );
  assert.equal(hijackRes.status, 409);
  const hijackJson = (await hijackRes.json()) as { error: string };
  assert.equal(hijackJson.error, 'NICKNAME_TAKEN');

  // 5. Missing DB binding returns helpful 503
  const noDbRes = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/leaderboard?mode=daily_time_attack'),
    {},
    now,
  );
  assert.equal(noDbRes.status, 503);
});

test('Cloudflare Worker + D1 4-digit PIN auth allows same player across different devices and blocks wrong PIN', async () => {
  const db = createMockD1Database();
  const env: WorkerEnv = { DB: db, SEED_DEMO: 'false' };
  let fakeNow = Date.UTC(2026, 11, 31, 7, 0, 0);
  const now = () => fakeNow;

  // Device A registers nickname + 4-digit PIN
  const loginA = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: '핀인증유저', pin: '0801' }),
    }),
    env,
    now,
  );
  assert.equal(loginA.status, 200);
  const loginAData = (await loginA.json()) as { status: string; nickname: string };
  assert.equal(loginAData.status, 'registered');
  assert.equal(loginAData.nickname, '핀인증유저');

  // Device A submits a daily run
  const s1 = (await (
    await handleWorkerRequest(
      new Request('https://tak-zero.example.workers.dev/api/runs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'daily_time_attack' }),
      }),
      env,
      now,
    )
  ).json()) as { runId: string; challenges: Array<keyof typeof CHALLENGES> };

  fakeNow += 3000;
  const ch = CHALLENGES[s1.challenges[0]];
  const slowDone = ch.minPlausibleMs + 500;
  const slowStop = slowDone + 150;

  const subA = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/runs/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: s1.runId,
        nickname: '핀인증유저',
        pin: '0801',
        playerToken: 'device-A-token-111111',
        stages: [{ challengeId: ch.id, actionCompletedAtMs: slowDone, stopAtMs: slowStop, actionCount: ch.minActionCount ?? 1 }],
        ceremonyStrokes: [makeCircleStroke()],
      }),
    }),
    env,
    now,
  );
  assert.equal(subA.status, 201);

  // Device B (different playerToken) starts a run
  const s2 = (await (
    await handleWorkerRequest(
      new Request('https://tak-zero.example.workers.dev/api/runs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'daily_time_attack' }),
      }),
      env,
      now,
    )
  ).json()) as { runId: string; challenges: Array<keyof typeof CHALLENGES> };

  fakeNow += 3000;
  const fastDone = ch.minPlausibleMs + 150;
  const fastStop = fastDone + 100;

  // Device B with WRONG PIN gets 401 INVALID_PIN (session stays active)
  const wrongPin = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/runs/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: s2.runId,
        nickname: '핀인증유저',
        pin: '9999',
        playerToken: 'device-B-token-222222',
        stages: [{ challengeId: ch.id, actionCompletedAtMs: fastDone, stopAtMs: fastStop, actionCount: ch.minActionCount ?? 1 }],
        ceremonyStrokes: [makeCircleStroke()],
      }),
    }),
    env,
    now,
  );
  assert.equal(wrongPin.status, 401);
  assert.equal(((await wrongPin.json()) as { error: string }).error, 'INVALID_PIN');

  // Device B with NO PIN gets 401 PIN_REQUIRED
  const noPin = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/runs/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: s2.runId,
        nickname: '핀인증유저',
        playerToken: 'device-B-token-222222',
        stages: [{ challengeId: ch.id, actionCompletedAtMs: fastDone, stopAtMs: fastStop, actionCount: ch.minActionCount ?? 1 }],
        ceremonyStrokes: [makeCircleStroke()],
      }),
    }),
    env,
    now,
  );
  assert.equal(noPin.status, 401);
  assert.equal(((await noPin.json()) as { error: string }).error, 'PIN_REQUIRED');

  // Device B retries SAME session with CORRECT PIN -> updates same leaderboard row (totalPlayers still 1!)
  const subB = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/runs/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: s2.runId,
        nickname: '핀인증유저',
        pin: '0801',
        playerToken: 'device-B-token-222222',
        stages: [{ challengeId: ch.id, actionCompletedAtMs: fastDone, stopAtMs: fastStop, actionCount: ch.minActionCount ?? 1 }],
        ceremonyStrokes: [makeCircleStroke()],
      }),
    }),
    env,
    now,
  );
  assert.equal(subB.status, 201);
  const subBData = (await subB.json()) as { ranking: { isNewPersonalBest: boolean; totalPlayers: number; rank: number } };
  assert.equal(subBData.ranking.isNewPersonalBest, true);
  assert.equal(subBData.ranking.totalPlayers, 1);
  assert.equal(subBData.ranking.rank, 1);

  // Device B login check confirms verified status & returns updated dailyBestMs
  const loginB = await handleWorkerRequest(
    new Request('https://tak-zero.example.workers.dev/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nickname: '핀인증유저', pin: '0801' }),
    }),
    env,
    now,
  );
  assert.equal(loginB.status, 200);
  const loginBData = (await loginB.json()) as { status: string; dailyBestMs: number | null };
  assert.equal(loginBData.status, 'verified');
  assert.equal(loginBData.dailyBestMs, fastStop);
});
