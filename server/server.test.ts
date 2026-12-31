import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import {
  CHALLENGES,
  CHALLENGE_LIST,
  containsProfanity,
  getDailyChallengeId,
  getWeeklyRelayOrder,
  recognizeCeremonyShape,
  recognizeOneStrokeShapes,
  type ChallengeId,
  type StrokePoint,
} from '../shared/challenges.ts';
import { createApp } from './index.ts';
import { getDailyPeriodInfo, getWeeklyPeriodInfo } from './periods.ts';

function makeCircleStroke(turns: number = 1, cx: number = 200, cy: number = 100, radius: number = 60): StrokePoint[] {
  const pts: StrokePoint[] = [];
  const steps = Math.round(turns * 32);
  for (let i = 0; i <= steps; i++) {
    const theta = (i / 32) * Math.PI * 2;
    const r = turns > 1.2 ? 15 + (i / steps) * 65 : radius;
    pts.push({ x: cx + Math.cos(theta) * r, y: cy + Math.sin(theta) * r });
  }
  return pts;
}

function makeVStroke(offsetX: number = 0): StrokePoint[] {
  return [
    { x: 100 + offsetX, y: 30 },
    { x: 130 + offsetX, y: 85 },
    { x: 160 + offsetX, y: 145 },
    { x: 190 + offsetX, y: 85 },
    { x: 220 + offsetX, y: 30 },
  ];
}

function makeCaretStroke(offsetX: number = 0): StrokePoint[] {
  return [
    { x: 100 + offsetX, y: 145 },
    { x: 130 + offsetX, y: 85 },
    { x: 160 + offsetX, y: 30 },
    { x: 190 + offsetX, y: 85 },
    { x: 220 + offsetX, y: 145 },
  ];
}

function makeLightningStroke(): StrokePoint[] {
  return [
    { x: 120, y: 25 },
    { x: 220, y: 25 },
    { x: 130, y: 100 },
    { x: 230, y: 100 },
    { x: 140, y: 165 },
  ];
}

function makeSlashStroke(): StrokePoint[] {
  return [
    { x: 70, y: 90 },
    { x: 160, y: 92 },
    { x: 260, y: 89 },
  ];
}

test('1-Stroke Ceremony Shape Recognizer classifies all 6 shapes + continuous multi-shape one-stroke chains', () => {
  assert.equal(recognizeCeremonyShape([]), 'none');
  assert.equal(recognizeCeremonyShape(makeSlashStroke()), 'slash');
  assert.equal(recognizeCeremonyShape(makeCircleStroke(1)), 'circle');
  assert.equal(recognizeCeremonyShape(makeCircleStroke(2.1)), 'spiral');
  assert.equal(recognizeCeremonyShape(makeVStroke()), 'v_trophy');
  assert.equal(recognizeCeremonyShape(makeCaretStroke()), 'crown');
  assert.equal(recognizeCeremonyShape(makeLightningStroke()), 'lightning');

  // Continuous one-stroke chain: Circle on the left -> connected without lifting into Caret (^) on the right!
  const continuousChain: StrokePoint[] = [
    ...makeCircleStroke(1, 90, 90, 50),
    { x: 160, y: 135 },
    ...makeCaretStroke(110),
  ];
  const chainShapes = recognizeOneStrokeShapes(continuousChain);
  assert.ok(chainShapes.includes('circle'), `expected circle in ${JSON.stringify(chainShapes)}`);
  assert.ok(chainShapes.includes('crown'), `expected crown in ${JSON.stringify(chainShapes)}`);
});

test('Profanity filter blocks inappropriate Korean/English terms while allowing normal nicknames', () => {
  assert.equal(containsProfanity('방구석광속손'), false);
  assert.equal(containsProfanity('시계토끼_01'), false);
  assert.equal(containsProfanity('씨 발 놈'), true);
  assert.equal(containsProfanity('F_u_c_k'), true);
});

test('22 challenges roster and balanced 5-pack Weekly Relay + KST 3-hour and 24-hour resets', () => {
  assert.equal(CHALLENGE_LIST.length, 22);

  const beforeMidnight = Date.parse('2026-12-13T14:59:59.000Z'); // 23:59:59 KST
  const afterMidnight = Date.parse('2026-12-13T15:00:00.000Z'); // 00:00:00 KST

  // Default 3-hour Time Attack rounds
  const s1 = getDailyPeriodInfo(beforeMidnight);
  const s2 = getDailyPeriodInfo(afterMidnight);
  assert.equal(s1.cycleHours, 3);
  assert.equal(s1.periodKey, '2026-12-13-H21');
  assert.equal(s2.periodKey, '2026-12-14-H00');
  assert.equal(s2.previousPeriodKey, '2026-12-13-H21');

  // 22 consecutive 3-hour rounds cover all 22 unique challenges with zero back-to-back repeats
  const seen = new Set<string>();
  for (let i = 0; i < 22; i++) {
    const slotInfo = getDailyPeriodInfo(afterMidnight + i * 3 * 60 * 60 * 1000, 3);
    seen.add(getDailyChallengeId(slotInfo.periodKey));
  }
  assert.equal(seen.size, 22);

  // Configurable 24-hour daily mode remains fully supported
  const d1 = getDailyPeriodInfo(beforeMidnight, 24);
  const d2 = getDailyPeriodInfo(afterMidnight, 24);
  assert.equal(d1.cycleHours, 24);
  assert.equal(d1.periodKey, '2026-12-13');
  assert.equal(d2.periodKey, '2026-12-14');
  assert.equal(d2.previousPeriodKey, '2026-12-13');

  const w1 = getWeeklyPeriodInfo(beforeMidnight);
  const w2 = getWeeklyPeriodInfo(afterMidnight);
  assert.notEqual(w1.periodKey, w2.periodKey);
  assert.equal(w2.previousPeriodKey, w1.periodKey);

  const relay = getWeeklyRelayOrder(w2.periodKey);
  assert.equal(relay.length, 5);
  assert.deepEqual(
    relay.map((id) => CHALLENGES[id].pack),
    ['desk', 'desk_plus', 'snack', 'combo', 'hard'],
  );
  assert.ok(getDailyChallengeId(s2.periodKey));
});

test('API lifecycle: profanity filter, nickname anti-impersonation, one-stroke multi-summon, and weekly relay', async () => {
  let fakeNowMs = Date.parse('2026-12-14T03:00:00.000Z');
  const { app, db } = createApp({
    dbPath: ':memory:',
    seedInitialData: false,
    nowProvider: () => fakeNowMs,
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const startDaily = await fetch(`${baseUrl}/api/runs/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'daily_time_attack' }),
    });
    assert.equal(startDaily.status, 201);
    const dailySession = (await startDaily.json()) as { runId: string; challenges: ChallengeId[] };
    const dailyChallenge = dailySession.challenges[0];

    fakeNowMs += 2000;

    // 1. Reject profanity nickname (400 INAPPROPRIATE_NICKNAME)
    const badNick = await fetch(`${baseUrl}/api/runs/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: dailySession.runId,
        nickname: '시발러너',
        playerToken: 'tk_device_owner_001',
        stages: [
          {
            challengeId: dailyChallenge,
            actionCompletedAtMs: 310,
            stopAtMs: 428,
            actionCount: CHALLENGES[dailyChallenge].minActionCount ?? 1,
          },
        ],
        ceremonyStrokes: [makeCircleStroke(1)],
      }),
    });
    assert.equal(badNick.status, 400);
    assert.equal(((await badNick.json()) as { error: string }).error, 'INAPPROPRIATE_NICKNAME');

    // 2. Valid submit with continuous one-stroke chain (Circle + Caret Crown!)
    const continuousChain: StrokePoint[] = [
      ...makeCircleStroke(1, 90, 90, 50),
      { x: 160, y: 135 },
      ...makeCaretStroke(110),
    ];
    const validDaily = await fetch(`${baseUrl}/api/runs/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: dailySession.runId,
        nickname: '한붓장인',
        playerToken: 'tk_device_owner_001',
        stages: [
          {
            challengeId: dailyChallenge,
            actionCompletedAtMs: 310,
            stopAtMs: 428,
            actionCount: CHALLENGES[dailyChallenge].minActionCount ?? 1,
          },
        ],
        ceremonyStrokes: [continuousChain],
      }),
    });
    assert.equal(validDaily.status, 201);
    const validBody = (await validDaily.json()) as {
      verified: boolean;
      metrics: { ceremony: { shapes: string[]; bonusScore: number } };
      ranking: { rank: number };
    };
    assert.equal(validBody.verified, true);
    assert.ok(validBody.metrics.ceremony.shapes.includes('circle'));
    assert.ok(validBody.metrics.ceremony.shapes.includes('crown'));
    assert.equal(validBody.ranking.rank, 1);

    // 3. Anti-impersonation: another device trying to steal '한붓장인' must get 409 NICKNAME_TAKEN
    const startImpostor = await fetch(`${baseUrl}/api/runs/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'daily_time_attack' }),
    });
    const impSession = (await startImpostor.json()) as { runId: string; challenges: ChallengeId[] };
    fakeNowMs += 2000;

    const impRes = await fetch(`${baseUrl}/api/runs/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: impSession.runId,
        nickname: '한붓장인',
        playerToken: 'tk_impostor_device_999',
        stages: [
          {
            challengeId: impSession.challenges[0],
            actionCompletedAtMs: 280,
            stopAtMs: 390,
            actionCount: CHALLENGES[impSession.challenges[0]].minActionCount ?? 1,
          },
        ],
        ceremonyStrokes: [makeLightningStroke()],
      }),
    });
    assert.equal(impRes.status, 409);
    assert.equal(((await impRes.json()) as { error: string }).error, 'NICKNAME_TAKEN');

    // Because session stayed active on NICKNAME_TAKEN, the player can pick a unique nickname and submit cleanly!
    const impFixed = await fetch(`${baseUrl}/api/runs/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: impSession.runId,
        nickname: '번개도전자',
        playerToken: 'tk_impostor_device_999',
        stages: [
          {
            challengeId: impSession.challenges[0],
            actionCompletedAtMs: 280,
            stopAtMs: 390,
            actionCount: CHALLENGES[impSession.challenges[0]].minActionCount ?? 1,
          },
        ],
        ceremonyStrokes: [makeLightningStroke()],
      }),
    });
    assert.equal(impFixed.status, 201);
  } finally {
    server.close();
    db.close();
  }
});
