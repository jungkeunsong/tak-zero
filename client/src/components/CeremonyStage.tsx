import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  CEREMONY_RECIPES,
  RECIPE_BY_SHAPE,
  TAK_CONFIG,
  compactStroke,
  evaluateCeremonyShapes,
  recognizeCeremonyShape,
  type CeremonyShape,
  type StrokePoint,
} from '@shared/challenges';
import { comicSound } from '../utils/sound';

interface CeremonyStageProps {
  headlineMetric: string;
  referenceMs: number;
  onFinish: (strokes: StrokePoint[][], shapes: CeremonyShape[]) => void;
}

export function CeremonyStage({ headlineMetric, referenceMs, onFinish }: CeremonyStageProps) {
  const [subPhase, setSubPhase] = useState<'drawing' | 'reveal'>('drawing');
  const [remainingMs, setRemainingMs] = useState<number>(TAK_CONFIG.CEREMONY_DRAW_DURATION_MS);
  const [summonedShapes, setSummonedShapes] = useState<Array<Exclude<CeremonyShape, 'none'>>>([]);
  const [allStrokes, setAllStrokes] = useState<StrokePoint[][]>([]);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const [livePopKey, setLivePopKey] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentStrokeRef = useRef<StrokePoint[]>([]);
  const strokesRef = useRef<StrokePoint[][]>([]);
  const shapesRef = useRef<Array<Exclude<CeremonyShape, 'none'>>>([]);
  const isDrawingRef = useRef(false);
  const revealedRef = useRef(false);
  const revealTimerRef = useRef<number | null>(null);
  const clearCanvasTimerRef = useRef<number | null>(null);

  const triggerReveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    isDrawingRef.current = false;

    // If user is mid-stroke when timer expires, include it!
    if (currentStrokeRef.current.length >= 4 && strokesRef.current.length < TAK_CONFIG.MAX_CEREMONY_STROKES) {
      const compacted = compactStroke(currentStrokeRef.current, 48);
      const shape = recognizeCeremonyShape(compacted);
      if (shape !== 'none') {
        strokesRef.current = [...strokesRef.current, compacted];
        shapesRef.current = [...shapesRef.current, shape];
        setAllStrokes(strokesRef.current);
        setSummonedShapes(shapesRef.current);
      }
      currentStrokeRef.current = [];
    }

    setSubPhase('reveal');
    const summary = evaluateCeremonyShapes(shapesRef.current, referenceMs);
    comicSound.playCeremonySummon(summary.shape);

    revealTimerRef.current = window.setTimeout(() => {
      onFinish(strokesRef.current, shapesRef.current);
    }, TAK_CONFIG.CEREMONY_REVEAL_DURATION_MS);
  }, [onFinish, referenceMs]);

  // 5.0s multi-summon drawing timer
  useEffect(() => {
    if (subPhase !== 'drawing') return;
    const startedAt = performance.now();
    let rafId = 0;

    const tick = () => {
      const left = Math.max(0, TAK_CONFIG.CEREMONY_DRAW_DURATION_MS - (performance.now() - startedAt));
      setRemainingMs(left);
      if (left <= 0) {
        triggerReveal();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [subPhase, triggerReveal]);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current);
      if (clearCanvasTimerRef.current !== null) window.clearTimeout(clearCanvasTimerRef.current);
    };
  }, []);

  const drawCanvasStroke = useCallback((points: StrokePoint[], flashGold = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (points.length < 2) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    ctx.strokeStyle = '#231c18';
    ctx.lineWidth = flashGold ? 15 : 12;
    ctx.stroke();

    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    if (flashGold) {
      grad.addColorStop(0, '#ffd23f');
      grad.addColorStop(1, '#25b880');
    } else {
      grad.addColorStop(0, '#ff5c39');
      grad.addColorStop(0.55, '#ffb800');
      grad.addColorStop(1, '#25b880');
    }
    ctx.strokeStyle = grad;
    ctx.lineWidth = flashGold ? 9 : 7;
    ctx.stroke();

    const last = points[points.length - 1];
    ctx.beginPath();
    ctx.arc(last.x, last.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#231c18';
    ctx.stroke();
  }, []);

  const getLocalPoint = (e: ReactPointerEvent<HTMLCanvasElement>): StrokePoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (subPhase !== 'drawing' || revealedRef.current) return;
    if (strokesRef.current.length >= TAK_CONFIG.MAX_CEREMONY_STROKES) return;
    if (clearCanvasTimerRef.current !== null) {
      window.clearTimeout(clearCanvasTimerRef.current);
      clearCanvasTimerRef.current = null;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getLocalPoint(e);
    currentStrokeRef.current = [pt];
    drawCanvasStroke([pt]);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || subPhase !== 'drawing' || revealedRef.current) return;
    const pt = getLocalPoint(e);
    currentStrokeRef.current.push(pt);
    drawCanvasStroke(currentStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || subPhase !== 'drawing' || revealedRef.current) return;
    isDrawingRef.current = false;

    const raw = currentStrokeRef.current;
    currentStrokeRef.current = [];
    if (raw.length < 4) {
      drawCanvasStroke([]);
      return;
    }

    const compacted = compactStroke(raw, 48);
    const shape = recognizeCeremonyShape(compacted);
    if (shape === 'none') {
      drawCanvasStroke([]);
      return;
    }

    // Summon immediately and stack onto the live hero!
    const alreadyHad = shapesRef.current.includes(shape);
    strokesRef.current = [...strokesRef.current, compacted];
    shapesRef.current = [...shapesRef.current, shape];
    setAllStrokes(strokesRef.current);
    setSummonedShapes(shapesRef.current);
    setLivePopKey((k) => k + 1);
    comicSound.playCeremonySummon(shape);

    const recipe = RECIPE_BY_SHAPE[shape];
    setToast({
      id: Date.now(),
      text: alreadyHad ? `${recipe.symbol} ${recipe.itemName} ×중첩!` : `${recipe.symbol} ${recipe.itemName} 소환!`,
    });

    // Brief golden flash then clear pad so player can immediately draw another shape!
    drawCanvasStroke(raw, true);
    clearCanvasTimerRef.current = window.setTimeout(() => {
      drawCanvasStroke([]);
      clearCanvasTimerRef.current = null;
    }, 150);

    // If player reached max strokes (10), jump right to finale reveal
    if (strokesRef.current.length >= TAK_CONFIG.MAX_CEREMONY_STROKES) {
      window.setTimeout(() => triggerReveal(), 220);
    }
  };

  const liveSummary = evaluateCeremonyShapes(summonedShapes, referenceMs);

  if (subPhase === 'reveal') {
    return (
      <div
        id="ceremony-reveal-stage"
        className={`ceremony-reveal ceremony-reveal--${liveSummary.shape}`}
      >
        <div className="shutter-flash" aria-hidden="true" />
        <div className="reveal-speedlines" aria-hidden="true" />

        <div className="reveal-top">
          <span className="ceremony-record-pill">{headlineMetric}</span>
          <span className="reveal-item-pill">
            {liveSummary.symbol} {liveSummary.title}
            {liveSummary.bonusScore > 0 ? ` · +${liveSummary.bonusScore} PTS` : ''}
          </span>
        </div>

        <div className="reveal-center">
          <div className="reveal-scene-box">
            <CeremonySceneArt shapes={liveSummary.shapes} width={220} />
          </div>
          <div className="reveal-copy">
            <span className="breaking-tag">
              {liveSummary.shapes.length >= 3
                ? `★ ${liveSummary.shapes.length}종 합체 대폭발! ★`
                : liveSummary.shapes.includes('spiral')
                  ? '★ HIDDEN SUMMON ★'
                  : liveSummary.shapes.length === 0
                    ? 'CEREMONY MISSED'
                    : '소환 성공! 찰칵!'}
            </span>
            <strong className="reveal-quote">“{liveSummary.quote}”</strong>
            {allStrokes.length > 0 && (
              <div className="drawn-gallery-row">
                {allStrokes.slice(0, 5).map((st, idx) => (
                  <StrokePreviewMini key={idx} stroke={st} size={32} />
                ))}
                {allStrokes.length > 5 && (
                  <span className="more-strokes-pill">+{allStrokes.length - 5}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const pct = (remainingMs / TAK_CONFIG.CEREMONY_DRAW_DURATION_MS) * 100;
  const uniqueSet = new Set(summonedShapes);

  return (
    <div id="ceremony-stage" className="ceremony-draw-stage">
      <div className="ceremony-topbar">
        <span className="ceremony-record-pill">{headlineMetric}</span>
        <span className="ceremony-draw-title">
          여러 도형을 연속으로 그려 합체 소환! ({uniqueSet.size}/6종)
        </span>
        <div className="ceremony-top-right">
          <span className="ceremony-timer-pill">{(remainingMs / 1000).toFixed(2)}s</span>
          {summonedShapes.length > 0 && (
            <button
              id="finish-ceremony-now-btn"
              type="button"
              className="btn-finish-ceremony"
              onClick={triggerReveal}
            >
              찰칵! 완료
            </button>
          )}
        </div>
      </div>

      <div className="ceremony-gauge-track">
        <div className="ceremony-gauge-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="multi-draw-body">
        <div className="draw-pad-wrap">
          <canvas
            id="ceremony-draw-canvas"
            ref={canvasRef}
            width={420}
            height={176}
            className="draw-pad-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
          {toast && (
            <span key={toast.id} className="summon-toast" aria-live="polite">
              {toast.text}
            </span>
          )}
          <span className="draw-pad-watermark" aria-hidden="true">
            {summonedShapes.length === 0
              ? '도형을 쓱 그려서 아이템 소환!'
              : '다른 도형도 계속 그려 합체하세요!'}
          </span>
        </div>

        <div className="live-hero-preview" aria-label="실시간 합체 세레모니 미리보기">
          <div key={livePopKey} className="live-hero-pop">
            <CeremonySceneArt shapes={liveSummary.shapes} width={172} />
          </div>
          <div className="live-hero-meta">
            <span className="live-combo-badge">
              {uniqueSet.size === 0 ? '대기 중...' : `${liveSummary.symbol} +${liveSummary.bonusScore} PTS`}
            </span>
          </div>
        </div>
      </div>

      <div className="recipe-strip" aria-label="세레모니 소환 도형 도감">
        {CEREMONY_RECIPES.map((r) => {
          const unlocked = uniqueSet.has(r.shape);
          return (
            <span
              key={r.shape}
              className={`recipe-chip ${r.hidden ? 'recipe-chip--hidden' : ''} ${unlocked ? 'is-summoned' : ''}`}
            >
              {unlocked ? '✓ ' : ''}
              <strong>{r.shortLabel}</strong>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Renders a crisp normalized mini-SVG thumbnail of a drawn stroke.
 */
export function StrokePreviewMini({ stroke, size = 36 }: { stroke: StrokePoint[]; size?: number }) {
  if (stroke.length < 2) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  stroke.forEach((p) => {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  });
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const scale = 30 / Math.max(w, h);
  const offX = (44 - w * scale) / 2;
  const offY = (44 - h * scale) / 2;
  const d = stroke
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${(offX + (p.x - minX) * scale).toFixed(1)},${(offY + (p.y - minY) * scale).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox="0 0 44 44" width={size} height={size} className="stroke-mini-svg" aria-hidden="true">
      <path d={d} fill="none" stroke="#231c18" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Stackable layered comic ceremony illustration:
 * ALL summoned items layer simultaneously onto the SAME hero & desk!
 */
export function CeremonySceneArt({
  shapes,
  foul = false,
  width = 180,
}: {
  shapes?: CeremonyShape[];
  foul?: boolean;
  width?: number;
}) {
  const height = Math.round((width * 150) / 220);
  const active = new Set((shapes ?? []).filter((s) => s !== 'none'));

  const hasCircle = active.has('circle');
  const hasTrophy = active.has('v_trophy');
  const hasCrown = active.has('crown');
  const hasLightning = active.has('lightning');
  const hasSlash = active.has('slash');
  const hasSpiral = active.has('spiral');
  const isEmpty = !foul && active.size === 0;

  return (
    <svg
      viewBox="0 0 220 150"
      width={width}
      height={height}
      className={`scene-svg ${hasLightning ? 'scene-svg--lightning' : ''}`}
      aria-hidden="true"
    >
      {/* Layer 1: Background Effects (Spotlight / UFO Beam / Lightning Bolt) */}
      {hasCircle && (
        <polygon points="110,4 46,122 174,122" fill="#fff3b0" fillOpacity="0.65" />
      )}
      {hasSpiral && (
        <polygon points="110,34 50,122 170,122" fill="#69f0ae" fillOpacity="0.44" />
      )}
      {hasLightning && (
        <polygon
          points="178,4 148,50 168,50 142,102 194,42 172,42"
          fill="#ffd23f"
          stroke="#231c18"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
      )}

      {/* Desk surface */}
      <rect x="8" y="122" width="204" height="22" rx="6" fill="#e2c29b" stroke="#231c18" strokeWidth="3" />

      {/* Desk slam shockwaves + flying mug when Lightning is active */}
      {hasLightning && (
        <g>
          <ellipse cx="64" cy="122" rx="26" ry="6.5" fill="none" stroke="#ff5c39" strokeWidth="2.8" />
          <ellipse cx="156" cy="122" rx="26" ry="6.5" fill="none" stroke="#ff5c39" strokeWidth="2.8" />
          <g className="anim-fly-mug" transform="translate(14, 24) rotate(-22)">
            <rect x="0" y="0" width="24" height="26" rx="4" fill="#fff" stroke="#231c18" strokeWidth="2.6" />
            <path d="M24 6 C32 6 32 19 24 19" fill="none" stroke="#231c18" strokeWidth="2.6" />
            <path d="M4 -7 Q12 -14 19 -5" fill="none" stroke="#8d6e63" strokeWidth="2.8" strokeLinecap="round" />
          </g>
        </g>
      )}

      {/* Layer 2: Hero Group (floats gently if UFO Spiral is active!) */}
      <g className={hasSpiral ? 'anim-ufo-float' : ''}>
        {/* Royal Cape behind body */}
        {hasCrown && (
          <path
            d="M62 122 Q36 96 48 68 L172 68 Q184 96 158 122 Z"
            fill="#d93829"
            stroke="#231c18"
            strokeWidth="3"
          />
        )}

        {/* Body / Hoodie */}
        <path
          d="M76 122 C76 96 90 88 110 88 C130 88 144 96 144 122 Z"
          fill={foul || isEmpty ? '#9ea7b0' : hasLightning ? '#ff5c39' : hasCrown ? '#231c18' : hasCircle ? '#2b7cd3' : '#25b880'}
          stroke="#231c18"
          strokeWidth="3.2"
        />

        {/* Royal collar trim */}
        {hasCrown && (
          <path d="M97 90 L110 110 L123 90" fill="#ffd23f" stroke="#231c18" strokeWidth="2.2" />
        )}

        {/* Hero Arms */}
        {hasLightning ? (
          <g>
            <circle cx="64" cy="116" r="10.5" fill="#ffe2c6" stroke="#231c18" strokeWidth="3" />
            <circle cx="156" cy="116" r="10.5" fill="#ffe2c6" stroke="#231c18" strokeWidth="3" />
          </g>
        ) : hasSpiral ? (
          <g stroke="#231c18" strokeWidth="5.5" strokeLinecap="round">
            <line x1="80" y1="98" x2="58" y2="74" />
            <line x1="140" y1="98" x2="162" y2="74" />
          </g>
        ) : hasCircle ? (
          <g fill="none" stroke="#231c18" strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M78 106 L48 96 L56 88" />
            <path d="M142 106 L172 96 L164 88" />
          </g>
        ) : hasTrophy ? (
          <g>
            <g stroke="#231c18" strokeWidth="4" strokeLinecap="round">
              <line x1="58" y1="94" x2="51" y2="74" />
              <line x1="60" y1="94" x2="68" y2="74" />
            </g>
            <circle cx="59" cy="98" r="7.5" fill="#ffe2c6" stroke="#231c18" strokeWidth="2.8" />
          </g>
        ) : null}

        {/* Head */}
        <circle cx="110" cy="64" r="26" fill="#ffe2c6" stroke="#231c18" strokeWidth="3.2" />

        {/* Hair (spiky gold when lightning!) */}
        {hasLightning ? (
          <polygon
            points="82,54 88,24 100,38 110,18 120,38 132,24 138,54"
            fill="#ffd23f"
            stroke="#231c18"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
        ) : (
          <path
            d="M86 54 C90 32 130 32 134 54 C126 42 118 43 110 47 C102 41 94 42 86 54 Z"
            fill="#231c18"
          />
        )}

        {/* Eyes */}
        {foul ? (
          <g stroke="#231c18" strokeWidth="3" strokeLinecap="round">
            <line x1="95" y1="58" x2="103" y2="66" />
            <line x1="103" y1="58" x2="95" y2="66" />
            <line x1="117" y1="58" x2="125" y2="66" />
            <line x1="125" y1="58" x2="117" y2="66" />
          </g>
        ) : (
          <g>
            <circle cx="100" cy="62" r={hasSpiral ? 4 : 3.2} fill={hasSpiral ? '#fff' : '#231c18'} stroke="#231c18" strokeWidth={hasSpiral ? 2 : 0} />
            <circle cx="120" cy="62" r={hasSpiral ? 4 : 3.2} fill={hasSpiral ? '#fff' : '#231c18'} stroke="#231c18" strokeWidth={hasSpiral ? 2 : 0} />
            {hasSpiral && (
              <>
                <circle cx="100" cy="62" r="1.5" fill="#231c18" />
                <circle cx="120" cy="62" r="1.5" fill="#231c18" />
              </>
            )}
          </g>
        )}

        {/* Stackable Sunglasses (Circle) */}
        {hasCircle && (
          <g className="anim-drop-sunglasses">
            <rect x="81" y="52" width="26" height="15" rx="4" fill="#141414" stroke="#231c18" strokeWidth="2.8" />
            <rect x="113" y="52" width="26" height="15" rx="4" fill="#141414" stroke="#231c18" strokeWidth="2.8" />
            <line x1="107" y1="58" x2="113" y2="58" stroke="#231c18" strokeWidth="3.2" />
            <path d="M86 56 L93 64 M118 56 L125 64" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
            <polygon points="143,46 146,53 153,55 146,57 143,64 140,57 133,55 140,53" fill="#ffd23f" stroke="#231c18" strokeWidth="1.5" />
          </g>
        )}

        {/* Stackable Laser Eyes (shoots right through sunglasses!) */}
        {hasLightning && (
          <g>
            <line x1="99" y1="61" x2="8" y2="75" stroke="#00d2ff" strokeWidth="4.8" strokeLinecap="round" />
            <line x1="121" y1="61" x2="212" y2="75" stroke="#00d2ff" strokeWidth="4.8" strokeLinecap="round" />
            <circle cx="99" cy="61" r="3.4" fill="#fff" />
            <circle cx="121" cy="61" r="3.4" fill="#fff" />
          </g>
        )}

        {/* Mouth */}
        {foul ? (
          <path d="M98 79 Q110 71 122 79" fill="none" stroke="#231c18" strokeWidth="3" strokeLinecap="round" />
        ) : isEmpty ? (
          <>
            <line x1="101" y1="76" x2="119" y2="76" stroke="#231c18" strokeWidth="3" strokeLinecap="round" />
            <ellipse cx="131" cy="52" rx="4" ry="7" fill="#4fc3f7" stroke="#231c18" strokeWidth="2" />
          </>
        ) : hasSpiral && !hasLightning ? (
          <ellipse cx="110" cy="77" rx="5.5" ry="6.5" fill="#231c18" />
        ) : hasLightning || hasCrown || hasTrophy ? (
          <path d="M97 74 Q110 86 123 74 Z" fill="#fff" stroke="#231c18" strokeWidth="2.8" />
        ) : (
          <path d="M99 76 Q112 83 123 72" fill="none" stroke="#231c18" strokeWidth="3" strokeLinecap="round" />
        )}

        {/* Stackable Royal Crown on Head */}
        {hasCrown && (
          <g className="anim-drop-crown">
            <polygon
              points="82,46 87,22 100,34 110,16 120,34 133,22 138,46"
              fill="#ffd23f"
              stroke="#231c18"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <circle cx="110" cy="36" r="4" fill="#ff5c39" stroke="#231c18" strokeWidth="1.8" />
            <circle cx="94" cy="38" r="3" fill="#2b95e8" stroke="#231c18" strokeWidth="1.6" />
            <circle cx="126" cy="38" r="3" fill="#25b880" stroke="#231c18" strokeWidth="1.6" />
          </g>
        )}
      </g>

      {/* Layer 3: Hovering UFO at very top (Spiral) */}
      {hasSpiral && (
        <g className="anim-ufo-hover">
          <ellipse cx="110" cy="18" rx="20" ry="11" fill="#b3e5fc" stroke="#231c18" strokeWidth="2.8" />
          <ellipse cx="110" cy="25" rx="44" ry="10.5" fill="#90a4ae" stroke="#231c18" strokeWidth="2.8" />
          <circle cx="85" cy="25" r="3.2" fill="#ffd23f" />
          <circle cx="110" cy="27" r="3.2" fill="#ff5c39" />
          <circle cx="135" cy="25" r="3.2" fill="#69f0ae" />
        </g>
      )}

      {/* Layer 4: Stackable Desk Props (Golden Trophy on Right + Dropped Mic on Left) */}
      {hasTrophy && (
        <g className="anim-pop-trophy" transform="translate(10, 0)">
          <path d="M150 66 C140 66 140 84 153 86" fill="none" stroke="#f5a623" strokeWidth="4.2" />
          <path d="M186 66 C196 66 196 84 183 86" fill="none" stroke="#f5a623" strokeWidth="4.2" />
          <path d="M150 58 H186 V80 C186 93 177 100 168 100 C159 100 150 93 150 80 Z" fill="#ffd23f" stroke="#231c18" strokeWidth="2.8" />
          <rect x="163" y="100" width="10" height="13" fill="#f5a623" stroke="#231c18" strokeWidth="2.6" />
          <rect x="152" y="112" width="32" height="10" rx="3" fill="#231c18" />
          <text x="168" y="84" textAnchor="middle" fontSize="15" fontWeight="900" fill="#231c18">1</text>
        </g>
      )}

      {hasSlash && (
        <g>
          <ellipse cx="42" cy="122" rx="24" ry="6" fill="none" stroke="#231c18" strokeWidth="2.2" strokeDasharray="5 4" />
          <g className="anim-mic-drop" transform="translate(42, 106) rotate(-32)">
            <rect x="-4.5" y="-2" width="9" height="21" rx="3" fill="#455a64" stroke="#231c18" strokeWidth="2.4" />
            <circle cx="0" cy="-8" r="9" fill="#cfd8dc" stroke="#231c18" strokeWidth="2.6" />
            <line x1="-7" y1="-8" x2="7" y2="-8" stroke="#231c18" strokeWidth="2" />
          </g>
        </g>
      )}
    </svg>
  );
}
