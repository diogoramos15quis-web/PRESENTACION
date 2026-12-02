import PptxGenJS from 'pptxgenjs';
import { CANVAS_HEIGHT, CANVAS_WIDTH, PASTEL_PALETTE, Slide } from '../types/presentation';

const SLIDE_W_IN = 10;
const SLIDE_H_IN = 5.625;

const pxX = (px: number) => (px / CANVAS_WIDTH) * SLIDE_W_IN;
const pxY = (py: number) => (py / CANVAS_HEIGHT) * SLIDE_H_IN;
const cleanHex = (hex: string, fallback = 'FFFBEB') => {
  if (!hex || hex === 'transparent') return fallback;
  return hex.replace('#', '').toUpperCase();
};

async function srcToDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('FileReader error'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function createBlurredBgDataUrl(src: string): Promise<string | null> {
  const dataUrl = await srcToDataUrl(src);
  if (!dataUrl) return null;
  return await new Promise<string | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.filter = 'blur(8px)';
        const scale = Math.max(1280 / img.width, 720 / img.height) * 1.06;
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (1280 - dw) / 2, (720 - dh) / 2, dw, dh);
        ctx.filter = 'none';
        ctx.fillStyle = 'rgba(255, 253, 247, 0.75)';
        ctx.fillRect(0, 0, 1280, 720);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export async function exportPresentationToPptx(
  slides: Slide[],
  onProgress?: (current: number, total: number) => void
): Promise<void> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = 'Equipo MISHKIPOPS';
  pptx.title = 'MISHKIPOPS — Investigación de Mercados 2026';

  for (let i = 0; i < slides.length; i++) {
    onProgress?.(i + 1, slides.length);
    const slideData = slides[i];
    const pptSlide = pptx.addSlide();
    pptSlide.background = { color: 'FFFDF7' };

    if (slideData.backgroundImage) {
      const blurredBg = await createBlurredBgDataUrl(slideData.backgroundImage);
      if (blurredBg) {
        pptSlide.addImage({
          data: blurredBg,
          x: 0,
          y: 0,
          w: SLIDE_W_IN,
          h: SLIDE_H_IN,
        });
      }
    }

    const sortedElements = [...slideData.elements].sort((a, b) => a.zIndex - b.zIndex);

    for (const el of sortedElements) {
      const x = Math.max(0, pxX(el.x));
      const y = Math.max(0, pxY(el.y));
      const w = Math.max(0.4, pxX(el.width));
      const h = Math.max(0.3, pxY(el.height));
      const isTransparent = el.bgColor === 'transparent';
      const swatch = PASTEL_PALETTE.find(
        (s) => s.hex.toLowerCase() === el.bgColor.toLowerCase()
      );
      const fillHex = cleanHex(el.bgColor);
      const borderHex = cleanHex(swatch?.borderHex || '#E2E8F0');
      const titleColorHex = cleanHex(el.titleColor || '#312E81', '312E81');

      if (!isTransparent) {
        pptSlide.addShape(pptx.ShapeType.roundRect, {
          x,
          y,
          w,
          h,
          rectRadius: 0.08,
          fill: { color: fillHex },
          line: { color: borderHex, width: 1 },
        });
      }

      if (el.type === 'card' || el.type === 'text') {
        const runs: PptxGenJS.TextProps[] = [];
        const titleFontSize =
          el.titleSize === 'xl' ? 32 : el.titleSize === 'lg' ? 18 : el.titleSize === 'sm' ? 11 : 13.5;
        const bodyFontSize =
          el.bodySize === 'lg' ? 12.5 : el.bodySize === 'sm' ? 10 : el.bodySize === 'xs' ? 9 : 11;

        if (el.title) {
          runs.push({
            text: el.title + (el.body ? '\n' : ''),
            options: {
              fontFace: 'Poppins',
              fontSize: titleFontSize,
              bold: true,
              color: titleColorHex,
              breakLine: !!el.body,
            },
          });
        }
        if (el.body) {
          runs.push({
            text: el.body,
            options: {
              fontFace: 'Inter',
              fontSize: bodyFontSize,
              color: '1E293B',
            },
          });
        }

        if (runs.length > 0) {
          pptSlide.addText(runs, {
            x: x + 0.12,
            y: y + 0.1,
            w: Math.max(0.3, w - 0.24),
            h: Math.max(0.2, h - 0.2),
            valign: 'top',
            margin: 2,
            wrap: true,
          });
        }
      } else if (el.type === 'image') {
        const imgData = el.imageSrc ? await srcToDataUrl(el.imageSrc) : null;
        const captionH = el.imageCaption ? 0.35 : 0.12;
        if (imgData) {
          pptSlide.addImage({
            data: imgData,
            x: x + 0.12,
            y: y + 0.12,
            w: Math.max(0.3, w - 0.24),
            h: Math.max(0.3, h - 0.24 - captionH),
            sizing: {
              type: el.imageFit === 'contain' ? 'contain' : 'cover',
              w: Math.max(0.3, w - 0.24),
              h: Math.max(0.3, h - 0.24 - captionH),
            },
          });
        }
        if (el.imageCaption) {
          pptSlide.addText(el.imageCaption, {
            x: x + 0.12,
            y: y + h - 0.38,
            w: Math.max(0.3, w - 0.24),
            h: 0.3,
            fontFace: 'Inter',
            fontSize: 9.5,
            color: '1E293B',
            align: 'center',
            valign: 'middle',
          });
        }
      } else if (el.type === 'table' && el.tableData) {
        let topOffset = 0.12;
        if (el.title) {
          pptSlide.addText(el.title, {
            x: x + 0.14,
            y: y + 0.1,
            w: Math.max(0.3, w - 0.28),
            h: 0.34,
            fontFace: 'Poppins',
            fontSize: 13,
            bold: true,
            color: titleColorHex,
          });
          topOffset = 0.46;
        }
        const tableRows: PptxGenJS.TableRow[] = [
          el.tableData.headers.map((header) => ({
            text: header,
            options: {
              bold: true,
              fill: { color: 'FCE7F3' },
              color: '9D174D',
              fontFace: 'Poppins',
              fontSize: 9.5,
            },
          })),
          ...el.tableData.rows.map((row, rIdx) =>
            row.map((cell, cIdx) => ({
              text: cell,
              options: {
                bold: cIdx === 0,
                fill: { color: rIdx % 2 === 0 ? 'FFFFFF' : 'FFFBEB' },
                color: cIdx === 0 ? '312E81' : '1E293B',
                fontFace: 'Inter',
                fontSize: 9,
              },
            }))
          ),
        ];
        pptSlide.addTable(tableRows, {
          x: x + 0.14,
          y: y + topOffset,
          w: Math.max(0.4, w - 0.28),
          border: { pt: 0.5, color: 'CBD5E1' },
          margin: [4, 5, 4, 5],
          valign: 'middle',
        });
      } else if (el.type === 'bars' && el.barsData) {
        if (el.title) {
          pptSlide.addText(el.title, {
            x: x + 0.14,
            y: y + 0.1,
            w: Math.max(0.3, w - 0.28),
            h: 0.34,
            fontFace: 'Poppins',
            fontSize: 13,
            bold: true,
            color: titleColorHex,
          });
        }
        const maxVal = Math.max(...el.barsData.map((b) => b.per100gValue), 8);
        const startY = y + 0.52;
        const rowStep = (h - 0.65) / Math.max(1, el.barsData.length);
        el.barsData.forEach((bar, bIdx) => {
          const ry = startY + bIdx * rowStep;
          pptSlide.addText(`${bar.label} (${bar.packPrice} · ${bar.discount})`, {
            x: x + 0.16,
            y: ry,
            w: w - 1.6,
            h: 0.24,
            fontFace: 'Poppins',
            fontSize: 9.5,
            bold: true,
            color: '312E81',
          });
          pptSlide.addText(bar.per100gText, {
            x: x + w - 1.45,
            y: ry,
            w: 1.3,
            h: 0.24,
            fontFace: 'Inter',
            fontSize: 9.5,
            bold: true,
            color: '1E293B',
            align: 'right',
          });
          const trackW = Math.max(0.5, w - 0.36);
          const barW = Math.max(0.25, trackW * Math.min(1, bar.per100gValue / maxVal));
          pptSlide.addShape(pptx.ShapeType.roundRect, {
            x: x + 0.18,
            y: ry + 0.26,
            w: trackW,
            h: 0.16,
            rectRadius: 0.06,
            fill: { color: 'E2E8F0' },
          });
          pptSlide.addShape(pptx.ShapeType.roundRect, {
            x: x + 0.18,
            y: ry + 0.26,
            w: barW,
            h: 0.16,
            rectRadius: 0.06,
            fill: { color: cleanHex(bar.barColor, 'EC4899') },
          });
          pptSlide.addText(bar.packInfo, {
            x: x + 0.16,
            y: ry + 0.44,
            w: w - 0.32,
            h: 0.2,
            fontFace: 'Inter',
            fontSize: 8.5,
            color: '475569',
          });
        });
      } else if (el.type === 'linkCard') {
        pptSlide.addText(
          [
            {
              text: (el.title || 'Enlace') + '\n',
              options: { fontFace: 'Poppins', fontSize: 13, bold: true, color: titleColorHex },
            },
            {
              text: (el.body || '') + '\n',
              options: { fontFace: 'Inter', fontSize: 10.5, color: '1E293B' },
            },
            {
              text: el.linkLabel || el.linkUrl || '',
              options: {
                fontFace: 'Inter',
                fontSize: 10,
                color: '9D174D',
                underline: { style: 'sng' },
                hyperlink: el.linkUrl ? { url: el.linkUrl } : undefined,
              },
            },
          ],
          {
            x: x + 0.14,
            y: y + 0.12,
            w: Math.max(0.3, w - 0.28),
            h: Math.max(0.3, h - 0.24),
            valign: 'top',
          }
        );
      }
    }

    pptSlide.addText(`MISHKIPOPS · ${i + 1} / ${slides.length}`, {
      x: 7.5,
      y: 5.32,
      w: 2.2,
      h: 0.22,
      fontFace: 'Inter',
      fontSize: 8.5,
      color: '64748B',
      align: 'right',
    });
  }

  await pptx.writeFile({ fileName: 'MISHKIPOPS_Presentacion_2026.pptx' });
}
