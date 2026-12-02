import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, ImagePlus, ExternalLink, Trash2, Maximize2, Minimize2 } from 'lucide-react';
import { PASTEL_PALETTE, SlideElement } from '../types/presentation';

type ResizeDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface EditableTextProps {
  value: string;
  onChange: (next: string) => void;
  editable: boolean;
  className?: string;
  style?: React.CSSProperties;
  placeholder?: string;
}

export const EditableText: React.FC<EditableTextProps> = ({
  value,
  onChange,
  editable,
  className = '',
  style,
  placeholder,
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (document.activeElement !== el && el.innerText !== value) {
      el.innerText = value;
    }
  }, [value]);

  return (
    <div
      ref={ref}
      contentEditable={editable}
      suppressContentEditableWarning
      onInput={(e) => onChange(e.currentTarget.innerText)}
      onBlur={(e) => onChange(e.currentTarget.innerText)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.currentTarget.blur();
        }
      }}
      data-placeholder={placeholder}
      className={`whitespace-pre-wrap break-words outline-none ${className}`}
      style={style}
    />
  );
};

interface CanvasElementProps {
  element: SlideElement;
  isSelected: boolean;
  isPresentation: boolean;
  canvasScale: number;
  onSelect: (id: string) => void;
  onUpdate: (id: string, patch: Partial<SlideElement>) => void;
  onDelete: (id: string) => void;
}

export const CanvasElement: React.FC<CanvasElementProps> = ({
  element,
  isSelected,
  isPresentation,
  canvasScale,
  onSelect,
  onUpdate,
  onDelete,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [element.imageSrc]);

  const startDrag = (e: React.PointerEvent) => {
    if (isPresentation) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(element.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = element.x;
    const origY = element.y;

    const handleMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startX) / Math.max(canvasScale, 0.1);
      const dy = (moveEvt.clientY - startY) / Math.max(canvasScale, 0.1);
      onUpdate(element.id, {
        x: Math.round(Math.max(-80, Math.min(1240, origX + dx))),
        y: Math.round(Math.max(-40, Math.min(690, origY + dy))),
      });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const startResize = (dir: ResizeDir, e: React.PointerEvent) => {
    if (isPresentation) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(element.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = element.x;
    const origY = element.y;
    const origW = element.width;
    const origH = element.height;
    const minW = 80;
    const minH = 44;

    const handleMove = (moveEvt: PointerEvent) => {
      const dx = (moveEvt.clientX - startX) / Math.max(canvasScale, 0.1);
      const dy = (moveEvt.clientY - startY) / Math.max(canvasScale, 0.1);

      let nextX = origX;
      let nextY = origY;
      let nextW = origW;
      let nextH = origH;

      if (dir.includes('e')) {
        nextW = Math.max(minW, origW + dx);
      }
      if (dir.includes('s')) {
        nextH = Math.max(minH, origH + dy);
      }
      if (dir.includes('w')) {
        const clampedW = Math.max(minW, origW - dx);
        nextX = origX + (origW - clampedW);
        nextW = clampedW;
      }
      if (dir.includes('n')) {
        const clampedH = Math.max(minH, origH - dy);
        nextY = origY + (origH - clampedH);
        nextH = clampedH;
      }

      onUpdate(element.id, {
        x: Math.round(nextX),
        y: Math.round(nextY),
        width: Math.round(nextW),
        height: Math.round(nextH),
      });
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdate(element.id, { imageSrc: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const swatch = PASTEL_PALETTE.find((s) => s.hex.toLowerCase() === element.bgColor.toLowerCase());
  const isTransparent = element.bgColor === 'transparent';
  const borderColor = swatch ? swatch.borderHex : 'rgba(148, 163, 184, 0.35)';

  const titleSizeClass =
    element.titleSize === 'xl'
      ? 'text-[52px] leading-[1.08] font-extrabold tracking-tight'
      : element.titleSize === 'lg'
        ? 'text-[27px] leading-[1.2] font-bold tracking-tight'
        : element.titleSize === 'sm'
          ? 'text-[14px] leading-[1.3] font-bold tracking-wide'
          : 'text-[19px] leading-[1.28] font-bold';

  const bodySizeClass =
    element.bodySize === 'lg'
      ? 'text-[17px] leading-[1.52]'
      : element.bodySize === 'sm'
        ? 'text-[13.5px] leading-[1.45]'
        : element.bodySize === 'xs'
          ? 'text-[12px] leading-[1.4]'
          : 'text-[15px] leading-[1.48]';

  const maxBarVal = Math.max(
    ...(element.barsData?.map((b) => b.per100gValue) ?? [8]),
    8
  );

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        if (!isPresentation) {
          e.stopPropagation();
          onSelect(element.id);
        }
      }}
      className={`group absolute flex flex-col transition-shadow duration-150 ${
        isTransparent ? 'rounded-xl' : 'rounded-2xl'
      } ${
        !isPresentation && isSelected
          ? 'ring-2 ring-[#9D174D] shadow-lg'
          : !isPresentation
            ? 'hover:ring-1 hover:ring-[#312E81]/40'
            : 'overflow-hidden'
      }`}
      style={{
        left: `${element.x}px`,
        top: `${element.y}px`,
        width: `${element.width}px`,
        height: `${element.height}px`,
        zIndex: isSelected && !isPresentation ? element.zIndex + 50 : element.zIndex,
        backgroundColor: element.bgColor,
        border: isTransparent ? 'none' : `1px solid ${borderColor}`,
        boxShadow: isTransparent ? 'none' : '0 8px 24px -6px rgba(49, 46, 129, 0.10)',
      }}
    >
      {/* Discrete top drag handle (hidden in presentation & export) */}
      {!isPresentation && (
        <div
          data-editor-ui="true"
          onPointerDown={startDrag}
          title="Arrastrar para mover"
          className={`flex items-center justify-between px-2.5 py-1 cursor-grab active:cursor-grabbing select-none shrink-0 transition-opacity ${
            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
          style={{
            backgroundColor: isTransparent ? 'rgba(255,253,247,0.85)' : 'rgba(255,255,255,0.52)',
            borderBottom: '1px solid rgba(148,163,184,0.2)',
            borderTopLeftRadius: '14px',
            borderTopRightRadius: '14px',
          }}
        >
          <span className="flex items-center gap-1 text-[10px] font-medium text-[#312E81]/70">
            <GripHorizontal className="w-3.5 h-3.5" />
            Mover · {element.width}×{element.height}
          </span>
          <div className="flex items-center gap-1">
            {element.type === 'image' && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdate(element.id, {
                    imageFit: element.imageFit === 'contain' ? 'cover' : 'contain',
                  });
                }}
                title={
                  element.imageFit === 'contain'
                    ? 'Llenar todo el cuadro'
                    : 'Mostrar imagen completa sin recortar'
                }
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold text-[#312E81] bg-white/80 hover:bg-white border border-slate-200 transition-colors"
              >
                {element.imageFit === 'contain' ? (
                  <>
                    <Maximize2 className="w-2.5 h-2.5" />
                    Llenar
                  </>
                ) : (
                  <>
                    <Minimize2 className="w-2.5 h-2.5" />
                    Completa
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(element.id);
              }}
              title="Eliminar elemento"
              className="p-0.5 rounded text-[#9D174D]/70 hover:text-[#9D174D] hover:bg-[#FCE7F3] transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Element Body */}
      <div
        className={`flex-1 min-h-0 flex flex-col overflow-hidden ${
          isTransparent ? 'px-2 py-1' : 'px-5 py-3.5'
        }`}
      >
        {/* CARD OR TEXT */}
        {(element.type === 'card' || element.type === 'text') && (
          <div className="flex flex-col gap-1.5 h-full">
            {element.title !== undefined && (
              <EditableText
                value={element.title}
                onChange={(next) => onUpdate(element.id, { title: next })}
                editable={!isPresentation}
                className={`font-display ${titleSizeClass}`}
                style={{ color: element.titleColor || '#312E81' }}
                placeholder="Título editable..."
              />
            )}
            {element.body !== undefined && (
              <EditableText
                value={element.body}
                onChange={(next) => onUpdate(element.id, { body: next })}
                editable={!isPresentation}
                className={`font-sans text-[#1E293B] ${bodySizeClass}`}
                placeholder="Haz clic para editar texto..."
              />
            )}
          </div>
        )}

        {/* IMAGE BOX */}
        {element.type === 'image' && (
          <div className="flex flex-col h-full gap-2 min-h-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageFile}
            />
            <div
              onClick={() => {
                if (!isPresentation) fileInputRef.current?.click();
              }}
              className={`relative flex-1 min-h-0 rounded-xl overflow-hidden bg-white/70 border border-white/80 flex items-center justify-center ${
                !isPresentation ? 'cursor-pointer' : ''
              }`}
            >
              {element.imageSrc && !imgError ? (
                <img
                  src={element.imageSrc}
                  alt={element.imageCaption || 'Imagen MISHKIPOPS'}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className={`w-full h-full ${
                    element.imageFit === 'contain' ? 'object-contain' : 'object-cover'
                  }`}
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 p-4 text-center text-[#9D174D]/80">
                  <ImagePlus className="w-9 h-9" />
                  <span className="text-xs font-medium">Clic para subir imagen desde tu PC</span>
                </div>
              )}
              {!isPresentation && (
                <div
                  data-editor-ui="true"
                  className="absolute inset-0 bg-[#312E81]/45 opacity-0 hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 text-white"
                >
                  <ImagePlus className="w-6 h-6" />
                  <span className="text-xs font-semibold px-3 py-1 rounded-lg bg-black/40">
                    Clic para subir o cambiar foto
                  </span>
                </div>
              )}
            </div>
            {element.imageCaption !== undefined && (
              <EditableText
                value={element.imageCaption}
                onChange={(next) => onUpdate(element.id, { imageCaption: next })}
                editable={!isPresentation}
                className="text-[12.5px] font-medium text-[#1E293B] text-center shrink-0"
                placeholder="Pie de foto editable..."
              />
            )}
          </div>
        )}

        {/* TABLE */}
        {element.type === 'table' && element.tableData && (
          <div className="flex flex-col gap-2.5 h-full min-h-0">
            {element.title && (
              <EditableText
                value={element.title}
                onChange={(next) => onUpdate(element.id, { title: next })}
                editable={!isPresentation}
                className="font-display text-[17px] font-bold shrink-0"
                style={{ color: element.titleColor || '#312E81' }}
              />
            )}
            <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-slate-300/60 bg-white/80">
              <table className="w-full text-left border-collapse text-[13px] tabular-nums">
                <thead>
                  <tr className="bg-[#FCE7F3]/75">
                    {element.tableData.headers.map((head, colIdx) => (
                      <th
                        key={colIdx}
                        className="px-3 py-2 font-display font-bold text-[#9D174D] border-b border-slate-300/60"
                      >
                        <EditableText
                          value={head}
                          editable={!isPresentation}
                          onChange={(next) => {
                            const nextHeaders = [...element.tableData!.headers];
                            nextHeaders[colIdx] = next;
                            onUpdate(element.id, {
                              tableData: { ...element.tableData!, headers: nextHeaders },
                            });
                          }}
                        />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {element.tableData.rows.map((row, rowIdx) => (
                    <tr
                      key={rowIdx}
                      className={rowIdx % 2 === 0 ? 'bg-white/70' : 'bg-[#FFFBEB]/60'}
                    >
                      {row.map((cell, colIdx) => (
                        <td
                          key={colIdx}
                          className={`px-3 py-2 border-b border-slate-200/70 align-top text-[#1E293B] ${
                            colIdx === 0 ? 'font-semibold text-[#312E81]' : ''
                          }`}
                        >
                          <EditableText
                            value={cell}
                            editable={!isPresentation}
                            onChange={(next) => {
                              const nextRows = element.tableData!.rows.map((r, rI) =>
                                rI === rowIdx
                                  ? r.map((c, cI) => (cI === colIdx ? next : c))
                                  : r
                              );
                              onUpdate(element.id, {
                                tableData: { ...element.tableData!, rows: nextRows },
                              });
                            }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PRICE BARS CHART */}
        {element.type === 'bars' && element.barsData && (
          <div className="flex flex-col gap-3 h-full min-h-0">
            {element.title && (
              <EditableText
                value={element.title}
                onChange={(next) => onUpdate(element.id, { title: next })}
                editable={!isPresentation}
                className="font-display text-[18px] font-bold shrink-0"
                style={{ color: element.titleColor || '#312E81' }}
              />
            )}
            <div className="flex-1 flex flex-col justify-between gap-2.5 min-h-0">
              {element.barsData.map((bar, idx) => {
                const pct = Math.min(100, Math.max(12, Math.round((bar.per100gValue / maxBarVal) * 100)));
                return (
                  <div
                    key={bar.id}
                    className="rounded-xl bg-white/80 border border-slate-200/80 px-3.5 py-2.5 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[13.5px]">
                      <EditableText
                        value={bar.label}
                        editable={!isPresentation}
                        className="font-display font-bold text-[#312E81]"
                        onChange={(next) => {
                          const nextBars = element.barsData!.map((b, i) =>
                            i === idx ? { ...b, label: next } : b
                          );
                          onUpdate(element.id, { barsData: nextBars });
                        }}
                      />
                      <div className="flex items-center gap-3 tabular-nums shrink-0">
                        <EditableText
                          value={bar.packPrice}
                          editable={!isPresentation}
                          className="font-semibold text-[#1E293B]"
                          onChange={(next) => {
                            const nextBars = element.barsData!.map((b, i) =>
                              i === idx ? { ...b, packPrice: next } : b
                            );
                            onUpdate(element.id, { barsData: nextBars });
                          }}
                        />
                        <EditableText
                          value={bar.discount}
                          editable={!isPresentation}
                          className="text-[12px] font-semibold text-[#9D174D]"
                          onChange={(next) => {
                            const nextBars = element.barsData!.map((b, i) =>
                              i === idx ? { ...b, discount: next } : b
                            );
                            onUpdate(element.id, { barsData: nextBars });
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-4 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: bar.barColor }}
                        />
                      </div>
                      <EditableText
                        value={bar.per100gText}
                        editable={!isPresentation}
                        className="text-[13px] font-bold text-[#1E293B] tabular-nums w-[148px] text-right shrink-0"
                        onChange={(next) => {
                          const numeric = parseFloat(next.replace(/[^0-9.]/g, ''));
                          const nextBars = element.barsData!.map((b, i) =>
                            i === idx
                              ? {
                                  ...b,
                                  per100gText: next,
                                  per100gValue: Number.isFinite(numeric) ? numeric : b.per100gValue,
                                }
                              : b
                          );
                          onUpdate(element.id, { barsData: nextBars });
                        }}
                      />
                    </div>
                    <EditableText
                      value={bar.packInfo}
                      editable={!isPresentation}
                      className="text-[11.5px] text-slate-600"
                      onChange={(next) => {
                        const nextBars = element.barsData!.map((b, i) =>
                          i === idx ? { ...b, packInfo: next } : b
                        );
                        onUpdate(element.id, { barsData: nextBars });
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* LINK CARD (Video Focus Group) */}
        {element.type === 'linkCard' && (
          <div className="flex flex-col justify-between h-full gap-2">
            <div>
              {element.title && (
                <EditableText
                  value={element.title}
                  onChange={(next) => onUpdate(element.id, { title: next })}
                  editable={!isPresentation}
                  className="font-display text-[18px] font-bold mb-1"
                  style={{ color: element.titleColor || '#9D174D' }}
                />
              )}
              {element.body && (
                <EditableText
                  value={element.body}
                  onChange={(next) => onUpdate(element.id, { body: next })}
                  editable={!isPresentation}
                  className="text-[14px] text-[#1E293B]"
                />
              )}
            </div>
            <div className="flex items-center gap-3 bg-white/80 rounded-xl px-3.5 py-2.5 border border-pink-200">
              <EditableText
                value={element.linkLabel || '[Pegar enlace del video aquí]'}
                editable={!isPresentation}
                className="flex-1 text-[13.5px] font-medium text-[#312E81] underline decoration-pink-300"
                onChange={(next) => {
                  const trimmed = next.trim();
                  const isUrl = /^https?:\/\//i.test(trimmed);
                  onUpdate(element.id, {
                    linkLabel: next,
                    linkUrl: isUrl ? trimmed : element.linkUrl,
                  });
                }}
              />
              <a
                href={element.linkUrl || 'https://drive.google.com/'}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#9D174D] text-white text-xs font-semibold hover:bg-[#831843] transition-colors shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir video
              </a>
            </div>
          </div>
        )}
      </div>

      {/* 8-Way Canva Resize Handles (visible when selected, SE grip also visible on hover) */}
      {!isPresentation && (
        <>
          {/* Corner handles */}
          {(
            [
              { dir: 'nw' as ResizeDir, pos: '-top-1.5 -left-1.5 cursor-nwse-resize' },
              { dir: 'ne' as ResizeDir, pos: '-top-1.5 -right-1.5 cursor-nesw-resize' },
              { dir: 'sw' as ResizeDir, pos: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
              { dir: 'se' as ResizeDir, pos: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
            ]
          ).map(({ dir, pos }) => (
            <div
              key={dir}
              data-editor-ui="true"
              onPointerDown={(e) => startResize(dir, e)}
              onClick={(e) => e.stopPropagation()}
              title="Arrastra para agrandar o achicar"
              className={`absolute ${pos} w-3.5 h-3.5 rounded-full bg-white border-2 border-[#9D174D] shadow-md z-30 transition-opacity ${
                isSelected
                  ? 'opacity-100'
                  : dir === 'se'
                    ? 'opacity-0 group-hover:opacity-100'
                    : 'opacity-0 pointer-events-none'
              }`}
            />
          ))}

          {/* Side edge handles (shown when selected) */}
          {isSelected && (
            <>
              <div
                data-editor-ui="true"
                onPointerDown={(e) => startResize('n', e)}
                onClick={(e) => e.stopPropagation()}
                title="Ajustar alto"
                className="absolute -top-1 left-1/2 -translate-x-1/2 w-7 h-2 rounded-full bg-white border border-[#9D174D] shadow-sm cursor-ns-resize z-30"
              />
              <div
                data-editor-ui="true"
                onPointerDown={(e) => startResize('s', e)}
                onClick={(e) => e.stopPropagation()}
                title="Ajustar alto"
                className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-7 h-2 rounded-full bg-white border border-[#9D174D] shadow-sm cursor-ns-resize z-30"
              />
              <div
                data-editor-ui="true"
                onPointerDown={(e) => startResize('w', e)}
                onClick={(e) => e.stopPropagation()}
                title="Ajustar ancho"
                className="absolute top-1/2 -left-1 -translate-y-1/2 w-2 h-7 rounded-full bg-white border border-[#9D174D] shadow-sm cursor-ew-resize z-30"
              />
              <div
                data-editor-ui="true"
                onPointerDown={(e) => startResize('e', e)}
                onClick={(e) => e.stopPropagation()}
                title="Ajustar ancho"
                className="absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-7 rounded-full bg-white border border-[#9D174D] shadow-sm cursor-ew-resize z-30"
              />
            </>
          )}
        </>
      )}
    </div>
  );
};
