import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { ChallengeId } from '@shared/challenges';
import { comicSound } from '../utils/sound';
import {
  OpenCanProp,
  PeelPostitProp,
  PowerStripProp,
  StopAlarmProp,
  SweepEraserProp,
} from './props/DeskPlusProps';
import {
  CrackEggProp,
  CupRamenProp,
  PeelBananaProp,
  PokeStrawProp,
  TwistCapProp,
} from './props/SnackProps';
import {
  BillEnvelopeProp,
  ClickPenHardProp,
  DipTeabagProp,
  FoldBillHardProp,
  PlugUsbProp,
  RamenSoupProp,
  SwatMosquitoHardProp,
} from './props/ComboHardProps';

interface DeskActionStageProps {
  challengeId: ChallengeId;
  active: boolean;
  completed: boolean;
  onComplete: (actionCount: number) => void;
  onRevert?: () => void;
}

export function DeskActionStage({
  challengeId,
  active,
  completed,
  onComplete,
  onRevert,
}: DeskActionStageProps) {
  return (
    <div className={`desk-prop-stage ${active ? 'is-live' : ''} ${completed ? 'is-done' : ''}`}>
      {/* Pack 1: Desk Basic */}
      {challengeId === 'fold_bill' && <FoldBillProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'pull_tissue' && <PullTissueProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'click_pen' && <ClickPenProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'cap_pen' && <CapPenProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'swat_mosquito' && <SwatMosquitoProp active={active} completed={completed} onComplete={onComplete} />}

      {/* Pack 2: Desk Plus */}
      {challengeId === 'open_can' && <OpenCanProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'power_strip' && (
        <PowerStripProp active={active} completed={completed} onComplete={onComplete} onRevert={onRevert} />
      )}
      {challengeId === 'stop_alarm' && <StopAlarmProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'peel_postit' && <PeelPostitProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'sweep_eraser' && <SweepEraserProp active={active} completed={completed} onComplete={onComplete} />}

      {/* Pack 3: Convenience Store / Snack */}
      {challengeId === 'cup_ramen' && <CupRamenProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'poke_straw' && <PokeStrawProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'twist_cap' && <TwistCapProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'peel_banana' && <PeelBananaProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'crack_egg' && <CrackEggProp active={active} completed={completed} onComplete={onComplete} />}

      {/* Pack 4: 2-Step Combos */}
      {challengeId === 'plug_usb' && <PlugUsbProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'bill_envelope' && <BillEnvelopeProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'dip_teabag' && <DipTeabagProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'ramen_soup' && <RamenSoupProp active={active} completed={completed} onComplete={onComplete} />}

      {/* Pack 5: Hard Variants */}
      {challengeId === 'click_pen_hard' && <ClickPenHardProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'swat_mosquito_hard' && <SwatMosquitoHardProp active={active} completed={completed} onComplete={onComplete} />}
      {challengeId === 'fold_bill_hard' && <FoldBillHardProp active={active} completed={completed} onComplete={onComplete} />}
    </div>
  );
}

/* 1. 지폐 반 접기 (Fold the Bill: swipe right -> left) */
function FoldBillProp({
  active,
  completed,
  onComplete,
}: {
  active: boolean;
  completed: boolean;
  onComplete: (count: number) => void;
}) {
  const [foldProgress, setFoldProgress] = useState(0);
  const startXRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setFoldProgress(0);
      startXRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startXRef.current = e.clientX;
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || startXRef.current === null) return;
    const dx = startXRef.current - e.clientX; // dragging left is positive
    const progress = Math.max(0, Math.min(1, dx / 130));
    setFoldProgress(progress);
    if (progress >= 0.72) {
      doneRef.current = true;
      setFoldProgress(1);
      comicSound.playPaperSwish();
      comicSound.playActionDone();
      onComplete(1);
    }
  };

  const handlePointerUp = () => {
    if (!doneRef.current) {
      setFoldProgress(0);
    }
    startXRef.current = null;
  };

  const displayProgress = completed ? 1 : foldProgress;
  const angleDeg = -displayProgress * 176;

  return (
    <div
      id="action-fold-bill"
      className="prop-interactive prop-bill-wrap"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div className="bill-scene">
        <div className="bill-half bill-half--left">
          <div className="bill-inner">
            <span className="bill-bank">방구석은행</span>
            <strong className="bill-amount">10,000</strong>
            <span className="bill-seal">★</span>
          </div>
        </div>
        <div
          className="bill-half bill-half--right"
          style={{ transform: `rotateY(${angleDeg}deg)` }}
        >
          <div className="bill-face bill-face--front">
            <div className="bill-inner bill-inner--right">
              <span className="bill-corner">만원</span>
              <span className="bill-arrow-hint">← 휙 접기</span>
            </div>
          </div>
          <div className="bill-face bill-face--back">
            <span className="bill-folded-stamp">딱! 반 접힘</span>
          </div>
        </div>
      </div>
      {!completed && (
        <p className="prop-cue">
          {active ? '오른쪽 끝을 잡아 왼쪽으로 휙! 드래그' : 'START 후 지폐를 왼쪽으로 반 접으세요'}
        </p>
      )}
    </div>
  );
}

/* 2. 휴지 한 장 쏙 뽑기 (Pull the Tissue: swipe UP) */
function PullTissueProp({
  active,
  completed,
  onComplete,
}: {
  active: boolean;
  completed: boolean;
  onComplete: (count: number) => void;
}) {
  const [pullPx, setPullPx] = useState(0);
  const startYRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setPullPx(0);
      startYRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY;
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || startYRef.current === null) return;
    const dy = startYRef.current - e.clientY; // dragging up is positive
    const clamped = Math.max(0, Math.min(115, dy));
    setPullPx(clamped);
    if (clamped >= 72) {
      doneRef.current = true;
      setPullPx(120);
      comicSound.playPaperSwish();
      comicSound.playActionDone();
      onComplete(1);
    }
  };

  const handlePointerUp = () => {
    if (!doneRef.current) {
      setPullPx(0);
    }
    startYRef.current = null;
  };

  const displayPull = completed ? 120 : pullPx;

  return (
    <div
      id="action-pull-tissue"
      className="prop-interactive prop-tissue-wrap"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div className="tissue-scene">
        <div
          className={`tissue-sheet ${completed ? 'is-pulled' : ''}`}
          style={{ transform: `translateY(${-displayPull}px) rotate(${displayPull > 40 ? -6 : 0}deg)` }}
        >
          <span className="tissue-pull-hint">{completed ? '쏙!' : '↑ 휙!'}</span>
        </div>
        <div className="tissue-box">
          <div className="tissue-slot" />
          <div className="tissue-box-label">SOFT TISSUE · 250매</div>
        </div>
      </div>
      {!completed && (
        <p className="prop-cue">
          {active ? '휴지를 잡고 위로 휙! 끌어올리세요' : 'START 후 휴지 한 장을 위로 뽑으세요'}
        </p>
      )}
    </div>
  );
}

/* 3. 볼펜 딸깍 3연타 (Click the Pen 3x) */
function ClickPenProp({
  active,
  completed,
  onComplete,
}: {
  active: boolean;
  completed: boolean;
  onComplete: (count: number) => void;
}) {
  const [clicks, setClicks] = useState(0);
  const [pressed, setPressed] = useState(false);

  useEffect(() => {
    if (!active && !completed) {
      setClicks(0);
      setPressed(false);
    }
  }, [active, completed]);

  const handleKnock = () => {
    if (!active || completed) return;
    const next = clicks + 1;
    setClicks(next);
    setPressed(true);
    comicSound.playPenClick(next);
    window.setTimeout(() => setPressed(false), 75);
    if (next >= 3) {
      comicSound.playActionDone();
      onComplete(next);
    }
  };

  const displayClicks = completed ? 3 : clicks;
  const nibOut = displayClicks % 2 === 1;

  return (
    <div className="prop-pen-wrap">
      <div className="pen-counter-dots" aria-label={`클릭 진행 ${displayClicks} / 3`}>
        {[1, 2, 3].map((step) => (
          <span key={step} className={`pen-dot ${displayClicks >= step ? 'is-lit' : ''}`}>
            {step}
          </span>
        ))}
      </div>

      <div className="pen-assembly">
        <button
          id="action-click-pen-btn"
          type="button"
          className={`pen-knock-btn ${pressed ? 'is-pressed' : ''}`}
          disabled={!active || completed}
          onPointerDown={(e) => {
            e.preventDefault();
            handleKnock();
          }}
        >
          딸깍!
        </button>
        <div className="pen-body">
          <span className="pen-clip" />
          <span className="pen-brand">0.5mm SPEED</span>
        </div>
        <div className="pen-cone">
          <span className={`pen-nib ${nibOut ? 'is-out' : ''}`} />
        </div>
      </div>

      {!completed && (
        <p className="prop-cue">
          {active ? `노란 버튼을 광속 3연타! (${displayClicks}/3)` : 'START 후 볼펜 버튼을 3번 딸깍거리세요'}
        </p>
      )}
    </div>
  );
}

/* 4. 펜 뚜껑 딱 꽂기 (Cap the Pen: drag cap to pen tip) */
function CapPenProp({
  active,
  completed,
  onComplete,
}: {
  active: boolean;
  completed: boolean;
  onComplete: (count: number) => void;
}) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setOffset({ x: 0, y: 0 });
      dragOriginRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragOriginRef.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || !dragOriginRef.current) return;
    const nx = Math.max(-165, Math.min(40, e.clientX - dragOriginRef.current.x));
    const ny = Math.max(-55, Math.min(55, e.clientY - dragOriginRef.current.y));
    setOffset({ x: nx, y: ny });

    // Target snap zone: cap moved left by >= 102px and vertically aligned within 38px
    if (nx <= -102 && Math.abs(ny) <= 42) {
      doneRef.current = true;
      setOffset({ x: -136, y: 0 });
      comicSound.playPenClick(3);
      comicSound.playActionDone();
      onComplete(1);
    }
  };

  const handlePointerUp = () => {
    if (!doneRef.current) {
      setOffset({ x: 0, y: 0 });
    }
    dragOriginRef.current = null;
  };

  const capX = completed ? -136 : offset.x;
  const capY = completed ? 0 : offset.y;

  return (
    <div className="prop-cap-wrap">
      <div className="cap-arena">
        <div className="marker-body">
          <span className="marker-label">BOARD MARKER</span>
          <span className="marker-tip" />
        </div>

        <div className="cap-guide-dots" aria-hidden="true">
          ← ← ←
        </div>

        <div
          id="action-cap-pen-draggable"
          className={`marker-cap ${completed ? 'is-snapped' : ''}`}
          style={{ transform: `translate(${capX}px, ${capY}px)` }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <span className="marker-cap-clip" />
          <span className="marker-cap-text">{completed ? '딱!' : '뚜껑'}</span>
        </div>
      </div>

      {!completed && (
        <p className="prop-cue">
          {active ? '오른쪽 뚜껑을 끌어다 펜 끝에 딱! 꽂으세요' : 'START 후 뚜껑을 펜 끝에 꽂으세요'}
        </p>
      )}
    </div>
  );
}

/* 5. 모기 한 방 잡기 (Swat the Mosquito) */
function SwatMosquitoProp({
  active,
  completed,
  onComplete,
}: {
  active: boolean;
  completed: boolean;
  onComplete: (count: number) => void;
}) {
  const [pos, setPos] = useState({ x: 50, y: 48, flip: false });
  const [misses, setMisses] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const attemptsRef = useRef(0);
  const arenaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!active && !completed) {
      attemptsRef.current = 0;
      setMisses([]);
      setPos({ x: 50, y: 48, flip: false });
    }
  }, [active, completed]);

  useEffect(() => {
    if (!active || completed) return;
    let rafId = 0;
    const t0 = performance.now();
    const phaseA = Math.random() * Math.PI * 2;
    const phaseB = Math.random() * Math.PI * 2;

    const animate = () => {
      const t = (performance.now() - t0) / 1000;
      const nx = 50 + Math.sin(t * 3.1 + phaseA) * 34;
      const ny = 48 + Math.cos(t * 4.2 + phaseB) * 26;
      const vx = Math.cos(t * 3.1 + phaseA);
      setPos({ x: nx, y: ny, flip: vx < 0 });
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, completed]);

  const handleArenaMiss = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || !arenaRef.current) return;
    attemptsRef.current += 1;
    const rect = arenaRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const id = Date.now() + Math.random();
    comicSound.playSlap(false);
    setMisses((prev) => [...prev.slice(-3), { id, x, y }]);
    window.setTimeout(() => {
      setMisses((prev) => prev.filter((m) => m.id !== id));
    }, 550);
  };

  const handleMosquitoHit = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!active || completed) return;
    attemptsRef.current += 1;
    comicSound.playSlap(true);
    onComplete(attemptsRef.current);
  };

  return (
    <div
      ref={arenaRef}
      className="mosquito-arena"
      onPointerDown={handleArenaMiss}
    >
      {misses.map((m) => (
        <span
          key={m.id}
          className="slap-miss-mark"
          style={{ left: `${m.x}%`, top: `${m.y}%` }}
          aria-hidden="true"
        >
          헛스윙!
        </span>
      ))}

      <button
        id="action-mosquito-target"
        type="button"
        className={`mosquito-btn ${completed ? 'is-squashed' : ''}`}
        style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
        disabled={!active || completed}
        onPointerDown={handleMosquitoHit}
        aria-label="모기 잡기"
      >
        <svg
          viewBox="0 0 64 64"
          width="54"
          height="54"
          className={pos.flip ? 'is-flipped-x' : ''}
          aria-hidden="true"
        >
          {completed ? (
            <g>
              <polygon
                points="32,4 39,20 57,16 45,30 58,46 39,42 32,59 25,42 6,46 19,30 7,16 25,20"
                fill="#ff5c39"
                stroke="#231c18"
                strokeWidth="3"
              />
              <text x="32" y="37" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="900">
                짝!
              </text>
            </g>
          ) : (
            <g stroke="#231c18" strokeWidth="2.5" strokeLinecap="round">
              <ellipse cx="26" cy="20" rx="11" ry="6" fill="#e6f4ff" transform="rotate(-24 26 20)" />
              <ellipse cx="38" cy="20" rx="11" ry="6" fill="#e6f4ff" transform="rotate(24 38 20)" />
              <ellipse cx="32" cy="34" rx="9" ry="6" fill="#3a3330" />
              <circle cx="43" cy="33" r="5" fill="#3a3330" />
              <line x1="48" y1="34" x2="57" y2="38" strokeWidth="2.8" />
              <circle cx="44.5" cy="32" r="1.4" fill="#ffeb3b" stroke="none" />
              <path d="M26 40 L20 50 M32 40 L31 52 M38 39 L44 50" fill="none" />
            </g>
          )}
        </svg>
      </button>

      {!completed && (
        <p className="prop-cue prop-cue--bottom">
          {active ? '윙윙~ 모기를 정확히 짝! 눌러 잡으세요' : 'START 후 날아다니는 모기를 잡으세요'}
        </p>
      )}
    </div>
  );
}
