import type { CeremonySummary, StrokePoint } from '@shared/challenges';

export interface ShareCardParams {
  challengeTitle: string;
  primaryMetric: string;
  ceremony: CeremonySummary;
  stroke: StrokePoint[];
  nickname?: string;
  rankLabel?: string;
  siteUrlLabel?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function generateShareCardBlob(params: ShareCardParams): Promise<Blob> {
  const size = 900;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Sunlit desk background
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#fdf6e7');
  bg.addColorStop(1, '#f3dfc1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle comic radial speedlines
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = 'rgba(35, 28, 24, 0.035)';
  for (let i = 0; i < 18; i++) {
    ctx.rotate((Math.PI * 2) / 18);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-22, -700);
    ctx.lineTo(22, -700);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Main comic card frame with offset ink shadow
  ctx.fillStyle = '#231c18';
  drawRoundedRect(ctx, 56, 56, size - 100, size - 100, 34);
  ctx.fill();

  ctx.fillStyle = '#fffdf8';
  drawRoundedRect(ctx, 44, 44, size - 100, size - 100, 34);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#231c18';
  ctx.stroke();

  // Top Header Strip
  ctx.fillStyle = '#ffd23f';
  drawRoundedRect(ctx, 84, 84, 152, 56, 14);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#231c18';
  ctx.font = '900 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('탁! 0.초', 160, 122);

  // Breaking news pill
  ctx.fillStyle = '#ff5c39';
  drawRoundedRect(ctx, 256, 88, 284, 48, 24);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px "Noto Sans KR", sans-serif';
  ctx.fillText('방구석 0초컷 공식 기록', 398, 120);

  if (params.rankLabel) {
    ctx.fillStyle = '#25b880';
    drawRoundedRect(ctx, 560, 88, 246, 48, 24);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px "Noto Sans KR", sans-serif';
    ctx.fillText(params.rankLabel, 683, 120);
  }

  // Challenge Title
  ctx.fillStyle = '#5c4f45';
  ctx.font = '800 30px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`종목 · ${params.challengeTitle}`, 86, 208);

  // Giant Metric Box
  ctx.fillStyle = '#1d2420';
  drawRoundedRect(ctx, 84, 234, 722, 168, 24);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#231c18';
  ctx.stroke();

  ctx.fillStyle = '#c9f2d8';
  ctx.font = '900 96px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(params.primaryMetric, 445, 348);

  // Ceremony Item Showcase + Drawn One-Stroke Box
  ctx.fillStyle = '#fff5d6';
  drawRoundedRect(ctx, 84, 434, 722, 246, 24);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#231c18';
  ctx.stroke();

  // Left: Drawn 1-stroke silhouette
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, 114, 464, 186, 186, 18);
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.stroke();

  if (params.stroke.length >= 2) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of params.stroke) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const w = Math.max(1, maxX - minX);
    const h = Math.max(1, maxY - minY);
    const scale = 132 / Math.max(w, h);
    const ox = 114 + (186 - w * scale) / 2;
    const oy = 464 + (186 - h * scale) / 2;

    ctx.beginPath();
    params.stroke.forEach((p, idx) => {
      const px = ox + (p.x - minX) * scale;
      const py = oy + (p.y - minY) * scale;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#231c18';
    ctx.stroke();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#ff5c39';
    ctx.stroke();
  } else {
    ctx.fillStyle = '#9ca3af';
    ctx.font = '800 22px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('한붓 없음', 207, 565);
  }

  ctx.fillStyle = '#5c4f45';
  ctx.font = '800 18px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('내 한붓 세레모니', 207, 636);

  // Right: Summoned Ceremony Text
  ctx.textAlign = 'left';
  ctx.font = '900 44px sans-serif';
  ctx.fillStyle = '#231c18';
  ctx.fillText(params.ceremony.symbol, 330, 520);

  ctx.font = '900 30px "Noto Sans KR", sans-serif';
  ctx.fillStyle = '#d93829';
  ctx.fillText(params.ceremony.title, 330, 568);

  ctx.font = '800 24px "Noto Sans KR", sans-serif';
  ctx.fillStyle = '#231c18';
  ctx.fillText(`“${params.ceremony.quote}”`, 330, 616, 446);

  if (params.ceremony.bonusScore > 0) {
    ctx.font = '800 20px "JetBrains Mono", monospace';
    ctx.fillStyle = '#1b8a5a';
    ctx.fillText(`STYLE BONUS +${params.ceremony.bonusScore} PTS`, 330, 654);
  }

  // Footer with player name & live game URL for organic screenshot discovery
  const displayUrl =
    params.siteUrlLabel ||
    (typeof window !== 'undefined' && window.location.host ? window.location.host : 'TAK! 0.XX');

  ctx.fillStyle = '#231c18';
  ctx.font = '800 24px "Noto Sans KR", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    params.nickname ? `PLAYER · ${params.nickname}` : '나보다 빠르면 인정 · 지금 도전해봐!',
    86,
    746,
  );

  ctx.fillStyle = '#6b5c4f';
  ctx.font = '700 20px "JetBrains Mono", "Noto Sans KR", monospace';
  ctx.fillText(`설치 없이 바로 도전 ▶ ${displayUrl}`, 86, 782, 540);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ff5c39';
  ctx.font = '900 26px "JetBrains Mono", sans-serif';
  ctx.fillText('TAK! 0.XX', 804, 766);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to render share card PNG'));
    }, 'image/png');
  });
}

export function buildChallengeShareText(params: ShareCardParams, shareUrl: string): string {
  const rankPart = params.rankLabel ? ` (${params.rankLabel})` : '';
  return `⚡ 탁! 0.초 [${params.challengeTitle}] ${params.primaryMetric}${rankPart} 찍음!\n${params.ceremony.symbol} ${params.ceremony.title} — “${params.ceremony.quote}”\n나보다 빠르면 도전해봐 👉 ${shareUrl}`;
}

export async function copyChallengeText(params: ShareCardParams, shareUrl: string): Promise<boolean> {
  const text = buildChallengeShareText(params, shareUrl);
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback to temporary textarea below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export async function shareOrDownloadCard(
  params: ShareCardParams,
  shareUrl: string,
): Promise<'shared' | 'cancelled' | 'downloaded'> {
  const blob = await generateShareCardBlob(params);
  const file = new File([blob], 'tak-zero-record.png', { type: 'image/png' });
  const text = buildChallengeShareText(params, shareUrl);

  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        title: '탁! 0.초 (TAK! 0.XX)',
        text,
        url: shareUrl,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && (err as { name?: string }).name === 'AbortError') {
        return 'cancelled';
      }
      // Fallback to download only when platform blocks file share
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tak-zero-${Date.now()}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  await copyChallengeText(params, shareUrl);
  return 'downloaded';
}
