import React, { useRef, useState } from 'react';
import {
  Wand2,
  LayoutTemplate,
  Upload,
  Type,
  Shapes,
  SlidersHorizontal,
  Layers,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  ArrowUp,
  ArrowDown,
  Plus,
  X,
  ImagePlus,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import type {
  ActiveTool,
  CanvasLayer,
  DirectorModel,
  FormatKey,
  ImageModel,
  ShapeType,
  StarterTemplate,
  StudioProject,
  UploadedAsset,
} from '../types/studio';
import {
  DIRECTOR_MODELS,
  FORMAT_PRESETS,
  IMAGE_MODELS,
  STARTER_TEMPLATES,
  STYLE_MOODS,
  TEXT_STYLE_PRESETS,
} from '../data/templates';

interface StudioSidebarProps {
  activeTool: ActiveTool;
  onChangeTool: (tool: ActiveTool) => void;
  project: StudioProject;
  selectedLayerId: string | null;
  onSelectLayer: (id: string | null) => void;
  // Generate state & handlers
  promptInput: string;
  onChangePromptInput: (value: string) => void;
  styleMood: string;
  onChangeStyleMood: (value: string) => void;
  smartDirectEnabled: boolean;
  onToggleSmartDirect: (enabled: boolean) => void;
  autoAddCopy: boolean;
  onToggleAutoAddCopy: (enabled: boolean) => void;
  replaceLayersOnGenerate: boolean;
  onToggleReplaceLayers: (enabled: boolean) => void;
  referenceAssetId: string | null;
  onSelectReferenceAsset: (id: string | null) => void;
  onChangeFormat: (format: FormatKey) => void;
  onChangeImageModel: (model: ImageModel) => void;
  onChangeDirectorModel: (model: DirectorModel) => void;
  onGenerate: (overrideModel?: ImageModel) => Promise<void>;
  onEnhanceOnly: () => Promise<void>;
  isGenerating: boolean;
  generationError: string | null;
  fallbackNotice: string | null;
  // Remix
  onRemix: (instruction: string) => Promise<void>;
  onSelectHistoryImage: (imageUrl: string, prompt: string) => void;
  // Templates
  onApplyTemplate: (template: StarterTemplate) => void;
  // Uploads
  uploads: UploadedAsset[];
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onAddUploadToCanvas: (asset: UploadedAsset) => void;
  onDeleteUpload: (id: string) => void;
  // Text & Elements
  onAddTextPreset: (presetId: string) => void;
  onAddShape: (shapeType: ShapeType) => void;
  // Layers
  onUpdateLayer: (id: string, patch: Partial<CanvasLayer>, commitHistory?: boolean) => void;
  onMoveLayerZ: (id: string, direction: 'up' | 'down') => void;
  onDeleteLayer: (id: string) => void;
}

const RAIL_ITEMS: Array<{ id: ActiveTool; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'generate', label: 'Generate', icon: Wand2 },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'uploads', label: 'Uploads', icon: Upload },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'elements', label: 'Elements', icon: Shapes },
  { id: 'remix', label: 'AI Remix', icon: SlidersHorizontal },
  { id: 'layers', label: 'Layers', icon: Layers },
];

const QUICK_PROMPTS_BY_FORMAT: Record<FormatKey, string[]> = {
  youtube: [
    '24 hours coding challenge, glowing desk setup, dramatic lighting',
    'I tested the cheapest camera on Earth in Tokyo at night',
    'Tiny house studio tour in misty pine forest',
  ],
  poster: [
    'Indie electronic music festival, warm spotlights and concrete arches',
    'Modern ceramics & architecture gallery exhibition in warm sunlight',
    'Midnight jazz session in vintage downtown club',
  ],
  'ad-square': [
    'Minimalist matte wireless headphones floating over dark stone',
    'Artisan cold brew coffee bottle with crisp ice cubes on marble',
    'Limited edition running sneaker with bold coral rim light',
  ],
  'ad-story': [
    'Summer iced matcha latte in sunlit glass with palm leaf shadow',
    'Sleek skincare serum bottle on wet travertine stone, morning glow',
    'Weekend flash sale fashion editorial in clean studio light',
  ],
  blank: [
    'Abstract warm sunlit architectural shadows on textured plaster',
    'Dramatic studio backdrop with cobalt and amber rim glow',
    'Futuristic editorial minimal studio stage',
  ],
};

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  activeTool,
  onChangeTool,
  project,
  selectedLayerId,
  onSelectLayer,
  promptInput,
  onChangePromptInput,
  styleMood,
  onChangeStyleMood,
  smartDirectEnabled,
  onToggleSmartDirect,
  autoAddCopy,
  onToggleAutoAddCopy,
  replaceLayersOnGenerate,
  onToggleReplaceLayers,
  referenceAssetId,
  onSelectReferenceAsset,
  onChangeFormat,
  onChangeImageModel,
  onChangeDirectorModel,
  onGenerate,
  onEnhanceOnly,
  isGenerating,
  generationError,
  fallbackNotice,
  onRemix,
  onSelectHistoryImage,
  onApplyTemplate,
  uploads,
  onUploadFiles,
  onAddUploadToCanvas,
  onDeleteUpload,
  onAddTextPreset,
  onAddShape,
  onUpdateLayer,
  onMoveLayerZ,
  onDeleteLayer,
}) => {
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const quickRefUploadRef = useRef<HTMLInputElement>(null);
  const [templateFilter, setTemplateFilter] = useState<'all' | FormatKey>('all');
  const [remixInput, setRemixInput] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const attachedRefAsset = uploads.find((u) => u.id === referenceAssetId) ?? null;

  const filteredTemplates =
    templateFilter === 'all'
      ? STARTER_TEMPLATES
      : STARTER_TEMPLATES.filter((t) => t.category === templateFilter);

  const handleQuickRefFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await onUploadFiles(files);
    }
    e.target.value = '';
  };

  return (
    <div className="flex shrink-0 bg-white border-r border-[#E2E6EC] z-20">
      {/* Slim Vertical Tool Rail (64px) */}
      <nav
        aria-label="Studio tools"
        className="w-16 shrink-0 border-r border-[#E2E6EC] py-3 flex flex-col items-center gap-1 bg-[#FAFBFC]"
      >
        {RAIL_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTool === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTool(id)}
              className={`w-13 py-2 rounded-lg flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                active
                  ? 'bg-[#11141A] text-white'
                  : 'text-[#5E6673] hover:text-[#11141A] hover:bg-[#ECEFF4]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Contextual Tool Drawer (312px) */}
      <div className="w-[312px] shrink-0 flex flex-col overflow-hidden bg-white">
        {/* Hidden file inputs */}
        <input
          ref={uploadInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={async (e) => {
            if (e.target.files && e.target.files.length > 0) {
              await onUploadFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <input
          ref={quickRefUploadRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleQuickRefFile}
        />

        {/* PANEL 1: AI GENERATOR */}
        {activeTool === 'generate' && (
          <div className="flex-1 overflow-y-auto studio-scrollbar p-4 space-y-5">
            <div>
              <h2 className="font-display text-base font-bold text-[#11141A]">AI Studio Generator</h2>
              <p className="text-xs text-[#5E6673] mt-0.5">
                Type a short idea — Gemini directs composition for your format automatically.
              </p>
            </div>

            {/* Format Picker */}
            <div>
              <label className="block text-xs font-semibold text-[#11141A] mb-1.5">
                Design Format
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {FORMAT_PRESETS.map((preset) => {
                  const active = project.format === preset.key;
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => onChangeFormat(preset.key)}
                      className={`px-2 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#11141A] bg-[#11141A] text-white'
                          : 'border-[#E2E6EC] hover:border-[#BFC6D2] text-[#11141A]'
                      }`}
                    >
                      <div className="text-[11px] font-semibold truncate">{preset.shortLabel}</div>
                      <div
                        className={`font-mono-num text-[10px] mt-0.5 ${
                          active ? 'text-white/70' : 'text-[#5E6673]'
                        }`}
                      >
                        {preset.aspectRatio}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Short Prompt Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="studio-prompt-input" className="text-xs font-semibold text-[#11141A]">
                  Your Prompt
                </label>
                <button
                  type="button"
                  disabled={isGenerating || !promptInput.trim()}
                  onClick={onEnhanceOnly}
                  className="text-[11px] font-semibold text-[#2563EB] hover:underline disabled:opacity-40 cursor-pointer"
                >
                  Enhance prompt
                </button>
              </div>
              <textarea
                id="studio-prompt-input"
                rows={3}
                value={promptInput}
                onChange={(e) => onChangePromptInput(e.target.value)}
                placeholder={`Describe your ${project.format === 'youtube' ? 'YouTube thumbnail' : project.format === 'poster' ? 'poster' : 'ad'} in a few words...`}
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#F8F9FB] focus:bg-white focus:border-[#2563EB] focus:outline-none p-3 text-xs text-[#11141A] leading-relaxed resize-none"
              />
              {/* Quick 1-click prompt ideas */}
              <div className="mt-2 space-y-1">
                {QUICK_PROMPTS_BY_FORMAT[project.format].map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => onChangePromptInput(idea)}
                    className="w-full text-left text-[11px] text-[#5E6673] hover:text-[#11141A] hover:bg-[#F4F5F7] px-2 py-1 rounded-md truncate transition-colors cursor-pointer"
                  >
                    Try: {idea}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Subject / Face Photo Upload for Vision Matching */}
            <div className="p-3 rounded-lg bg-[#F8F9FB] border border-[#E2E6EC] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#11141A]">
                  Your Photo / Subject
                </span>
                <span className="text-[11px] text-[#5E6673]">Optional</span>
              </div>

              {attachedRefAsset ? (
                <div className="flex items-center gap-2.5 bg-white border border-[#E2E6EC] rounded-lg p-2">
                  <img
                    src={attachedRefAsset.dataUrl}
                    alt={attachedRefAsset.name}
                    className="w-11 h-11 rounded-md object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#11141A] truncate">
                      {attachedRefAsset.name}
                    </p>
                    <p className="text-[11px] text-[#5E6673]">
                      Gemini matches lighting & places on canvas
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Detach photo"
                    onClick={() => onSelectReferenceAsset(null)}
                    className="p-1 text-[#5E6673] hover:text-[#11141A] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => quickRefUploadRef.current?.click()}
                    className="flex-1 py-2 px-3 rounded-lg bg-white border border-[#E2E6EC] hover:border-[#11141A] text-xs font-semibold text-[#11141A] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#FF4D2E]" />
                    Upload Face / Product
                  </button>
                  {uploads.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onSelectReferenceAsset(uploads[0].id)}
                      className="py-2 px-2.5 rounded-lg bg-white border border-[#E2E6EC] hover:border-[#11141A] text-xs font-medium text-[#5E6673] hover:text-[#11141A] cursor-pointer"
                    >
                      Recent
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Free Image Engine Selector */}
            <div>
              <label className="block text-xs font-semibold text-[#11141A] mb-1.5">
                Image Generation Model
              </label>
              <div className="space-y-1.5">
                {IMAGE_MODELS.map((m) => {
                  const active = project.imageModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeImageModel(m.id)}
                      className={`w-full p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#FF4D2E] bg-[#FFF7F5]'
                          : 'border-[#E2E6EC] hover:border-[#C5CCD8] bg-white'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-[#11141A]">{m.name}</span>
                        <span className="text-[11px] font-medium text-[#5E6673]">{m.tagline}</span>
                      </div>
                      <p className="text-[11px] text-[#5E6673] mt-0.5 leading-snug">{m.detail}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Smart Art Direction + Gemini Model Brain */}
            <div className="space-y-3 pt-3 border-t border-[#E2E6EC]">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-semibold text-[#11141A]">Smart Art Direction</div>
                  <div className="text-[11px] text-[#5E6673]">
                    Format-trained Gemini prompt & layout tuning
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={smartDirectEnabled}
                  onChange={(e) => onToggleSmartDirect(e.target.checked)}
                  className="w-4 h-4 accent-[#FF4D2E] cursor-pointer"
                />
              </div>

              {smartDirectEnabled && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F4F5F7] rounded-lg">
                    {DIRECTOR_MODELS.map((dm) => (
                      <button
                        key={dm.id}
                        type="button"
                        onClick={() => onChangeDirectorModel(dm.id)}
                        className={`py-1.5 px-2 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                          project.directorModel === dm.id
                            ? 'bg-white text-[#11141A] shadow-xs'
                            : 'text-[#5E6673] hover:text-[#11141A]'
                        }`}
                      >
                        {dm.name}
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#5E6673] mb-1">
                      Visual Mood
                    </label>
                    <select
                      value={styleMood}
                      onChange={(e) => onChangeStyleMood(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E6EC] bg-white px-2.5 py-1.5 text-xs text-[#11141A] cursor-pointer"
                    >
                      {STYLE_MOODS.map((mood) => (
                        <option key={mood} value={mood}>
                          {mood}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-[#11141A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAddCopy}
                      onChange={(e) => onToggleAutoAddCopy(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#FF4D2E] cursor-pointer"
                    />
                    Auto-add brand logo & headline copy
                  </label>

                  <label className="flex items-center gap-2 text-xs text-[#11141A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={replaceLayersOnGenerate}
                      onChange={(e) => onToggleReplaceLayers(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#FF4D2E] cursor-pointer"
                    />
                    Replace old template layers cleanly
                  </label>
                </div>
              )}
            </div>

            {/* Error Surface with Instant Alternate Free Engine */}
            {generationError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <p className="leading-snug">{generationError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const altModel: ImageModel =
                      project.imageModel === 'flux-schnell' ? 'sd35-turbo' : 'flux-schnell';
                    onChangeImageModel(altModel);
                    void onGenerate(altModel);
                  }}
                  className="w-full py-1.5 px-2.5 rounded-md bg-white border border-red-200 hover:border-red-400 text-xs font-semibold text-[#11141A] cursor-pointer"
                >
                  Retry with {project.imageModel === 'flux-schnell' ? 'SD 3.5 Turbo' : 'FLUX.1 Schnell'}
                </button>
              </div>
            )}

            {/* Clear Backup Engine Notice (when free ZeroGPU quota was reached) */}
            {fallbackNotice && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                <div className="font-semibold text-amber-900">Backup Engine Active</div>
                <p className="leading-snug text-amber-900/90">{fallbackNotice}</p>
              </div>
            )}

            {/* Primary Generate CTA */}
            <button
              type="button"
              disabled={isGenerating || !promptInput.trim()}
              onClick={() => void onGenerate()}
              className="w-full py-2.5 px-4 rounded-lg bg-[#FF4D2E] hover:bg-[#E53E20] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Wand2 className="w-4 h-4" />
              {isGenerating ? 'Generating...' : 'Generate Artwork'}
            </button>

            {/* Last Art Direction & Brand Detection Feedback */}
            {(project.artDirectionNote || project.detectedBrand) && (
              <div className="p-3 rounded-lg bg-[#F8F9FB] border border-[#E2E6EC] space-y-1">
                <div className="text-[11px] font-semibold text-[#11141A]">
                  {project.detectedBrand
                    ? `Brand Detected: ${project.detectedBrand}`
                    : 'Gemini Art Direction'}
                </div>
                {project.artDirectionNote && (
                  <p className="text-[11px] text-[#5E6673] leading-relaxed">
                    {project.artDirectionNote}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* PANEL 2: TEMPLATES DRAWER */}
        {activeTool === 'templates' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#E2E6EC] space-y-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#11141A]">Templates</h2>
                <p className="text-xs text-[#5E6673] mt-0.5">
                  Click any layout to load editable text and photo slots.
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'youtube', label: 'YouTube' },
                    { id: 'poster', label: 'Posters' },
                    { id: 'ad-square', label: 'Ads' },
                    { id: 'ad-story', label: 'Stories' },
                    { id: 'blank', label: 'Blank' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTemplateFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      templateFilter === tab.id
                        ? 'bg-[#11141A] text-white'
                        : 'bg-[#F4F5F7] text-[#5E6673] hover:text-[#11141A]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto studio-scrollbar p-4 space-y-3">
              {filteredTemplates.map((tmpl) => (
                <button
                  key={tmpl.id}
                  type="button"
                  onClick={() => onApplyTemplate(tmpl)}
                  className="w-full text-left group rounded-xl border border-[#E2E6EC] hover:border-[#11141A] overflow-hidden bg-white transition-all cursor-pointer"
                >
                  <div
                    className="h-32 w-full relative overflow-hidden"
                    style={{ backgroundColor: tmpl.backgroundColor }}
                  >
                    {tmpl.baseImage ? (
                      <img
                        src={tmpl.baseImage}
                        alt={tmpl.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/60 text-xs font-medium">
                        Blank Canvas Starter
                      </div>
                    )}
                  </div>
                  <div className="p-3">
                    <div className="text-xs font-semibold text-[#11141A]">{tmpl.title}</div>
                    <div className="text-[11px] text-[#5E6673] mt-0.5">
                      {tmpl.categoryLabel}
                      <span className="mx-1">·</span>
                      <span className="font-mono-num">{tmpl.aspectRatio}</span>
                      {tmpl.hasPhotoSlot && (
                        <>
                          <span className="mx-1">·</span>
                          <span className="text-[#FF4D2E] font-medium">Photo slot</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PANEL 3: UPLOADS LIBRARY */}
        {activeTool === 'uploads' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#E2E6EC] space-y-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#11141A]">Your Uploads</h2>
                <p className="text-xs text-[#5E6673] mt-0.5">
                  Upload selfies for YouTube thumbnails, product photos, or logos.
                </p>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={async (e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  if (e.dataTransfer.files.length > 0) {
                    await onUploadFiles(e.dataTransfer.files);
                  }
                }}
                onClick={() => uploadInputRef.current?.click()}
                className={`rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                  isDraggingFile
                    ? 'border-[#FF4D2E] bg-[#FFF5F2]'
                    : 'border-[#D5DBE5] hover:border-[#11141A] bg-[#F8F9FB]'
                }`}
              >
                <Upload className="w-5 h-5 mx-auto text-[#FF4D2E] mb-2" />
                <div className="text-xs font-semibold text-[#11141A]">
                  Click or drop images here
                </div>
                <div className="text-[11px] text-[#5E6673] mt-0.5">
                  PNG, JPG, WEBP · Saved locally
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto studio-scrollbar p-4">
              {uploads.length === 0 ? (
                <div className="text-center py-10 text-xs text-[#5E6673]">
                  No uploaded photos yet. Upload your headshot or product image to place it on any thumbnail or ad.
                </div>
              ) : (
                <div className="space-y-3">
                  {uploads.map((asset) => {
                    const isAttached = referenceAssetId === asset.id;
                    return (
                      <div
                        key={asset.id}
                        className="rounded-xl border border-[#E2E6EC] overflow-hidden bg-white"
                      >
                        <div className="aspect-video bg-[#F4F5F7] relative overflow-hidden">
                          <img
                            src={asset.dataUrl}
                            alt={asset.name}
                            className="w-full h-full object-contain"
                          />
                          <button
                            type="button"
                            aria-label="Delete upload"
                            onClick={() => onDeleteUpload(asset.id)}
                            className="absolute top-2 right-2 p-1.5 rounded-md bg-white/90 text-[#5E6673] hover:text-[#DC2626] shadow-xs cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="p-2.5 space-y-2">
                          <div className="text-xs font-medium text-[#11141A] truncate">
                            {asset.name}
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => onAddUploadToCanvas(asset)}
                              className="py-1.5 px-2 rounded-md bg-[#11141A] hover:bg-[#232833] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Add to Canvas
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectReferenceAsset(isAttached ? null : asset.id);
                                onChangeTool('generate');
                              }}
                              className={`py-1.5 px-2 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                isAttached
                                  ? 'border-[#FF4D2E] bg-[#FFF5F2] text-[#FF4D2E]'
                                  : 'border-[#E2E6EC] hover:border-[#11141A] text-[#11141A]'
                              }`}
                            >
                              {isAttached ? 'AI Subject On' : 'Use in AI Gen'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* PANEL 4: TEXT & FONTS */}
        {activeTool === 'text' && (
          <div className="flex-1 overflow-y-auto studio-scrollbar p-4 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#11141A]">Typography</h2>
              <p className="text-xs text-[#5E6673] mt-0.5">
                Click a preset to add editable text onto your design.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onAddTextPreset('yt-impact')}
              className="w-full py-2.5 px-4 rounded-lg bg-[#11141A] hover:bg-[#232833] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Bold Headline
            </button>

            <div className="space-y-2.5 pt-2">
              {TEXT_STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onAddTextPreset(preset.id)}
                  className="w-full p-3.5 rounded-xl border border-[#E2E6EC] hover:border-[#11141A] bg-[#161922] text-left transition-colors cursor-pointer group"
                >
                  <div
                    className="truncate leading-tight"
                    style={{
                      fontFamily: `"${preset.layer.fontFamily}", sans-serif`,
                      fontSize: '20px',
                      fontWeight: preset.layer.fontWeight,
                      color:
                        preset.layer.backgroundColor !== 'transparent'
                          ? preset.layer.color
                          : preset.layer.color === '#18181B'
                            ? '#FFFFFF'
                            : preset.layer.color,
                      backgroundColor:
                        preset.layer.backgroundColor !== 'transparent'
                          ? preset.layer.backgroundColor
                          : 'transparent',
                      display: preset.layer.backgroundColor !== 'transparent' ? 'inline-block' : 'block',
                      padding: preset.layer.backgroundColor !== 'transparent' ? '4px 10px' : '0',
                      borderRadius: preset.layer.backgroundColor !== 'transparent' ? '6px' : '0',
                    }}
                  >
                    {preset.previewText}
                  </div>
                  <div className="text-[11px] text-white/60 mt-2">
                    {preset.name} · {preset.layer.fontFamily}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PANEL 5: ELEMENTS & GRAPHICS */}
        {activeTool === 'elements' && (
          <div className="flex-1 overflow-y-auto studio-scrollbar p-4 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#11141A]">Graphic Elements</h2>
              <p className="text-xs text-[#5E6673] mt-0.5">
                Add framing shapes, arrows, photo slots, and contrast scrims.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { type: 'photo-slot', label: 'Photo Drop Slot', desc: 'Clickable upload frame' },
                  { type: 'arrow', label: 'Pointer Arrow', desc: 'YouTube emphasis arrow' },
                  { type: 'starburst', label: 'Promo Burst', desc: 'Sale & offer sticker' },
                  { type: 'scrim-bottom', label: 'Bottom Scrim', desc: 'Gradient text backdrop' },
                  { type: 'scrim-left', label: 'Side Scrim', desc: 'Left contrast fade' },
                  { type: 'rectangle', label: 'Accent Card', desc: 'Framing box or banner' },
                  { type: 'circle', label: 'Spotlight Disc', desc: 'Circular badge shape' },
                  { type: 'line', label: 'Accent Rule', desc: 'Clean divider bar' },
                ] as Array<{ type: ShapeType; label: string; desc: string }>
              ).map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => onAddShape(item.type)}
                  className="p-3 rounded-xl border border-[#E2E6EC] hover:border-[#11141A] bg-[#F8F9FB] hover:bg-white text-left transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[#11141A]">{item.label}</div>
                  <div className="text-[11px] text-[#5E6673] mt-0.5 leading-snug">{item.desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PANEL 6: AI REMIX / ITERATIVE IMAGE EDIT */}
        {activeTool === 'remix' && (
          <div className="flex-1 overflow-y-auto studio-scrollbar p-4 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#11141A]">AI Artwork Remix</h2>
              <p className="text-xs text-[#5E6673] mt-0.5">
                Modify lighting, mood, or background scenery while keeping all your text and uploaded photos intact.
              </p>
            </div>

            <div>
              <label htmlFor="remix-input" className="block text-xs font-semibold text-[#11141A] mb-1.5">
                What would you like to change?
              </label>
              <textarea
                id="remix-input"
                rows={3}
                value={remixInput}
                onChange={(e) => setRemixInput(e.target.value)}
                placeholder="e.g., Shift lighting to golden sunset, make the background darker so white text pops..."
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#F8F9FB] focus:bg-white focus:border-[#2563EB] focus:outline-none p-3 text-xs text-[#11141A] resize-none"
              />
            </div>

            <div className="space-y-1">
              {[
                'Make the lighting more dramatic with warm coral rim light',
                'Clearer negative space on the left side for bold text',
                'Shift to moody midnight blue studio atmosphere',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRemixInput(preset)}
                  className="w-full text-left text-[11px] text-[#5E6673] hover:text-[#11141A] hover:bg-[#F4F5F7] px-2 py-1 rounded-md truncate cursor-pointer"
                >
                  Quick tweak: {preset}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={isGenerating || !remixInput.trim()}
              onClick={async () => {
                await onRemix(remixInput.trim());
                setRemixInput('');
              }}
              className="w-full py-2.5 px-4 rounded-lg bg-[#11141A] hover:bg-[#232833] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
              {isGenerating ? 'Remixing...' : 'Apply AI Remix'}
            </button>

            {project.baseImageHistory.length > 0 && (
              <div className="pt-4 border-t border-[#E2E6EC] space-y-2">
                <div className="text-xs font-semibold text-[#11141A]">
                  Artwork Versions ({project.baseImageHistory.length})
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {project.baseImageHistory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectHistoryImage(item.imageUrl, item.prompt)}
                      className={`aspect-video rounded-lg overflow-hidden border cursor-pointer ${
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
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PANEL 7: LAYERS STACK */}
        {activeTool === 'layers' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#E2E6EC]">
              <h2 className="font-display text-base font-bold text-[#11141A]">
                Layers ({project.layers.length})
              </h2>
              <p className="text-xs text-[#5E6673] mt-0.5">
                Top layers appear in front on your canvas.
              </p>
            </div>

            <div className="flex-1 overflow-y-auto studio-scrollbar p-3 space-y-1.5">
              {project.layers.length === 0 ? (
                <div className="text-center py-10 text-xs text-[#5E6673]">
                  No overlay layers yet. Add text, upload a photo, or insert graphic elements.
                </div>
              ) : (
                [...project.layers].reverse().map((layer) => {
                  const selected = selectedLayerId === layer.id;
                  return (
                    <div
                      key={layer.id}
                      onClick={() => onSelectLayer(layer.id)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border cursor-pointer transition-colors ${
                        selected
                          ? 'border-[#2563EB] bg-[#EFF6FF]'
                          : 'border-[#E2E6EC] hover:border-[#C5CCD8] bg-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#11141A] truncate">
                          {layer.name}
                        </div>
                        <div className="text-[10px] text-[#5E6673] capitalize">{layer.type}</div>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          title="Bring forward"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveLayerZ(layer.id, 'up');
                          }}
                          className="p-1 text-[#5E6673] hover:text-[#11141A] cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Send backward"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMoveLayerZ(layer.id, 'down');
                          }}
                          className="p-1 text-[#5E6673] hover:text-[#11141A] cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title={layer.visible ? 'Hide layer' : 'Show layer'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateLayer(layer.id, { visible: !layer.visible }, true);
                          }}
                          className="p-1 text-[#5E6673] hover:text-[#11141A] cursor-pointer"
                        >
                          {layer.visible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          title={layer.locked ? 'Unlock layer' : 'Lock layer'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateLayer(layer.id, { locked: !layer.locked }, true);
                          }}
                          className="p-1 text-[#5E6673] hover:text-[#11141A] cursor-pointer"
                        >
                          {layer.locked ? (
                            <Lock className="w-3.5 h-3.5" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          title="Delete layer"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteLayer(layer.id);
                          }}
                          className="p-1 text-[#5E6673] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
