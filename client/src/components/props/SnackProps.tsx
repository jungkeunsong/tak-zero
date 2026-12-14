import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { comicSound } from '../../utils/sound';
import type { PropComponentProps } from './DeskPlusProps';

/* 11. 컵라면 뚜껑 뜯기 (Pull lid UP to dotted line) */
export function CupRamenProp({ active, completed, onComplete }: PropComponentProps) {
  const [peel, setPeel] = useState(0);
  const startYRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setPeel(0);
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
    const ratio = Math.max(0, Math.min(1, dy / 92));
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
    startYRef.current = null;
  };

  const p = completed ? 1 : peel;

  return (
    <div
      id="action-cup-ramen"
      className="prop-interactive"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="ramen-cup-top">
        <div className="ramen-noodle-bed">
          <span>🍜</span>
          <strong>{completed ? '물 부을 준비 완료!' : '점선까지 뜯기'}</strong>
        </div>
        <div
          className="ramen-foil-lid"
          style={{ transform: `rotateX(${p * 125}deg)` }}
        >
          <span className="ramen-lid-title">매운 컵라면</span>
          <span className="ramen-lid-line">--- 여기까지 뜯기 ---</span>
          <span className="ramen-lid-tab">↑ 손잡이</span>
        </div>
      </div>
      {!completed && (
        <p className="prop-cue">
          {active ? '아래 손잡이를 위로 쭉! 뜯으세요' : 'START 후 컵라면 뚜껑을 위로 뜯으세요'}
        </p>
      )}
    </div>
  );
}

/* 12. 요구르트 빨대 푹 꽂기 (Drag straw straight DOWN) */
export function PokeStrawProp({ active, completed, onComplete }: PropComponentProps) {
  const [pushPx, setPushPx] = useState(0);
  const startYRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setPushPx(0);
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
    const dy = e.clientY - startYRef.current; // down is positive
    const clamped = Math.max(0, Math.min(76, dy));
    setPushPx(clamped);
    if (clamped >= 58) {
      doneRef.current = true;
      setPushPx(74);
      comicSound.playFizzPop();
      comicSound.playActionDone();
      onComplete(1);
    }
  };

  const onUp = () => {
    if (!doneRef.current) setPushPx(0);
    startYRef.current = null;
  };

  const y = completed ? 74 : pushPx;

  return (
    <div
      id="action-poke-straw"
      className="prop-interactive"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="yogurt-scene">
        <div className="straw-stick" style={{ transform: `translateY(${y}px)` }}>
          <span className="straw-hint">{completed ? '푹!' : '↓ 푹!'}</span>
        </div>
        <div className="yogurt-bottle">
          <div className={`yogurt-foil ${completed ? 'is-poked' : ''}`} />
          <div className="yogurt-neck" />
          <div className="yogurt-body">
            <span>야쿠르트</span>
          </div>
        </div>
      </div>
      {!completed && (
        <p className="prop-cue">
          {active ? '빨대를 아래로 푹! 끌어내려 꽂으세요' : 'START 후 빨대를 아래로 푹 꽂으세요'}
        </p>
      )}
    </div>
  );
}

/* 13. 병뚜껑 돌려 뽕! 따기 (Swipe horizontally across bottle cap to twist 3 ticks) */
export function TwistCapProp({ active, completed, onComplete }: PropComponentProps) {
  const [twist, setTwist] = useState(0); // 0..100
  const lastXRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setTwist(0);
      lastXRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastXRef.current = e.clientX;
  };

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || lastXRef.current === null) return;
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
    if (Math.abs(dx) < 1) return;
    setTwist((prev) => {
      const next = Math.min(100, prev + Math.abs(dx) * 0.55);
      if (Math.floor(next / 34) > Math.floor(prev / 34) && next < 100) {
        comicSound.playPenClick(Math.floor(next / 34));
      }
      if (next >= 100 && !doneRef.current) {
        doneRef.current = true;
        comicSound.playFizzPop();
        comicSound.playActionDone();
        onComplete(1);
      }
      return next;
    });
  };

  const onUp = () => {
    lastXRef.current = null;
  };

  const progress = completed ? 100 : twist;

  return (
    <div
      id="action-twist-cap"
      className="prop-interactive"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      <div className="bottle-scene">
        <div
          className={`bottle-cap-top ${completed ? 'is-popped' : ''}`}
          style={{
            transform: completed
              ? 'translateY(-44px) rotate(24deg)'
              : `translateY(${-(progress / 100) * 10}px)`,
          }}
        >
          <span
            className="cap-ridges"
            style={{ backgroundPositionX: `${progress * 2.4}px` }}
          />
          <span className="cap-text">{completed ? '뽕!!' : '⇄ 돌리기'}</span>
        </div>
        <div className="bottle-neck" />
        <div className="bottle-shoulders">
          <div className="twist-progress-bar">
            <div style={{ width: `${progress}%` }} />
          </div>
          <strong>사이다 500ml</strong>
        </div>
      </div>
      {!completed && (
        <p className="prop-cue">
          {active ? `뚜껑을 좌우로 휙휙 돌려 따세요! (${Math.round(progress)}%)` : 'START 후 병뚜껑을 좌우로 돌려 따세요'}
        </p>
      )}
    </div>
  );
}

/* 14. 바나나 껍질 쓱쓱 까기 (Peel left & right skins down) */
export function PeelBananaProp({ active, completed, onComplete }: PropComponentProps) {
  const [peeled, setPeeled] = useState<{ left: boolean; right: boolean }>({ left: false, right: false });
  const dragSideRef = useRef<'left' | 'right' | null>(null);
  const startYRef = useRef<number | null>(null);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setPeeled({ left: false, right: false });
      dragSideRef.current = null;
      startYRef.current = null;
      doneRef.current = false;
    }
  }, [active, completed]);

  const startSide = (side: 'left' | 'right') => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || peeled[side]) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragSideRef.current = side;
    startYRef.current = e.clientY;
  };

  const moveSide = (side: 'left' | 'right') => (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || completed || doneRef.current || dragSideRef.current !== side || startYRef.current === null) return;
    const dy = e.clientY - startYRef.current;
    if (dy >= 44) {
      const next = { ...peeled, [side]: true };
      setPeeled(next);
      dragSideRef.current = null;
      startYRef.current = null;
      comicSound.playPaperSwish();
      if (next.left && next.right) {
        doneRef.current = true;
        comicSound.playActionDone();
        onComplete(2);
      }
    }
  };

  const leftDone = completed || peeled.left;
  const rightDone = completed || peeled.right;

  return (
    <div className="prop-stack-center">
      <div className="banana-scene">
        <div className="banana-fruit">
          <span>{completed ? '🍌 꿀맛!' : '바나나'}</span>
        </div>
        <div
          id="banana-peel-left"
          className={`banana-peel banana-peel--left ${leftDone ? 'is-peeled' : ''}`}
          onPointerDown={startSide('left')}
          onPointerMove={moveSide('left')}
        >
          {leftDone ? '' : '↓ 왼껍질'}
        </div>
        <div
          id="banana-peel-right"
          className={`banana-peel banana-peel--right ${rightDone ? 'is-peeled' : ''}`}
          onPointerDown={startSide('right')}
          onPointerMove={moveSide('right')}
        >
          {rightDone ? '' : '↓ 오른껍질'}
        </div>
      </div>
      {!completed && (
        <p className="prop-cue">
          {active
            ? `좌우 껍질을 각각 아래로 쓱! 까세요 (${(leftDone ? 1 : 0) + (rightDone ? 1 : 0)}/2)`
            : 'START 후 바나나 좌우 껍질을 아래로 까세요'}
        </p>
      )}
    </div>
  );
}

/* 15. 계란 톡톡 탁! 깨기 (Tap egg 3 times to crack open yolk) */
export function CrackEggProp({ active, completed, onComplete }: PropComponentProps) {
  const [hits, setHits] = useState(0);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!active && !completed) {
      setHits(0);
      doneRef.current = false;
    }
  }, [active, completed]);

  const handleTap = () => {
    if (!active || completed || doneRef.current) return;
    const next = hits + 1;
    setHits(next);
    comicSound.playPenClick(next);
    if (next >= 3) {
      doneRef.current = true;
      comicSound.playSplash(2);
      comicSound.playActionDone();
      onComplete(3);
    }
  };

  const count = completed ? 3 : hits;

  return (
    <div className="prop-stack-center">
      <button
        id="action-crack-egg"
        type="button"
        className={`egg-stage-btn ${count >= 3 ? 'is-cracked' : ''}`}
        disabled={!active || completed}
        onPointerDown={(e) => {
          e.preventDefault();
          handleTap();
        }}
      >
        {count >= 3 ? (
          <div className="fried-egg-result">
            <div className="egg-white">
              <div className="egg-yolk">탁!</div>
            </div>
          </div>
        ) : (
          <div className={`whole-egg crack-lv-${count}`}>
            <span className="egg-crack-mark">{count === 0 ? '톡!' : count === 1 ? '금감!' : '한번더!'}</span>
            {count >= 1 && <span className="crack-line crack-line--1" />}
            {count >= 2 && <span className="crack-line crack-line--2" />}
          </div>
        )}
      </button>
      {!completed && (
        <p className="prop-cue">
          {active ? `계란을 3번 톡-톡-탁! 두드리세요 (${count}/3)` : 'START 후 계란을 3번 두드려 깨세요'}
        </p>
      )}
    </div>
  );
}
