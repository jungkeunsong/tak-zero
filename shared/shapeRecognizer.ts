export interface StrokePoint {
  x: number;
  y: number;
}

export type CeremonyShape =
  | 'none'
  | 'slash'
  | 'v_trophy'
  | 'circle'
  | 'crown'
  | 'lightning'
  | 'spiral';

export type SummonedShape = Exclude<CeremonyShape, 'none'>;

function dist(a: StrokePoint, b: StrokePoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function pathLength(pts: StrokePoint[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

/**
 * Downsample raw pointer stroke cleanly to at most maxPoints for network transport & verification.
 */
export function compactStroke(raw: StrokePoint[], maxPoints: number = 120): StrokePoint[] {
  if (raw.length <= 2) return raw.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  const cleaned: StrokePoint[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    if (dist(cleaned[cleaned.length - 1], raw[i]) >= 3) {
      cleaned.push(raw[i]);
    }
  }
  if (cleaned.length <= maxPoints) {
    return cleaned.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  }
  const out: StrokePoint[] = [];
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.min(cleaned.length - 1, Math.round((i * (cleaned.length - 1)) / (maxPoints - 1)));
    out.push({ x: Math.round(cleaned[idx].x), y: Math.round(cleaned[idx].y) });
  }
  return out;
}

function resample(pts: StrokePoint[], count: number): StrokePoint[] {
  const total = pathLength(pts);
  if (total < 1e-3) return Array.from({ length: count }, () => ({ ...pts[0] }));
  const step = total / (count - 1);
  const out: StrokePoint[] = [{ ...pts[0] }];
  let accum = 0;
  let prev = { ...pts[0] };

  for (let i = 1; i < pts.length; i++) {
    const curr = { ...pts[i] };
    let seg = dist(prev, curr);
    while (accum + seg >= step && out.length < count) {
      const remain = step - accum;
      const t = seg > 0 ? remain / seg : 0;
      const nx = prev.x + t * (curr.x - prev.x);
      const ny = prev.y + t * (curr.y - prev.y);
      const inserted = { x: nx, y: ny };
      out.push(inserted);
      prev = inserted;
      seg = dist(prev, curr);
      accum = 0;
    }
    accum += seg;
    prev = curr;
  }

  while (out.length < count) {
    out.push({ ...pts[pts.length - 1] });
  }
  return out;
}

function normalizeAngleRad(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function getBounds(pts: StrokePoint[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  return { minX, maxX, minY, maxY, width, height, diag: Math.hypot(width, height) };
}

/**
 * Classifies a single geometric gesture segment into one of the 6 ceremony shapes.
 */
export function recognizeCeremonyShape(rawPoints: StrokePoint[]): CeremonyShape {
  if (!Array.isArray(rawPoints) || rawPoints.length < 2) return 'none';

  const valid = rawPoints.filter(
    (p) => p && typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y),
  );
  if (valid.length < 2) return 'none';

  const totalLen = pathLength(valid);
  if (totalLen < 36) return 'none';

  const N = 48;
  const pts = resample(valid, N);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minYIdx = 0;
  let maxYIdx = 0;

  for (let i = 0; i < N; i++) {
    const p = pts[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) {
      minY = p.y;
      minYIdx = i;
    }
    if (p.y > maxY) {
      maxY = p.y;
      maxYIdx = i;
    }
  }

  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const diag = Math.hypot(width, height);
  if (diag < 28) return 'none';

  const start = pts[0];
  const end = pts[N - 1];
  const endToEnd = dist(start, end);
  const closureRatio = endToEnd / diag;
  const straightness = endToEnd / totalLen;
  const lengthOverDiag = totalLen / diag;

  const stride = 3;
  const headings: number[] = [];
  for (let i = stride; i < N; i += stride) {
    headings.push(Math.atan2(pts[i].y - pts[i - stride].y, pts[i].x - pts[i - stride].x));
  }

  let netTurnRad = 0;
  let totalAbsTurnRad = 0;
  const sharpCornerIndices: number[] = [];

  for (let i = 1; i < headings.length; i++) {
    const delta = normalizeAngleRad(headings[i] - headings[i - 1]);
    netTurnRad += delta;
    totalAbsTurnRad += Math.abs(delta);
    if (Math.abs(delta) >= (50 * Math.PI) / 180) {
      const lastCorner = sharpCornerIndices[sharpCornerIndices.length - 1];
      if (lastCorner === undefined || i - lastCorner >= 2) {
        sharpCornerIndices.push(i);
      }
    }
  }

  const netTurnDeg = (netTurnRad * 180) / Math.PI;
  const totalAbsTurnDeg = (totalAbsTurnRad * 180) / Math.PI;

  let xReversals = 0;
  let lastSign = 0;
  for (let i = stride; i < N; i += stride) {
    const dx = pts[i].x - pts[i - stride].x;
    if (Math.abs(dx) < width * 0.06) continue;
    const sign = dx > 0 ? 1 : -1;
    if (lastSign !== 0 && sign !== lastSign) {
      xReversals++;
    }
    lastSign = sign;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const radii = pts.map((p) => Math.hypot((p.x - cx) / (width / 2), (p.y - cy) / (height / 2)));
  const meanR = radii.reduce((a, b) => a + b, 0) / radii.length;
  const varianceR = radii.reduce((a, r) => a + (r - meanR) ** 2, 0) / radii.length;
  const radiusCV = meanR > 0 ? Math.sqrt(varianceR) / meanR : 1;

  if (Math.abs(netTurnDeg) >= 475 || (totalAbsTurnDeg >= 600 && lengthOverDiag >= 4.2)) {
    return 'spiral';
  }

  if (straightness >= 0.85 && sharpCornerIndices.length === 0) {
    return 'slash';
  }

  if (closureRatio >= 0.4 && xReversals >= 2 && lengthOverDiag >= 1.45 && Math.abs(netTurnDeg) < 220) {
    return 'lightning';
  }

  if (closureRatio <= 0.44 && Math.abs(netTurnDeg) >= 215) {
    const hasTopPeak = minYIdx > 3 && minYIdx < N - 4 && Math.abs(pts[minYIdx].x - cx) < width * 0.34;
    const isTriangular = sharpCornerIndices.length >= 2 && radiusCV >= 0.21 && hasTopPeak;
    if (isTriangular) {
      return 'crown';
    }
    return 'circle';
  }

  const startNormY = (start.y - minY) / height;
  const endNormY = (end.y - minY) / height;
  const maxYRatio = maxYIdx / (N - 1);
  const minYRatio = minYIdx / (N - 1);

  if (
    startNormY <= 0.46 &&
    endNormY <= 0.46 &&
    maxYRatio >= 0.2 &&
    maxYRatio <= 0.8 &&
    height >= width * 0.35
  ) {
    return 'v_trophy';
  }

  if (
    startNormY >= 0.54 &&
    endNormY >= 0.54 &&
    minYRatio >= 0.2 &&
    minYRatio <= 0.8 &&
    height >= width * 0.35
  ) {
    return 'crown';
  }

  if (closureRatio <= 0.52 && Math.abs(netTurnDeg) >= 180) {
    return 'circle';
  }
  if (xReversals >= 2 || sharpCornerIndices.length >= 2) {
    return 'lightning';
  }
  if (startNormY < 0.5 && endNormY < 0.5) {
    return 'v_trophy';
  }
  if (startNormY > 0.5 && endNormY > 0.5) {
    return 'crown';
  }
  return 'slash';
}

/**
 * Recognizes 1 or MORE ceremony shapes drawn inside ONE continuous stroke (한붓그리기)!
 * - A standalone single shape (◯, V, ^, ⚡, ━, 🌀) returns [shape].
 * - A continuous multi-shape chain (e.g. drawing ◯ then moving right into ^ then V without lifting)
 *   detects each distinct shape along the path and summons all of them!
 */
export function recognizeOneStrokeShapes(rawPoints: StrokePoint[]): SummonedShape[] {
  if (!Array.isArray(rawPoints) || rawPoints.length < 2) return [];
  const valid = rawPoints.filter(
    (p) => p && typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y),
  );
  if (valid.length < 2) return [];

  const totalLen = pathLength(valid);
  if (totalLen < 36) return [];

  const wholeBounds = getBounds(valid);
  const wholeShape = recognizeCeremonyShape(valid);

  // Short or compact single stroke: keep pure single-shape recognition (preserves spiral, lightning, circle, V, ^, slash)
  if (totalLen < 250 || wholeBounds.width < wholeBounds.height * 1.35) {
    // Still check if user drew a tight spiral (> 475 deg) vs stacked vertical shapes
    if (wholeShape === 'spiral' || wholeBounds.height < wholeBounds.width * 1.45) {
      return wholeShape === 'none' ? [] : [wholeShape];
    }
  }

  // If the entire stroke is a pure single straight slash or pure spiral around one center, don't over-split!
  const wholeResampled = resample(valid, 48);
  const wholeEndToEnd = dist(wholeResampled[0], wholeResampled[47]);
  if (wholeEndToEnd / totalLen >= 0.85) {
    return ['slash'];
  }
  // Check if it's a single spiral centered in one spot (aspect balanced & high net turn)
  if (wholeShape === 'spiral' && wholeBounds.width <= wholeBounds.height * 1.55) {
    return ['spiral'];
  }

  // For wide continuous one-stroke chains (e.g. ◯ -> ^ -> V drawn left-to-right without lifting),
  // split along the stroke into 2..4 segments when horizontal span is wide enough!
  const aspectX = wholeBounds.width / Math.max(1, wholeBounds.height);
  const desiredParts =
    aspectX >= 2.7 && totalLen >= 460
      ? 3
      : aspectX >= 1.55 && totalLen >= 270
        ? 2
        : 1;

  if (desiredParts === 1) {
    return wholeShape === 'none' ? [] : [wholeShape];
  }

  // Partition the resampled continuous stroke into `desiredParts` arc-length chunks,
  // snapping split boundaries to nearby sharp direction changes when available.
  const M = desiredParts * 24;
  const dense = resample(valid, M);
  const splitIndices: number[] = [0];

  for (let p = 1; p < desiredParts; p++) {
    const ideal = Math.round((p * (M - 1)) / desiredParts);
    const searchRadius = 6;
    let bestIdx = ideal;
    let bestSharpness = -1;

    for (let k = Math.max(4, ideal - searchRadius); k <= Math.min(M - 5, ideal + searchRadius); k++) {
      const a1 = Math.atan2(dense[k].y - dense[k - 3].y, dense[k].x - dense[k - 3].x);
      const a2 = Math.atan2(dense[k + 3].y - dense[k].y, dense[k + 3].x - dense[k].x);
      const turn = Math.abs(normalizeAngleRad(a2 - a1));
      if (turn > bestSharpness) {
        bestSharpness = turn;
        bestIdx = k;
      }
    }
    splitIndices.push(bestIdx);
  }
  splitIndices.push(M - 1);

  const detected: SummonedShape[] = [];
  for (let i = 0; i < splitIndices.length - 1; i++) {
    const chunk = dense.slice(splitIndices[i], splitIndices[i + 1] + 1);
    if (pathLength(chunk) < 42) continue;
    const subShape = recognizeCeremonyShape(chunk);
    if (subShape !== 'none' && !detected.includes(subShape)) {
      detected.push(subShape);
    }
  }

  if (detected.length >= 2) {
    return detected.slice(0, 6);
  }

  return wholeShape === 'none' ? [] : [wholeShape];
}
