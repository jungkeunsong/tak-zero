import { useEffect, useState } from 'react';
import type { GameMode } from '@shared/challenges';
import type { LeaderboardResponse } from '../api';

interface LeaderboardPanelProps {
  mode: GameMode;
  scope: 'current' | 'previous';
  data: LeaderboardResponse | null;
  loading: boolean;
  error: string | null;
  currentNickname: string;
  timeAttackHours?: number;
  onModeChange: (mode: GameMode) => void;
  onScopeChange: (scope: 'current' | 'previous') => void;
  onRefresh: () => void;
}

export function formatStopwatchMs(ms: number): string {
  return `${(ms / 1000).toFixed(3)}s`;
}

function formatCountdown(targetIso: string | undefined, nowMs: number): string {
  if (!targetIso) return '--:--:--';
  const diffSec = Math.max(0, Math.floor((new Date(targetIso).getTime() - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return days > 0 ? `${days}일 ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

export function LeaderboardPanel({
  mode,
  scope,
  data,
  loading,
  error,
  currentNickname,
  timeAttackHours = 3,
  onModeChange,
  onScopeChange,
  onRefresh,
}: LeaderboardPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const isDaily = mode === 'daily_time_attack';
  const meLower = currentNickname.trim().toLowerCase();
  const syncedData = data && data.mode === mode && data.scope === scope ? data : null;
  const activeHours = (isDaily && syncedData?.cycleHours) || timeAttackHours;
  const isSubDaily = activeHours < 24;
  const timeAttackLabel = isSubDaily ? `${activeHours}시간 · 타임어택` : '일간 · 오늘의 종목';

  return (
    <aside className="leaderboard-panel" aria-label="타임어택 및 주간 랭킹 보드">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">실시간 랭킹</h2>
          <p className="panel-subtitle">
            {syncedData
              ? `${syncedData.periodLabel} · ${syncedData.challengeTitle}`
              : isDaily
                ? isSubDaily
                  ? `${activeHours}시간 라운드 · 0.001초 타임어택`
                  : '일간 오늘의 종목 · 0.001초 타임어택'
                : '주간 5종 릴레이 · 합산 스코어'}
          </p>
        </div>
        <button
          id="refresh-lb-btn"
          type="button"
          className="btn-icon"
          onClick={onRefresh}
          title="랭킹 새로고침"
          aria-label="랭킹 새로고침"
        >
          ↻
        </button>
      </div>

      <div className="lb-controls">
        <div className="segmented-control" role="tablist" aria-label="랭킹 탭 선택">
          <button
            id="lb-tab-daily"
            type="button"
            role="tab"
            aria-selected={isDaily}
            className={`seg-btn ${isDaily ? 'is-active' : ''}`}
            onClick={() => onModeChange('daily_time_attack')}
          >
            {timeAttackLabel}
          </button>
          <button
            id="lb-tab-weekly"
            type="button"
            role="tab"
            aria-selected={!isDaily}
            className={`seg-btn ${!isDaily ? 'is-active' : ''}`}
            onClick={() => onModeChange('weekly_relay')}
          >
            주간 · 5종 릴레이
          </button>
        </div>

        <div className="scope-row">
          <div className="mini-toggle" role="tablist" aria-label="시즌 선택">
            <button
              id="lb-scope-current"
              type="button"
              role="tab"
              aria-selected={scope === 'current'}
              className={`mini-btn ${scope === 'current' ? 'is-active' : ''}`}
              onClick={() => onScopeChange('current')}
            >
              진행 중
            </button>
            <button
              id="lb-scope-previous"
              type="button"
              role="tab"
              aria-selected={scope === 'previous'}
              className={`mini-btn ${scope === 'previous' ? 'is-active' : ''}`}
              onClick={() => onScopeChange('previous')}
            >
              {isDaily && isSubDaily ? '직전 라운드' : '지난 기록'}
            </button>
          </div>
          <span className="reset-chip" id="lb-reset-timer">
            {isDaily ? (isSubDaily ? '다음 종목 ' : '자정 리셋 ') : '월요일 리셋 '}
            <strong>{formatCountdown(syncedData?.nextResetAt ?? data?.nextResetAt, nowMs)}</strong>
          </span>
        </div>
      </div>

      <div className="lb-list-wrap">
        {error ? (
          <div className="lb-empty">{error}</div>
        ) : loading && !syncedData ? (
          <div className="lb-empty">랭킹을 불러오는 중...</div>
        ) : !syncedData || syncedData.entries.length === 0 ? (
          <div className="lb-empty">아직 기록이 없습니다. 첫 번째 0초컷 주인공이 되어보세요!</div>
        ) : (
          <ol className="lb-list">
            {syncedData.entries.map((entry) => {
              const isMe = meLower.length > 0 && entry.nickname.toLowerCase() === meLower;
              return (
                <li
                  key={`${entry.periodKey}-${entry.rank}-${entry.nickname}`}
                  className={`lb-row ${isMe ? 'is-me' : ''}`}
                >
                  <span className={`rank-badge ${entry.rank <= 3 ? `rank-badge--${entry.rank}` : ''}`}>
                    {entry.rank}
                  </span>

                  <div className="lb-player">
                    <span className="lb-nick">
                      {entry.nickname}
                      {isMe && <span className="me-pill">나</span>}
                    </span>
                    <span className="lb-ceremony-line">
                      {entry.ceremonySymbol} {entry.ceremonyTitle} · “{entry.ceremonyQuote}”
                    </span>
                  </div>

                  <div className="lb-metric">
                    {isDaily ? (
                      <>
                        <strong className="metric-main">{formatStopwatchMs(entry.clearTimeMs)}</strong>
                        <span className="metric-sub">
                          {entry.ceremonySymbol} +{entry.ceremonyBonus}
                        </span>
                      </>
                    ) : (
                      <>
                        <strong className="metric-main">{entry.score.toLocaleString()}</strong>
                        <span className="metric-sub">
                          {(entry.clearTimeMs / 1000).toFixed(2)}s · +{entry.ceremonyBonus}
                        </span>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </aside>
  );
}
