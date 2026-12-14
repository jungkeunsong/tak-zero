import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { comicSound } from '../../utils/sound';

export interface PropComponentProps {
  active: boolean;
  completed: boolean;
  onComplete: (actionCount: number) => void;
  onRevert?: () => void;
}

/* 6. 캔 음료 치익! 따기 (Drag tab UP to pop soda can) */
export function OpenCanProp({ active, completed, onComplete }: PropComponentProps) {
  const [pull, setPull] = useState(0);
  const startYRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setPull(0);
      startYRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || startYRef.current === null) return;
    const dy = startYRef.current - e.clientY;
    const ratio = Math.max(0, Math.min(1, dy / 82));
    setPull(ratio);
    if (ratio >= 0.78) {
      doneRef.current = true;
      setPull(1);
      comicSound.playFizzPop();
      comicSound.playActionDone();
      onComplete(1);
    }
  };

  const onUp = () => {
    if (!doneRef.current) setPull(0);
    startYRef.current = null;
  };

  const p = completed ? 1 : pull;

  return (
    <div
      id="action-open-can"
      className="prop-interactive"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="can-scene">
        {completed && (
          <div className="can-fizz-cloud" aria-hidden="true">
            <span>치이익!</span>
            <span>🫧</span>
            <span>탁!</span>
          </div>
        )}
        <div className="can-top-lid">
          <div className={`can-hole ${p >= 0.78 ? 'is-open' : ''}`} />
          <div
            className="can-pull-tab"
            style={{ transform: `translateY(${-p * 26}px) rotateX(${p * 72}deg)` }}
          >
            {completed ? 'OPEN' : '↑ 휙!'}
          </div>
        </div>
        <div className="can-body">
          <span className="can-stripe">ZERO SPARKLE</span>
          <strong className="can-brand">0.0 COLA</strong>
        </div>
      </div>
      {!completed && (
        <p className="prop-cue">
          {active ? '캔 따개 고리를 위로 휙! 젖히세요' : 'START 후 탄산캔 고리를 위로 따세요'}
        </p>
      )}
    </div>
  );
}

/* 7. 멀티탭 3개 다닥 끄기 (Bidirectional ON <-> OFF rocker switches) */
export function PowerStripProp({ active, completed, onComplete, onRevert }: PropComponentProps) {
  const [switches, setSwitches] = useState<[boolean, boolean, boolean]>([true, true, true]);
  const clickCountRef = useRef(0);

  useEffect(() => {
    if (!active && !completed) {
      setSwitches([true, true, true]);
      clickCountRef.current = 0;
    }
  }, [active, completed]);

  const toggleSwitch = (idx: 0 | 1 | 2) => {
    if (!active) return;
    const wasAllOff = switches.every((v) => !v);
    const next: [boolean, boolean, boolean] = [...switches];
    next[idx] = !next[idx];
    setSwitches(next);
    clickCountRef.current += 1;

    const turnedOff = !next[idx];
    const offCount = next.filter((v) => !v).length;
    comicSound.playPenClick(turnedOff ? offCount : 0);

    if (offCount === 3) {
      comicSound.playActionDone();
      onComplete(Math.max(3, clickCountRef.current));
    } else if (wasAllOff) {
      onRevert?.();
    }
  };

  return (
    <div className="prop-stack-center">
      <div className="power-strip-body">
        <div className="power-cord" aria-hidden="true" />
        {([0, 1, 2] as const).map((idx) => {
          const isOn = active ? switches[idx] : completed ? false : switches[idx];
          return (
            <div key={idx} className="power-outlet">
              <div className="outlet-holes" aria-hidden="true">
                <span />
                <span />
              </div>
              <button
                id={`power-switch-${idx}`}
                type="button"
                className={`rocker-switch ${isOn ? 'is-on' : 'is-off'}`}
                disabled={!active}
                onPointerDown={(e) => {
                  e.preventDefault();
                  toggleSwitch(idx);
                }}
              >
                {isOn ? 'ON' : 'OFF'}
              </button>
            </div>
          );
        })}
      </div>
      {!completed && (
        <p className="prop-cue">
          {active
            ? `빨간 스위치 3개를 전부 끄세요! 다시 누르면 켜집니다 (${switches.filter((v) => !v).length}/3)`
            : 'START 후 멀티탭 스위치 3개를 모두 끄세요'}
        </p>
      )}
    </div>
  );
}

/* 8. 모닝 알람 끄기 (Slide alarm thumb right to end) */
export function StopAlarmProp({ active, completed, onComplete }: PropComponentProps) {
  const [slideX, setSlideX] = useState(0);
  const startXRef = useRef<number | null>(null);
  const doneRef = useRef(false);
  const maxSlide = 156;

  useEffect(() => {
    if (!active && !completed) {
      setSlideX(0);
      startXRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startXRef.current = e.clientX - slideX;
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || startXRef.current === null) return;
    const nx = Math.max(0, Math.min(maxSlide, e.clientX - startXRef.current));
    setSlideX(nx);
    if (nx >= maxSlide * 0.82) {
      doneRef.current = true;
      setSlideX(maxSlide);
      comicSound.playActionDone();
      onComplete(1);
    }
  };

  const onUp = () => {
    if (!doneRef.current) setSlideX(0);
    startXRef.current = null;
  };

  const displayX = completed ? maxSlide : slideX;

  return (
    <div className="prop-stack-center">
      <div className={`phone-alarm-card ${active && !completed ? 'is-ringing' : ''}`}>
        <div className="phone-time-row">
          <span className="phone-bell">{completed ? '😴' : '⏰'}</span>
          <strong className="phone-clock">07:00</strong>
          <span className="phone-badge">{completed ? '꿀잠 사수' : '출근 알람!'}</span>
        </div>

        <div className="alarm-slider-track">
          <span className="alarm-slider-label">
            {completed ? '알람 해제 완료!' : '밀어서 알람 끄기 →→'}
          </span>
          <div
            id="action-alarm-thumb"
            className={`alarm-slider-thumb ${completed ? 'is-off' : ''}`}
            style={{ transform: `translateX(${displayX}px)` }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          >
            {completed ? '✓' : '→'}
          </div>
        </div>
      </div>
      {!completed && (
        <p className="prop-cue">
          {active ? '슬라이더를 오른쪽 끝까지 휙 미세요!' : 'START 후 울리는 알람을 밀어 끄세요'}
        </p>
      )}
    </div>
  );
}

/* 9. 포스트잇 휙 뜯기 (Peel sticky note UP/RIGHT) */
export function PeelPostitProp({ active, completed, onComplete }: PropComponentProps) {
  const [peel, setPeel] = useState(0);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setPeel(0);
      startRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = { x: e.clientX, y: e.clientY };
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || !startRef.current) return;
    const dy = startRef.current.y - e.clientY;
    const dx = Math.abs(e.clientX - startRef.current.x);
    const dist = Math.max(dy, Math.hypot(dx * 0.6, Math.max(0, dy)));
    const ratio = Math.max(0, Math.min(1, dist / 90));
    setPeel(ratio);
    if (ratio >= 0.78) {
      doneRef.current = true;
      setPeel(1);
      comicSound.playPaperSwish();
      comicSound.playActionDone();
      onComplete(1);
    }
  };

  const onUp = () => {
    if (!doneRef.current) setPeel(0);
    startRef.current = null;
  };

  const p = completed ? 1 : peel;

  return (
    <div
      id="action-peel-postit"
      className="prop-interactive"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="postit-pad">
        <div className="postit-under">다음 메모 대기 중</div>
        <div
          className="postit-top-sheet"
          style={{
            transform: `translate(${p * 34}px, ${-p * 86}px) rotate(${p * 14}deg)`,
            opacity: completed ? 0.35 : 1,
          }}
        >
          <span className="postit-glue" />
          <strong className="postit-text">오늘 할 일:</strong>
          <span className="postit-sub">0.3초 컷 찍기!</span>
          <span className="postit-curl">↗ 휙!</span>
        </div>
      </div>
      {!completed && (
        <p className="prop-cue">
          {active ? '노란 포스트잇을 위로 휙! 뜯어내세요' : 'START 후 포스트잇을 위로 뜯으세요'}
        </p>
      )}
    </div>
  );
}

/* 10. 지우개 가루 훅 쓸기 (Sweep pointer across 6 crumbs) */
const CRUMB_COORDS = [
  { id: 0, x: 24, y: 36, r: 10 },
  { id: 1, x: 42, y: 58, r: -14 },
  { id: 2, x: 56, y: 30, r: 22 },
  { id: 3, x: 68, y: 54, r: -8 },
  { id: 4, x: 34, y: 70, r: 18 },
  { id: 5, x: 76, y: 36, r: -20 },
];

export function SweepEraserProp({ active, completed, onComplete }: PropComponentProps) {
  const [swept, setSwept] = useState<Set<number>>(() => new Set());
  const draggingRef = useRef(false);
  const doneRef = useRef(false);
  const arenaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!active && !completed) {
      setSwept(new Set());
      draggingRef.current = false;
      doneRef.current = false;
    }
  }, [active, completed]);

  const checkHit = (clientX: number, clientY: number) => {
    if (!active || completed || doneRef.current || !arenaRef.current) return;
    const rect = arenaRef.current.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * 100;
    const py = ((clientY - rect.top) / rect.height) * 100;

    let changed = false;
    const next = new Set(swept);
    for (const c of CRUMB_COORDS) {
      if (next.has(c.id)) continue;
      if (Math.hypot(px - c.x, py - c.y) <= 15) {
        next.add(c.id);
        changed = true;
      }
    }
    if (changed) {
      setSwept(next);
      comicSound.playPaperSwish();
      if (next.size >= CRUMB_COORDS.length) {
        doneRef.current = true;
        comicSound.playActionDone();
        onComplete(CRUMB_COORDS.length);
      }
    }
  };

  return (
    <div
      id="action-sweep-eraser"
      ref={arenaRef}
      className="sweep-arena"
      onPointerDown={(e) => {
        if (!active || completed) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        checkHit(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) checkHit(e.clientX, e.clientY);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
    >
      <div className="eraser-block" aria-hidden="true">
        <span>MONO</span>
      </div>
      {CRUMB_COORDS.map((c) => {
        const isGone = completed || swept.has(c.id);
        return (
          <span
            key={c.id}
            className={`eraser-crumb ${isGone ? 'is-gone' : ''}`}
            style={{ left: `${c.x}%`, top: `${c.y}%`, transform: `translate(-50%, -50%) rotate(${c.r}deg)` }}
          />
        );
      })}
      {!completed && (
        <p className="prop-cue prop-cue--bottom">
          {active
            ? `가루 위를 쓱쓱 쓸어 털어내세요! (${swept.size}/6)`
            : 'START 후 지우개 가루 6조각을 쓱쓱 쓸어내세요'}
        </p>
      )}
    </div>
  );
}
