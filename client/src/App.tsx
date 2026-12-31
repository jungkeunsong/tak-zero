import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CHALLENGES,
  CHALLENGE_LIST,
  PACK_META,
  PACK_ORDER,
  calculateStageSpeedScore,
  containsProfanity,
  evaluateCeremonyShapes,
  getChallengesByPack,
  type CeremonyShape,
  type ChallengeId,
  type ChallengePack,
  type GameMode,
  type StageRunPayload,
  type StrokePoint,
} from '@shared/challenges';
import {
  ApiError,
  fetchLeaderboard,
  fetchToday,
  loginPlayer,
  startRun,
  submitRun,
  type AuthLoginResponse,
  type LeaderboardResponse,
  type SubmitRunResponse,
  type TodayResponse,
} from './api';
import { CeremonySceneArt, CeremonyStage, StrokePreviewMini } from './components/CeremonyStage';
import { DeskActionStage } from './components/DeskActionStage';
import { LeaderboardPanel, formatStopwatchMs } from './components/LeaderboardPanel';
import { getOrCreatePlayerToken } from './utils/playerToken';
import { recordPlayAndGetNudge, type ModeNudge } from './utils/modeNudge';
import { copyChallengeText, shareOrDownloadCard, type ShareCardParams } from './utils/shareCard';
import { comicSound } from './utils/sound';

type PlayTab = 'daily_time_attack' | 'weekly_relay' | 'practice';
type StagePhase = 'ready' | 'running' | 'foul' | 'relay_between' | 'ceremony' | 'result';
type MobilePane = 'play' | 'ranking';

const NICK_KEY = 'takzero_nickname';
const PIN_KEY = 'takzero_pin';
const VERIFIED_NICK_KEY = 'takzero_verified_nick';

function sanitizePinDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 4);
}

export default function App() {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [playTab, setPlayTab] = useState<PlayTab>('daily_time_attack');
  const [mobilePane, setMobilePane] = useState<MobilePane>('play');
  const [practicePack, setPracticePack] = useState<ChallengePack>('desk_plus');
  const [practiceChallenge, setPracticeChallenge] = useState<ChallengeId>('open_can');
  const [muted, setMuted] = useState(() => comicSound.isMuted());
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [modeNudge, setModeNudge] = useState<ModeNudge | null>(null);

  // Run & Stage state
  const [phase, setPhase] = useState<StagePhase>('ready');
  const [runId, setRunId] = useState<string | null>(null);
  const [relayQueue, setRelayQueue] = useState<ChallengeId[]>(CHALLENGE_LIST);
  const [stageIndex, setStageIndex] = useState(0);
  const [completedStages, setCompletedStages] = useState<StageRunPayload[]>([]);
  const [lastStageMs, setLastStageMs] = useState<number>(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [actionDone, setActionDone] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [startingApi, setStartingApi] = useState(false);

  // Ceremony drawing & Player PIN Auth state
  const [ceremonyDraw, setCeremonyDraw] = useState<{
    strokes: StrokePoint[][];
    shapes: CeremonyShape[];
  } | null>(null);
  const [nickname, setNickname] = useState(() => {
    try {
      return localStorage.getItem(NICK_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [pin, setPin] = useState(() => {
    try {
      return sanitizePinDigits(localStorage.getItem(PIN_KEY) ?? '');
    } catch {
      return '';
    }
  });
  const [verifiedNick, setVerifiedNick] = useState<string | null>(() => {
    try {
      const savedNick = localStorage.getItem(VERIFIED_NICK_KEY);
      const savedPin = sanitizePinDigits(localStorage.getItem(PIN_KEY) ?? '');
      return savedNick && savedPin.length === 4 ? savedNick : null;
    } catch {
      return null;
    }
  });
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [authNickInput, setAuthNickInput] = useState('');
  const [authPinInput, setAuthPinInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<AuthLoginResponse | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<SubmitRunResponse | null>(null);

  // Leaderboard state
  const [lbMode, setLbMode] = useState<GameMode>('daily_time_attack');
  const [lbScope, setLbScope] = useState<'current' | 'previous'>('current');
  const [lbData, setLbData] = useState<LeaderboardResponse | null>(null);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);

  // High-precision timing refs
  const stageStartPerfRef = useRef(0);
  const actionDoneAtMsRef = useRef<number | null>(null);
  const actionCountRef = useRef(0);

  const loadLeaderboard = useCallback(
    async (targetMode = lbMode, targetScope = lbScope) => {
      setLbLoading(true);
      setLbError(null);
      try {
        const res = await fetchLeaderboard({ mode: targetMode, scope: targetScope, limit: 30 });
        setLbData(res);
      } catch (err) {
        setLbError(err instanceof Error ? err.message : '랭킹을 불러오지 못했습니다.');
      } finally {
        setLbLoading(false);
      }
    },
    [lbMode, lbScope],
  );

  useEffect(() => {
    void fetchToday()
      .then((res) => {
        setToday(res);
        setRelayQueue(res.weekly.relayOrder);
      })
      .catch(() => {
        // Fallback defaults remain usable
      });
  }, []);

  useEffect(() => {
    void loadLeaderboard(lbMode, lbScope);
  }, [lbMode, lbScope, loadLeaderboard]);

  const activeChallengeId: ChallengeId =
    playTab === 'daily_time_attack'
      ? (today?.daily.challengeId ?? 'fold_bill')
      : playTab === 'weekly_relay'
        ? (relayQueue[stageIndex] ?? CHALLENGE_LIST[stageIndex] ?? 'fold_bill')
        : practiceChallenge;

  const activeChallenge = CHALLENGES[activeChallengeId];

  useEffect(() => {
    if (phase !== 'running') return;
    let rafId = 0;
    const tick = () => {
      setElapsedMs(Math.max(1, Math.round(performance.now() - stageStartPerfRef.current)));
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase]);

  const resetToReady = useCallback(() => {
    setPhase('ready');
    setRunId(null);
    setStageIndex(0);
    setCompletedStages([]);
    setLastStageMs(0);
    setElapsedMs(0);
    setActionDone(false);
    setCeremonyDraw(null);
    setSubmitResult(null);
    setSubmitError(null);
    setStatusError(null);
    setModeNudge(null);
    actionDoneAtMsRef.current = null;
    actionCountRef.current = 0;
  }, []);

  const handleTabChange = (nextTab: PlayTab) => {
    setPlayTab(nextTab);
    if (nextTab === 'daily_time_attack' || nextTab === 'weekly_relay') {
      setLbMode(nextTab);
    }
    resetToReady();
  };

  const handleStartStopwatch = useCallback(async () => {
    if (startingApi) return;
    setStatusError(null);

    const needsNewSession =
      playTab !== 'practice' &&
      (phase === 'ready' || phase === 'foul' || phase === 'result');

    if (needsNewSession) {
      setStartingApi(true);
      try {
        const session = await startRun(playTab);
        setRunId(session.runId);
        if (playTab === 'weekly_relay') {
          setRelayQueue(session.challenges);
        }
        setStageIndex(0);
        setCompletedStages([]);
        setCeremonyDraw(null);
        setSubmitResult(null);
        setSubmitError(null);
      } catch (err) {
        setStatusError(err instanceof Error ? err.message : '세션을 시작하지 못했습니다.');
        setStartingApi(false);
        return;
      }
      setStartingApi(false);
    } else if (playTab === 'practice' && (phase === 'foul' || phase === 'result')) {
      setCompletedStages([]);
      setCeremonyDraw(null);
    }

    actionDoneAtMsRef.current = null;
    actionCountRef.current = 0;
    setActionDone(false);
    setElapsedMs(0);
    stageStartPerfRef.current = performance.now();
    comicSound.playStartClick();
    setPhase('running');
  }, [phase, playTab, startingApi]);

  const handleActionComplete = useCallback((count: number) => {
    if (actionDoneAtMsRef.current !== null) return;
    const nowMs = Math.max(1, Math.round(performance.now() - stageStartPerfRef.current));
    actionDoneAtMsRef.current = nowMs;
    actionCountRef.current = count;
    setActionDone(true);
  }, []);

  const handleActionRevert = useCallback(() => {
    actionDoneAtMsRef.current = null;
    setActionDone(false);
  }, []);

  const handleStopStopwatch = useCallback(() => {
    if (phase !== 'running') return;
    const stopAtMs = Math.max(1, Math.round(performance.now() - stageStartPerfRef.current));
    setElapsedMs(stopAtMs);

    if (!actionDone || actionDoneAtMsRef.current === null) {
      comicSound.playFoul();
      setPhase('foul');
      return;
    }

    comicSound.playStopSlam();
    const record: StageRunPayload = {
      challengeId: activeChallengeId,
      actionCompletedAtMs: actionDoneAtMsRef.current,
      stopAtMs: Math.max(stopAtMs, actionDoneAtMsRef.current),
      actionCount: Math.max(1, actionCountRef.current),
    };

    const nextStages = [...completedStages, record];
    setCompletedStages(nextStages);
    setLastStageMs(record.stopAtMs);

    if (playTab === 'weekly_relay' && stageIndex + 1 < relayQueue.length) {
      setStageIndex(stageIndex + 1);
      setActionDone(false);
      actionDoneAtMsRef.current = null;
      actionCountRef.current = 0;
      setPhase('relay_between');
      return;
    }

    setPhase('ceremony');
  }, [actionDone, activeChallengeId, completedStages, phase, playTab, relayQueue.length, stageIndex]);

  const handleCeremonyFinish = useCallback(
    (strokes: StrokePoint[][], shapes: CeremonyShape[]) => {
      setCeremonyDraw({ strokes, shapes });
      const nudge = recordPlayAndGetNudge(playTab, today?.daily.cycleHours ?? 3);
      setModeNudge(nudge);
      setPhase('result');
    },
    [playTab, today?.daily.cycleHours],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (phase === 'ready' || phase === 'foul' || phase === 'relay_between') {
        e.preventDefault();
        void handleStartStopwatch();
      } else if (phase === 'running') {
        e.preventDefault();
        handleStopStopwatch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleStartStopwatch, handleStopStopwatch]);

  const persistVerifiedAccount = (nextNick: string, nextPin: string) => {
    setNickname(nextNick);
    setPin(nextPin);
    setVerifiedNick(nextNick);
    try {
      localStorage.setItem(NICK_KEY, nextNick);
      localStorage.setItem(PIN_KEY, nextPin);
      localStorage.setItem(VERIFIED_NICK_KEY, nextNick);
    } catch {
      // ignore storage restrictions
    }
  };

  const openProfileModal = () => {
    setAuthNickInput(verifiedNick ?? nickname);
    setAuthPinInput('');
    setAuthError(null);
    setProfileModalOpen(true);
  };

  const handleProfileLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (authLoading) return;
    const cleanNick = authNickInput.trim();
    const cleanPin = sanitizePinDigits(authPinInput);
    if (cleanNick.length < 2) {
      setAuthError('닉네임은 2~16자로 입력해주세요.');
      return;
    }
    if (containsProfanity(cleanNick)) {
      setAuthError('사용할 수 없는 단어가 포함된 닉네임입니다.');
      return;
    }
    if (cleanPin.length !== 4) {
      setAuthError('본인 확인용 4자리 숫자 PIN (예: 1234)을 입력해주세요.');
      return;
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await loginPlayer({ nickname: cleanNick, pin: cleanPin });
      persistVerifiedAccount(res.nickname, cleanPin);
      setAuthInfo(res);
      setAuthPinInput('');
      setSubmitError(null);
    } catch (err) {
      if (err instanceof ApiError) {
        setAuthError(err.message);
      } else {
        setAuthError('인증 처리 중 오류가 발생했습니다.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogoutProfile = () => {
    setVerifiedNick(null);
    setPin('');
    setAuthInfo(null);
    setAuthError(null);
    setAuthNickInput('');
    setAuthPinInput('');
    try {
      localStorage.removeItem(PIN_KEY);
      localStorage.removeItem(VERIFIED_NICK_KEY);
    } catch {
      // ignore
    }
  };

  const handleSubmitRanking = async (e: FormEvent) => {
    e.preventDefault();
    if (!runId || !ceremonyDraw || playTab === 'practice' || submitting) return;
    const activeNick = (verifiedNick ?? nickname).trim();
    const activePin = sanitizePinDigits(pin);
    if (activeNick.length < 2) return;
    if (containsProfanity(activeNick)) {
      setSubmitError('사용할 수 없는 단어가 포함된 닉네임입니다. 다른 닉네임을 입력해주세요.');
      return;
    }
    if (activePin.length !== 4) {
      setSubmitError('본인 확인용 4자리 숫자 PIN (예: 1234)을 입력해주세요.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await submitRun({
        runId,
        nickname: activeNick,
        pin: activePin,
        playerToken: getOrCreatePlayerToken(),
        stages: completedStages,
        ceremonyStrokes: ceremonyDraw.strokes,
      });
      setSubmitResult(res);
      persistVerifiedAccount(res.nickname, activePin);
      setLbMode(playTab);
      setLbScope('current');
      await loadLeaderboard(playTab, 'current');
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.code === 'INVALID_PIN' || err.code === 'PIN_REQUIRED') {
          setVerifiedNick(null);
        }
      } else {
        setSubmitError('랭킹 등록 중 오류가 발생했습니다.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    comicSound.setMuted(next);
  };

  // Support shared friend challenge links (?challenge=plug_usb)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedChallenge = params.get('challenge') as ChallengeId | null;
    if (sharedChallenge && sharedChallenge in CHALLENGES) {
      setPlayTab('practice');
      setPracticePack(CHALLENGES[sharedChallenge].pack);
      setPracticeChallenge(sharedChallenge);
    }
  }, []);

  const totalRunMs = completedStages.reduce((sum, s) => sum + s.stopAtMs, 0);
  const relaySpeedScore = completedStages.reduce(
    (sum, s) => sum + calculateStageSpeedScore(s.challengeId, s.stopAtMs),
    0,
  );
  const avgStageMs = completedStages.length > 0 ? Math.round(totalRunMs / completedStages.length) : elapsedMs;
  const finalCeremony = ceremonyDraw ? evaluateCeremonyShapes(ceremonyDraw.shapes, avgStageMs) : null;
  const totalRelayScore = relaySpeedScore + (finalCeremony?.bonusScore ?? 0);

  const timeAttackHours = today?.daily.cycleHours ?? 3;
  const isSubDaily = timeAttackHours < 24;
  const timeAttackTabLabel = isSubDaily ? `${timeAttackHours}시간 · 타임어택` : '일간 · 오늘의 종목';
  const timeAttackRankPrefix = isSubDaily ? '타임어택' : '일간';

  const buildSharePayload = (): { card: ShareCardParams; shareUrl: string } | null => {
    if (!finalCeremony || !ceremonyDraw) return null;
    const shareUrl =
      playTab === 'practice'
        ? `${window.location.origin}/?challenge=${activeChallengeId}`
        : window.location.origin;

    return {
      shareUrl,
      card: {
        challengeTitle: playTab === 'weekly_relay' ? '주간 5종 릴레이' : activeChallenge.title,
        primaryMetric:
          playTab === 'weekly_relay'
            ? `${totalRelayScore.toLocaleString()} PTS`
            : formatStopwatchMs(totalRunMs),
        ceremony: finalCeremony,
        stroke: ceremonyDraw.strokes[0] ?? [],
        nickname: submitResult?.nickname || nickname.trim() || undefined,
        rankLabel: submitResult
          ? `${playTab === 'daily_time_attack' ? timeAttackRankPrefix : '주간'} #${submitResult.ranking.rank}위`
          : undefined,
        siteUrlLabel: window.location.host || 'TAK! 0.XX',
      },
    };
  };

  const handleCopyChallenge = async () => {
    const payload = buildSharePayload();
    if (!payload) return;
    const ok = await copyChallengeText(payload.card, payload.shareUrl);
    setShareStatus(
      ok
        ? '도전장 문구 + 링크 복사 완료! 카톡방·댓글에 바로 붙여넣어 보세요!'
        : '복사에 실패했습니다. 브라우저 권한을 확인해주세요.',
    );
  };

  const handleShareCard = async () => {
    const payload = buildSharePayload();
    if (!payload || sharing) return;
    setSharing(true);
    setShareStatus(null);
    try {
      const outcome = await shareOrDownloadCard(payload.card, payload.shareUrl);
      if (outcome === 'cancelled') {
        setShareStatus(null);
      } else {
        setShareStatus(
          outcome === 'shared'
            ? '공유 완료!'
            : '기록 카드 PNG 저장 & 도전 링크 복사 완료!',
        );
      }
    } catch {
      setShareStatus('카드 생성 중 오류가 발생했습니다.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="top-bar-primary">
          <div className="brand">
            <div className="brand-badge" aria-hidden="true">
              0.00
            </div>
            <div>
              <h1 className="brand-title">탁! 0.초</h1>
              <p className="brand-sub">방구석 0초컷 스톱워치 챌린지 · 한붓그리기 세레모니!</p>
            </div>
          </div>

          <div className="top-actions">
            <button
              id="profile-auth-btn"
              type="button"
              className={`btn-profile ${verifiedNick ? 'is-verified' : ''}`}
              onClick={openProfileModal}
            >
              {verifiedNick ? `✓ ${verifiedNick}` : '👤 로그인'}
            </button>
            <button
              id="mute-btn"
              type="button"
              className="btn-sound"
              onClick={toggleMute}
              aria-pressed={muted}
              aria-label={muted ? '효과음 켜기' : '음소거'}
            >
              {muted ? '🔇' : '🔊'}
              <span className="sound-label">{muted ? ' 음소거' : ' 효과음'}</span>
            </button>
          </div>
        </div>

        <nav className="mode-tabs" aria-label="플레이 모드 선택">
          <button
            id="tab-daily"
            type="button"
            className={`mode-tab ${playTab === 'daily_time_attack' ? 'is-active' : ''}`}
            onClick={() => handleTabChange('daily_time_attack')}
          >
            {timeAttackTabLabel}
          </button>
          <button
            id="tab-weekly"
            type="button"
            className={`mode-tab ${playTab === 'weekly_relay' ? 'is-active' : ''}`}
            onClick={() => handleTabChange('weekly_relay')}
          >
            주간 · 5종 릴레이
          </button>
          <button
            id="tab-practice"
            type="button"
            className={`mode-tab ${playTab === 'practice' ? 'is-active' : ''}`}
            onClick={() => handleTabChange('practice')}
          >
            22종 연습
          </button>
        </nav>
      </header>

      {/* Mobile 1-screen view toggle (hidden on desktop) */}
      <div className="mobile-view-switch" role="tablist" aria-label="모바일 화면 전환">
        <button
          id="mobile-pane-play"
          type="button"
          role="tab"
          aria-selected={mobilePane === 'play'}
          className={`mobile-pane-btn ${mobilePane === 'play' ? 'is-active' : ''}`}
          onClick={() => setMobilePane('play')}
        >
          🎮 플레이
        </button>
        <button
          id="mobile-pane-ranking"
          type="button"
          role="tab"
          aria-selected={mobilePane === 'ranking'}
          className={`mobile-pane-btn ${mobilePane === 'ranking' ? 'is-active' : ''}`}
          onClick={() => setMobilePane('ranking')}
        >
          🏆 실시간 랭킹
        </button>
      </div>

      <main className={`main-grid mobile-pane--${mobilePane}`}>
        <section className="desk-column" aria-label="스톱워치 챌린지 책상">
          <div className="challenge-header-card">
            {playTab === 'practice' ? (
              <div className="practice-browser">
                <div className="pack-tabs" role="tablist" aria-label="종목 팩 선택">
                  {PACK_ORDER.map((pack) => {
                    const count = getChallengesByPack(pack).length;
                    return (
                      <button
                        key={pack}
                        id={`pack-tab-${pack}`}
                        type="button"
                        role="tab"
                        aria-selected={practicePack === pack}
                        className={`pack-tab-btn ${practicePack === pack ? 'is-active' : ''}`}
                        onClick={() => {
                          setPracticePack(pack);
                          const firstInPack = getChallengesByPack(pack)[0];
                          if (firstInPack) setPracticeChallenge(firstInPack);
                          resetToReady();
                        }}
                      >
                        {PACK_META[pack].emoji} {PACK_META[pack].label} ({count})
                      </button>
                    );
                  })}
                </div>
                <div className="practice-picker" role="tablist" aria-label="연습 종목 선택">
                  {getChallengesByPack(practicePack).map((id) => (
                    <button
                      key={id}
                      id={`practice-pick-${id}`}
                      type="button"
                      role="tab"
                      aria-selected={practiceChallenge === id}
                      className={`practice-chip ${practiceChallenge === id ? 'is-active' : ''}`}
                      onClick={() => {
                        setPracticeChallenge(id);
                        resetToReady();
                      }}
                    >
                      {CHALLENGES[id].shortTitle}
                    </button>
                  ))}
                </div>
              </div>
            ) : playTab === 'weekly_relay' ? (
              <div className="relay-steps" aria-label="주간 5종 릴레이 진행">
                {relayQueue.map((id, idx) => {
                  const done = completedStages[idx];
                  const isCurrent = idx === stageIndex && phase !== 'result' && phase !== 'ceremony';
                  return (
                    <div
                      key={`${id}-${idx}`}
                      className={`relay-step ${done ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
                    >
                      <span className="relay-step-num">{idx + 1}</span>
                      <span className="relay-step-name">{CHALLENGES[id].shortTitle}</span>
                      {done && (
                        <span className="relay-step-time">{(done.stopAtMs / 1000).toFixed(2)}s</span>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="daily-callout">
                <span className="callout-badge">
                  {isSubDaily
                    ? `${today?.daily.label ?? `${timeAttackHours}시간 라운드`} · ${activeChallenge.difficulty}`
                    : `오늘의 공식 종목 · ${activeChallenge.difficulty}`}
                </span>
                <div className="callout-main">
                  <strong className="callout-title">{activeChallenge.title}</strong>
                  <span className="callout-hint">{activeChallenge.gestureHint}</span>
                </div>
              </div>
            )}

            <p className="challenge-instruction">{activeChallenge.instruction}</p>
          </div>

          {statusError && (
            <div className="error-strip" role="alert">
              {statusError}
            </div>
          )}

          <div className={`desk-mat ${actionDone && phase === 'running' ? 'is-action-ready' : ''}`}>
            {phase === 'ceremony' ? (
              <CeremonyStage
                headlineMetric={
                  playTab === 'weekly_relay'
                    ? `5종 합산 ${(totalRunMs / 1000).toFixed(2)}s!`
                    : `${formatStopwatchMs(lastStageMs)}!`
                }
                referenceMs={avgStageMs}
                onFinish={handleCeremonyFinish}
              />
            ) : phase === 'foul' ? (
              <div className="state-stage state-stage--foul" id="foul-screen">
                <CeremonySceneArt foul width={175} />
                <span className="foul-stamp">FOUL · 실격!</span>
                <h3 className="state-title">어? 아직 안 끝났는데 STOP을 눌렀어요!</h3>
                <p className="state-desc">
                  손이 너무 빨랐습니다({formatStopwatchMs(elapsedMs)}). 미션을 완료한 뒤 초록불이 켜지면 STOP을 눌러주세요!
                </p>
                <button
                  id="retry-after-foul-btn"
                  type="button"
                  className="btn-comic btn-coral"
                  onClick={() => void handleStartStopwatch()}
                >
                  바로 다시! (Space)
                </button>
              </div>
            ) : phase === 'result' && finalCeremony && ceremonyDraw ? (
              <div className="state-stage state-stage--result" id="result-screen">
                <div className="result-top-row">
                  <div className="result-art-frame">
                    <CeremonySceneArt shapes={finalCeremony.shapes} width={156} />
                  </div>
                  <div className="result-headline">
                    <div className="result-tag-row">
                      <span className="result-ceremony-tag">
                        {finalCeremony.symbol} {finalCeremony.title}
                      </span>
                      {ceremonyDraw.strokes.length > 0 && (
                        <div className="drawn-gallery-row">
                          {ceremonyDraw.strokes.slice(0, 4).map((st, idx) => (
                            <StrokePreviewMini key={idx} stroke={st} size={30} />
                          ))}
                          {ceremonyDraw.strokes.length > 4 && (
                            <span className="more-strokes-pill">+{ceremonyDraw.strokes.length - 4}</span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="result-big-num" id="final-result-metric">
                      {playTab === 'weekly_relay'
                        ? `${totalRelayScore.toLocaleString()} PTS`
                        : formatStopwatchMs(totalRunMs)}
                    </div>
                    <p className="result-sub-line">
                      “{finalCeremony.quote}”
                      {playTab === 'weekly_relay'
                        ? ` · 스피드 ${relaySpeedScore.toLocaleString()} + 소환 +${finalCeremony.bonusScore}`
                        : finalCeremony.bonusScore > 0
                          ? ` · ${finalCeremony.shapes.length}종 소환 (+${finalCeremony.bonusScore})`
                          : ''}
                    </p>
                  </div>
                </div>

                {playTab === 'practice' ? (
                  <div className="practice-done-note">
                    연습 모드 기록입니다. 한붓으로 도형(◯→^→V 등)을 이어 그리면 여러 아이템이 한 번에 합체됩니다!
                  </div>
                ) : submitResult ? (
                  <div className="verified-banner" id="verified-rank-banner">
                    <span className="verified-check">✓ 서버 궤적 검증 완료 · {submitResult.nickname}</span>
                    <strong className="verified-rank">
                      {playTab === 'daily_time_attack' ? timeAttackRankPrefix : '주간'} #{submitResult.ranking.rank}위
                      <span> / {submitResult.ranking.totalPlayers}명</span>
                      {submitResult.ranking.isNewPersonalBest && (
                        <em className="new-pb-tag">신기록!</em>
                      )}
                    </strong>
                  </div>
                ) : verifiedNick && pin.length === 4 ? (
                  <form className="verified-quick-submit" onSubmit={handleSubmitRanking}>
                    <div className="verified-quick-who">
                      <span>✓ {verifiedNick} (본인 인증됨)</span>
                      <button
                        type="button"
                        className="btn-text-link"
                        onClick={openProfileModal}
                      >
                        계정 변경
                      </button>
                    </div>
                    <button
                      id="submit-ranking-btn"
                      type="submit"
                      className="btn-comic btn-mint"
                      disabled={submitting}
                    >
                      {submitting ? '검증 중...' : '랭킹 바로 등록'}
                    </button>
                  </form>
                ) : (
                  <form className="nick-submit-form" onSubmit={handleSubmitRanking}>
                    <input
                      id="nickname-input"
                      type="text"
                      className="comic-input"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder="닉네임 (2~16자)"
                      minLength={2}
                      maxLength={16}
                      required
                    />
                    <input
                      id="pin-input"
                      type="password"
                      inputMode="numeric"
                      pattern="\d{4}"
                      className="comic-input pin-input"
                      value={pin}
                      onChange={(e) => setPin(sanitizePinDigits(e.target.value))}
                      placeholder="PIN 4자리"
                      maxLength={4}
                      required
                      aria-label="본인 확인용 4자리 숫자 PIN"
                    />
                    <button
                      id="submit-ranking-btn"
                      type="submit"
                      className="btn-comic btn-mint"
                      disabled={submitting || nickname.trim().length < 2 || pin.length !== 4}
                    >
                      {submitting ? '검증 중...' : '랭킹 등록'}
                    </button>
                  </form>
                )}

                {submitError && <p className="submit-error-text">{submitError}</p>}
                {shareStatus && <p className="share-status-text">{shareStatus}</p>}

                {modeNudge && (
                  <div className="mode-nudge-card" id="mode-nudge-card" role="status" aria-live="polite">
                    <div className="mode-nudge-top">
                      <span className="mode-nudge-badge">{modeNudge.badge}</span>
                      <button
                        id="nudge-dismiss-btn"
                        type="button"
                        className="mode-nudge-close"
                        aria-label="추천 닫기"
                        onClick={() => setModeNudge(null)}
                      >
                        ✕
                      </button>
                    </div>
                    <h4 className="mode-nudge-title">{modeNudge.title}</h4>
                    <p className="mode-nudge-body">{modeNudge.body}</p>
                    <div className="mode-nudge-actions">
                      <button
                        type="button"
                        className="btn-text-link"
                        onClick={() => setModeNudge(null)}
                      >
                        나중에 할게요
                      </button>
                      <button
                        id="nudge-accept-btn"
                        type="button"
                        className="btn-comic btn-mint"
                        onClick={() => {
                          const nextTab = modeNudge.targetTab;
                          setModeNudge(null);
                          handleTabChange(nextTab);
                        }}
                      >
                        {modeNudge.ctaLabel}
                      </button>
                    </div>
                  </div>
                )}

                <div className="result-actions">
                  <button
                    id="copy-challenge-btn"
                    type="button"
                    className="btn-comic btn-cream"
                    onClick={() => void handleCopyChallenge()}
                  >
                    🔗 도전장 복사
                  </button>
                  <button
                    id="share-card-btn"
                    type="button"
                    className="btn-comic btn-sunny"
                    disabled={sharing}
                    onClick={() => void handleShareCard()}
                  >
                    {sharing ? '카드 생성 중...' : '📸 기록 카드 공유'}
                  </button>
                  <button
                    id="retry-after-result-btn"
                    type="button"
                    className="btn-comic btn-coral"
                    onClick={() => {
                      setShareStatus(null);
                      setModeNudge(null);
                      void handleStartStopwatch();
                    }}
                  >
                    한 판 더!
                  </button>
                </div>
              </div>
            ) : (
              <>
                {phase === 'running' && actionDone && (
                  <div className="action-done-cue" role="status" aria-live="polite">
                    ✅ 미션 완료! 아래 <strong>STOP</strong> 버튼을 탁!! 👇
                  </div>
                )}

                <DeskActionStage
                  key={`${playTab}-${stageIndex}-${activeChallengeId}-${phase === 'running' ? 'run' : 'idle'}`}
                  challengeId={activeChallengeId}
                  active={phase === 'running'}
                  completed={actionDone}
                  onComplete={handleActionComplete}
                  onRevert={handleActionRevert}
                />

                {(phase === 'ready' || phase === 'relay_between') && (
                  <div className="stage-start-overlay" id="stage-start-overlay">
                    {phase === 'relay_between' && (
                      <div className="overlay-relay-badge">
                        이전 종목 <strong>{formatStopwatchMs(lastStageMs)}</strong> 클리어! 다음: {activeChallenge.title}
                      </div>
                    )}
                    <button
                      id="stage-start-btn"
                      type="button"
                      className="btn-stage-start"
                      disabled={startingApi}
                      onClick={() => void handleStartStopwatch()}
                    >
                      <span className="btn-stage-start-icon" aria-hidden="true">
                        ▶
                      </span>
                      <span>
                        {startingApi
                          ? '준비 중...'
                          : phase === 'relay_between'
                            ? `${stageIndex + 1}단계 시작!`
                            : 'START! 도전 시작'}
                      </span>
                    </button>
                    <div className="how-to-steps" aria-label="플레이 방법">
                      <span className="how-step">① 시작</span>
                      <span className="how-arrow" aria-hidden="true">→</span>
                      <span className="how-step">② 미션 완료</span>
                      <span className="how-arrow" aria-hidden="true">→</span>
                      <span className="how-step how-step--stop">③ STOP 탁!</span>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          <div className={`stopwatch-console ${phase === 'running' && actionDone ? 'is-stop-ready' : ''}`}>
            <div className="stopwatch-lcd">
              <span className="lcd-caption">
                {phase === 'running'
                  ? actionDone
                    ? '완료! STOP 탁!'
                    : '측정 중...'
                  : phase === 'ceremony'
                    ? 'CEREMONY!'
                    : 'STOPWATCH'}
              </span>
              <span className="lcd-digits" id="stopwatch-digits">
                {formatStopwatchMs(phase === 'ready' ? 0 : elapsedMs)}
              </span>
            </div>

            {phase === 'running' ? (
              <button
                id="stopwatch-stop-btn"
                type="button"
                className={`btn-slap ${actionDone ? 'btn-slap--ready' : 'btn-slap--wait'}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleStopStopwatch();
                }}
              >
                {actionDone ? '✅ STOP! 지금 탁!!' : 'STOP (미션 먼저 완료!)'}
              </button>
            ) : (
              <button
                id="stopwatch-start-btn"
                type="button"
                className="btn-slap btn-slap--start"
                disabled={startingApi || phase === 'ceremony'}
                onClick={() => void handleStartStopwatch()}
              >
                {startingApi ? (
                  '준비 중...'
                ) : phase === 'relay_between' ? (
                  `${stageIndex + 1}단계 START · 탁!`
                ) : (
                  <>
                    ▶ START · 도전 시작<span className="desktop-key-hint"> (Space)</span>
                  </>
                )}
              </button>
            )}
          </div>
        </section>

        <LeaderboardPanel
          mode={lbMode}
          scope={lbScope}
          data={lbData}
          loading={lbLoading}
          error={lbError}
          currentNickname={verifiedNick ?? nickname}
          timeAttackHours={timeAttackHours}
          onModeChange={(m) => setLbMode(m)}
          onScopeChange={(s) => setLbScope(s)}
          onRefresh={() => void loadLeaderboard(lbMode, lbScope)}
        />
      </main>

      <details className="seo-guide-card" id="seo-guide-footer">
        <summary className="seo-guide-summary">
          📖 탁! 0.초 (TAK! 0.XX) 무설치 0초컷 웹게임 안내 · 22종 종목 도감
        </summary>
        <div className="seo-guide-body">
          <p>
            <strong>탁! 0.초</strong>는 설치 없이 PC·모바일 브라우저에서 바로 즐기는 무료 반응속도 스톱워치
            웹게임입니다. START를 누른 뒤 0.xx초 만에 볼펜 3연타, 멀티탭 끄기, 컵라면 뚜껑 뜯기, USB 뒤집어
            꽂기, 모기 잡기 등 22가지 책상·편의점 미션을 해치우고 STOP을 눌러 기록을 겨루세요.
          </p>
          <p>
            미션 완료 직후 <strong>한붓그리기(One-Stroke)</strong>로 동그라미(◯ 썬글라스), 왕관(^), 트로피(V),
            번개(⚡), 마이크(━), 소용돌이(🌀 UFO)를 이어 그리면 여러 세레모니 아이템이 한 번에 합체 소환됩니다.
            {isSubDaily
              ? ` 타임어택 랭킹은 ${timeAttackHours}시간마다 새 종목으로 자동 교체되며, 주간 5종 릴레이 랭킹은 매주 월요일 자정(KST)에 리셋됩니다.`
              : ' 일간 랭킹은 매일 자정(00:00 KST), 주간 5종 릴레이 랭킹은 매주 월요일 자정에 자동 리셋됩니다.'}
          </p>
          <div className="seo-challenge-links" aria-label="22종 종목 바로가기">
            {CHALLENGE_LIST.map((id) => {
              const ch = CHALLENGES[id];
              return (
                <a
                  key={id}
                  href={`/?challenge=${id}`}
                  className="seo-challenge-chip"
                  onClick={(e) => {
                    e.preventDefault();
                    setPlayTab('practice');
                    setPracticePack(ch.pack);
                    setPracticeChallenge(id);
                    setMobilePane('play');
                    resetToReady();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  {ch.title}
                </a>
              );
            })}
          </div>
        </div>
      </details>

      {profileModalOpen && (
        <div
          id="profile-modal"
          className="profile-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-modal-title"
          onClick={() => setProfileModalOpen(false)}
        >
          <div className="profile-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="profile-modal-head">
              <h2 id="profile-modal-title" className="profile-modal-title">
                {verifiedNick ? '내 플레이어 프로필' : '닉네임 · 4자리 PIN 본인 인증'}
              </h2>
              <button
                type="button"
                className="btn-icon"
                aria-label="닫기"
                onClick={() => setProfileModalOpen(false)}
              >
                ✕
              </button>
            </div>

            {verifiedNick ? (
              <>
                <div className="profile-verified-box">
                  <span className="profile-verified-name">✓ {verifiedNick} 본인 인증 완료</span>
                  <span className="profile-verified-stats">
                    {authInfo
                      ? authInfo.status === 'verified'
                        ? `다시 오셨네요! ${
                            authInfo.dailyBestMs !== null
                              ? `${isSubDaily ? '이번 라운드' : '오늘'} 최고 ${formatStopwatchMs(authInfo.dailyBestMs)}`
                              : `${isSubDaily ? '이번 라운드' : '오늘'} 첫 기록에 도전해보세요!`
                          }${
                            authInfo.weeklyBestScore !== null
                              ? ` · 주간 ${authInfo.weeklyBestScore.toLocaleString()} PTS`
                              : ''
                          }`
                        : '새 닉네임과 4자리 PIN이 안전하게 등록되었습니다!'
                      : '다른 폰이나 PC에서도 같은 닉네임 + 4자리 PIN으로 내 기록을 이어서 갱신할 수 있어요.'}
                  </span>
                </div>
                <div className="profile-modal-actions">
                  <button
                    id="profile-logout-btn"
                    type="button"
                    className="btn-comic btn-cream"
                    onClick={handleLogoutProfile}
                  >
                    다른 계정으로 전환
                  </button>
                  <button
                    type="button"
                    className="btn-comic btn-coral"
                    onClick={() => setProfileModalOpen(false)}
                  >
                    계속 플레이
                  </button>
                </div>
              </>
            ) : (
              <form className="profile-form-stack" onSubmit={handleProfileLogin}>
                <p className="profile-modal-desc">
                  회원가입 없이 <strong>닉네임 + 4자리 숫자 PIN</strong>만 정하면, 다른 스마트폰·PC·브라우저에서도
                  내 계정으로 본인 인증하고 기존 기록을 그대로 갱신할 수 있어요!
                </p>
                <div className="profile-form-row">
                  <input
                    id="auth-nickname-input"
                    type="text"
                    className="comic-input"
                    value={authNickInput}
                    onChange={(e) => setAuthNickInput(e.target.value)}
                    placeholder="닉네임 (2~16자)"
                    minLength={2}
                    maxLength={16}
                    required
                    autoFocus
                  />
                  <input
                    id="auth-pin-input"
                    type="password"
                    inputMode="numeric"
                    pattern="\d{4}"
                    className="comic-input pin-input"
                    value={authPinInput}
                    onChange={(e) => setAuthPinInput(sanitizePinDigits(e.target.value))}
                    placeholder="PIN 4자리"
                    maxLength={4}
                    required
                  />
                </div>
                {authError && <p className="submit-error-text">{authError}</p>}
                <div className="profile-modal-actions">
                  <button
                    type="button"
                    className="btn-comic btn-cream"
                    onClick={() => setProfileModalOpen(false)}
                  >
                    닫기
                  </button>
                  <button
                    id="auth-submit-btn"
                    type="submit"
                    className="btn-comic btn-mint"
                    disabled={authLoading || authNickInput.trim().length < 2 || authPinInput.length !== 4}
                  >
                    {authLoading ? '확인 중...' : '본인 인증 / 등록'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
