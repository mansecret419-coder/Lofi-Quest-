import { MEME_TEMPLATES, MemeEditorState, MemeFontSize, MemeTemplate } from '../data/memeTemplates';
import { drawRecoloredLofiToCanvas, LOFI_UI_ASSET_URLS, loadLofiImage } from './lofiSprites';

const CANVAS_W = 960;
const CANVAS_H = 720;

const FONT_SIZE_PX: Record<MemeFontSize, number> = {
  sm: 36,
  md: 48,
  lg: 60,
};

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const paragraphs = clean.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawMemeCaptionBlock(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  yStart: number,
  lineHeight: number,
  align: 'left' | 'center' | 'right',
  fillColor: string,
  strokeEnabled: boolean
) {
  if (lines.length === 0) return;
  const x = align === 'left' ? 54 : align === 'right' ? CANVAS_W - 54 : CANVAS_W / 2;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';

  lines.forEach((line, idx) => {
    const y = yStart + idx * lineHeight;
    if (strokeEnabled) {
      ctx.strokeStyle = '#071121';
      ctx.lineWidth = 9;
      ctx.strokeText(line, x, y);
    }
    ctx.fillStyle = fillColor;
    ctx.fillText(line, x, y);
  });
}

function drawCanvasProps(ctx: CanvasRenderingContext2D, props: MemeTemplate['props'], topOffset: number) {
  if (props.includes('snow')) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    const snowDots = [
      [85, 110], [190, 210], [320, 140], [450, 195], [610, 125], [760, 180], [875, 115],
      [130, 370], [260, 460], [720, 355], [845, 445], [530, 290], [670, 520],
    ];
    for (const [sx, sy] of snowDots) {
      ctx.beginPath();
      ctx.arc(sx, sy + topOffset * 0.5, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (props.includes('portal')) {
    ctx.save();
    const px = 760;
    const py = 415 + topOffset * 0.35;
    const grad = ctx.createRadialGradient(px, py, 14, px, py, 125);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.92)');
    grad.addColorStop(0.55, 'rgba(14, 165, 233, 0.42)');
    grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, 125, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(px, py, 64, 96, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (props.includes('sign')) {
    ctx.save();
    const sx = 175;
    const sy = 490;
    ctx.fillStyle = '#5b341b';
    ctx.strokeStyle = '#231308';
    ctx.lineWidth = 4;
    ctx.fillRect(sx - 8, sy, 16, 130);
    ctx.strokeRect(sx - 8, sy, 16, 130);
    ctx.fillStyle = '#9a6137';
    ctx.beginPath();
    ctx.roundRect(sx - 72, sy - 58, 144, 68, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 20px Fredoka, Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FROSTPEAK', sx, sy - 20);
    ctx.restore();
  }

  if (props.includes('slime')) {
    ctx.save();
    const cx = 715;
    const cy = 530;
    ctx.fillStyle = '#4c2c7a';
    ctx.strokeStyle = '#0f0821';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 72, cy + 54);
    ctx.quadraticCurveTo(cx - 64, cy - 54, cx, cy - 54);
    ctx.quadraticCurveTo(cx + 64, cy - 54, cx + 72, cy + 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx - 22, cy + 6, 10, 0, Math.PI * 2);
    ctx.arc(cx + 22, cy + 6, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f0821';
    ctx.beginPath();
    ctx.arc(cx - 22, cy + 6, 4.5, 0, Math.PI * 2);
    ctx.arc(cx + 22, cy + 6, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (props.includes('coins')) {
    const spots = [
      [145, 225],
      [815, 235],
      [785, 360],
    ];
    for (const [cx, cy] of spots) {
      ctx.save();
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#2b180c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy + topOffset * 0.4, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, cy + topOffset * 0.4, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  if (props.includes('sui')) {
    const drops = [
      [155, 315],
      [810, 295],
    ];
    for (const [dx, dy] of drops) {
      ctx.save();
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#08203e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 26);
      ctx.quadraticCurveTo(dx + 22, dy, dx + 22, dy + 12);
      ctx.arc(dx, dy + 12, 22, 0, Math.PI);
      ctx.quadraticCurveTo(dx - 22, dy, dx, dy - 26);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  if (props.includes('spikes')) {
    ctx.save();
    for (let x = 90; x <= 840; x += 54) {
      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(x - 20, CANVAS_H - 18);
      ctx.lineTo(x, CANVAS_H - 72);
      ctx.lineTo(x + 20, CANVAS_H - 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

export async function renderMemeToCanvas(
  canvas: HTMLCanvasElement,
  state: MemeEditorState,
  scarfColor: string
): Promise<string> {
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const template = MEME_TEMPLATES.find((t) => t.id === state.templateId) || MEME_TEMPLATES[0];
  const isComicBanner = state.placement === 'comic_banner';
  const bannerHeight = isComicBanner ? 132 : 0;

  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#071429';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 1. Backdrop artwork
  try {
    const bgImg = await loadLofiImage(template.backdropUrl);
    const drawY = bannerHeight;
    const drawH = CANVAS_H - bannerHeight;
    const imgRatio = (bgImg.naturalWidth || 16) / Math.max(1, bgImg.naturalHeight || 9);
    const targetRatio = CANVAS_W / drawH;
    let sw = bgImg.naturalWidth;
    let sh = bgImg.naturalHeight;
    let sx = 0;
    let sy = 0;
    if (imgRatio > targetRatio) {
      sw = sh * targetRatio;
      sx = (bgImg.naturalWidth - sw) / 2;
    } else {
      sh = sw / targetRatio;
      sy = (bgImg.naturalHeight - sh) / 2;
    }
    ctx.drawImage(bgImg, sx, sy, sw, sh, 0, drawY, CANVAS_W, drawH);
  } catch {
    const fallbackGrad = ctx.createLinearGradient(0, bannerHeight, 0, CANVAS_H);
    fallbackGrad.addColorStop(0, '#0c356a');
    fallbackGrad.addColorStop(1, '#081b38');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, bannerHeight, CANVAS_W, CANVAS_H - bannerHeight);
  }

  // Atmospheric tint + vignette for text contrast
  ctx.fillStyle = template.backdropTint;
  ctx.fillRect(0, bannerHeight, CANVAS_W, CANVAS_H - bannerHeight);

  const vignette = ctx.createLinearGradient(0, bannerHeight, 0, CANVAS_H);
  vignette.addColorStop(0, 'rgba(5, 13, 28, 0.55)');
  vignette.addColorStop(0.28, 'rgba(5, 13, 28, 0.08)');
  vignette.addColorStop(0.72, 'rgba(5, 13, 28, 0.12)');
  vignette.addColorStop(1, 'rgba(5, 13, 28, 0.68)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, bannerHeight, CANVAS_W, CANVAS_H - bannerHeight);

  // 2. Thematic scene props
  drawCanvasProps(ctx, template.props, bannerHeight);

  // 3. Lofi character sprite (respecting player's scarf color)
  try {
    const lofiUrl = LOFI_UI_ASSET_URLS[template.lofiPose] || LOFI_UI_ASSET_URLS.front;
    const lofiImg = await loadLofiImage(lofiUrl);
    const scratch = document.createElement('canvas');
    scratch.width = lofiImg.naturalWidth || lofiImg.width;
    scratch.height = lofiImg.naturalHeight || lofiImg.height;
    const sCtx = scratch.getContext('2d');
    if (sCtx) {
      const isAvatar =
        template.lofiPose === 'avatar' ||
        template.lofiPose === 'avatarHappy' ||
        template.lofiPose === 'avatarHurt';
      drawRecoloredLofiToCanvas(lofiImg, sCtx, scarfColor, { isAvatar });

      const targetH = (CANVAS_H - bannerHeight) * template.lofiScale;
      const ratio = scratch.width / Math.max(1, scratch.height);
      const targetW = targetH * ratio;
      const cx = CANVAS_W * (0.5 + template.lofiOffsetX);
      const cy = bannerHeight + (CANVAS_H - bannerHeight) * (0.52 + template.lofiOffsetY);

      ctx.save();
      ctx.shadowColor = 'rgba(4, 12, 26, 0.55)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 12;
      ctx.drawImage(scratch, cx - targetW / 2, cy - targetH / 2, targetW, targetH);
      ctx.restore();
    }
  } catch {
    // Graceful skip if sprite fails
  }

  // 4. Optional Comic Top Header Bar
  if (isComicBanner) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, CANVAS_W, bannerHeight);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, bannerHeight - 4, CANVAS_W, 4);
  }

  // 5. Captions
  const fontSize = FONT_SIZE_PX[state.fontSize];
  const lineHeight = Math.round(fontSize * 1.15);
  ctx.font = `900 ${fontSize}px Fredoka, Nunito, Impact, sans-serif`;

  const topRaw = state.uppercase ? state.topText.toUpperCase() : state.topText;
  const bottomRaw = state.uppercase ? state.bottomText.toUpperCase() : state.bottomText;
  const maxWidth = CANVAS_W - 108;

  const topLines = wrapLines(ctx, topRaw, maxWidth);
  const bottomLines = wrapLines(ctx, bottomRaw, maxWidth);

  if (state.placement === 'comic_banner') {
    const blockHeight = Math.max(1, topLines.length) * lineHeight;
    const startY = Math.max(16, (bannerHeight - blockHeight) / 2);
    drawMemeCaptionBlock(ctx, topLines, startY, lineHeight, state.textAlign, '#0f172a', false);
    if (bottomLines.length > 0) {
      const bY = CANVAS_H - 28 - bottomLines.length * lineHeight;
      drawMemeCaptionBlock(ctx, bottomLines, bY, lineHeight, state.textAlign, state.textColor, state.strokeEnabled);
    }
  } else if (state.placement === 'center_stack') {
    const combined = [...topLines, ...bottomLines];
    const totalH = combined.length * lineHeight;
    const startY = Math.max(36, (CANVAS_H - totalH) / 2);
    drawMemeCaptionBlock(ctx, combined, startY, lineHeight, state.textAlign, state.textColor, state.strokeEnabled);
  } else if (state.placement === 'bottom_caption') {
    const combined = [...topLines, ...bottomLines];
    if (combined.length > 0) {
      const barH = combined.length * lineHeight + 36;
      ctx.fillStyle = 'rgba(7, 17, 33, 0.82)';
      ctx.fillRect(0, CANVAS_H - barH, CANVAS_W, barH);
      drawMemeCaptionBlock(
        ctx,
        combined,
        CANVAS_H - barH + 18,
        lineHeight,
        state.textAlign,
        state.textColor,
        state.strokeEnabled
      );
    }
  } else {
    // Classic Top & Bottom
    if (topLines.length > 0) {
      drawMemeCaptionBlock(ctx, topLines, 26, lineHeight, state.textAlign, state.textColor, state.strokeEnabled);
    }
    if (bottomLines.length > 0) {
      const bY = CANVAS_H - 26 - bottomLines.length * lineHeight;
      drawMemeCaptionBlock(ctx, bottomLines, bY, lineHeight, state.textAlign, state.textColor, state.strokeEnabled);
    }
  }

  // Subtle Lofi Quest corner badge (clean watermark strip)
  ctx.save();
  ctx.font = '800 16px Nunito, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
  ctx.fillText('LOFI QUEST · SUI', CANVAS_W - 18, CANVAS_H - 22);
  ctx.restore();

  return canvas.toDataURL('image/png');
}
