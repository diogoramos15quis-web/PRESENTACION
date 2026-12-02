import { jsPDF } from 'jspdf';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  PASTEL_PALETTE,
  Slide,
  SlideElement,
} from '../types/presentation';

const RENDER_SCALE = 2;

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

async function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  let dataSrc = src;

  if (!src.startsWith('data:')) {
    try {
      const res = await fetch(src);
      if (!res.ok) return null;
      const blob = await res.blob();
      dataSrc = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  return await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataSrc;
  });
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text) return [];
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.trim() === '') {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        // Handle single very long word/URL
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) {
      lines.push(current);
    }
  }
  return lines;
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  startY: number,
  lineHeight: number,
  maxY?: number
): number {
  let y = startY;
  for (const line of lines) {
    if (maxY !== undefined && y + lineHeight > maxY) break;
    if (line !== '') {
      ctx.fillText(line, x, y);
    }
    y += lineHeight;
  }
  return y;
}

function getTitleSpec(size?: SlideElement['titleSize']): {
  fontSize: number;
  lineHeight: number;
  weight: string;
} {
  if (size === 'xl') return { fontSize: 50, lineHeight: 54, weight: '800' };
  if (size === 'lg') return { fontSize: 26, lineHeight: 32, weight: '700' };
  if (size === 'sm') return { fontSize: 13.5, lineHeight: 18, weight: '700' };
  return { fontSize: 18.5, lineHeight: 24, weight: '700' };
}

function getBodySpec(size?: SlideElement['bodySize']): {
  fontSize: number;
  lineHeight: number;
} {
  if (size === 'lg') return { fontSize: 16.5, lineHeight: 24 };
  if (size === 'sm') return { fontSize: 13, lineHeight: 18.5 };
  if (size === 'xs') return { fontSize: 11.5, lineHeight: 16 };
  return { fontSize: 14.5, lineHeight: 21 };
}

async function renderSlideToDataUrl(
  slide: Slide,
  slideIndex: number,
  totalSlides: number,
  imageCache: Map<string, HTMLImageElement | null>
): Promise<string> {
  const getImg = async (src: string) => {
    if (!src) return null;
    if (imageCache.has(src)) return imageCache.get(src) ?? null;
    const loaded = await loadImageSafe(src);
    imageCache.set(src, loaded);
    return loaded;
  };

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH * RENDER_SCALE;
  canvas.height = CANVAS_HEIGHT * RENDER_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.scale(RENDER_SCALE, RENDER_SCALE);
  ctx.textBaseline = 'top';

  // Base cream background
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Blurred thematic background image
  if (slide.backgroundImage) {
    const bgImg = await getImg(slide.backgroundImage);
    if (bgImg) {
      ctx.save();
      ctx.filter = 'blur(8px)';
      const scale = Math.max(CANVAS_WIDTH / bgImg.width, CANVAS_HEIGHT / bgImg.height) * 1.06;
      const dw = bgImg.width * scale;
      const dh = bgImg.height * scale;
      ctx.drawImage(bgImg, (CANVAS_WIDTH - dw) / 2, (CANVAS_HEIGHT - dh) / 2, dw, dh);
      ctx.restore();
    }
  }

  // Translucent light overlay
  ctx.fillStyle = 'rgba(255, 253, 247, 0.75)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const sorted = [...slide.elements].sort((a, b) => a.zIndex - b.zIndex);

  for (const el of sorted) {
    const isTransparent = el.bgColor === 'transparent';
    const swatch = PASTEL_PALETTE.find(
      (s) => s.hex.toLowerCase() === el.bgColor.toLowerCase()
    );
    const borderColor = swatch ? swatch.borderHex : 'rgba(148, 163, 184, 0.35)';

    if (!isTransparent) {
      ctx.save();
      ctx.shadowColor = 'rgba(49, 46, 129, 0.10)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 6;
      roundRectPath(ctx, el.x, el.y, el.width, el.height, 16);
      ctx.fillStyle = el.bgColor;
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, el.x, el.y, el.width, el.height, 16);
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    // Clip contents inside element box
    ctx.save();
    roundRectPath(ctx, el.x, el.y, el.width, el.height, isTransparent ? 12 : 16);
    ctx.clip();

    const padX = isTransparent ? 8 : 20;
    const padY = isTransparent ? 4 : 14;
    const innerX = el.x + padX;
    let cursorY = el.y + padY;
    const innerW = Math.max(40, el.width - padX * 2);
    const maxY = el.y + el.height - padY;

    if (el.type === 'card' || el.type === 'text') {
      if (el.title) {
        const spec = getTitleSpec(el.titleSize);
        ctx.font = `${spec.weight} ${spec.fontSize}px Poppins, sans-serif`;
        ctx.fillStyle = el.titleColor || '#312E81';
        const tLines = wrapLines(ctx, el.title, innerW);
        cursorY = drawLines(ctx, tLines, innerX, cursorY, spec.lineHeight, maxY);
        if (el.body) cursorY += 6;
      }
      if (el.body) {
        const bSpec = getBodySpec(el.bodySize);
        ctx.font = `400 ${bSpec.fontSize}px Inter, sans-serif`;
        let bLines = wrapLines(ctx, el.body, innerW);
        let lh = bSpec.lineHeight;
        // Slightly tighten line-height if card was shrunk
        const availH = maxY - cursorY;
        if (bLines.length * lh > availH && availH > 30) {
          const factor = Math.max(0.82, availH / (bLines.length * lh));
          ctx.font = `400 ${(bSpec.fontSize * factor).toFixed(1)}px Inter, sans-serif`;
          lh = bSpec.lineHeight * factor;
          bLines = wrapLines(ctx, el.body, innerW);
        }
        ctx.fillStyle = '#1E293B';
        drawLines(ctx, bLines, innerX, cursorY, lh, maxY);
      }
    } else if (el.type === 'image') {
      const captionH = el.imageCaption ? 26 : 0;
      const frameX = innerX;
      const frameY = cursorY;
      const frameW = innerW;
      const frameH = Math.max(30, el.height - padY * 2 - captionH);

      ctx.save();
      roundRectPath(ctx, frameX, frameY, frameW, frameH, 12);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.clip();

      const img = el.imageSrc ? await getImg(el.imageSrc) : null;
      if (img) {
        const scale =
          el.imageFit === 'contain'
            ? Math.min(frameW / img.width, frameH / img.height)
            : Math.max(frameW / img.width, frameH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, frameX + (frameW - dw) / 2, frameY + (frameH - dh) / 2, dw, dh);
      }
      ctx.restore();

      if (el.imageCaption) {
        ctx.font = '500 12px Inter, sans-serif';
        ctx.fillStyle = '#1E293B';
        ctx.textAlign = 'center';
        const capLines = wrapLines(ctx, el.imageCaption, innerW);
        drawLines(ctx, capLines.slice(0, 2), el.x + el.width / 2, frameY + frameH + 6, 15);
        ctx.textAlign = 'left';
      }
    } else if (el.type === 'table' && el.tableData) {
      if (el.title) {
        ctx.font = '700 17px Poppins, sans-serif';
        ctx.fillStyle = el.titleColor || '#312E81';
        const tLines = wrapLines(ctx, el.title, innerW);
        cursorY = drawLines(ctx, tLines, innerX, cursorY, 22) + 8;
      }

      const headers = el.tableData.headers;
      const rows = el.tableData.rows;
      const colCount = Math.max(1, headers.length);

      // Compute balanced column widths
      const colWeights = headers.map((h, cIdx) => {
        const maxLen = Math.max(
          h.length,
          ...rows.map((r) => (r[cIdx] ? r[cIdx].length : 0))
        );
        return Math.max(10, Math.min(60, maxLen));
      });
      const weightSum = colWeights.reduce((a, b) => a + b, 0) || 1;
      const colWidths = colWeights.map((w) => (w / weightSum) * innerW);

      const tblX = innerX;
      let tblY = cursorY;

      // Draw header row
      ctx.font = '700 12.5px Poppins, sans-serif';
      const headerWrapped = headers.map((h, i) => wrapLines(ctx, h, colWidths[i] - 16));
      const headerLinesCount = Math.max(1, ...headerWrapped.map((l) => l.length));
      const headerH = headerLinesCount * 16 + 14;

      ctx.fillStyle = 'rgba(252, 231, 243, 0.85)';
      ctx.fillRect(tblX, tblY, innerW, headerH);
      let colX = tblX;
      headers.forEach((_, cIdx) => {
        ctx.fillStyle = '#9D174D';
        drawLines(ctx, headerWrapped[cIdx], colX + 8, tblY + 7, 16);
        colX += colWidths[cIdx];
      });
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tblX, tblY, innerW, headerH);
      tblY += headerH;

      // Draw body rows
      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        if (tblY >= maxY - 12) break;
        const row = rows[rIdx];
        const cellWrapped = row.map((cell, cIdx) => {
          ctx.font = cIdx === 0 ? '600 12px Inter, sans-serif' : '400 12px Inter, sans-serif';
          return wrapLines(ctx, cell, (colWidths[cIdx] || 80) - 16);
        });
        const rowLinesCount = Math.max(1, ...cellWrapped.map((l) => l.length));
        const rowH = rowLinesCount * 15.5 + 12;

        ctx.fillStyle = rIdx % 2 === 0 ? 'rgba(255, 255, 255, 0.82)' : 'rgba(255, 251, 235, 0.72)';
        ctx.fillRect(tblX, tblY, innerW, rowH);

        let cx = tblX;
        for (let cIdx = 0; cIdx < colCount; cIdx++) {
          ctx.font = cIdx === 0 ? '600 12px Inter, sans-serif' : '400 12px Inter, sans-serif';
          ctx.fillStyle = cIdx === 0 ? '#312E81' : '#1E293B';
          drawLines(ctx, cellWrapped[cIdx] || [], cx + 8, tblY + 6, 15.5);
          if (cIdx > 0) {
            ctx.beginPath();
            ctx.moveTo(cx, tblY);
            ctx.lineTo(cx, tblY + rowH);
            ctx.strokeStyle = 'rgba(226, 232, 240, 0.7)';
            ctx.stroke();
          }
          cx += colWidths[cIdx];
        }
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.75)';
        ctx.strokeRect(tblX, tblY, innerW, rowH);
        tblY += rowH;
      }
    } else if (el.type === 'bars' && el.barsData) {
      if (el.title) {
        ctx.font = '700 18px Poppins, sans-serif';
        ctx.fillStyle = el.titleColor || '#312E81';
        const tLines = wrapLines(ctx, el.title, innerW);
        cursorY = drawLines(ctx, tLines, innerX, cursorY, 23) + 10;
      }

      const count = Math.max(1, el.barsData.length);
      const availH = Math.max(120, maxY - cursorY);
      const gap = 8;
      const rowH = (availH - gap * (count - 1)) / count;
      const maxVal = Math.max(...el.barsData.map((b) => b.per100gValue), 8);

      el.barsData.forEach((bar, idx) => {
        const ry = cursorY + idx * (rowH + gap);
        roundRectPath(ctx, innerX, ry, innerW, rowH, 12);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
        ctx.stroke();

        // Top row: label + price + discount
        ctx.font = '700 13px Poppins, sans-serif';
        ctx.fillStyle = '#312E81';
        ctx.fillText(bar.label, innerX + 12, ry + 8);

        ctx.font = '600 12px Inter, sans-serif';
        ctx.fillStyle = '#9D174D';
        ctx.textAlign = 'right';
        ctx.fillText(bar.discount, innerX + innerW - 12, ry + 9);
        const discW = ctx.measureText(bar.discount).width;

        ctx.font = '600 13px Inter, sans-serif';
        ctx.fillStyle = '#1E293B';
        ctx.fillText(bar.packPrice, innerX + innerW - 22 - discW, ry + 8);
        ctx.textAlign = 'left';

        // Bar track + fill + per100g
        const trackY = ry + Math.min(34, rowH * 0.38);
        const trackW = innerW - 175;
        roundRectPath(ctx, innerX + 12, trackY, trackW, 15, 7.5);
        ctx.fillStyle = '#F1F5F9';
        ctx.fill();

        const pct = Math.min(1, Math.max(0.12, bar.per100gValue / maxVal));
        roundRectPath(ctx, innerX + 12, trackY, trackW * pct, 15, 7.5);
        ctx.fillStyle = bar.barColor || '#EC4899';
        ctx.fill();

        ctx.font = '700 12.5px Inter, sans-serif';
        ctx.fillStyle = '#1E293B';
        ctx.textAlign = 'right';
        ctx.fillText(bar.per100gText, innerX + innerW - 12, trackY + 1);
        ctx.textAlign = 'left';

        // Info line
        ctx.font = '400 11px Inter, sans-serif';
        ctx.fillStyle = '#475569';
        ctx.fillText(bar.packInfo, innerX + 12, trackY + 21);
      });
    } else if (el.type === 'linkCard') {
      if (el.title) {
        ctx.font = '700 18px Poppins, sans-serif';
        ctx.fillStyle = el.titleColor || '#9D174D';
        cursorY = drawLines(ctx, wrapLines(ctx, el.title, innerW), innerX, cursorY, 23) + 6;
      }
      if (el.body) {
        ctx.font = '400 14px Inter, sans-serif';
        ctx.fillStyle = '#1E293B';
        drawLines(ctx, wrapLines(ctx, el.body, innerW), innerX, cursorY, 20);
      }

      const boxH = 44;
      const boxY = el.y + el.height - padY - boxH;
      roundRectPath(ctx, innerX, boxY, innerW, boxH, 12);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#FBCFE8';
      ctx.stroke();

      // Button on right
      const btnW = 104;
      const btnH = 28;
      const btnX = innerX + innerW - btnW - 10;
      const btnY = boxY + 8;
      roundRectPath(ctx, btnX, btnY, btnW, btnH, 8);
      ctx.fillStyle = '#9D174D';
      ctx.fill();

      ctx.font = '600 12px Inter, sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText('Abrir video', btnX + btnW / 2, btnY + 7);
      ctx.textAlign = 'left';

      ctx.font = '500 13px Inter, sans-serif';
      ctx.fillStyle = '#312E81';
      const labelText = el.linkLabel || el.linkUrl || '';
      const linkLines = wrapLines(ctx, labelText, innerW - btnW - 30);
      drawLines(ctx, linkLines.slice(0, 1), innerX + 12, boxY + 14, 16);
    }

    ctx.restore();
  }

  // Slide footer counter
  ctx.font = '500 11px Inter, sans-serif';
  ctx.fillStyle = 'rgba(49, 46, 129, 0.6)';
  ctx.textAlign = 'right';
  ctx.fillText(`MISHKIPOPS · ${slideIndex + 1} / ${totalSlides}`, CANVAS_WIDTH - 24, CANVAS_HEIGHT - 22);
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/jpeg', 0.94);
}

export async function exportPresentationToPdf(
  slides: Slide[],
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue even if font loading fails
    }
  }

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'px',
    format: [CANVAS_WIDTH, CANVAS_HEIGHT],
    hotfixes: ['px_scaling'],
  });

  const imageCache = new Map<string, HTMLImageElement | null>();

  for (let i = 0; i < slides.length; i++) {
    onProgress?.(i + 1, slides.length);
    const dataUrl = await renderSlideToDataUrl(slides[i], i, slides.length, imageCache);
    if (i > 0) {
      pdf.addPage([CANVAS_WIDTH, CANVAS_HEIGHT], 'landscape');
    }
    pdf.addImage(dataUrl, 'JPEG', 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT, undefined, 'FAST');
  }

  pdf.save('MISHKIPOPS_Presentacion_2026.pdf');
}
