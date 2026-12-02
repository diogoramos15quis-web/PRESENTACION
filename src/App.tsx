import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Minimize2,
  Palette,
  Plus,
  Presentation,
  Save,
  SquarePlus,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { SlideCanvas } from './components/SlideCanvas';
import { BACKGROUND_PRESETS, INITIAL_SLIDES } from './data/initialSlides';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  PASTEL_PALETTE,
  PresentationProject,
  Slide,
  SlideElement,
} from './types/presentation';
import { exportPresentationToHtml } from './utils/exportHtml';
import { exportPresentationToPdf } from './utils/exportPdf';
import { exportPresentationToPptx } from './utils/exportPptx';
import {
  fetchPublishedPresentation,
  loadLocalPresentation,
  saveLocalPresentation,
  syncPresentationToServer,
} from './utils/storage';

const LEGACY_STORAGE_KEY = 'mishkipops_presentation_v1';

function loadQuickInitialSlides(): Slide[] {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length >= 15) {
        return parsed as Slide[];
      }
      if (parsed && Array.isArray(parsed.slides) && parsed.slides.length >= 1) {
        return parsed.slides as Slide[];
      }
    }
  } catch {
    // ignore storage errors
  }
  return INITIAL_SLIDES;
}

export default function App() {
  const [slides, setSlides] = useState<Slide[]>(loadQuickInitialSlides);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [isPresentation, setIsPresentation] = useState(false);
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [showBgMenu, setShowBgMenu] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const presentationStageRef = useRef<HTMLDivElement>(null);
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const addImageInputRef = useRef<HTMLInputElement>(null);
  const loadJsonInputRef = useRef<HTMLInputElement>(null);

  const [canvasScale, setCanvasScale] = useState(0.72);
  const [presentScale, setPresentScale] = useState(1);

  const currentSlide = slides[currentIndex] || slides[0];
  const selectedElement =
    currentSlide?.elements.find((el) => el.id === selectedElementId) || null;

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 2800);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const hydratedRef = useRef(false);
  const skipNextSaveRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const latestTimestampRef = useRef<number>(0);

  // Hydrate newest presentation from IndexedDB or published /api/presentation (/saved-slides.json)
  useEffect(() => {
    let active = true;
    (async () => {
      const [localData, serverData] = await Promise.all([
        loadLocalPresentation(),
        fetchPublishedPresentation(),
      ]);
      if (!active) return;

      let chosen = localData;
      let shouldSyncToServer = false;

      if (serverData && localData) {
        if (serverData.updatedAt >= localData.updatedAt) {
          chosen = serverData;
          await saveLocalPresentation(serverData.updatedAt, serverData.slides);
        } else {
          chosen = localData;
          shouldSyncToServer = true;
        }
      } else if (serverData) {
        chosen = serverData;
        await saveLocalPresentation(serverData.updatedAt, serverData.slides);
      } else if (localData) {
        chosen = localData;
        shouldSyncToServer = true;
      }

      if (chosen && chosen.slides.length > 0) {
        latestTimestampRef.current = chosen.updatedAt;
        skipNextSaveRef.current = true;
        setSlides(chosen.slides);
        if (shouldSyncToServer) {
          syncPresentationToServer(chosen.updatedAt, chosen.slides);
        }
      }

      hydratedRef.current = true;
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist edits to IndexedDB immediately and sync to server disk for publishing
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }

    const now = Date.now();
    latestTimestampRef.current = now;
    saveLocalPresentation(now, slides);

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncPresentationToServer(now, slides);
      syncTimerRef.current = null;
    }, 350);
  }, [slides]);

  // Responsive canvas scaling in editor mode
  useEffect(() => {
    const el = stageRef.current;
    if (!el || isPresentation) return;
    const compute = () => {
      const padX = 48;
      const padY = 40;
      const availW = Math.max(320, el.clientWidth - padX);
      const availH = Math.max(200, el.clientHeight - padY);
      const scale = Math.min(availW / CANVAS_WIDTH, availH / CANVAS_HEIGHT, 1.05);
      setCanvasScale(Math.max(0.25, scale));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isPresentation]);

  // Responsive scaling in presentation fullscreen mode
  useEffect(() => {
    if (!isPresentation) return;
    const computePresent = () => {
      const availW = window.innerWidth;
      const availH = window.innerHeight;
      const scale = Math.min(availW / CANVAS_WIDTH, availH / CANVAS_HEIGHT);
      setPresentScale(Math.max(0.25, scale));
    };
    computePresent();
    window.addEventListener('resize', computePresent);
    return () => window.removeEventListener('resize', computePresent);
  }, [isPresentation]);

  // Sync fullscreen exit with ESC key
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isPresentation) {
        setIsPresentation(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [isPresentation]);

  // Keyboard navigation (disabled while editing text)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      const isEditing =
        active &&
        (active.isContentEditable ||
          active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA');

      if (isEditing) return;

      if (e.key === 'ArrowRight' || (isPresentation && e.key === ' ')) {
        e.preventDefault();
        setCurrentIndex((prev) => Math.min(slides.length - 1, prev + 1));
        setSelectedElementId(null);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentIndex((prev) => Math.max(0, prev - 1));
        setSelectedElementId(null);
      } else if (e.key === 'Escape' && isPresentation) {
        setIsPresentation(false);
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        !isPresentation &&
        selectedElementId
      ) {
        e.preventDefault();
        deleteElement(selectedElementId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPresentation, slides.length, selectedElementId]);

  const updateCurrentSlide = useCallback(
    (updater: (slide: Slide) => Slide) => {
      setSlides((prev) =>
        prev.map((s, idx) => (idx === currentIndex ? updater(s) : s))
      );
    },
    [currentIndex]
  );

  const updateElement = useCallback(
    (elementId: string, patch: Partial<SlideElement>) => {
      updateCurrentSlide((slide) => ({
        ...slide,
        elements: slide.elements.map((el) =>
          el.id === elementId ? { ...el, ...patch } : el
        ),
      }));
    },
    [updateCurrentSlide]
  );

  const deleteElement = useCallback(
    (elementId: string) => {
      updateCurrentSlide((slide) => ({
        ...slide,
        elements: slide.elements.filter((el) => el.id !== elementId),
      }));
      setSelectedElementId((prev) => (prev === elementId ? null : prev));
    },
    [updateCurrentSlide]
  );

  const addPastelCard = () => {
    const id = `card-${Date.now()}`;
    const maxZ = Math.max(0, ...currentSlide.elements.map((e) => e.zIndex));
    const swatch = PASTEL_PALETTE[currentSlide.elements.length % PASTEL_PALETTE.length];
    const newCard: SlideElement = {
      id,
      type: 'card',
      x: 120 + (currentSlide.elements.length % 5) * 28,
      y: 140 + (currentSlide.elements.length % 5) * 24,
      width: 380,
      height: 220,
      bgColor: swatch.hex,
      titleColor: swatch.accentHex,
      title: 'Nuevo Cuadro Pastel',
      body: 'Haz clic aquí para escribir información editable. Arrastra desde la barra superior para mover o redimensiona desde la esquina inferior derecha.',
      titleSize: 'md',
      bodySize: 'md',
      zIndex: maxZ + 1,
    };
    updateCurrentSlide((slide) => ({
      ...slide,
      elements: [...slide.elements, newCard],
    }));
    setSelectedElementId(id);
  };

  const addTextBlock = () => {
    const id = `text-${Date.now()}`;
    const maxZ = Math.max(0, ...currentSlide.elements.map((e) => e.zIndex));
    const newText: SlideElement = {
      id,
      type: 'text',
      x: 140,
      y: 160,
      width: 440,
      height: 110,
      bgColor: 'transparent',
      titleColor: '#312E81',
      title: 'Título o Nota Editable',
      body: 'Escribe aquí tu texto libre.',
      titleSize: 'md',
      bodySize: 'md',
      zIndex: maxZ + 1,
    };
    updateCurrentSlide((slide) => ({
      ...slide,
      elements: [...slide.elements, newText],
    }));
    setSelectedElementId(id);
  };

  const handleAddImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const id = `img-${Date.now()}`;
        const maxZ = Math.max(0, ...currentSlide.elements.map((el) => el.zIndex));
        const newImg: SlideElement = {
          id,
          type: 'image',
          x: 200,
          y: 140,
          width: 420,
          height: 320,
          bgColor: '#FFFBEB',
          titleColor: '#9D174D',
          imageSrc: reader.result,
          imageFit: 'cover',
          imageCaption: 'Imagen agregada — Clic para cambiar foto',
          zIndex: maxZ + 1,
        };
        updateCurrentSlide((slide) => ({
          ...slide,
          elements: [...slide.elements, newImg],
        }));
        setSelectedElementId(id);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBackgroundFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateCurrentSlide((slide) => ({
          ...slide,
          backgroundImage: reader.result as string,
        }));
        setShowBgMenu(false);
        notify('Fondo difuminado actualizado');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const addNewSlide = () => {
    const num = slides.length + 1;
    const newSlide: Slide = {
      id: `slide-${Date.now()}`,
      name: `Diapositiva ${num}`,
      backgroundImage: currentSlide.backgroundImage || BACKGROUND_PRESETS[0].url,
      elements: [
        {
          id: `new-h-${Date.now()}`,
          type: 'text',
          x: 44,
          y: 26,
          width: 1192,
          height: 80,
          bgColor: 'transparent',
          titleColor: '#312E81',
          title: `Diapositiva ${num} — Título Editable`,
          body: 'Subtítulo descriptivo editable de MISHKIPOPS',
          titleSize: 'lg',
          bodySize: 'sm',
          zIndex: 1,
        },
        {
          id: `new-c-${Date.now()}`,
          type: 'card',
          x: 44,
          y: 130,
          width: 580,
          height: 460,
          bgColor: '#FCE7F3',
          titleColor: '#9D174D',
          title: 'Cuadro de Información Pastel',
          body: 'Haz clic para editar este contenido o agrega más cuadros pastel, textos e imágenes desde la barra superior.',
          titleSize: 'md',
          bodySize: 'md',
          zIndex: 2,
        },
        {
          id: `new-i-${Date.now()}`,
          type: 'image',
          x: 656,
          y: 130,
          width: 580,
          height: 460,
          bgColor: '#FFFBEB',
          titleColor: '#312E81',
          imageSrc: BACKGROUND_PRESETS[2].url,
          imageFit: 'cover',
          imageCaption: 'Haz clic encima para subir una imagen',
          zIndex: 3,
        },
      ],
    };
    setSlides((prev) => [...prev, newSlide]);
    setCurrentIndex(slides.length);
    setSelectedElementId(null);
    notify(`Diapositiva ${num} agregada`);
  };

  const enterPresentation = async () => {
    setSelectedElementId(null);
    setShowColorMenu(false);
    setShowBgMenu(false);
    setIsPresentation(true);
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      // Fallback full-viewport overlay works even if iframe blocks Fullscreen API
    }
  };

  const exitPresentation = () => {
    setIsPresentation(false);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const flushSaveNow = useCallback(async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const now = Math.max(Date.now(), latestTimestampRef.current);
    latestTimestampRef.current = now;
    await saveLocalPresentation(now, slides);
    await syncPresentationToServer(now, slides);
  }, [slides]);

  const handleSaveJson = async () => {
    await flushSaveNow();
    const payload: PresentationProject = {
      version: 1,
      brand: 'MISHKIPOPS',
      updatedAt: new Date().toISOString(),
      slides,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MISHKIPOPS_Proyecto_2026.json';
    a.click();
    URL.revokeObjectURL(url);
    notify('Proyecto guardado en .json');
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const loadedSlides = Array.isArray(parsed) ? parsed : parsed?.slides;
        if (Array.isArray(loadedSlides) && loadedSlides.length > 0) {
          const now = Date.now();
          latestTimestampRef.current = now;
          skipNextSaveRef.current = true;
          setSlides(loadedSlides);
          setCurrentIndex(0);
          setSelectedElementId(null);
          await saveLocalPresentation(now, loadedSlides);
          await syncPresentationToServer(now, loadedSlides);
          notify(`Proyecto cargado (${loadedSlides.length} diapositivas)`);
        } else {
          notify('El archivo JSON no contiene diapositivas válidas');
        }
      } catch {
        notify('No se pudo leer el archivo JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportPdf = async () => {
    if (exportStatus) return;
    setSelectedElementId(null);
    setShowColorMenu(false);
    setShowBgMenu(false);
    setExportStatus('Generando PDF 16:9...');
    try {
      await flushSaveNow();
      await exportPresentationToPdf(slides, (cur, tot) => {
        setExportStatus(`Generando PDF (${cur}/${tot})...`);
      });
      notify('PDF descargado correctamente');
    } catch (err) {
      console.error(err);
      notify('Error al generar el PDF');
    } finally {
      setExportStatus(null);
    }
  };

  const handleExportHtml = async () => {
    if (exportStatus) return;
    setSelectedElementId(null);
    setShowColorMenu(false);
    setShowBgMenu(false);
    setExportStatus('Preparando Web Final (.html)...');
    try {
      await flushSaveNow();
      await exportPresentationToHtml(slides, (msg) => {
        setExportStatus(msg);
      });
      notify('Web final (index.html) descargada correctamente');
    } catch (err) {
      console.error(err);
      notify('Error al generar el archivo HTML');
    } finally {
      setExportStatus(null);
    }
  };

  const handleExportPptx = async () => {
    if (exportStatus) return;
    setSelectedElementId(null);
    setExportStatus('Generando PPTX...');
    try {
      await flushSaveNow();
      await exportPresentationToPptx(slides, (cur, tot) => {
        setExportStatus(`Exportando PPTX (${cur}/${tot})...`);
      });
      notify('PPTX descargado correctamente');
    } catch (err) {
      console.error(err);
      notify('Error al generar el PPTX');
    } finally {
      setExportStatus(null);
    }
  };

  // =========================================================
  // PRESENTATION FULLSCREEN VIEW
  // =========================================================
  if (isPresentation) {
    return (
      <div
        ref={presentationStageRef}
        className="fixed inset-0 z-50 bg-[#0F172A] flex items-center justify-center overflow-hidden"
      >
        <div className="shadow-2xl">
          <SlideCanvas
            slide={currentSlide}
            scale={presentScale}
            selectedElementId={null}
            isPresentation
            slideIndex={currentIndex}
            totalSlides={slides.length}
          />
        </div>

        {/* Subtle bottom presentation controls */}
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/75 text-white backdrop-blur-md opacity-40 hover:opacity-100 transition-opacity">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((p) => Math.max(0, p - 1))}
            className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 transition-colors"
            title="Anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-medium tabular-nums px-2">
            {currentIndex + 1} / {slides.length}
          </span>
          <button
            type="button"
            disabled={currentIndex === slides.length - 1}
            onClick={() => setCurrentIndex((p) => Math.min(slides.length - 1, p + 1))}
            className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-35 transition-colors"
            title="Siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="w-px h-4 bg-white/25 mx-1" />
          <button
            type="button"
            onClick={exitPresentation}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium hover:bg-white/15 transition-colors"
          >
            <Minimize2 className="w-3.5 h-3.5" />
            Salir (ESC)
          </button>
        </div>
      </div>
    );
  }

  // =========================================================
  // EDITOR VIEW
  // =========================================================
  return (
    <>
      <div className="no-print h-screen w-screen flex flex-col bg-[#F3EFE9] text-[#1E293B] overflow-hidden">
      {/* Hidden File Inputs */}
      <input
        ref={bgFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleBackgroundFile}
      />
      <input
        ref={addImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAddImageUpload}
      />
      <input
        ref={loadJsonInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleLoadJson}
      />

      {/* TOP TOOLBAR */}
      <header className="relative z-30 shrink-0 bg-white border-b border-slate-200/90 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        {/* Brand */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[#FCE7F3] border border-[#FBCFE8] flex items-center justify-center font-display font-extrabold text-[#9D174D] text-sm">
            M
          </div>
          <span className="font-display font-bold text-base tracking-tight text-[#312E81] whitespace-nowrap">
            MISHKIPOPS
          </span>
        </div>

        {/* Canva Editing Tools */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={addPastelCard}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FFFBEB] border border-[#FDE68A] text-[#312E81] hover:bg-[#FEF3C7] transition-colors whitespace-nowrap shrink-0"
          >
            <SquarePlus className="w-3.5 h-3.5 text-[#9D174D]" />
            + Agregar Cuadro Pastel
          </button>

          <button
            type="button"
            onClick={addTextBlock}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 border border-slate-200 text-[#1E293B] hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Type className="w-3.5 h-3.5 text-[#312E81]" />
            + Agregar Texto
          </button>

          <button
            type="button"
            onClick={() => addImageInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 border border-slate-200 text-[#1E293B] hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <ImageIcon className="w-3.5 h-3.5 text-[#9D174D]" />
            + Agregar Imagen
          </button>

          {/* Change Pastel Color Dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={!selectedElement}
              onClick={() => {
                setShowColorMenu((v) => !v);
                setShowBgMenu(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 border border-slate-200 text-[#1E293B] hover:bg-slate-100 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
              title={
                selectedElement
                  ? 'Cambiar color pastel del cuadro seleccionado'
                  : 'Selecciona un cuadro primero'
              }
            >
              <Palette className="w-3.5 h-3.5 text-[#9D174D]" />
              Cambiar Color Pastel
            </button>

            {showColorMenu && selectedElement && (
              <div className="absolute left-0 top-full mt-1.5 z-50 w-64 rounded-xl bg-white border border-slate-200 shadow-xl p-2.5">
                <div className="text-[11px] font-semibold text-slate-500 px-1.5 pb-1.5">
                  Paleta Pastel MISHKIPOPS
                </div>
                <div className="flex flex-col gap-1">
                  {PASTEL_PALETTE.map((swatch) => (
                    <button
                      key={swatch.key}
                      type="button"
                      onClick={() => {
                        updateElement(selectedElement.id, {
                          bgColor: swatch.hex,
                          titleColor: swatch.accentHex,
                        });
                        setShowColorMenu(false);
                      }}
                      className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-xs text-left hover:bg-slate-100 transition-colors"
                    >
                      <span
                        className="w-4 h-4 rounded-md border shrink-0"
                        style={{
                          backgroundColor: swatch.hex,
                          borderColor: swatch.borderHex,
                        }}
                      />
                      <span className="font-medium text-[#1E293B]">{swatch.label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      updateElement(selectedElement.id, { bgColor: 'transparent' });
                      setShowColorMenu(false);
                    }}
                    className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-xs text-left hover:bg-slate-100 transition-colors text-slate-600"
                  >
                    <span className="w-4 h-4 rounded-md border border-dashed border-slate-400 shrink-0" />
                    <span>Fondo Transparente</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Change Background Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowBgMenu((v) => !v);
                setShowColorMenu(false);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 border border-slate-200 text-[#1E293B] hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5 text-[#312E81]" />
              Cambiar Fondo
            </button>

            {showBgMenu && (
              <div className="absolute left-0 top-full mt-1.5 z-50 w-64 rounded-xl bg-white border border-slate-200 shadow-xl p-2.5">
                <button
                  type="button"
                  onClick={() => bgFileInputRef.current?.click()}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold bg-[#FCE7F3] text-[#9D174D] hover:bg-[#FBCFE8]/70 transition-colors mb-2"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Subir imagen desde mi PC
                </button>
                <div className="text-[11px] font-semibold text-slate-500 px-1 pb-1">
                  Fondos temáticos MISHKIPOPS
                </div>
                <div className="flex flex-col gap-1">
                  {BACKGROUND_PRESETS.map((bg) => (
                    <button
                      key={bg.label}
                      type="button"
                      onClick={() => {
                        updateCurrentSlide((s) => ({ ...s, backgroundImage: bg.url }));
                        setShowBgMenu(false);
                        notify('Fondo actualizado');
                      }}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs hover:bg-slate-100 text-left transition-colors"
                    >
                      <img
                        src={bg.url}
                        alt={bg.label}
                        className="w-7 h-5 rounded object-cover shrink-0 border border-slate-200"
                      />
                      <span className="truncate font-medium text-[#1E293B]">{bg.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!selectedElement}
            onClick={() => selectedElement && deleteElement(selectedElement.id)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 border border-slate-200 text-[#9D174D] hover:bg-[#FCE7F3] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Eliminar Seleccionado
          </button>
        </div>

        {/* Save, Export & Present */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSaveJson}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-[#1E293B] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5 text-[#312E81]" />
            Guardar Proyecto (.json)
          </button>

          <button
            type="button"
            onClick={() => loadJsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-[#1E293B] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#312E81]" />
            Cargar Proyecto (.json)
          </button>

          <button
            type="button"
            disabled={!!exportStatus}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#EDE9FE] border border-[#DDD6FE] text-[#312E81] hover:bg-[#DDD6FE]/70 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" />
            Descargar PDF
          </button>

          <button
            type="button"
            disabled={!!exportStatus}
            onClick={handleExportPptx}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#D1FAE5] border border-[#A7F3D0] text-[#312E81] hover:bg-[#A7F3D0]/70 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar PPTX
          </button>

          <button
            type="button"
            disabled={!!exportStatus}
            onClick={handleExportHtml}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FFEDD5] border border-[#FED7AA] text-[#9D174D] hover:bg-[#FED7AA]/70 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5" />
            Descargar Web Final (.html)
          </button>

          <button
            type="button"
            onClick={enterPresentation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#9D174D] text-white hover:bg-[#831843] transition-colors whitespace-nowrap shrink-0"
          >
            <Presentation className="w-3.5 h-3.5" />
            Presentar
          </button>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div className="flex-1 min-h-0 flex">
        {/* LEFT SIDEBAR: SLIDE THUMBNAILS */}
        <aside className="w-[228px] shrink-0 bg-white border-r border-slate-200/90 flex flex-col min-h-0">
          <div className="px-3 py-2.5 border-b border-slate-100 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#312E81]">
              Diapositivas ({slides.length})
            </span>
            <button
              type="button"
              onClick={addNewSlide}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-[#FCE7F3] text-[#9D174D] hover:bg-[#FBCFE8] transition-colors"
            >
              <Plus className="w-3 h-3" />
              Nueva
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
            {slides.map((slide, idx) => {
              const isActive = idx === currentIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => {
                    setCurrentIndex(idx);
                    setSelectedElementId(null);
                  }}
                  className={`w-full text-left rounded-xl p-1.5 transition-all border ${
                    isActive
                      ? 'border-[#9D174D] bg-[#FCE7F3]/45 shadow-sm'
                      : 'border-slate-200/80 bg-slate-50/70 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between px-1 pb-1">
                    <span
                      className={`text-[11px] font-bold tabular-nums ${
                        isActive ? 'text-[#9D174D]' : 'text-[#312E81]/80'
                      }`}
                    >
                      {idx + 1}. {slide.name}
                    </span>
                  </div>
                  <div className="rounded-lg overflow-hidden border border-slate-200/80 bg-white">
                    <SlideCanvas
                      slide={slide}
                      scale={0.146}
                      selectedElementId={null}
                      isPresentation={false}
                      isThumbnail
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-2.5 border-t border-slate-100">
            <button
              type="button"
              onClick={addNewSlide}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#FFFBEB] border border-[#FDE68A] text-[#312E81] hover:bg-[#FEF3C7] transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[#9D174D]" />
              + Nueva Diapositiva
            </button>
          </div>
        </aside>

        {/* CENTER CANVAS STAGE */}
        <main className="flex-1 min-w-0 flex flex-col min-h-0">
          <div
            ref={stageRef}
            onClick={() => {
              setShowColorMenu(false);
              setShowBgMenu(false);
            }}
            className="flex-1 min-h-0 flex items-center justify-center p-5 overflow-hidden"
          >
            <div className="rounded-2xl overflow-hidden shadow-xl border border-slate-200/90 bg-white">
              <SlideCanvas
                slide={currentSlide}
                scale={canvasScale}
                selectedElementId={selectedElementId}
                isPresentation={false}
                slideIndex={currentIndex}
                totalSlides={slides.length}
                onSelectElement={setSelectedElementId}
                onUpdateElement={updateElement}
                onDeleteElement={deleteElement}
              />
            </div>
          </div>

          {/* BOTTOM NAVIGATION BAR */}
          <footer className="shrink-0 bg-white border-t border-slate-200/90 px-5 py-2 flex items-center justify-between gap-4">
            <div className="text-xs text-slate-600 truncate">
              <span className="font-semibold text-[#312E81]">
                Diapositiva {currentIndex + 1} de {slides.length}:
              </span>{' '}
              {currentSlide.name}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => {
                  setCurrentIndex((p) => Math.max(0, p - 1));
                  setSelectedElementId(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-[#1E293B] hover:bg-slate-50 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Anterior
              </button>

              <span className="text-xs font-bold text-[#312E81] tabular-nums px-2">
                {currentIndex + 1} / {slides.length}
              </span>

              <button
                type="button"
                disabled={currentIndex === slides.length - 1}
                onClick={() => {
                  setCurrentIndex((p) => Math.min(slides.length - 1, p + 1));
                  setSelectedElementId(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-[#1E293B] hover:bg-slate-50 disabled:opacity-40 transition-colors"
              >
                Siguiente
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={enterPresentation}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FCE7F3] text-[#9D174D] hover:bg-[#FBCFE8] transition-colors ml-1"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Presentar (Pantalla Completa)
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* EXPORT OVERLAY & TOAST */}
      {exportStatus && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center">
          <div className="bg-white rounded-2xl px-6 py-4 shadow-2xl border border-slate-200 flex items-center gap-3">
            <div className="w-5 h-5 rounded-full border-2 border-[#9D174D] border-t-transparent animate-spin" />
            <span className="text-sm font-semibold text-[#312E81]">{exportStatus}</span>
          </div>
        </div>
      )}

      {toastMessage && (
        <div className="fixed bottom-14 right-5 z-50 px-4 py-2.5 rounded-xl bg-[#312E81] text-white text-xs font-semibold shadow-lg">
          {toastMessage}
        </div>
      )}
      </div>
    </>
  );
}
