import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { comicSound } from '../../utils/sound';
import type { PropComponentProps } from './DeskPlusProps';

/* 16. USB 뒤집어 꽂기 (Step 1: tap to flip right-side up -> Step 2: drag left into port) */
export function PlugUsbProp({ active, completed, onComplete }: PropComponentProps) {
  const [flipped, setFlipped] = useState(false);
  const [offsetX, setOffsetX] = useState(0);
  const [wrongMsg, setWrongMsg] = useState(false);
  const dragRef = useRef<{ startX: number; moved: boolean } | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setFlipped(false);
      setOffsetX(0);
      setWrongMsg(false);
      dragRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX - offsetX, moved: false };
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || !dragRef.current) return;
    const nx = Math.max(-145, Math.min(20, e.clientX - dragRef.current.startX));
    if (Math.abs(nx - offsetX) > 6) dragRef.current.moved = true;
    setOffsetX(nx);

    if (nx <= -102) {
      if (!flipped) {
        // Classic upside-down USB bounce!
        comicSound.playFoul();
        setWrongMsg(true);
        setOffsetX(0);
        dragRef.current = null;
        window.setTimeout(() => setWrongMsg(false), 650);
        return;
      }
      doneRef.current = true;
      setOffsetX(-124);
      comicSound.playPenClick(3);
      comicSound.playActionDone();
      onComplete(2);
    }
  };

  const onUp = () => {
    if (!dragRef.current || doneRef.current) return;
    const wasTap = !dragRef.current.moved;
    dragRef.current = null;
    if (wasTap) {
      const nextFlipped = !flipped;
      setFlipped(nextFlipped);
      setWrongMsg(false);
      comicSound.playPenClick(nextFlipped ? 2 : 0);
    } else if (!doneRef.current) {
      setOffsetX(0);
    }
  };

  const isFlipped = completed || flipped;
  const x = completed ? -124 : offsetX;

  return (
    <div className="prop-stack-center">
      <div className="step-pill-row">
        <span className={`step-badge ${isFlipped ? 'is-done' : 'is-now'}`}>① 탭해서 뒤집기</span>
        <span className={`step-badge ${completed ? 'is-done' : isFlipped ? 'is-now' : ''}`}>② 포트에 꽂기</span>
      </div>

      <div className="usb-arena">
        <div className={`usb-port ${completed ? 'is-connected' : ''}`}>
          <span>USB</span>
          <div className="usb-port-slot" />
        </div>

        <div
          id="action-plug-usb"
          className={`usb-stick ${isFlipped ? 'is-rightside' : 'is-upsidedown'}`}
          style={{ transform: `translateX(${x}px)` }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <div className="usb-metal-head">
            <span className="usb-metal-hole" />
          </div>
          <div className="usb-plastic-body">
            <span>{isFlipped ? '정방향 ✓ ←' : '거꾸로! 탭!'}</span>
          </div>
        </div>
      </div>

      {wrongMsg && <span className="inline-wrong-chip">앗! 거꾸로임! 먼저 탭해서 뒤집으세요!</span>}
      {!completed && !wrongMsg && (
        <p className="prop-cue">
          {!active
            ? 'START 후 ① USB 탭해 뒤집고 ② 왼쪽 포트에 꽂으세요'
            : !isFlipped
              ? '① USB를 한 번 탭해서 정방향으로 뒤집으세요!'
              : '② 이제 왼쪽 USB 포트에 푹! 끌어다 꽂으세요!'}
        </p>
      )}
    </div>
  );
}

/* 17. 지폐 접어 봉투 넣기 (Step 1: fold bill left -> Step 2: drag folded bill into envelope) */
export function BillEnvelopeProp({ active, completed, onComplete }: PropComponentProps) {
  const [folded, setFolded] = useState(false);
  const [foldProgress, setFoldProgress] = useState(0);
  const [dragX, setDragX] = useState(0);
  const startXRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setFolded(false);
      setFoldProgress(0);
      setDragX(0);
      startXRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const onBillDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startXRef.current = e.clientX;
  };

  const onBillMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || startXRef.current === null) return;
    if (!folded) {
      const dx = startXRef.current - e.clientX;
      const ratio = Math.max(0, Math.min(1, dx / 95));
      setFoldProgress(ratio);
      if (ratio >= 0.72) {
        setFolded(true);
        setFoldProgress(1);
        startXRef.current = null;
        comicSound.playPaperSwish();
      }
    } else {
      const dx = Math.max(-10, Math.min(150, e.clientX - startXRef.current));
      setDragX(dx);
      if (dx >= 102) {
        doneRef.current = true;
        setDragX(132);
        comicSound.playPaperSwish();
        comicSound.playActionDone();
        onComplete(2);
      }
    }
  };

  const onBillUp = () => {
    if (!folded) setFoldProgress(0);
    else if (!doneRef.current) setDragX(0);
    startXRef.current = null;
  };

  const isFolded = completed || folded;

  return (
    <div className="prop-stack-center">
      <div className="step-pill-row">
        <span className={`step-badge ${isFolded ? 'is-done' : 'is-now'}`}>① 왼쪽으로 반 접기</span>
        <span className={`step-badge ${completed ? 'is-done' : isFolded ? 'is-now' : ''}`}>② 봉투에 쏙!</span>
      </div>

      <div className="envelope-arena">
        <div
          id="action-bill-envelope"
          className={`mini-bill-draggable ${isFolded ? 'is-folded' : ''}`}
          style={{ transform: `translateX(${completed ? 132 : dragX}px)`, opacity: completed ? 0 : 1 }}
          onPointerDown={onBillDown}
          onPointerMove={onBillMove}
          onPointerUp={onBillUp}
          onPointerCancel={onBillUp}
        >
          {isFolded ? (
            <span className="mini-bill-folded">만원 →→</span>
          ) : (
            <div className="mini-bill-open">
              <span>10,000</span>
              <span
                className="mini-bill-flap"
                style={{ transform: `rotateY(${-foldProgress * 170}deg)` }}
              >
                ← 접기
              </span>
            </div>
          )}
        </div>

        <div className={`cash-envelope ${completed ? 'is-filled' : ''}`}>
          <div className="envelope-flap" />
          <strong>{completed ? '쏙! 완료' : '용돈 봉투'}</strong>
        </div>
      </div>

      {!completed && (
        <p className="prop-cue">
          {!active
            ? 'START 후 ① 지폐를 반 접고 ② 오른쪽 봉투에 넣으세요'
            : !isFolded
              ? '① 지폐를 왼쪽으로 휙! 반 접으세요'
              : '② 접힌 지폐를 오른쪽 봉투 속으로 쏙! 드래그'}
        </p>
      )}
    </div>
  );
}

/* 18. 티백 3번 우리고 꺼내기 (Dip down into mug 3 times -> pull UP out) */
export function DipTeabagProp({ active, completed, onComplete }: PropComponentProps) {
  const [y, setY] = useState(0); // 0 (top) .. 78 (in mug)
  const [dips, setDips] = useState(0);
  const inCupRef = useRef(false);
  const dipsRef = useRef(0);
  const startYRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setY(0);
      setDips(0);
      inCupRef.current = false;
      dipsRef.current = 0;
      startYRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startYRef.current = e.clientY - y;
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || startYRef.current === null) return;
    const ny = Math.max(-28, Math.min(82, e.clientY - startYRef.current));
    setY(ny);

    if (ny >= 56 && !inCupRef.current && dipsRef.current < 3) {
      inCupRef.current = true;
      dipsRef.current += 1;
      setDips(dipsRef.current);
      comicSound.playSplash(dipsRef.current);
    } else if (ny <= 18 && inCupRef.current) {
      inCupRef.current = false;
    }

    if (dipsRef.current >= 3 && ny <= -10) {
      doneRef.current = true;
      setY(-26);
      comicSound.playActionDone();
      onComplete(4);
    }
  };

  const onUp = () => {
    startYRef.current = null;
  };

  const displayDips = completed ? 3 : dips;
  const teaAlpha = 0.25 + displayDips * 0.23;

  return (
    <div
      id="action-dip-teabag"
      className="prop-interactive"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="step-pill-row">
        <span className={`step-badge ${displayDips >= 3 ? 'is-done' : 'is-now'}`}>
          ① 3번 퐁당 ({displayDips}/3)
        </span>
        <span className={`step-badge ${completed ? 'is-done' : displayDips >= 3 ? 'is-now' : ''}`}>
          ② 위로 쏙 꺼내기
        </span>
      </div>

      <div className="teabag-scene">
        <div className="teabag-assembly" style={{ transform: `translateY(${completed ? -26 : y}px)` }}>
          <div className="teabag-tag">TEA</div>
          <div className="teabag-string" />
          <div className="teabag-pouch">{displayDips >= 3 ? '↑ 꺼내!' : '↓ 퐁당'}</div>
        </div>
        <div className="tea-mug">
          <div className="tea-liquid" style={{ backgroundColor: `rgba(176, 86, 26, ${teaAlpha})` }} />
          <div className="tea-mug-handle" />
          <span className="tea-mug-label">{completed ? '진한 홍차!' : `농도 ${displayDips}/3`}</span>
        </div>
      </div>

      {!completed && (
        <p className="prop-cue">
          {!active
            ? 'START 후 티백을 3번 퐁당 담갔다 위로 꺼내세요'
            : displayDips < 3
              ? `① 아래위로 흔들어 3번 퐁당 담그세요 (${displayDips}/3)`
              : '② 다 우러났어요! 이제 위로 쏙 꺼내세요!'}
        </p>
      )}
    </div>
  );
}

/* 19. 라면 스프 뜯어 붓기 (Step 1: swipe tear top -> Step 2: drag packet over ramen bowl) */
export function RamenSoupProp({ active, completed, onComplete }: PropComponentProps) {
  const [torn, setTorn] = useState(false);
  const [tearProgress, setTearProgress] = useState(0);
  const [dragX, setDragX] = useState(0);
  const startXRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setTorn(false);
      setTearProgress(0);
      setDragX(0);
      startXRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startXRef.current = e.clientX;
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || startXRef.current === null) return;
    if (!torn) {
      const dx = Math.max(0, e.clientX - startXRef.current);
      const ratio = Math.min(1, dx / 76);
      setTearProgress(ratio);
      if (ratio >= 0.78) {
        setTorn(true);
        setTearProgress(1);
        startXRef.current = null;
        comicSound.playPaperSwish();
      }
    } else {
      const dx = Math.max(-10, Math.min(148, e.clientX - startXRef.current));
      setDragX(dx);
      if (dx >= 98) {
        doneRef.current = true;
        setDragX(124);
        comicSound.playFizzPop();
        comicSound.playActionDone();
        onComplete(2);
      }
    }
  };

  const onUp = () => {
    if (!torn) setTearProgress(0);
    else if (!doneRef.current) setDragX(0);
    startXRef.current = null;
  };

  const isTorn = completed || torn;

  return (
    <div className="prop-stack-center">
      <div className="step-pill-row">
        <span className={`step-badge ${isTorn ? 'is-done' : 'is-now'}`}>① 절취선 오른쪽 뜯기</span>
        <span className={`step-badge ${completed ? 'is-done' : isTorn ? 'is-now' : ''}`}>② 라면에 붓기</span>
      </div>

      <div className="soup-arena">
        <div
          id="action-ramen-soup"
          className={`soup-packet ${isTorn ? 'is-torn' : ''}`}
          style={{
            transform: `translateX(${completed ? 116 : dragX}px) rotate(${completed ? 52 : dragX > 40 ? 28 : 0}deg)`,
          }}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <div
            className="soup-tear-top"
            style={{
              transform: isTorn ? 'translate(26px, -22px) rotate(18deg)' : `translateX(${tearProgress * 18}px)`,
              opacity: isTorn ? 0 : 1,
            }}
          >
            ✂ 뜯기 →
          </div>
          <strong>분말스프</strong>
          <span>{isTorn ? '라면으로 →→' : '매운맛'}</span>
        </div>

        <div className={`soup-bowl ${completed ? 'is-seasoned' : ''}`}>
          {completed && <div className="soup-powder-fall" aria-hidden="true">•••</div>}
          <span>🍜</span>
          <strong>{completed ? '촤르륵 완료!' : '면 그릇'}</strong>
        </div>
      </div>

      {!completed && (
        <p className="prop-cue">
          {!active
            ? 'START 후 ① 스프 윗면을 뜯고 ② 라면에 부으세요'
            : !isTorn
              ? '① 스프 봉지를 오른쪽으로 휙! 뜯으세요'
              : '② 스프 봉지를 오른쪽 라면 위로 끌어다 부으세요!'}
        </p>
      )}
    </div>
  );
}

/* 20. 볼펜 광속 5연타 (HARD) */
export function ClickPenHardProp({ active, completed, onComplete }: PropComponentProps) {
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
    window.setTimeout(() => setPressed(false), 65);
    if (next >= 5) {
      comicSound.playActionDone();
      onComplete(next);
    }
  };

  const count = completed ? 5 : clicks;
  const nibOut = count % 2 === 1;

  return (
    <div className="prop-pen-wrap">
      <div className="pen-counter-dots">
        {[1, 2, 3, 4, 5].map((step) => (
          <span key={step} className={`pen-dot ${count >= step ? 'is-lit' : ''}`}>
            {step}
          </span>
        ))}
      </div>

      <div className="pen-assembly">
        <button
          id="action-click-pen-hard-btn"
          type="button"
          className={`pen-knock-btn pen-knock-btn--hard ${pressed ? 'is-pressed' : ''}`}
          disabled={!active || completed}
          onPointerDown={(e) => {
            e.preventDefault();
            handleKnock();
          }}
        >
          5연타!
        </button>
        <div className="pen-body pen-body--hard">
          <span className="pen-clip" />
          <span className="pen-brand">HARD · ×5</span>
        </div>
        <div className="pen-cone">
          <span className={`pen-nib ${nibOut ? 'is-out' : ''}`} />
        </div>
      </div>

      {!completed && (
        <p className="prop-cue">
          {active ? `하드 모드! 광속 5연타!! (${count}/5)` : 'START 후 볼펜 버튼을 5번 딸깍거리세요'}
        </p>
      )}
    </div>
  );
}

/* 21. 모기 2마리 쌍잡기 (HARD) */
export function SwatMosquitoHardProp({ active, completed, onComplete }: PropComponentProps) {
  const [killed, setKilled] = useState<[boolean, boolean]>([false, false]);
  const [bugs, setBugs] = useState([
    { x: 32, y: 42, flip: false },
    { x: 68, y: 54, flip: true },
  ]);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setKilled([false, false]);
      doneRef.current = false;
    }
  }, [active, completed]);

  useEffect(() => {
    if (!active || completed) return;
    let rafId = 0;
    const t0 = performance.now();

    const animate = () => {
      const t = (performance.now() - t0) / 1000;
      setBugs([
        {
          x: 42 + Math.sin(t * 3.4 + 0.5) * 32,
          y: 44 + Math.cos(t * 4.5) * 24,
          flip: Math.cos(t * 3.4 + 0.5) < 0,
        },
        {
          x: 58 + Math.cos(t * 3.8 + 1.8) * 32,
          y: 52 + Math.sin(t * 4.9 + 1.1) * 24,
          flip: -Math.sin(t * 3.8 + 1.8) < 0,
        },
      ]);
      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, completed]);

  const hitBug = (idx: 0 | 1) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!active || completed || doneRef.current || killed[idx]) return;
    const next: [boolean, boolean] = [...killed];
    next[idx] = true;
    setKilled(next);
    comicSound.playSlap(true);
    if (next[0] && next[1]) {
      doneRef.current = true;
      onComplete(2);
    }
  };

  return (
    <div className="mosquito-arena">
      {([0, 1] as const).map((idx) => {
        const isDead = completed || killed[idx];
        const b = bugs[idx];
        return (
          <button
            key={idx}
            id={`action-mosquito-hard-${idx}`}
            type="button"
            className={`mosquito-btn ${isDead ? 'is-squashed' : ''}`}
            style={{ left: `${b.x}%`, top: `${b.y}%` }}
            disabled={!active || isDead}
            onPointerDown={hitBug(idx)}
            aria-label={`모기 ${idx + 1} 잡기`}
          >
            <svg viewBox="0 0 64 64" width="52" height="52" className={b.flip ? 'is-flipped-x' : ''}>
              {isDead ? (
                <g>
                  <polygon
                    points="32,4 39,20 57,16 45,30 58,46 39,42 32,59 25,42 6,46 19,30 7,16 25,20"
                    fill="#ff5c39"
                    stroke="#231c18"
                    strokeWidth="3"
                  />
                  <text x="32" y="37" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="900">
                    짝!
                  </text>
                </g>
              ) : (
                <g stroke="#231c18" strokeWidth="2.5" strokeLinecap="round">
                  <ellipse cx="26" cy="20" rx="11" ry="6" fill="#ffe5ec" transform="rotate(-24 26 20)" />
                  <ellipse cx="38" cy="20" rx="11" ry="6" fill="#ffe5ec" transform="rotate(24 38 20)" />
                  <ellipse cx="32" cy="34" rx="9" ry="6" fill="#231c18" />
                  <circle cx="43" cy="33" r="5" fill="#231c18" />
                  <line x1="48" y1="34" x2="57" y2="38" strokeWidth="2.8" />
                  <circle cx="44.5" cy="32" r="1.5" fill="#ff5c39" stroke="none" />
                  <path d="M26 40 L20 50 M32 40 L31 52 M38 39 L44 50" fill="none" />
                </g>
              )}
            </svg>
          </button>
        );
      })}
      {!completed && (
        <p className="prop-cue prop-cue--bottom">
          {active
            ? `하드 모드! 모기 2마리 모두 잡으세요 (${(killed[0] ? 1 : 0) + (killed[1] ? 1 : 0)}/2)`
            : 'START 후 모기 2마리를 전부 잡으세요'}
        </p>
      )}
    </div>
  );
}

/* 22. 지폐 2번 접기 (HARD: Step 1 left fold -> Step 2 upward fold) */
export function FoldBillHardProp({ active, completed, onComplete }: PropComponentProps) {
  const [step1Done, setStep1Done] = useState(false);
  const [prog, setProg] = useState(0);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setStep1Done(false);
      setProg(0);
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
    if (!step1Done) {
      const dx = startRef.current.x - e.clientX;
      const r = Math.max(0, Math.min(1, dx / 110));
      setProg(r);
      if (r >= 0.72) {
        setStep1Done(true);
        setProg(0);
        startRef.current = null;
        comicSound.playPaperSwish();
      }
    } else {
      const dy = startRef.current.y - e.clientY;
      const r = Math.max(0, Math.min(1, dy / 80));
      setProg(r);
      if (r >= 0.72) {
        doneRef.current = true;
        setProg(1);
        comicSound.playPaperSwish();
        comicSound.playActionDone();
        onComplete(2);
      }
    }
  };

  const onUp = () => {
    if (!doneRef.current) setProg(0);
    startRef.current = null;
  };

  const isStep1 = completed || step1Done;

  return (
    <div
      id="action-fold-bill-hard"
      className="prop-interactive"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="step-pill-row">
        <span className={`step-badge ${isStep1 ? 'is-done' : 'is-now'}`}>① 왼쪽으로 반 접기</span>
        <span className={`step-badge ${completed ? 'is-done' : isStep1 ? 'is-now' : ''}`}>② 위로 또 접기</span>
      </div>

      {!isStep1 ? (
        <div className="bill-scene bill-scene--gold">
          <div className="bill-half bill-half--left bill-half--gold">
            <div className="bill-inner">
              <span className="bill-bank">방구석은행</span>
              <strong className="bill-amount">50,000</strong>
            </div>
          </div>
          <div className="bill-half bill-half--right" style={{ transform: `rotateY(${-prog * 176}deg)` }}>
            <div className="bill-face bill-face--front bill-face--gold">
              <div className="bill-inner bill-inner--right">
                <span className="bill-corner">오만원</span>
                <span className="bill-arrow-hint">← 1차 접기</span>
              </div>
            </div>
            <div className="bill-face bill-face--back">
              <span className="bill-folded-stamp">1차 완료</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="bill-vertical-scene">
          <div className="bill-v-half bill-v-half--top">
            <strong>{completed ? '딱딱! 2단 완료' : '50,000'}</strong>
          </div>
          <div
            className="bill-v-half bill-v-half--bottom"
            style={{ transform: `rotateX(${(completed ? 1 : prog) * 174}deg)` }}
          >
            <span>{completed ? '' : '↑ 위로 2차 접기!'}</span>
          </div>
        </div>
      )}

      {!completed && (
        <p className="prop-cue">
          {!active
            ? 'START 후 ① 왼쪽으로 접고 ② 위로 한 번 더 접으세요'
            : !isStep1
              ? '① 오만원권을 왼쪽으로 휙! 반 접으세요'
              : '② 이제 아래쪽을 위로 휙! 한 번 더 접으세요!'}
        </p>
      )}
    </div>
  );
}
