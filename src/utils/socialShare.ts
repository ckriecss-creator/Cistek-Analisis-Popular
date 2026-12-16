import type {ReviewItem} from '../types/review';
import {
  calculateMetricsForTab,
  getCategoryEmoji,
} from './reviewEngine';

export const SHARED_APP_URL =
  'https://ais-pre-vmaclydkkdjbwtvug3pngb-597411182357.us-west1.run.app';

export function resolveShareAppUrl(): string {
  if (typeof window === 'undefined') return SHARED_APP_URL;
  const origin = window.location.origin;
  if (
    origin.includes('localhost') ||
    origin.includes('127.0.0.1') ||
    origin.includes('ais-dev-')
  ) {
    return SHARED_APP_URL;
  }
  return origin;
}

export function buildSocialShareCaption(review: ReviewItem): string {
  const m = calculateMetricsForTab(review);
  const emoji = getCategoryEmoji(review.category);
  const title = (review.title || `${review.category} sin título`).trim();
  const scoreStr =
    m.score10 !== null ? `${m.score10.toFixed(1)}/10` : 'En evaluación';
  const verdict = m.steamLabel;

  const snippet = (review.verdictText || '').trim()
    ? `\n"${review.verdictText.trim().slice(0, 140)}${review.verdictText.trim().length > 140 ? '...' : ''}"`
    : '';

  return `${emoji} Mi análisis de "${title}" (${review.category}) en Cisteks Studio Analysis:\n📊 Análisis por Puntos Final: ${scoreStr} — ${verdict} (${m.posPercent}% Positivo)${snippet}\n\n#CisteksStudioAnalysis #Reseña`;
}

export function buildXShareHref(review: ReviewItem): string {
  const text = buildSocialShareCaption(review);
  const url = resolveShareAppUrl();
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}

export function buildFacebookShareHref(review: ReviewItem): string {
  const text = buildSocialShareCaption(review);
  const url = resolveShareAppUrl();
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}&quote=${encodeURIComponent(text)}`;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

export function downloadInstagramScoreCard(review: ReviewItem): boolean {
  if (typeof document === 'undefined') return false;
  const m = calculateMetricsForTab(review);
  const title = (review.title || `${review.category} sin título`).trim();

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Fondo degradado oscuro profesional
  const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
  grad.addColorStop(0, '#101822');
  grad.addColorStop(0.55, '#1b2838');
  grad.addColorStop(1, '#12151a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1080);

  // Marco superior luminoso
  ctx.strokeStyle = 'rgba(102, 192, 244, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 1008, 1008);

  // Header de marca
  ctx.fillStyle = '#66c0f4';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('CISTEKS STUDIO ANALYSIS', 80, 108);

  ctx.fillStyle = '#8f98a0';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(
    `${getCategoryEmoji(review.category)} ${review.category.toUpperCase()} · ${review.isCompleted ? 'RESEÑA FINAL' : 'EN PROGRESO'}`,
    80,
    154,
  );

  // Título de la obra
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 58px sans-serif';
  const titleLines = wrapCanvasText(ctx, title, 920, 2);
  let y = 240;
  for (const line of titleLines) {
    ctx.fillText(line, 80, y);
    y += 70;
  }

  // Subtítulo plataforma / género
  const meta = [review.platform, review.genre, review.duration]
    .filter(Boolean)
    .join('  •  ');
  if (meta) {
    ctx.fillStyle = '#c7d5e0';
    ctx.font = '26px sans-serif';
    ctx.fillText(meta.slice(0, 68), 80, y + 10);
  }

  // Caja central de Análisis por Puntos Final
  ctx.fillStyle = 'rgba(16, 24, 34, 0.92)';
  ctx.fillRect(80, 420, 920, 250);
  ctx.strokeStyle = 'rgba(102, 192, 244, 0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(80, 420, 920, 250);

  ctx.fillStyle = '#8f98a0';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('ANÁLISIS POR PUNTOS FINAL', 115, 470);

  ctx.fillStyle = '#a4d007';
  ctx.font = 'bold 110px sans-serif';
  const scoreDisplay = m.score10 !== null ? m.score10.toFixed(1) : '--';
  ctx.fillText(scoreDisplay, 115, 595);

  ctx.fillStyle = '#8f98a0';
  ctx.font = 'bold 42px sans-serif';
  ctx.fillText('/ 10', 310, 595);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(m.steamLabel, 480, 535);

  ctx.fillStyle = '#66c0f4';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(
    `${m.posPercent}% Positivo   •   ${m.negPercent}% Negativo`,
    480,
    588,
  );

  // Barra visual positiva/negativa
  const barX = 480;
  const barY = 615;
  const barW = 470;
  const barH = 22;
  ctx.fillStyle = '#2a3f5a';
  ctx.fillRect(barX, barY, barW, barH);
  const posW = m.totalWeight > 0 ? Math.round((barW * m.posPercent) / 100) : barW / 2;
  ctx.fillStyle = '#a4d007';
  ctx.fillRect(barX, barY, posW, barH);
  ctx.fillStyle = '#e05252';
  ctx.fillRect(barX + posW, barY, barW - posW, barH);

  // Extracto del veredicto / puntos clave
  const quote =
    (review.verdictText || '').trim() ||
    (review.positives[0]?.text
      ? `+ ${review.positives[0].text}`
      : 'Evaluado con puntos ponderados y apartados detallados.');
  ctx.fillStyle = '#c7d5e0';
  ctx.font = '28px sans-serif';
  const bodyLines = wrapCanvasText(ctx, quote, 920, 4);
  let bodyY = 745;
  for (const line of bodyLines) {
    ctx.fillText(line, 80, bodyY);
    bodyY += 42;
  }

  // Pie de tarjeta
  ctx.fillStyle = '#66c0f4';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Comparte tu puntuación en Cisteks Studio Analysis', 80, 995);

  const safeSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .slice(0, 40);
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `Cisteks_Instagram_${safeSlug || 'analisis'}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
