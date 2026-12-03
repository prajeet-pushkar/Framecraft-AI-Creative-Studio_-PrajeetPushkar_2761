import React, { useRef } from 'react';
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  Lock,
  Unlock,
  FlipHorizontal,
  Upload,
  RotateCcw,
} from 'lucide-react';
import type { CanvasLayer, FormatKey, StudioProject } from '../types/studio';
import { CANVAS_FONTS, FORMAT_PRESETS } from '../data/templates';

interface PropertiesInspectorProps {
  project: StudioProject;
  selectedLayer: CanvasLayer | null;
  onUpdateLayer: (id: string, patch: Partial<CanvasLayer>, commitHistory?: boolean) => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onMoveLayerZ: (id: string, direction: 'up' | 'down') => void;
  onChangeFormat: (format: FormatKey) => void;
  onChangeBackgroundColor: (color: string) => void;
  onSelectHistoryImage: (imageUrl: string, prompt: string) => void;
  onClearBaseImage: () => void;
  onUploadIntoPhotoSlot: (slotId: string, file: File) => void;
  onReplaceImageLayer: (layerId: string, file: File) => void;
}

const QUICK_COLORS = [
  '#FFFFFF',
  '#11141A',
  '#FF4D2E',
  '#FACC15',
  '#2563EB',
  '#10B981',
  '#F97316',
  '#E11D48',
];

export const PropertiesInspector: React.FC<PropertiesInspectorProps> = ({
  project,
  selectedLayer,
  onUpdateLayer,
  onDeleteLayer,
  onDuplicateLayer,
  onMoveLayerZ,
  onChangeFormat,
  onChangeBackgroundColor,
  onSelectHistoryImage,
  onClearBaseImage,
  onUploadIntoPhotoSlot,
  onReplaceImageLayer,
}) => {
  const fileReplaceRef = useRef<HTMLInputElement>(null);

  if (!selectedLayer) {
    return (
      <aside className="w-[272px] shrink-0 bg-white border-l border-[#E2E6EC] flex flex-col overflow-hidden">
        <div className="px-4 py-3.5 border-b border-[#E2E6EC]">
          <h2 className="font-display text-sm font-semibold text-[#11141A]">Canvas Settings</h2>
          <p className="text-xs text-[#5E6673] mt-0.5">Select any layer to customize it</p>
        </div>

        <div className="flex-1 overflow-y-auto studio-scrollbar p-4 space-y-6">
          {/* Format Switcher */}
          <div>
            <label className="block text-xs font-semibold text-[#11141A] mb-2">
              Canvas Format
            </label>
            <div className="space-y-1.5">
              {FORMAT_PRESETS.map((preset) => {
                const active = project.format === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => onChangeFormat(preset.key)}
                    className={`w-full px-3 py-2 rounded-lg border text-left flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? 'border-[#11141A] bg-[#F8F9FB] text-[#11141A]'
                        : 'border-[#E2E6EC] hover:border-[#C7CDD8] text-[#11141A]'
                    }`}
                  >
                    <span className="text-xs font-semibold">{preset.label}</span>
                    <span className="font-mono-num text-[11px] text-[#5E6673]">
                      {preset.aspectRatio}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Background Color */}
          <div>
            <label className="block text-xs font-semibold text-[#11141A] mb-2">
              Backdrop Fill Color
            </label>
            <div className="flex items-center gap-2 mb-2.5">
              <input
                type="color"
                value={project.backgroundColor}
                onChange={(e) => onChangeBackgroundColor(e.target.value)}
                className="w-8 h-8 rounded-md border border-[#E2E6EC] cursor-pointer p-0.5 bg-white"
              />
              <span className="font-mono-num text-xs text-[#5E6673] uppercase">
                {project.backgroundColor}
              </span>
            </div>
            <div className="grid grid-cols-8 gap-1.5">
              {QUICK_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Set background color ${swatch}`}
                  onClick={() => onChangeBackgroundColor(swatch)}
                  style={{ backgroundColor: swatch }}
                  className="w-6 h-6 rounded-md border border-black/15 cursor-pointer hover:scale-105 transition-transform"
                />
              ))}
            </div>
          </div>

          {/* Base Artwork Versions */}
          {project.baseImage && (
            <div className="pt-4 border-t border-[#E2E6EC]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#11141A]">Base Artwork</span>
                <button
                  type="button"
                  onClick={onClearBaseImage}
                  className="text-xs text-[#5E6673] hover:text-[#DC2626] transition-colors cursor-pointer"
                >
                  Remove
                </button>
              </div>
              <div className="aspect-video rounded-lg overflow-hidden border border-[#E2E6EC] bg-[#F4F5F7]">
                <img
                  src={project.baseImage}
                  alt="Current base artwork"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          )}

          {project.baseImageHistory.length > 0 && (
            <div className="pt-4 border-t border-[#E2E6EC]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#11141A]">
                  Generation History ({project.baseImageHistory.length})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {project.baseImageHistory.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectHistoryImage(item.imageUrl, item.prompt)}
                    className={`group relative aspect-video rounded-lg overflow-hidden border transition-all cursor-pointer ${
                      project.baseImage === item.imageUrl
                        ? 'border-[#FF4D2E] ring-2 ring-[#FF4D2E]/25'
                        : 'border-[#E2E6EC] hover:border-[#11141A]'
                    }`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.prompt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 right-1 text-[10px] font-medium text-white bg-black/65 px-1.5 py-0.5 rounded truncate">
                      {item.engineLabel}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-[272px] shrink-0 bg-white border-l border-[#E2E6EC] flex flex-col overflow-hidden">
      <input
        ref={fileReplaceRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (selectedLayer.type === 'shape' && selectedLayer.shapeType === 'photo-slot') {
            onUploadIntoPhotoSlot(selectedLayer.id, file);
          } else if (selectedLayer.type === 'image') {
            onReplaceImageLayer(selectedLayer.id, file);
          }
          e.target.value = '';
        }}
      />

      {/* Inspector Header + Quick Layer Actions */}
      <div className="px-4 py-3 border-b border-[#E2E6EC] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold text-[#11141A] truncate">
            {selectedLayer.name}
          </h2>
          <p className="text-[11px] text-[#5E6673] capitalize">{selectedLayer.type} layer</p>
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            title={selectedLayer.locked ? 'Unlock layer' : 'Lock layer'}
            onClick={() =>
              onUpdateLayer(selectedLayer.id, { locked: !selectedLayer.locked }, true)
            }
            className="p-1.5 rounded-md text-[#5E6673] hover:text-[#11141A] hover:bg-[#F4F5F7] cursor-pointer"
          >
            {selectedLayer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            title="Duplicate layer"
            onClick={() => onDuplicateLayer(selectedLayer.id)}
            className="p-1.5 rounded-md text-[#5E6673] hover:text-[#11141A] hover:bg-[#F4F5F7] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Delete layer"
            onClick={() => onDeleteLayer(selectedLayer.id)}
            className="p-1.5 rounded-md text-[#5E6673] hover:text-[#DC2626] hover:bg-red-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto studio-scrollbar p-4 space-y-5">
        {/* TEXT LAYER CONTROLS */}
        {selectedLayer.type === 'text' && (
          <>
            <div>
              <label className="block text-xs font-semibold text-[#11141A] mb-1.5">
                Text Copy
              </label>
              <textarea
                rows={3}
                value={selectedLayer.text}
                onChange={(e) =>
                  onUpdateLayer(selectedLayer.id, { text: e.target.value }, true)
                }
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#F8F9FB] focus:bg-white focus:border-[#2563EB] focus:outline-none p-2.5 text-xs text-[#11141A] resize-y"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#11141A] mb-1.5">
                Font Family
              </label>
              <select
                value={selectedLayer.fontFamily}
                onChange={(e) =>
                  onUpdateLayer(selectedLayer.id, { fontFamily: e.target.value }, true)
                }
                className="w-full rounded-lg border border-[#E2E6EC] bg-white px-2.5 py-2 text-xs font-medium text-[#11141A] focus:border-[#2563EB] focus:outline-none cursor-pointer"
              >
                {CANVAS_FONTS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-[#5E6673] mb-1">
                  Size (px)
                </label>
                <input
                  type="number"
                  min={14}
                  max={240}
                  value={selectedLayer.fontSize}
                  onChange={(e) =>
                    onUpdateLayer(
                      selectedLayer.id,
                      { fontSize: Math.max(14, Number(e.target.value) || 32) },
                      true
                    )
                  }
                  className="w-full font-mono-num rounded-lg border border-[#E2E6EC] px-2.5 py-1.5 text-xs text-[#11141A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5E6673] mb-1">
                  Weight
                </label>
                <select
                  value={selectedLayer.fontWeight}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, { fontWeight: Number(e.target.value) }, true)
                  }
                  className="w-full rounded-lg border border-[#E2E6EC] bg-white px-2 py-1.5 text-xs text-[#11141A] cursor-pointer"
                >
                  <option value={500}>Medium 500</option>
                  <option value={600}>SemiBold 600</option>
                  <option value={700}>Bold 700</option>
                  <option value={800}>ExtraBold 800</option>
                  <option value={900}>Black 900</option>
                </select>
              </div>
            </div>

            {/* Alignment + Case */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center p-1 bg-[#F4F5F7] rounded-lg flex-1">
                {(
                  [
                    { id: 'left', icon: AlignLeft },
                    { id: 'center', icon: AlignCenter },
                    { id: 'right', icon: AlignRight },
                  ] as const
                ).map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateLayer(selectedLayer.id, { align: id }, true)}
                    className={`flex-1 py-1.5 flex items-center justify-center rounded-md cursor-pointer ${
                      selectedLayer.align === id
                        ? 'bg-white text-[#11141A] shadow-xs'
                        : 'text-[#5E6673] hover:text-[#11141A]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateLayer(
                    selectedLayer.id,
                    {
                      textTransform:
                        selectedLayer.textTransform === 'uppercase' ? 'none' : 'uppercase',
                    },
                    true
                  )
                }
                className={`px-3 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                  selectedLayer.textTransform === 'uppercase'
                    ? 'bg-[#11141A] text-white border-[#11141A]'
                    : 'bg-white text-[#5E6673] border-[#E2E6EC] hover:text-[#11141A]'
                }`}
              >
                AA
              </button>
            </div>

            {/* Text Color */}
            <div>
              <label className="block text-xs font-semibold text-[#11141A] mb-1.5">
                Text Color
              </label>
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="color"
                  value={selectedLayer.color}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, { color: e.target.value }, true)
                  }
                  className="w-7 h-7 rounded border border-[#E2E6EC] cursor-pointer"
                />
                <span className="font-mono-num text-xs text-[#5E6673] uppercase">
                  {selectedLayer.color}
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {QUICK_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onUpdateLayer(selectedLayer.id, { color: c }, true)}
                    style={{ backgroundColor: c }}
                    className="w-6 h-6 rounded border border-black/15 cursor-pointer"
                  />
                ))}
              </div>
            </div>

            {/* Creator Text Outline (Stroke) */}
            <div className="pt-3 border-t border-[#E2E6EC] space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#11141A]">Outline Stroke</label>
                <span className="font-mono-num text-xs text-[#5E6673]">
                  {selectedLayer.strokeWidth}px
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={
                    selectedLayer.strokeColor === 'transparent'
                      ? '#0F1115'
                      : selectedLayer.strokeColor
                  }
                  onChange={(e) =>
                    onUpdateLayer(
                      selectedLayer.id,
                      {
                        strokeColor: e.target.value,
                        strokeWidth: Math.max(2, selectedLayer.strokeWidth),
                      },
                      true
                    )
                  }
                  className="w-7 h-7 rounded border border-[#E2E6EC] cursor-pointer shrink-0"
                />
                <input
                  type="range"
                  min={0}
                  max={18}
                  value={selectedLayer.strokeWidth}
                  onChange={(e) =>
                    onUpdateLayer(
                      selectedLayer.id,
                      {
                        strokeWidth: Number(e.target.value),
                        strokeColor:
                          selectedLayer.strokeColor === 'transparent'
                            ? '#0F1115'
                            : selectedLayer.strokeColor,
                      },
                      true
                    )
                  }
                  className="w-full accent-[#FF4D2E] cursor-pointer"
                />
              </div>
            </div>

            {/* Highlight Box */}
            <div className="pt-3 border-t border-[#E2E6EC] space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#11141A]">Highlight Box</label>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateLayer(
                      selectedLayer.id,
                      {
                        backgroundColor:
                          selectedLayer.backgroundColor === 'transparent'
                            ? '#FF4D2E'
                            : 'transparent',
                        backgroundPadding:
                          selectedLayer.backgroundColor === 'transparent' ? 12 : 0,
                        backgroundRadius:
                          selectedLayer.backgroundColor === 'transparent' ? 8 : 0,
                      },
                      true
                    )
                  }
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  {selectedLayer.backgroundColor === 'transparent' ? 'Enable' : 'Remove'}
                </button>
              </div>
              {selectedLayer.backgroundColor !== 'transparent' && (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={selectedLayer.backgroundColor}
                    onChange={(e) =>
                      onUpdateLayer(
                        selectedLayer.id,
                        { backgroundColor: e.target.value },
                        true
                      )
                    }
                    className="w-7 h-7 rounded border border-[#E2E6EC] cursor-pointer"
                  />
                  <div className="flex-1">
                    <div className="flex justify-between text-[11px] text-[#5E6673]">
                      <span>Radius</span>
                      <span className="font-mono-num">{selectedLayer.backgroundRadius}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={32}
                      value={selectedLayer.backgroundRadius}
                      onChange={(e) =>
                        onUpdateLayer(
                          selectedLayer.id,
                          { backgroundRadius: Number(e.target.value) },
                          true
                        )
                      }
                      className="w-full accent-[#FF4D2E] cursor-pointer"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Drop Shadow */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-semibold text-[#11141A]">Drop Shadow</span>
                <span className="font-mono-num text-[#5E6673]">{selectedLayer.shadowBlur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={48}
                value={selectedLayer.shadowBlur}
                onChange={(e) =>
                  onUpdateLayer(
                    selectedLayer.id,
                    {
                      shadowBlur: Number(e.target.value),
                      shadowColor:
                        selectedLayer.shadowColor === 'transparent'
                          ? 'rgba(0,0,0,0.65)'
                          : selectedLayer.shadowColor,
                    },
                    true
                  )
                }
                className="w-full accent-[#FF4D2E] cursor-pointer"
              />
            </div>
          </>
        )}

        {/* IMAGE LAYER CONTROLS (Uploaded User Photos & Logos) */}
        {selectedLayer.type === 'image' && (
          <>
            <button
              type="button"
              onClick={() => fileReplaceRef.current?.click()}
              className="w-full py-2 px-3 rounded-lg border border-[#E2E6EC] hover:border-[#11141A] text-xs font-semibold text-[#11141A] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Replace Photo
            </button>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4F5F7] rounded-lg">
              <button
                type="button"
                onClick={() => onUpdateLayer(selectedLayer.id, { fit: 'cover' }, true)}
                className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  selectedLayer.fit === 'cover'
                    ? 'bg-white text-[#11141A] shadow-xs'
                    : 'text-[#5E6673]'
                }`}
              >
                Fill Crop
              </button>
              <button
                type="button"
                onClick={() => onUpdateLayer(selectedLayer.id, { fit: 'contain' }, true)}
                className={`py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  selectedLayer.fit === 'contain'
                    ? 'bg-white text-[#11141A] shadow-xs'
                    : 'text-[#5E6673]'
                }`}
              >
                Full Fit
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-[#11141A]">Corner Rounding</span>
                <span className="font-mono-num text-[#5E6673]">{selectedLayer.borderRadius}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={300}
                value={selectedLayer.borderRadius}
                onChange={(e) =>
                  onUpdateLayer(selectedLayer.id, { borderRadius: Number(e.target.value) }, true)
                }
                className="w-full accent-[#FF4D2E] cursor-pointer"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-[#11141A]">Frame Border</span>
                <span className="font-mono-num text-[#5E6673]">{selectedLayer.borderWidth}px</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={
                    selectedLayer.borderColor === 'transparent'
                      ? '#FFFFFF'
                      : selectedLayer.borderColor
                  }
                  onChange={(e) =>
                    onUpdateLayer(
                      selectedLayer.id,
                      {
                        borderColor: e.target.value,
                        borderWidth: Math.max(4, selectedLayer.borderWidth),
                      },
                      true
                    )
                  }
                  className="w-7 h-7 rounded border border-[#E2E6EC] cursor-pointer shrink-0"
                />
                <input
                  type="range"
                  min={0}
                  max={24}
                  value={selectedLayer.borderWidth}
                  onChange={(e) =>
                    onUpdateLayer(
                      selectedLayer.id,
                      {
                        borderWidth: Number(e.target.value),
                        borderColor:
                          selectedLayer.borderColor === 'transparent'
                            ? '#FFFFFF'
                            : selectedLayer.borderColor,
                      },
                      true
                    )
                  }
                  className="w-full accent-[#FF4D2E] cursor-pointer"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateLayer(selectedLayer.id, { flipX: !selectedLayer.flipX }, true)
                }
                className={`py-2 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  selectedLayer.flipX
                    ? 'border-[#11141A] bg-[#11141A] text-white'
                    : 'border-[#E2E6EC] text-[#11141A] hover:bg-[#F4F5F7]'
                }`}
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
                Flip
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateLayer(
                    selectedLayer.id,
                    { shadowEnabled: !selectedLayer.shadowEnabled },
                    true
                  )
                }
                className={`py-2 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  selectedLayer.shadowEnabled
                    ? 'border-[#11141A] bg-[#11141A] text-white'
                    : 'border-[#E2E6EC] text-[#11141A] hover:bg-[#F4F5F7]'
                }`}
              >
                Shadow {selectedLayer.shadowEnabled ? 'On' : 'Off'}
              </button>
            </div>
          </>
        )}

        {/* SHAPE LAYER CONTROLS */}
        {selectedLayer.type === 'shape' && (
          <>
            {selectedLayer.shapeType === 'photo-slot' && (
              <div className="p-3 rounded-lg bg-[#FFF5F2] border border-[#FFD6CC] space-y-2.5">
                <p className="text-xs font-medium text-[#11141A]">
                  This slot is ready for your face photo, logo, or product shot.
                </p>
                <button
                  type="button"
                  onClick={() => fileReplaceRef.current?.click()}
                  className="w-full py-2 px-3 rounded-lg bg-[#FF4D2E] hover:bg-[#E53E20] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Photo Into Slot
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#11141A] mb-1.5">
                Fill Color
              </label>
              <div className="flex items-center gap-2 mb-2">
                <input
                  type="color"
                  value={selectedLayer.fill.startsWith('#') ? selectedLayer.fill : '#FF4D2E'}
                  onChange={(e) =>
                    onUpdateLayer(selectedLayer.id, { fill: e.target.value }, true)
                  }
                  className="w-7 h-7 rounded border border-[#E2E6EC] cursor-pointer"
                />
                <span className="font-mono-num text-xs text-[#5E6673] uppercase">
                  {selectedLayer.fill}
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {QUICK_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onUpdateLayer(selectedLayer.id, { fill: c }, true)}
                    style={{ backgroundColor: c }}
                    className="w-6 h-6 rounded border border-black/15 cursor-pointer"
                  />
                ))}
              </div>
            </div>

            {selectedLayer.shapeType === 'rectangle' && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-[#11141A]">Corner Radius</span>
                  <span className="font-mono-num text-[#5E6673]">
                    {selectedLayer.borderRadius}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={160}
                  value={selectedLayer.borderRadius}
                  onChange={(e) =>
                    onUpdateLayer(
                      selectedLayer.id,
                      { borderRadius: Number(e.target.value) },
                      true
                    )
                  }
                  className="w-full accent-[#FF4D2E] cursor-pointer"
                />
              </div>
            )}
          </>
        )}

        {/* SHARED TRANSFORM & ARRANGEMENT CONTROLS */}
        <div className="pt-4 border-t border-[#E2E6EC] space-y-3">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-semibold text-[#11141A]">Opacity</span>
              <span className="font-mono-num text-[#5E6673]">
                {Math.round(selectedLayer.opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round(selectedLayer.opacity * 100)}
              onChange={(e) =>
                onUpdateLayer(selectedLayer.id, { opacity: Number(e.target.value) / 100 }, true)
              }
              className="w-full accent-[#FF4D2E] cursor-pointer"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold text-[#11141A]">Rotation</span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono-num text-[#5E6673]">{selectedLayer.rotation}°</span>
                {selectedLayer.rotation !== 0 && (
                  <button
                    type="button"
                    title="Reset rotation"
                    onClick={() => onUpdateLayer(selectedLayer.id, { rotation: 0 }, true)}
                    className="text-[#5E6673] hover:text-[#11141A] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={selectedLayer.rotation}
              onChange={(e) =>
                onUpdateLayer(selectedLayer.id, { rotation: Number(e.target.value) }, true)
              }
              className="w-full accent-[#FF4D2E] cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#11141A] mb-1.5">
              Layer Order
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onMoveLayerZ(selectedLayer.id, 'up')}
                className="py-1.5 px-2.5 rounded-lg border border-[#E2E6EC] hover:bg-[#F4F5F7] text-xs font-medium text-[#11141A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                Forward
              </button>
              <button
                type="button"
                onClick={() => onMoveLayerZ(selectedLayer.id, 'down')}
                className="py-1.5 px-2.5 rounded-lg border border-[#E2E6EC] hover:bg-[#F4F5F7] text-xs font-medium text-[#11141A] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                Backward
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
