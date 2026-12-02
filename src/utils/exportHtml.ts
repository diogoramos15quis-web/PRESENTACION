import { CANVAS_HEIGHT, CANVAS_WIDTH, PASTEL_PALETTE, Slide } from '../types/presentation';

async function urlToDataUrl(src: string): Promise<string> {
  if (!src) return '';
  if (src.startsWith('data:')) return src;
  try {
    const res = await fetch(src);
    if (!res.ok) return src;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : src);
      reader.onerror = () => resolve(src);
      reader.readAsDataURL(blob);
    });
  } catch {
    return src;
  }
}

async function inlineAllImages(slides: Slide[]): Promise<Slide[]> {
  const cache = new Map<string, string>();

  const resolveSrc = async (src: string) => {
    if (!src) return '';
    if (src.startsWith('data:')) return src;
    const existing = cache.get(src);
    if (existing !== undefined) return existing;
    const dataUrl = await urlToDataUrl(src);
    cache.set(src, dataUrl);
    return dataUrl;
  };

  return Promise.all(
    slides.map(async (slide) => {
      const bg = await resolveSrc(slide.backgroundImage);
      const elements = await Promise.all(
        slide.elements.map(async (el) => {
          if (el.type === 'image' && el.imageSrc) {
            return { ...el, imageSrc: await resolveSrc(el.imageSrc) };
          }
          return el;
        })
      );
      return {
        ...slide,
        backgroundImage: bg,
        elements,
      };
    })
  );
}

export async function exportPresentationToHtml(
  slides: Slide[],
  onProgress?: (msg: string) => void
): Promise<void> {
  onProgress?.('Empaquetando imágenes en Base64...');
  const selfContainedSlides = await inlineAllImages(slides);

  onProgress?.('Generando index.html autocontenido...');
  const safeSlidesJson = JSON.stringify(selfContainedSlides).replace(/<\/script/gi, '<\\/script');
  const safePaletteJson = JSON.stringify(PASTEL_PALETTE).replace(/<\/script/gi, '<\\/script');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MISHKIPOPS — Presentación Interactiva 2026</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Poppins:wght@500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #0F172A;
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      color: #1E293B;
      -webkit-font-smoothing: antialiased;
    }
    .stage-wrapper {
      width: 100vw;
      height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      position: relative;
    }
    .canvas-box {
      position: relative;
      overflow: hidden;
      border-radius: 14px;
      box-shadow: 0 25px 60px rgba(0, 0, 0, 0.45);
      background: #FFFDF7;
    }
    .slide-canvas {
      width: ${CANVAS_WIDTH}px;
      height: ${CANVAS_HEIGHT}px;
      position: relative;
      transform-origin: top left;
      overflow: hidden;
      background: #FFFDF7;
    }
    .slide-bg-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      transform: scale(1.05);
      filter: blur(8px);
      pointer-events: none;
    }
    .slide-bg-overlay {
      position: absolute;
      inset: 0;
      background: rgba(255, 253, 247, 0.75);
      pointer-events: none;
    }
    .el-box {
      position: absolute;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .el-card {
      border-radius: 16px;
      box-shadow: 0 8px 24px -6px rgba(49, 46, 129, 0.10);
    }
    .el-text {
      border-radius: 12px;
    }
    .el-inner {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .el-card .el-inner { padding: 14px 20px; }
    .el-text .el-inner { padding: 4px 8px; }
    .el-title {
      font-family: 'Poppins', system-ui, sans-serif;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .el-body {
      font-family: 'Inter', system-ui, sans-serif;
      color: #1E293B;
      white-space: pre-wrap;
      word-break: break-word;
      margin-top: 6px;
    }
    .t-xl { font-size: 52px; line-height: 1.08; font-weight: 800; letter-spacing: -0.025em; }
    .t-lg { font-size: 27px; line-height: 1.2; font-weight: 700; letter-spacing: -0.02em; }
    .t-md { font-size: 19px; line-height: 1.28; font-weight: 700; }
    .t-sm { font-size: 14px; line-height: 1.3; font-weight: 700; letter-spacing: 0.02em; }
    .b-lg { font-size: 17px; line-height: 1.52; }
    .b-md { font-size: 15px; line-height: 1.48; }
    .b-sm { font-size: 13.5px; line-height: 1.45; }
    .b-xs { font-size: 12px; line-height: 1.4; }
    .img-wrap {
      flex: 1;
      min-height: 0;
      border-radius: 12px;
      overflow: hidden;
      background: rgba(255,255,255,0.72);
      border: 1px solid rgba(255,255,255,0.85);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .img-wrap img { width: 100%; height: 100%; display: block; }
    .img-caption {
      font-size: 12.5px;
      font-weight: 500;
      color: #1E293B;
      text-align: center;
      margin-top: 8px;
      white-space: pre-wrap;
      flex-shrink: 0;
    }
    .tbl-wrap {
      flex: 1;
      min-height: 0;
      overflow: auto;
      border-radius: 12px;
      border: 1px solid rgba(203, 213, 225, 0.7);
      background: rgba(255, 255, 255, 0.82);
      margin-top: 10px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
      font-variant-numeric: tabular-nums;
      text-align: left;
    }
    th {
      background: rgba(252, 231, 243, 0.78);
      color: #9D174D;
      font-family: 'Poppins', system-ui, sans-serif;
      font-weight: 700;
      padding: 8px 12px;
      border-bottom: 1px solid rgba(203, 213, 225, 0.7);
    }
    td {
      padding: 8px 12px;
      border-bottom: 1px solid rgba(226, 232, 240, 0.75);
      vertical-align: top;
      white-space: pre-wrap;
      color: #1E293B;
    }
    tr:nth-child(even) td { background: rgba(255, 251, 235, 0.6); }
    tr:nth-child(odd) td { background: rgba(255, 255, 255, 0.7); }
    td:first-child { font-weight: 600; color: #312E81; }
    .bars-list {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
      margin-top: 10px;
      min-height: 0;
    }
    .bar-row {
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.82);
      border: 1px solid rgba(226, 232, 240, 0.85);
      padding: 9px 14px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .bar-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 13.5px;
    }
    .bar-label { font-family: 'Poppins', sans-serif; font-weight: 700; color: #312E81; }
    .bar-prices { display: flex; gap: 12px; font-variant-numeric: tabular-nums; }
    .bar-pack-price { font-weight: 600; color: #1E293B; }
    .bar-discount { font-size: 12px; font-weight: 600; color: #9D174D; }
    .bar-track-wrap { display: flex; align-items: center; gap: 12px; }
    .bar-track { flex: 1; height: 16px; border-radius: 999px; background: #F1F5F9; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 999px; }
    .bar-per100 { font-size: 13px; font-weight: 700; color: #1E293B; font-variant-numeric: tabular-nums; width: 148px; text-align: right; flex-shrink: 0; }
    .bar-info { font-size: 11.5px; color: #475569; }
    .link-box {
      display: flex;
      align-items: center;
      gap: 12px;
      background: rgba(255, 255, 255, 0.82);
      border: 1px solid #FBCFE8;
      border-radius: 12px;
      padding: 10px 14px;
      margin-top: auto;
    }
    .link-label {
      flex: 1;
      font-size: 13.5px;
      font-weight: 500;
      color: #312E81;
      text-decoration: underline;
      text-decoration-color: #F9A8D4;
      word-break: break-all;
    }
    .link-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      border-radius: 8px;
      background: #9D174D;
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      flex-shrink: 0;
    }
    .link-btn:hover { background: #831843; }
    .slide-footer-num {
      position: absolute;
      bottom: 12px;
      right: 24px;
      font-size: 11px;
      font-weight: 500;
      color: rgba(49, 46, 129, 0.6);
      font-variant-numeric: tabular-nums;
      pointer-events: none;
    }
    .nav-bar {
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 12px;
      border-radius: 14px;
      background: rgba(15, 23, 42, 0.82);
      backdrop-filter: blur(10px);
      color: #FFFFFF;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
      z-index: 100;
      transition: opacity 0.2s ease;
    }
    .nav-btn {
      appearance: none;
      border: none;
      background: rgba(255, 255, 255, 0.12);
      color: #FFFFFF;
      font-family: 'Inter', sans-serif;
      font-size: 12px;
      font-weight: 600;
      padding: 7px 12px;
      border-radius: 9px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    .nav-btn:hover:not(:disabled) { background: rgba(255, 255, 255, 0.22); }
    .nav-btn:disabled { opacity: 0.35; cursor: not-allowed; }
    .nav-btn-primary { background: #9D174D; }
    .nav-btn-primary:hover { background: #831843 !important; }
    .nav-counter {
      font-size: 12px;
      font-weight: 700;
      padding: 0 10px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .nav-divider { width: 1px; height: 18px; background: rgba(255, 255, 255, 0.22); margin: 0 2px; }
    @media print {
      @page { size: landscape; margin: 0; }
      html, body { background: #FFFDF7; overflow: visible; height: auto; }
      .nav-bar { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="stage-wrapper" id="stageWrapper">
    <div class="canvas-box" id="canvasBox">
      <div class="slide-canvas" id="slideCanvas"></div>
    </div>
  </div>

  <nav class="nav-bar" aria-label="Navegación de presentación">
    <button type="button" class="nav-btn" id="btnPrev">&#8592; Anterior</button>
    <span class="nav-counter" id="slideCounter">1 / 15</span>
    <button type="button" class="nav-btn" id="btnNext">Siguiente &#8594;</button>
    <div class="nav-divider"></div>
    <button type="button" class="nav-btn nav-btn-primary" id="btnFullscreen">&#x26F6; Pantalla Completa</button>
  </nav>

  <script>
    (function () {
      const SLIDES = ${safeSlidesJson};
      const PALETTE = ${safePaletteJson};
      const CANVAS_W = ${CANVAS_WIDTH};
      const CANVAS_H = ${CANVAS_HEIGHT};

      let currentIndex = 0;

      const canvasBox = document.getElementById('canvasBox');
      const slideCanvas = document.getElementById('slideCanvas');
      const btnPrev = document.getElementById('btnPrev');
      const btnNext = document.getElementById('btnNext');
      const btnFs = document.getElementById('btnFullscreen');
      const counter = document.getElementById('slideCounter');

      function updateScale() {
        const pad = document.fullscreenElement ? 0 : 28;
        const availW = Math.max(300, window.innerWidth - pad);
        const availH = Math.max(200, window.innerHeight - (document.fullscreenElement ? 0 : 76));
        const scale = Math.min(availW / CANVAS_W, availH / CANVAS_H);
        canvasBox.style.width = (CANVAS_W * scale) + 'px';
        canvasBox.style.height = (CANVAS_H * scale) + 'px';
        canvasBox.style.borderRadius = document.fullscreenElement ? '0px' : '14px';
        slideCanvas.style.transform = 'scale(' + scale + ')';
      }

      function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = text;
        return node;
      }

      function titleClass(size) {
        if (size === 'xl') return 't-xl';
        if (size === 'lg') return 't-lg';
        if (size === 'sm') return 't-sm';
        return 't-md';
      }

      function bodyClass(size) {
        if (size === 'lg') return 'b-lg';
        if (size === 'sm') return 'b-sm';
        if (size === 'xs') return 'b-xs';
        return 'b-md';
      }

      function renderSlide() {
        const slide = SLIDES[currentIndex] || SLIDES[0];
        slideCanvas.innerHTML = '';

        if (slide.backgroundImage) {
          const bgImg = el('img', 'slide-bg-img');
          bgImg.src = slide.backgroundImage;
          bgImg.alt = 'Fondo MISHKIPOPS';
          slideCanvas.appendChild(bgImg);
        }

        slideCanvas.appendChild(el('div', 'slide-bg-overlay'));

        const sorted = [...(slide.elements || [])].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

        sorted.forEach((item) => {
          const isTransparent = item.bgColor === 'transparent';
          const swatch = PALETTE.find((p) => p.hex.toLowerCase() === (item.bgColor || '').toLowerCase());
          const borderColor = swatch ? swatch.borderHex : 'rgba(148, 163, 184, 0.35)';

          const box = el('div', 'el-box ' + (isTransparent ? 'el-text' : 'el-card'));
          box.style.left = item.x + 'px';
          box.style.top = item.y + 'px';
          box.style.width = item.width + 'px';
          box.style.height = item.height + 'px';
          box.style.zIndex = String(item.zIndex || 1);
          box.style.backgroundColor = item.bgColor || 'transparent';
          if (!isTransparent) {
            box.style.border = '1px solid ' + borderColor;
          }

          const inner = el('div', 'el-inner');

          if (item.type === 'card' || item.type === 'text') {
            if (item.title) {
              const t = el('div', 'el-title ' + titleClass(item.titleSize), item.title);
              t.style.color = item.titleColor || '#312E81';
              inner.appendChild(t);
            }
            if (item.body) {
              const b = el('div', 'el-body ' + bodyClass(item.bodySize), item.body);
              inner.appendChild(b);
            }
          } else if (item.type === 'image') {
            const wrap = el('div', 'img-wrap');
            if (item.imageSrc) {
              const img = document.createElement('img');
              img.src = item.imageSrc;
              img.alt = item.imageCaption || 'Imagen MISHKIPOPS';
              img.style.objectFit = item.imageFit === 'contain' ? 'contain' : 'cover';
              wrap.appendChild(img);
            }
            inner.appendChild(wrap);
            if (item.imageCaption) {
              inner.appendChild(el('div', 'img-caption', item.imageCaption));
            }
          } else if (item.type === 'table' && item.tableData) {
            if (item.title) {
              const t = el('div', 'el-title t-md', item.title);
              t.style.color = item.titleColor || '#312E81';
              t.style.fontSize = '17px';
              inner.appendChild(t);
            }
            const tblWrap = el('div', 'tbl-wrap');
            const table = document.createElement('table');
            const thead = document.createElement('thead');
            const trH = document.createElement('tr');
            (item.tableData.headers || []).forEach((h) => {
              trH.appendChild(el('th', '', h));
            });
            thead.appendChild(trH);
            table.appendChild(thead);

            const tbody = document.createElement('tbody');
            (item.tableData.rows || []).forEach((row) => {
              const tr = document.createElement('tr');
              row.forEach((cell) => {
                tr.appendChild(el('td', '', cell));
              });
              tbody.appendChild(tr);
            });
            table.appendChild(tbody);
            tblWrap.appendChild(table);
            inner.appendChild(tblWrap);
          } else if (item.type === 'bars' && item.barsData) {
            if (item.title) {
              const t = el('div', 'el-title', item.title);
              t.style.color = item.titleColor || '#312E81';
              t.style.fontSize = '18px';
              t.style.fontWeight = '700';
              inner.appendChild(t);
            }
            const list = el('div', 'bars-list');
            const maxVal = Math.max(...item.barsData.map((b) => Number(b.per100gValue) || 0), 8);
            item.barsData.forEach((bar) => {
              const row = el('div', 'bar-row');
              const top = el('div', 'bar-top');
              top.appendChild(el('span', 'bar-label', bar.label));
              const prices = el('div', 'bar-prices');
              prices.appendChild(el('span', 'bar-pack-price', bar.packPrice));
              prices.appendChild(el('span', 'bar-discount', bar.discount));
              top.appendChild(prices);
              row.appendChild(top);

              const trackWrap = el('div', 'bar-track-wrap');
              const track = el('div', 'bar-track');
              const fill = el('div', 'bar-fill');
              const pct = Math.min(100, Math.max(12, Math.round(((Number(bar.per100gValue) || 0) / maxVal) * 100)));
              fill.style.width = pct + '%';
              fill.style.backgroundColor = bar.barColor || '#EC4899';
              track.appendChild(fill);
              trackWrap.appendChild(track);
              trackWrap.appendChild(el('span', 'bar-per100', bar.per100gText));
              row.appendChild(trackWrap);

              row.appendChild(el('div', 'bar-info', bar.packInfo));
              list.appendChild(row);
            });
            inner.appendChild(list);
          } else if (item.type === 'linkCard') {
            if (item.title) {
              const t = el('div', 'el-title', item.title);
              t.style.color = item.titleColor || '#9D174D';
              t.style.fontSize = '18px';
              t.style.fontWeight = '700';
              inner.appendChild(t);
            }
            if (item.body) {
              const b = el('div', 'el-body b-sm', item.body);
              inner.appendChild(b);
            }
            const linkBox = el('div', 'link-box');
            linkBox.appendChild(el('span', 'link-label', item.linkLabel || item.linkUrl || 'Enlace'));
            const a = el('a', 'link-btn', 'Abrir video');
            a.href = item.linkUrl || 'https://drive.google.com/';
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            linkBox.appendChild(a);
            inner.appendChild(linkBox);
          }

          box.appendChild(inner);
          slideCanvas.appendChild(box);
        });

        slideCanvas.appendChild(
          el('div', 'slide-footer-num', 'MISHKIPOPS · ' + (currentIndex + 1) + ' / ' + SLIDES.length)
        );

        counter.textContent = (currentIndex + 1) + ' / ' + SLIDES.length;
        btnPrev.disabled = currentIndex === 0;
        btnNext.disabled = currentIndex === SLIDES.length - 1;
      }

      function prevSlide() {
        if (currentIndex > 0) {
          currentIndex -= 1;
          renderSlide();
        }
      }

      function nextSlide() {
        if (currentIndex < SLIDES.length - 1) {
          currentIndex += 1;
          renderSlide();
        }
      }

      function toggleFullscreen() {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(function () {});
        } else {
          document.exitFullscreen().catch(function () {});
        }
      }

      btnPrev.addEventListener('click', prevSlide);
      btnNext.addEventListener('click', nextSlide);
      btnFs.addEventListener('click', toggleFullscreen);

      document.addEventListener('fullscreenchange', function () {
        btnFs.textContent = document.fullscreenElement ? 'Salir (ESC)' : '⛶ Pantalla Completa';
        updateScale();
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === ' ') {
          e.preventDefault();
          nextSlide();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          prevSlide();
        } else if (e.key === 'f' || e.key === 'F') {
          toggleFullscreen();
        }
      });

      window.addEventListener('resize', updateScale);
      updateScale();
      renderSlide();
    })();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'index.html';
  a.click();
  URL.revokeObjectURL(url);
}
