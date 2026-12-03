import React, { useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCw,
  Upload,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import type { CanvasLayer, ShapeLayer, StudioProject } from '../types/studio';
import { getFormatPreset } from '../data/templates';

interface CanvasStageProps {
  project: StudioProject;
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
  onUpdateLayer: (id: string, patch: Partial<CanvasLayer>, commitHistory?: boolean) => void;
  onUpdateTitle: (title: string) => void;
  onUploadIntoPhotoSlot: (slotId: string, file: File) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  generationStatus: string | null;
}

type DragMode =
  | {
      kind: 'move';
      layerId: string;
      startX: number;
      startY: number;
      origX: number;
      origY: number;
    }
  | {
      kind: 'resize';
      layerId: string;
      corner: 'nw' | 'ne' | 'sw' | 'se';
      startX: number;
      startY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      origFontSize?: number;
    }
  | {
      kind: 'rotate';
      layerId: string;
      centerX: number;
      centerY: number;
      startAngle: number;
      origRotation: number;
    };

export const CanvasStage: React.FC<CanvasStageProps> = ({
  project,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayer,
  onUpdateTitle,
  onUploadIntoPhotoSlot,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  generationStatus,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasBoxRef = useRef<HTMLDivElement>(null);
  const slotInputRef = useRef<HTMLInputElement>(null);

  const [fitScale, setFitScale] = useState(0.55);
  const [zoomMultiplier, setZoomMultiplier] = useState(1);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ v: boolean; h: boolean }>({ v: false, h: false });
  const [baseImgError, setBaseImgError] = useState(false);

  const dragRef = useRef<DragMode | null>(null);
  const scale = Math.max(0.15, fitScale * zoomMultiplier);

  useEffect(() => {
    setBaseImgError(false);
  }, [project.baseImage]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const computeFit = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(240, rect.width - 96);
      const availH = Math.max(240, rect.height - 132);
      const next = Math.min(availW / project.width, availH / project.height, 1);
      setFitScale(next);
    };
    computeFit();
    const ro = new ResizeObserver(computeFit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [project.width, project.height]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (drag.kind === 'move') {
        const dx = (e.clientX - drag.startX) / scale;
        const dy = (e.clientY - drag.startY) / scale;
        let nextX = Math.round(drag.origX + dx);
        let nextY = Math.round(drag.origY + dy);

        const targetLayer = project.layers.find((l) => l.id === drag.layerId);
        let snapV = false;
        let snapH = false;
        if (targetLayer) {
          const centerX = nextX + targetLayer.width / 2;
          const centerY = nextY + targetLayer.height / 2;
          const canvasCx = project.width / 2;
          const canvasCy = project.height / 2;

          if (Math.abs(centerX - canvasCx) < 12) {
            nextX = Math.round(canvasCx - targetLayer.width / 2);
            snapV = true;
          }
          if (Math.abs(centerY - canvasCy) < 12) {
            nextY = Math.round(canvasCy - targetLayer.height / 2);
            snapH = true;
          }
        }
        setSnapGuides({ v: snapV, h: snapH });
        onUpdateLayer(drag.layerId, { x: nextX, y: nextY }, false);
      } else if (drag.kind === 'resize') {
        const dx = (e.clientX - drag.startX) / scale;
        const dy = (e.clientY - drag.startY) / scale;
        let nextX = drag.origX;
        let nextY = drag.origY;
        let nextW = drag.origW;
        let nextH = drag.origH;

        if (drag.corner.includes('e')) nextW = Math.max(48, drag.origW + dx);
        if (drag.corner.includes('s')) nextH = Math.max(36, drag.origH + dy);
        if (drag.corner.includes('w')) {
          const clampedW = Math.max(48, drag.origW - dx);
          nextX = drag.origX + (drag.origW - clampedW);
          nextW = clampedW;
        }
        if (drag.corner.includes('n')) {
          const clampedH = Math.max(36, drag.origH - dy);
          nextY = drag.origY + (drag.origH - clampedH);
          nextH = clampedH;
        }

        const patch: Partial<CanvasLayer> = {
          x: Math.round(nextX),
          y: Math.round(nextY),
          width: Math.round(nextW),
          height: Math.round(nextH),
        };
        if (drag.origFontSize && drag.origH > 0) {
          const ratio = nextH / drag.origH;
          (patch as { fontSize?: number }).fontSize = Math.max(
            14,
            Math.min(260, Math.round(drag.origFontSize * ratio))
          );
        }
        onUpdateLayer(drag.layerId, patch, false);
      } else if (drag.kind === 'rotate') {
        const angle = Math.atan2(e.clientY - drag.centerY, e.clientX - drag.centerX);
        let deg = Math.round(drag.origRotation + ((angle - drag.startAngle) * 180) / Math.PI);
        if (Math.abs(deg % 45) < 4) {
          deg = Math.round(deg / 45) * 45;
        }
        onUpdateLayer(drag.layerId, { rotation: deg }, false);
      }
    };

    const handlePointerUp = () => {
      if (!dragRef.current) return;
      const finishedId = dragRef.current.layerId;
      dragRef.current = null;
      setSnapGuides({ v: false, h: false });
      const current = project.layers.find((l) => l.id === finishedId);
      if (current) {
        onUpdateLayer(finishedId, { x: current.x, y: current.y }, true);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [project.layers, project.width, project.height, scale, onUpdateLayer]);

  const formatInfo = getFormatPreset(project.format);

  const renderShapeSvg = (layer: ShapeLayer) => {
    if (layer.shapeType === 'scrim-bottom') {
      return (
        <div
          className="w-full h-full pointer-events-none"
          style={{
            background: `linear-gradient(to bottom, transparent 0%, ${layer.fill} 100%)`,
          }}
        />
      );
    }

    if (layer.shapeType === 'scrim-left') {
      return (
        <div
          className="w-full h-full pointer-events-none"
          style={{
            background: `linear-gradient(to right, ${layer.fill} 0%, transparent 100%)`,
          }}
        />
      );
    }

    if (layer.shapeType === 'photo-slot') {
      return (
        <div
          className="w-full h-full flex flex-col items-center justify-center gap-3 text-white text-center px-6 cursor-pointer select-none"
          style={{
            backgroundColor: layer.fill,
            border: `${layer.strokeWidth}px dashed ${layer.stroke}`,
            borderRadius: `${layer.borderRadius}px`,
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setActiveSlotId(layer.id);
            slotInputRef.current?.click();
          }}
        >
          <div className="w-16 h-16 rounded-full bg-white/15 backdrop-blur-xs flex items-center justify-center">
            <Upload className="w-8 h-8 text-white" />
          </div>
          <div className="font-display font-bold text-2xl tracking-tight">
            {layer.slotLabel || 'Drop Your Photo Here'}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveSlotId(layer.id);
              slotInputRef.current?.click();
            }}
            className="mt-1 px-5 py-2.5 rounded-lg bg-[#FF4D2E] hover:bg-[#E53E20] text-white font-semibold text-lg shadow-md cursor-pointer"
          >
            Choose Photo
          </button>
        </div>
      );
    }

    if (layer.shapeType === 'rectangle') {
      return (
        <div
          className="w-full h-full"
          style={{
            backgroundColor: layer.fill,
            border:
              layer.strokeWidth > 0 && layer.stroke !== 'transparent'
                ? `${layer.strokeWidth}px solid ${layer.stroke}`
                : 'none',
            borderRadius: `${layer.borderRadius}px`,
          }}
        />
      );
    }

    if (layer.shapeType === 'circle') {
      return (
        <div
          className="w-full h-full rounded-full"
          style={{
            backgroundColor: layer.fill,
            border:
              layer.strokeWidth > 0 && layer.stroke !== 'transparent'
                ? `${layer.strokeWidth}px solid ${layer.stroke}`
                : 'none',
          }}
        />
      );
    }

    if (layer.shapeType === 'line') {
      return (
        <div className="w-full h-full flex items-center">
          <div
            className="w-full rounded-full"
            style={{
              height: `${Math.max(4, layer.height)}px`,
              backgroundColor: layer.fill || layer.stroke,
            }}
          />
        </div>
      );
    }

    if (layer.shapeType === 'arrow') {
      return (
        <svg viewBox="0 0 200 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
          <polygon
            points="0,32 132,32 132,0 200,50 132,100 132,68 0,68"
            fill={layer.fill}
            stroke={layer.stroke !== 'transparent' ? layer.stroke : 'none'}
            strokeWidth={layer.strokeWidth}
            strokeLinejoin="round"
          />
        </svg>
      );
    }

    if (layer.shapeType === 'starburst') {
      const spikes = 14;
      const pts: string[] = [];
      for (let i = 0; i < spikes * 2; i++) {
        const angle = (i * Math.PI) / spikes - Math.PI / 2;
        const r = i % 2 === 0 ? 48 : 34;
        const px = 50 + Math.cos(angle) * r;
        const py = 50 + Math.sin(angle) * r;
        pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
      }
      return (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible">
          <polygon
            points={pts.join(' ')}
            fill={layer.fill}
            stroke={layer.stroke !== 'transparent' ? layer.stroke : 'none'}
            strokeWidth={layer.strokeWidth}
          />
        </svg>
      );
    }

    return null;
  };

  return (
    <main className="flex-1 flex flex-col min-w-0 studio-dot-grid relative overflow-hidden">
      {/* Hidden input for direct photo-slot uploads */}
      <input
        ref={slotInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && activeSlotId) {
            onUploadIntoPhotoSlot(activeSlotId, file);
          }
          e.target.value = '';
        }}
      />

      {/* Quiet contextual stage subbar */}
      <div className="h-11 px-5 flex items-center justify-between border-b border-[#E2E6EC]/80 bg-white/75 backdrop-blur-xs shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <input
            type="text"
            aria-label="Project title"
            value={project.title}
            onChange={(e) => onUpdateTitle(e.target.value)}
            className="font-display text-sm font-semibold text-[#11141A] bg-transparent hover:bg-[#F4F5F7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 px-2 py-1 rounded-md w-56 truncate transition-colors"
          />
          <span className="text-xs text-[#5E6673] hidden sm:inline whitespace-nowrap">
            {formatInfo.label}
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="font-mono-num">
              {project.aspectRatio} ({project.width}×{project.height})
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-[#5E6673]">
          <span className="hidden md:inline">Click any element to move or double-click text to edit</span>
        </div>
      </div>

      {/* Central scrollable interactive canvas viewport */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto flex items-center justify-center p-10 relative"
        onPointerDown={(e) => {
          if (e.target === containerRef.current) {
            onSelectLayer(null);
            setEditingTextId(null);
          }
        }}
      >
        <div
          style={{
            width: Math.round(project.width * scale),
            height: Math.round(project.height * scale),
            position: 'relative',
            flexShrink: 0,
          }}
        >
          {/* Scaled native-resolution artboard */}
          <div
            ref={canvasBoxRef}
            onPointerDown={(e) => {
              if (e.target === canvasBoxRef.current) {
                onSelectLayer(null);
                setEditingTextId(null);
              }
            }}
            style={{
              width: project.width,
              height: project.height,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
              backgroundColor: project.backgroundColor,
            }}
            className="relative shadow-[0_20px_50px_rgba(17,20,26,0.16)] ring-1 ring-black/10 overflow-hidden select-none"
          >
            {/* Base generated or template artwork */}
            {project.baseImage && !baseImgError ? (
              <img
                src={project.baseImage}
                alt={project.title}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => setBaseImgError(true)}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              />
            ) : !project.baseImage && project.layers.length === 0 ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white/60 pointer-events-none px-12 text-center">
                <ImageIcon className="w-16 h-16 mb-4 opacity-40" />
                <p className="font-display text-3xl font-semibold text-white/85">
                  Start with a prompt or template
                </p>
                <p className="text-xl mt-2 text-white/55">
                  Describe your {formatInfo.label.toLowerCase()} on the left, upload your photo, or drop in text layers.
                </p>
              </div>
            ) : null}

            {/* Center magnetic alignment guides */}
            {snapGuides.v && (
              <div
                className="absolute top-0 bottom-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#2563EB] pointer-events-none z-40"
              />
            )}
            {snapGuides.h && (
              <div
                className="absolute left-0 right-0 top-1/2 h-[2px] -translate-y-1/2 bg-[#2563EB] pointer-events-none z-40"
              />
            )}

            {/* Interactive Editable Layers */}
            {project.layers.map((layer) => {
              if (!layer.visible) return null;
              const isSelected = selectedLayerId === layer.id;
              const isEditing = editingTextId === layer.id;

              return (
                <div
                  key={layer.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectLayer(layer.id);
                    if (layer.locked || isEditing) return;
                    dragRef.current = {
                      kind: 'move',
                      layerId: layer.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: layer.x,
                      origY: layer.y,
                    };
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (layer.type === 'text' && !layer.locked) {
                      onSelectLayer(layer.id);
                      setEditingTextId(layer.id);
                    }
                  }}
                  style={{
                    position: 'absolute',
                    left: layer.x,
                    top: layer.y,
                    width: layer.width,
                    height: layer.height,
                    transform: `rotate(${layer.rotation}deg)`,
                    opacity: layer.opacity,
                    cursor: layer.locked ? 'default' : isEditing ? 'text' : 'move',
                  }}
                  className="group"
                >
                  {/* Layer Visual Content */}
                  {layer.type === 'shape' && renderShapeSvg(layer)}

                  {layer.type === 'image' && (
                    <div
                      className="w-full h-full overflow-hidden"
                      style={{
                        borderRadius: `${layer.borderRadius}px`,
                        border:
                          layer.borderWidth > 0 && layer.borderColor !== 'transparent'
                            ? `${layer.borderWidth}px solid ${layer.borderColor}`
                            : 'none',
                        boxShadow: layer.shadowEnabled
                          ? '0 14px 32px rgba(0, 0, 0, 0.45)'
                          : 'none',
                        transform: layer.flipX ? 'scaleX(-1)' : undefined,
                      }}
                    >
                      <img
                        src={layer.src}
                        alt={layer.name}
                        draggable={false}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full pointer-events-none ${
                          layer.fit === 'contain' ? 'object-contain' : 'object-cover'
                        }`}
                      />
                    </div>
                  )}

                  {layer.type === 'text' && (
                    <div
                      className="w-full h-full flex"
                      style={{
                        alignItems:
                          layer.backgroundColor !== 'transparent' ? 'center' : 'flex-start',
                        justifyContent:
                          layer.align === 'center'
                            ? 'center'
                            : layer.align === 'right'
                              ? 'flex-end'
                              : 'flex-start',
                        backgroundColor:
                          layer.backgroundColor !== 'transparent'
                            ? layer.backgroundColor
                            : 'transparent',
                        padding:
                          layer.backgroundColor !== 'transparent'
                            ? `${layer.backgroundPadding}px`
                            : '0px',
                        borderRadius: `${layer.backgroundRadius}px`,
                        boxShadow:
                          layer.backgroundColor !== 'transparent' && layer.shadowBlur > 0
                            ? `0 4px ${layer.shadowBlur}px ${layer.shadowColor}`
                            : 'none',
                      }}
                    >
                      {isEditing ? (
                        <textarea
                          autoFocus
                          value={layer.text}
                          onChange={(e) =>
                            onUpdateLayer(layer.id, { text: e.target.value }, false)
                          }
                          onBlur={() => {
                            setEditingTextId(null);
                            onUpdateLayer(layer.id, { text: layer.text }, true);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setEditingTextId(null);
                            }
                          }}
                          style={{
                            fontFamily: `"${layer.fontFamily}", sans-serif`,
                            fontSize: `${layer.fontSize}px`,
                            fontWeight: layer.fontWeight,
                            color: layer.color,
                            letterSpacing: `${layer.letterSpacing}px`,
                            lineHeight: layer.lineHeight,
                            textAlign: layer.align,
                            textTransform: layer.textTransform,
                          }}
                          className="w-full h-full bg-transparent outline-none resize-none overflow-hidden"
                        />
                      ) : (
                        <div
                          className="w-full whitespace-pre-wrap break-words"
                          style={{
                            fontFamily: `"${layer.fontFamily}", sans-serif`,
                            fontSize: `${layer.fontSize}px`,
                            fontWeight: layer.fontWeight,
                            color: layer.color,
                            letterSpacing: `${layer.letterSpacing}px`,
                            lineHeight: layer.lineHeight,
                            textAlign: layer.align,
                            textTransform: layer.textTransform,
                            WebkitTextStroke:
                              layer.strokeWidth > 0 && layer.strokeColor !== 'transparent'
                                ? `${layer.strokeWidth * 2}px ${layer.strokeColor}`
                                : undefined,
                            paintOrder: 'stroke fill',
                            textShadow:
                              layer.backgroundColor === 'transparent' &&
                              layer.shadowBlur > 0 &&
                              layer.shadowColor !== 'transparent'
                                ? `0 4px ${layer.shadowBlur}px ${layer.shadowColor}`
                                : 'none',
                          }}
                        >
                          {layer.text}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Selection frame + resize & rotation handles */}
                  {isSelected && !isEditing && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        outline: `${Math.max(2, 2 / scale)}px solid #2563EB`,
                        outlineOffset: `${Math.max(1, 1 / scale)}px`,
                      }}
                    >
                      {!layer.locked && (
                        <>
                          {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => {
                            const handleSize = Math.round(12 / scale);
                            const offset = -Math.round(handleSize / 2);
                            const posStyle: React.CSSProperties = {
                              width: handleSize,
                              height: handleSize,
                              borderWidth: Math.max(1.5, 2 / scale),
                              top: corner.includes('n') ? offset : undefined,
                              bottom: corner.includes('s') ? offset : undefined,
                              left: corner.includes('w') ? offset : undefined,
                              right: corner.includes('e') ? offset : undefined,
                              cursor:
                                corner === 'nw' || corner === 'se'
                                  ? 'nwse-resize'
                                  : 'nesw-resize',
                            };
                            return (
                              <div
                                key={corner}
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  dragRef.current = {
                                    kind: 'resize',
                                    layerId: layer.id,
                                    corner,
                                    startX: e.clientX,
                                    startY: e.clientY,
                                    origX: layer.x,
                                    origY: layer.y,
                                    origW: layer.width,
                                    origH: layer.height,
                                    origFontSize:
                                      layer.type === 'text' ? layer.fontSize : undefined,
                                  };
                                }}
                                style={posStyle}
                                className="absolute bg-white border-[#2563EB] rounded-[2px] pointer-events-auto shadow-xs"
                              />
                            );
                          })}

                          {/* Rotation handle */}
                          <button
                            type="button"
                            aria-label="Rotate layer"
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              const box = canvasBoxRef.current?.getBoundingClientRect();
                              if (!box) return;
                              const cx = box.left + (layer.x + layer.width / 2) * scale;
                              const cy = box.top + (layer.y + layer.height / 2) * scale;
                              const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
                              dragRef.current = {
                                kind: 'rotate',
                                layerId: layer.id,
                                centerX: cx,
                                centerY: cy,
                                startAngle,
                                origRotation: layer.rotation,
                              };
                            }}
                            style={{
                              top: -Math.round(34 / scale),
                              width: Math.round(24 / scale),
                              height: Math.round(24 / scale),
                              borderWidth: Math.max(1.5, 1.5 / scale),
                            }}
                            className="absolute left-1/2 -translate-x-1/2 rounded-full bg-white border-[#2563EB] text-[#2563EB] flex items-center justify-center pointer-events-auto shadow-sm cursor-grab active:cursor-grabbing"
                          >
                            <RotateCw
                              style={{
                                width: Math.round(13 / scale),
                                height: Math.round(13 / scale),
                              }}
                            />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* AI Generation / Remix Progress Overlay */}
            {generationStatus && (
              <div className="absolute inset-0 bg-[#11141A]/72 backdrop-blur-xs flex flex-col items-center justify-center z-50 text-white px-8 text-center">
                <div className="bg-white/10 border border-white/15 rounded-2xl px-8 py-6 flex flex-col items-center gap-3 max-w-md">
                  <Loader2 className="w-10 h-10 text-[#FF4D2E] animate-spin" />
                  <p className="font-display text-2xl font-semibold tracking-tight">
                    {generationStatus}
                  </p>
                  <p className="text-base text-white/70">
                    Composing your {formatInfo.label.toLowerCase()} with free studio models...
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating bottom Undo / Redo & Zoom Toolbar */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 bg-white border border-[#E2E6EC] rounded-xl shadow-md px-2 py-1.5">
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="p-2 rounded-lg text-[#11141A] hover:bg-[#F4F5F7] disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          className="p-2 rounded-lg text-[#11141A] hover:bg-[#F4F5F7] disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="w-px h-5 bg-[#E2E6EC] mx-1" />

        <button
          type="button"
          onClick={() => setZoomMultiplier((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))))}
          title="Zoom out"
          className="p-2 rounded-lg text-[#11141A] hover:bg-[#F4F5F7] transition-colors cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="font-mono-num text-xs font-medium text-[#11141A] w-12 text-center select-none">
          {Math.round(scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoomMultiplier((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
          title="Zoom in"
          className="p-2 rounded-lg text-[#11141A] hover:bg-[#F4F5F7] transition-colors cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoomMultiplier(1)}
          title="Fit canvas to screen"
          className="p-2 rounded-lg text-[#5E6673] hover:text-[#11141A] hover:bg-[#F4F5F7] transition-colors cursor-pointer"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </main>
  );
};
