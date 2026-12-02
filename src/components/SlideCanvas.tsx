import React from 'react';
import { CANVAS_HEIGHT, CANVAS_WIDTH, Slide, SlideElement } from '../types/presentation';
import { CanvasElement } from './CanvasElement';

interface SlideCanvasProps {
  slide: Slide;
  scale: number;
  selectedElementId: string | null;
  isPresentation: boolean;
  isThumbnail?: boolean;
  slideIndex?: number;
  totalSlides?: number;
  onSelectElement?: (id: string | null) => void;
  onUpdateElement?: (id: string, patch: Partial<SlideElement>) => void;
  onDeleteElement?: (id: string) => void;
}

export const SlideCanvas: React.FC<SlideCanvasProps> = ({
  slide,
  scale,
  selectedElementId,
  isPresentation,
  isThumbnail = false,
  slideIndex,
  totalSlides,
  onSelectElement,
  onUpdateElement,
  onDeleteElement,
}) => {
  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        width: `${CANVAS_WIDTH * scale}px`,
        height: `${CANVAS_HEIGHT * scale}px`,
      }}
    >
      <div
        onPointerDown={() => {
          if (!isPresentation && !isThumbnail && onSelectElement) {
            onSelectElement(null);
          }
        }}
        className={`relative origin-top-left overflow-hidden bg-[#FFFDF7] ${
          isThumbnail ? 'pointer-events-none' : ''
        }`}
        style={{
          width: `${CANVAS_WIDTH}px`,
          height: `${CANVAS_HEIGHT}px`,
          transform: `scale(${scale})`,
        }}
      >
        {/* Blurred warm thematic background image */}
        {slide.backgroundImage && (
          <img
            src={slide.backgroundImage}
            alt="Fondo temático MISHKIPOPS"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover scale-105 pointer-events-none"
            style={{ filter: 'blur(8px)' }}
          />
        )}

        {/* Translucent warm light scrim for crisp contrast */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ backgroundColor: 'rgba(255, 253, 247, 0.75)' }}
        />

        {/* Slide elements */}
        {slide.elements.map((el) => (
          <CanvasElement
            key={`${slide.id}-${el.id}`}
            element={el}
            isSelected={!isThumbnail && !isPresentation && selectedElementId === el.id}
            isPresentation={isPresentation || isThumbnail}
            canvasScale={scale}
            onSelect={(id) => onSelectElement?.(id)}
            onUpdate={(id, patch) => onUpdateElement?.(id, patch)}
            onDelete={(id) => onDeleteElement?.(id)}
          />
        ))}

        {/* Subtle footer slide indicator */}
        {slideIndex !== undefined && totalSlides !== undefined && (
          <div className="absolute bottom-3 right-6 text-[11px] font-medium text-[#312E81]/60 pointer-events-none tabular-nums">
            MISHKIPOPS · {slideIndex + 1} / {totalSlides}
          </div>
        )}
      </div>
    </div>
  );
};
