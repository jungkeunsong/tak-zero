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
export function compactStroke(raw: StrokePoint[], maxPoints: number = 56): StrokePoint[] {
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
    let curr = { ...pts[i] };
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

/**
 * Forgiving 1-stroke geometric gesture recognizer for ceremony item summoning.
 * Recognizes: spiral (🌀), slash (━), lightning (⚡/Z), circle (◯), v_trophy (V), crown (^/▲).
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

  // Compute smoothed segment headings & turns (stride = 3 avoids micro-jitter)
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

  // Count distinct horizontal direction reversals (e.g. right -> left -> right for Z / ⚡)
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

  // Radius consistency around bounding-box center (circles have low CV, triangles have higher CV)
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const radii = pts.map((p) => Math.hypot((p.x - cx) / (width / 2), (p.y - cy) / (height / 2)));
  const meanR = radii.reduce((a, b) => a + b, 0) / radii.length;
  const varianceR = radii.reduce((a, r) => a + (r - meanR) ** 2, 0) / radii.length;
  const radiusCV = meanR > 0 ? Math.sqrt(varianceR) / meanR : 1;

  // 1. Spiral (🌀): loops > ~1.4 full turns
  if (Math.abs(netTurnDeg) >= 475 || (totalAbsTurnDeg >= 600 && lengthOverDiag >= 4.2)) {
    return 'spiral';
  }

  // 2. Straight Slash (━): high straightness and flat or direct stroke
  if (straightness >= 0.85 && sharpCornerIndices.length === 0) {
    return 'slash';
  }

  // 3. Lightning / Z (⚡): open stroke with 2+ horizontal reversals (zigzag)
  if (closureRatio >= 0.4 && xReversals >= 2 && lengthOverDiag >= 1.45 && Math.abs(netTurnDeg) < 220) {
    return 'lightning';
  }

  // 4. Closed shapes: Circle (◯) vs Closed Triangle (▲ -> crown)
  if (closureRatio <= 0.44 && Math.abs(netTurnDeg) >= 215) {
    // Check if it looks like a triangle with a sharp top peak
    const hasTopPeak = minYIdx > 3 && minYIdx < N - 4 && Math.abs(pts[minYIdx].x - cx) < width * 0.34;
    const isTriangular = sharpCornerIndices.length >= 2 && radiusCV >= 0.21 && hasTopPeak;
    if (isTriangular) {
      return 'crown';
    }
    return 'circle';
  }

  // 5. V-Shape (V -> v_trophy): starts high, dips to bottom in the middle, ends high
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

  // 6. Mountain / Caret (^ -> crown): starts low, peaks at top in the middle, ends low
  if (
    startNormY >= 0.54 &&
    endNormY >= 0.54 &&
    minYRatio >= 0.2 &&
    minYRatio <= 0.8 &&
    height >= width * 0.35
  ) {
    return 'crown';
  }

  // 7. Friendly fallbacks so every energetic drawing summons something fun!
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
