import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import {
  CHALLENGES,
  CHALLENGE_LIST,
  getDailyChallengeId,
  getWeeklyRelayOrder,
  recognizeCeremonyShape,
  type ChallengeId,
  type StrokePoint,
} from '../shared/challenges.ts';
import { createApp } from './index.ts';
import { getDailyPeriodInfo, getWeeklyPeriodInfo } from './periods.ts';

function makeCircleStroke(turns: number = 1): StrokePoint[] {
  const pts: StrokePoint[] = [];
  const steps = Math.round(turns * 32);
  for (let i = 0; i <= steps; i++) {
    const theta = (i / 32) * Math.PI * 2;
    const r = turns > 1.2 ? 15 + (i / steps) * 65 : 60;
    pts.push({ x: 200 + Math.cos(theta) * r, y: 100 + Math.sin(theta) * r });
  }
  return pts;
}

function makeVStroke(): StrokePoint[] {
  return [
    { x: 100, y: 30 },
    { x: 130, y: 85 },
    { x: 160, y: 145 },
    { x: 190, y: 85 },
    { x: 220, y: 30 },
  ];
}

function makeCaretStroke(): StrokePoint[] {
  return [
    { x: 100, y: 145 },
    { x: 130, y: 85 },
    { x: 160, y: 30 },
    { x: 190, y: 85 },
    { x: 220, y: 145 },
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

test('1-Stroke Ceremony Shape Recognizer accurately classifies all 6 shapes + empty', () => {
  assert.equal(recognizeCeremonyShape([]), 'none');
  assert.equal(recognizeCeremonyShape(makeSlashStroke()), 'slash');
  assert.equal(recognizeCeremonyShape(makeCircleStroke(1)), 'circle');
  assert.equal(recognizeCeremonyShape(makeCircleStroke(2.1)), 'spiral');
  assert.equal(recognizeCeremonyShape(makeVStroke()), 'v_trophy');
  assert.equal(recognizeCeremonyShape(makeCaretStroke()), 'crown');
  assert.equal(recognizeCeremonyShape(makeLightningStroke()), 'lightning');
});

test('22 challenges roster and balanced 5-pack Weekly Relay + KST midnight resets', () => {
  assert.equal(CHALLENGE_LIST.length, 22);

  const beforeMidnight = Date.parse('2026-12-13T14:59:59.000Z');
  const afterMidnight = Date.parse('2026-12-13T15:00:00.000Z');

  const d1 = getDailyPeriodInfo(beforeMidnight);
  const d2 = getDailyPeriodInfo(afterMidnight);
  assert.equal(d1.periodKey, '2026-12-13');
  assert.equal(d2.periodKey, '2026-12-14');
  assert.equal(d2.previousPeriodKey, '2026-12-13');

  const w1 = getWeeklyPeriodInfo(beforeMidnight);
  const w2 = getWeeklyPeriodInfo(afterMidnight);
  assert.notEqual(w1.periodKey, w2.periodKey);
  assert.equal(w2.previousPeriodKey, w1.periodKey);

  // Weekly relay must pick 1 challenge from each of the 5 packs
  const relay = getWeeklyRelayOrder(w2.periodKey);
  assert.equal(relay.length, 5);
  assert.deepEqual(
    relay.map((id) => CHALLENGES[id].pack),
    ['desk', 'desk_plus', 'snack', 'combo', 'hard'],
  );
  assert.ok(getDailyChallengeId(d2.periodKey));
});

test('Daily Time Attack, Weekly 5-Event Relay, Stroke Verification, and Anti-cheat API checks', async () => {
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
    // Reject FOUL
    const foulRes = await fetch(`${baseUrl}/api/runs/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: dailySession.runId,
        nickname: '성급한손',
        stages: [{ challengeId: dailyChallenge, actionCompletedAtMs: 500, stopAtMs: 300, actionCount: 3 }],
        ceremonyStrokes: [makeCircleStroke(1)],
      }),
    });
    assert.equal(foulRes.status, 400);
    assert.equal(((await foulRes.json()) as { error: string }).error, 'FOUL_EARLY_STOP');

    // Valid Daily run with 3-item multi-summon (Circle + Caret Crown + Lightning)
    const validDaily = await fetch(`${baseUrl}/api/runs/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: dailySession.runId,
        nickname: '합체소환사',
        stages: [
          {
            challengeId: dailyChallenge,
            actionCompletedAtMs: 310,
            stopAtMs: 428,
            actionCount: CHALLENGES[dailyChallenge].minActionCount ?? 1,
          },
        ],
        ceremonyStrokes: [makeCircleStroke(1), makeCaretStroke(), makeLightningStroke()],
      }),
    });
    assert.equal(validDaily.status, 201);
    const validDailyBody = (await validDaily.json()) as {
      verified: boolean;
      metrics: { clearTimeMs: number; ceremony: { shapes: string[]; bonusScore: number; symbol: string } };
      ranking: { rank: number };
    };
    assert.equal(validDailyBody.verified, true);
    assert.equal(validDailyBody.metrics.clearTimeMs, 428);
    assert.deepEqual(validDailyBody.metrics.ceremony.shapes, ['circle', 'crown', 'lightning']);
    assert.equal(validDailyBody.metrics.ceremony.symbol, '🕶️👑⚡');
    assert.equal(validDailyBody.metrics.ceremony.bonusScore, 200 + 240 + 300 + 260);
    assert.equal(validDailyBody.ranking.rank, 1);

    // Weekly 5-event relay with 2-item combo including hidden Spiral (UFO abduction)
    const startRelay = await fetch(`${baseUrl}/api/runs/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'weekly_relay' }),
    });
    const relaySession = (await startRelay.json()) as { runId: string; challenges: ChallengeId[] };
    const stages = relaySession.challenges.map((id) => ({
      challengeId: id,
      actionCompletedAtMs: 420,
      stopAtMs: 580,
      actionCount: CHALLENGES[id].minActionCount ?? 1,
    }));

    fakeNowMs += 6000;
    const relaySubmit = await fetch(`${baseUrl}/api/runs/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        runId: relaySession.runId,
        nickname: '외계인납치됨',
        stages,
        ceremonyStrokes: [makeVStroke(), makeCircleStroke(2.1)],
      }),
    });
    assert.equal(relaySubmit.status, 201);
    const relayData = (await relaySubmit.json()) as {
      metrics: { score: number; ceremony: { shapes: string[]; bonusScore: number; symbol: string } };
    };
    assert.deepEqual(relayData.metrics.ceremony.shapes, ['v_trophy', 'spiral']);
    assert.equal(relayData.metrics.ceremony.symbol, '🏆🛸');
    assert.equal(relayData.metrics.ceremony.bonusScore, 180 + 380 + 120);
    assert.ok(relayData.metrics.score > 6000);
  } finally {
    server.close();
    db.close();
  }
});
