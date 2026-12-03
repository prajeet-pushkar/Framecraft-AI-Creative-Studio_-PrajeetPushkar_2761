import { useCallback, useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { StudioSidebar } from './components/StudioSidebar';
import { CanvasStage } from './components/CanvasStage';
import { PropertiesInspector } from './components/PropertiesInspector';
import { TemplatesView } from './components/TemplatesView';
import { ProjectsView } from './components/ProjectsView';
import type {
  ActiveTool,
  ActiveView,
  CanvasLayer,
  DirectorModel,
  DirectPromptResult,
  FormatKey,
  ImageLayer,
  ImageModel,
  ShapeLayer,
  ShapeType,
  StarterTemplate,
  StudioProject,
  TextLayer,
  UploadedAsset,
} from './types/studio';
import {
  cloneLayers,
  getFormatPreset,
  STARTER_TEMPLATES,
  TEXT_STYLE_PRESETS,
} from './data/templates';
import {
  deleteProjectFromDb,
  deleteUploadFromDb,
  loadProjectsFromDb,
  loadUploadsFromDb,
  readFileAsUploadedAsset,
  saveProjectToDb,
  saveUploadToDb,
} from './utils/storage';
import { downloadProjectImage, renderProjectToDataUrl } from './utils/exportCanvas';
import { requestDirectPrompt, requestGenerateImage, requestRemixImage } from './utils/api';

function makeId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createProjectFromTemplate(template: StarterTemplate): StudioProject {
  return {
    id: makeId('proj'),
    title: template.title,
    format: template.category,
    aspectRatio: template.aspectRatio,
    width: template.width,
    height: template.height,
    backgroundColor: template.backgroundColor,
    baseImage: template.baseImage,
    baseImageHistory: template.baseImage
      ? [
          {
            id: makeId('hist'),
            imageUrl: template.baseImage,
            prompt: template.promptStarter || template.title,
            engineLabel: 'Template Art',
            createdAt: Date.now(),
          },
        ]
      : [],
    layers: cloneLayers(template.layers),
    lastPrompt: template.promptStarter,
    expandedPrompt: '',
    artDirectionNote: '',
    detectedBrand: '',
    imageModel: 'flux-schnell',
    directorModel: 'gemini-4-hydrogen',
    updatedAt: Date.now(),
  };
}

function createBlankProject(format: FormatKey): StudioProject {
  const preset = getFormatPreset(format);
  return {
    id: makeId('proj'),
    title: `Untitled ${preset.label}`,
    format: preset.key,
    aspectRatio: preset.aspectRatio,
    width: preset.width,
    height: preset.height,
    backgroundColor: '#161922',
    baseImage: null,
    baseImageHistory: [],
    layers: [],
    lastPrompt: '',
    expandedPrompt: '',
    artDirectionNote: '',
    detectedBrand: '',
    imageModel: 'flux-schnell',
    directorModel: 'gemini-4-hydrogen',
    updatedAt: Date.now(),
  };
}

function pickContrastInk(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#11141A' : '#FFFFFF';
}

function buildAutoCampaignLayers(
  direction: DirectPromptResult,
  canvasW: number,
  canvasH: number,
  format: FormatKey
): CanvasLayer[] {
  const layers: CanvasLayer[] = [];
  const isVertical = canvasH > canvasW;
  const isRight = direction.suggestedTextZone === 'right' && !isVertical;
  const isBottom = direction.suggestedTextZone === 'bottom';

  // 1. Subtle brand-tinted readability gradient scrim so headline copy stays crisp over photos
  if (!isRight) {
    const scrimLayer: ShapeLayer = isVertical || isBottom
      ? {
          id: makeId('shp'),
          type: 'shape',
          shapeType: 'scrim-bottom',
          name: 'Contrast Scrim',
          x: 0,
          y: isBottom ? Math.round(canvasH * 0.45) : 0,
          width: canvasW,
          height: isBottom ? Math.round(canvasH * 0.55) : Math.round(canvasH * 0.52),
          fill: direction.primaryColor || '#0D1310',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: 0,
          rotation: isBottom ? 0 : 180,
          opacity: 0.58,
          visible: true,
          locked: false,
        }
      : {
          id: makeId('shp'),
          type: 'shape',
          shapeType: 'scrim-left',
          name: 'Contrast Scrim',
          x: 0,
          y: 0,
          width: Math.round(canvasW * 0.62),
          height: canvasH,
          fill: direction.primaryColor || '#0D1310',
          stroke: 'transparent',
          strokeWidth: 0,
          borderRadius: 0,
          rotation: 0,
          opacity: 0.62,
          visible: true,
          locked: false,
        };
    layers.push(scrimLayer);
  }

  // Geometry calibrated cleanly to the active canvas dimensions
  const marginX = Math.round(canvasW * 0.06);
  const blockW = isVertical
    ? Math.round(canvasW * 0.86)
    : Math.round(canvasW * 0.48);
  const startX = isVertical
    ? Math.round((canvasW - blockW) / 2)
    : isRight
      ? Math.round(canvasW * 0.47)
      : marginX;

  let cursorY = isBottom
    ? Math.round(canvasH * 0.54)
    : isVertical
      ? Math.round(canvasH * 0.075)
      : Math.round(canvasH * 0.14);

  const align: 'left' | 'center' = isVertical ? 'center' : 'left';

  // 2. Crisp Brand Logo Layer (when a real company like Starbucks/Nike/Apple was detected)
  if (direction.brandLogoDataUrl) {
    const logoSize = isVertical ? 104 : 88;
    const logoX = isVertical ? Math.round((canvasW - logoSize) / 2) : startX;
    const logoLayer: ImageLayer = {
      id: makeId('logo'),
      type: 'image',
      name: `${direction.brandName || 'Brand'} Logo`,
      src: direction.brandLogoDataUrl,
      fit: 'contain',
      x: logoX,
      y: cursorY,
      width: logoSize,
      height: logoSize,
      borderRadius: Math.round(logoSize / 2),
      borderColor: '#FFFFFF',
      borderWidth: 3,
      shadowEnabled: true,
      flipX: false,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
    };
    layers.push(logoLayer);
    cursorY += logoSize + 24;
  } else if (direction.badge) {
    // Clean kicker/tag only when no brand logo occupies the top slot
    const badgeW = Math.min(blockW, Math.max(210, direction.badge.length * 18 + 44));
    const badgeLayer: TextLayer = {
      id: makeId('txt'),
      type: 'text',
      name: 'Campaign Tag',
      text: direction.badge,
      x: isVertical ? Math.round((canvasW - badgeW) / 2) : startX,
      y: cursorY,
      width: badgeW,
      height: 46,
      fontFamily: 'Montserrat',
      fontSize: 20,
      fontWeight: 800,
      color: pickContrastInk(direction.accentColor || '#FF4D2E'),
      backgroundColor: direction.accentColor || '#FF4D2E',
      backgroundPadding: 10,
      backgroundRadius: 6,
      strokeColor: 'transparent',
      strokeWidth: 0,
      shadowBlur: 10,
      shadowColor: 'rgba(0,0,0,0.28)',
      letterSpacing: 2,
      lineHeight: 1.1,
      align: 'center',
      textTransform: 'uppercase',
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
    };
    layers.push(badgeLayer);
    cursorY += 64;
  }

  // 3. Typography Style Pairing based on campaign vibe (luxury serif / modern sans / poster / creator)
  const headlineText = direction.headline.trim();
  const charCount = headlineText.length;
  let fontFamily = 'Montserrat';
  let fontWeight = 800;
  let strokeColor = 'transparent';
  let strokeWidth = 0;
  let letterSpacing = -1;
  let lineHeight = 1.04;
  let baseSize = isVertical ? 94 : format === 'ad-square' ? 76 : 86;

  if (direction.fontStyle === 'luxury-serif') {
    fontFamily = 'Playfair Display';
    fontWeight = 700;
    letterSpacing = -1;
    lineHeight = 1.05;
    baseSize = isVertical ? 92 : format === 'ad-square' ? 74 : 82;
  } else if (direction.fontStyle === 'condensed-poster') {
    fontFamily = 'Bebas Neue';
    fontWeight = 700;
    letterSpacing = 3;
    lineHeight = 0.96;
    baseSize = isVertical ? 116 : 96;
  } else if (direction.fontStyle === 'creator-impact') {
    fontFamily = 'Anton';
    fontWeight = 700;
    strokeColor = '#0B0E14';
    strokeWidth = 7;
    letterSpacing = 1;
    lineHeight = 1.0;
    baseSize = format === 'youtube' ? 96 : 84;
  }

  // Scale down smoothly for longer verbatim headlines so text never clips or collides
  const headlineSize =
    charCount > 32
      ? Math.round(baseSize * 0.72)
      : charCount > 20
        ? Math.round(baseSize * 0.84)
        : baseSize;

  const estimatedLines = Math.max(
    1,
    Math.min(4, Math.ceil((charCount * headlineSize * 0.54) / Math.max(240, blockW)))
  );
  const headlineBoxH = Math.round(estimatedLines * headlineSize * lineHeight + 24);

  const headlineLayer: TextLayer = {
    id: makeId('txt'),
    type: 'text',
    name: 'Main Headline',
    text: headlineText,
    x: startX,
    y: cursorY,
    width: blockW,
    height: headlineBoxH,
    fontFamily,
    fontSize: headlineSize,
    fontWeight,
    color: direction.textColor || '#FFFFFF',
    backgroundColor: 'transparent',
    backgroundPadding: 0,
    backgroundRadius: 0,
    strokeColor,
    strokeWidth,
    shadowBlur: 18,
    shadowColor: 'rgba(0,0,0,0.48)',
    letterSpacing,
    lineHeight,
    align,
    textTransform: direction.fontStyle === 'luxury-serif' ? 'none' : 'uppercase',
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
  };
  layers.push(headlineLayer);
  cursorY += headlineBoxH + 18;

  // 4. Supporting Text / Subheadline
  if (direction.subheadline.trim()) {
    const subSize = isVertical ? 30 : 25;
    const subLayer: TextLayer = {
      id: makeId('txt'),
      type: 'text',
      name: 'Supporting Text',
      text: direction.subheadline.trim(),
      x: startX,
      y: Math.min(cursorY, canvasH - 130),
      width: blockW,
      height: 112,
      fontFamily: 'Plus Jakarta Sans',
      fontSize: subSize,
      fontWeight: 500,
      color: '#F2E8D5',
      backgroundColor: 'transparent',
      backgroundPadding: 0,
      backgroundRadius: 0,
      strokeColor: 'transparent',
      strokeWidth: 0,
      shadowBlur: 10,
      shadowColor: 'rgba(0,0,0,0.52)',
      letterSpacing: 0,
      lineHeight: 1.38,
      align,
      textTransform: 'none',
      rotation: 0,
      opacity: 0.94,
      visible: true,
      locked: false,
    };
    layers.push(subLayer);
  }

  return layers;
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('studio');
  const [activeTool, setActiveTool] = useState<ActiveTool>('generate');

  const [project, setProject] = useState<StudioProject>(() =>
    createProjectFromTemplate(STARTER_TEMPLATES[0])
  );
  const [savedProjects, setSavedProjects] = useState<StudioProject[]>([]);
  const [uploads, setUploads] = useState<UploadedAsset[]>([]);

  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [historyPast, setHistoryPast] = useState<CanvasLayer[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<CanvasLayer[][]>([]);

  // Generator controls
  const [promptInput, setPromptInput] = useState(STARTER_TEMPLATES[0].promptStarter);
  const [styleMood, setStyleMood] = useState('Luxury Commercial Ad');
  const [smartDirectEnabled, setSmartDirectEnabled] = useState(true);
  const [autoAddCopy, setAutoAddCopy] = useState(true);
  const [replaceLayersOnGenerate, setReplaceLayersOnGenerate] = useState(true);
  const [referenceAssetId, setReferenceAssetId] = useState<string | null>(null);
  const [generationStatus, setGenerationStatus] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  // Load persisted projects & uploads on startup
  useEffect(() => {
    void (async () => {
      const [loadedProjects, loadedUploads] = await Promise.all([
        loadProjectsFromDb(),
        loadUploadsFromDb(),
      ]);
      // Migrate any legacy project imageModel strings cleanly
      const normalized = loadedProjects.map((p) => ({
        ...p,
        imageModel:
          p.imageModel === 'flux-schnell' ||
          p.imageModel === 'sd35-turbo' ||
          p.imageModel === 'flux-dev'
            ? p.imageModel
            : ('flux-schnell' as ImageModel),
      }));
      setSavedProjects(normalized);
      setUploads(loadedUploads);
    })();
  }, []);

  // Debounced auto-save active project to IndexedDB
  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        const previewUrl = await renderProjectToDataUrl(project, {
          format: 'jpeg',
          quality: 0.72,
          scale: Math.min(0.42, 480 / Math.max(project.width, project.height)),
          skipPhotoSlots: false,
        });
        const snapshot: StudioProject = {
          ...project,
          previewUrl,
          updatedAt: Date.now(),
        };
        await saveProjectToDb(snapshot);
        setSavedProjects((prev) => {
          const rest = prev.filter((p) => p.id !== snapshot.id);
          return [snapshot, ...rest];
        });
      } catch {
        // Ignore transient preview render skips during rapid edits
      }
    }, 900);

    return () => window.clearTimeout(timer);
  }, [project]);

  const commitLayers = useCallback((nextLayers: CanvasLayer[], pushHistory = true) => {
    setProject((prev) => {
      if (pushHistory) {
        setHistoryPast((past) => [...past.slice(-29), cloneLayers(prev.layers)]);
        setHistoryFuture([]);
      }
      return {
        ...prev,
        layers: nextLayers,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleUpdateLayer = useCallback(
    (id: string, patch: Partial<CanvasLayer>, commitHistory = false) => {
      setProject((prev) => {
        if (commitHistory) {
          setHistoryPast((past) => [...past.slice(-29), cloneLayers(prev.layers)]);
          setHistoryFuture([]);
        }
        return {
          ...prev,
          layers: prev.layers.map((layer) =>
            layer.id === id ? ({ ...layer, ...patch } as CanvasLayer) : layer
          ),
          updatedAt: Date.now(),
        };
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setProject((curr) => {
        setHistoryFuture((future) => [cloneLayers(curr.layers), ...future.slice(0, 29)]);
        return { ...curr, layers: previous, updatedAt: Date.now() };
      });
      return past.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistoryFuture((future) => {
      if (future.length === 0) return future;
      const next = future[0];
      setProject((curr) => {
        setHistoryPast((past) => [...past.slice(-29), cloneLayers(curr.layers)]);
        return { ...curr, layers: next, updatedAt: Date.now() };
      });
      return future.slice(1);
    });
  }, []);

  const handleDeleteLayer = useCallback(
    (id: string) => {
      commitLayers(project.layers.filter((l) => l.id !== id));
      if (selectedLayerId === id) setSelectedLayerId(null);
    },
    [commitLayers, project.layers, selectedLayerId]
  );

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      const target = project.layers.find((l) => l.id === id);
      if (!target) return;
      const copy: CanvasLayer = {
        ...target,
        id: makeId(target.type),
        name: `${target.name} Copy`,
        x: target.x + 28,
        y: target.y + 28,
      };
      commitLayers([...project.layers, copy]);
      setSelectedLayerId(copy.id);
    },
    [commitLayers, project.layers]
  );

  const handleMoveLayerZ = useCallback(
    (id: string, direction: 'up' | 'down') => {
      const idx = project.layers.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= project.layers.length) return;
      const next = [...project.layers];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      commitLayers(next);
    },
    [commitLayers, project.layers]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (mod && e.key.toLowerCase() === 'd' && selectedLayerId) {
        e.preventDefault();
        handleDuplicateLayer(selectedLayerId);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedLayerId) {
        e.preventDefault();
        handleDeleteLayer(selectedLayerId);
        return;
      }

      if (
        selectedLayerId &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        const layer = project.layers.find((l) => l.id === selectedLayerId);
        if (!layer || layer.locked) return;
        e.preventDefault();
        const step = e.shiftKey ? 12 : 3;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        handleUpdateLayer(layer.id, { x: layer.x + dx, y: layer.y + dy }, true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedLayerId,
    project.layers,
    handleUndo,
    handleRedo,
    handleDeleteLayer,
    handleDuplicateLayer,
    handleUpdateLayer,
  ]);

  // Upload files into library
  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    const added: UploadedAsset[] = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const asset = await readFileAsUploadedAsset(file);
        await saveUploadToDb(asset);
        added.push(asset);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to upload image.');
      }
    }
    if (added.length > 0) {
      setUploads((prev) => [...added, ...prev]);
      if (activeTool === 'generate') {
        setReferenceAssetId(added[0].id);
      }
      showToast(`Uploaded ${added.length} image${added.length > 1 ? 's' : ''} to library.`);
    }
  };

  const handleAddUploadToCanvas = (asset: UploadedAsset) => {
    const maxDim = Math.round(Math.min(project.width, project.height) * 0.62);
    const ratio = asset.width / Math.max(1, asset.height);
    const w = ratio >= 1 ? maxDim : Math.round(maxDim * ratio);
    const h = ratio >= 1 ? Math.round(maxDim / ratio) : maxDim;

    const imgLayer: ImageLayer = {
      id: makeId('img'),
      type: 'image',
      name: asset.name.replace(/\.[^.]+$/, ''),
      src: asset.dataUrl,
      fit: 'cover',
      x: Math.round((project.width - w) / 2),
      y: Math.round((project.height - h) / 2),
      width: w,
      height: h,
      borderRadius: 20,
      borderColor: '#FFFFFF',
      borderWidth: project.format === 'youtube' ? 8 : 0,
      shadowEnabled: true,
      flipX: false,
      rotation: 0,
      opacity: 1,
      visible: true,
      locked: false,
    };
    commitLayers([...project.layers, imgLayer]);
    setSelectedLayerId(imgLayer.id);
    showToast('Photo placed on canvas — drag or style border in the inspector.');
  };

  const handleUploadIntoPhotoSlot = async (slotId: string, file: File) => {
    try {
      const asset = await readFileAsUploadedAsset(file);
      await saveUploadToDb(asset);
      setUploads((prev) => [asset, ...prev]);

      const slot = project.layers.find((l) => l.id === slotId);
      if (!slot) return;

      const replacement: ImageLayer = {
        id: makeId('img'),
        type: 'image',
        name: asset.name.replace(/\.[^.]+$/, ''),
        src: asset.dataUrl,
        fit: 'cover',
        x: slot.x,
        y: slot.y,
        width: slot.width,
        height: slot.height,
        borderRadius: slot.type === 'shape' ? slot.borderRadius : 20,
        borderColor: '#FFFFFF',
        borderWidth: 8,
        shadowEnabled: true,
        flipX: false,
        rotation: slot.rotation,
        opacity: 1,
        visible: true,
        locked: false,
      };

      const nextLayers = project.layers.map((l) => (l.id === slotId ? replacement : l));
      commitLayers(nextLayers);
      setSelectedLayerId(replacement.id);
      showToast('Photo dropped into slot.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const handleReplaceImageLayer = async (layerId: string, file: File) => {
    try {
      const asset = await readFileAsUploadedAsset(file);
      await saveUploadToDb(asset);
      setUploads((prev) => [asset, ...prev]);
      handleUpdateLayer(
        layerId,
        { src: asset.dataUrl, name: asset.name.replace(/\.[^.]+$/, '') },
        true
      );
      showToast('Photo replaced.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not replace image.');
    }
  };

  const handleAddTextPreset = (presetId: string) => {
    const preset = TEXT_STYLE_PRESETS.find((p) => p.id === presetId) ?? TEXT_STYLE_PRESETS[0];
    const w = Math.round(project.width * 0.54);
    const h = preset.layer.backgroundColor !== 'transparent' ? 84 : 210;
    const newLayer: TextLayer = {
      ...preset.layer,
      id: makeId('txt'),
      x: Math.round((project.width - w) / 2),
      y: Math.round((project.height - h) / 2),
      width: w,
      height: h,
    };
    commitLayers([...project.layers, newLayer]);
    setSelectedLayerId(newLayer.id);
  };

  const handleAddShape = (shapeType: ShapeType) => {
    let w = 260;
    let h = 160;
    let x = Math.round((project.width - w) / 2);
    let y = Math.round((project.height - h) / 2);
    let fill = '#FF4D2E';
    let stroke = 'transparent';
    let strokeWidth = 0;
    let borderRadius = 16;
    let name = 'Shape';
    let slotLabel: string | undefined;

    if (shapeType === 'scrim-bottom') {
      x = 0;
      y = Math.round(project.height * 0.65);
      w = project.width;
      h = Math.round(project.height * 0.35);
      fill = '#0B0E14';
      borderRadius = 0;
      name = 'Bottom Contrast Scrim';
    } else if (shapeType === 'scrim-left') {
      x = 0;
      y = 0;
      w = Math.round(project.width * 0.55);
      h = project.height;
      fill = '#0B0E14';
      borderRadius = 0;
      name = 'Left Contrast Scrim';
    } else if (shapeType === 'photo-slot') {
      w = Math.round(project.width * 0.34);
      h = Math.round(project.height * 0.68);
      x = Math.round(project.width * 0.6);
      y = Math.round((project.height - h) / 2);
      fill = 'rgba(17, 20, 26, 0.45)';
      stroke = '#FFFFFF';
      strokeWidth = 5;
      borderRadius = 24;
      name = 'Photo Drop Slot';
      slotLabel = 'Upload Your Photo';
    } else if (shapeType === 'arrow') {
      w = 220;
      h = 84;
      fill = '#FACC15';
      stroke = '#11141A';
      strokeWidth = 4;
      name = 'Pointer Arrow';
    } else if (shapeType === 'starburst') {
      w = 220;
      h = 220;
      fill = '#FF4D2E';
      stroke = '#FFFFFF';
      strokeWidth = 4;
      name = 'Promo Burst';
    } else if (shapeType === 'circle') {
      w = 220;
      h = 220;
      fill = '#2563EB';
      name = 'Spotlight Disc';
    } else if (shapeType === 'line') {
      w = Math.round(project.width * 0.45);
      h = 8;
      fill = '#FF4D2E';
      name = 'Accent Rule';
    }

    const shape: ShapeLayer = {
      id: makeId('shp'),
      type: 'shape',
      shapeType,
      name,
      slotLabel,
      x,
      y,
      width: w,
      height: h,
      fill,
      stroke,
      strokeWidth,
      borderRadius,
      rotation: 0,
      opacity: shapeType.startsWith('scrim') ? 0.82 : 1,
      visible: true,
      locked: false,
    };

    const next = shapeType.startsWith('scrim')
      ? [shape, ...project.layers]
      : [...project.layers, shape];
    commitLayers(next);
    setSelectedLayerId(shape.id);
  };

  // Enhance prompt only (Gemini Smart Art Director)
  const handleEnhanceOnly = async () => {
    if (!promptInput.trim()) return;
    setGenerationError(null);
    setGenerationStatus('Directing composition & brand palette with Gemini...');
    try {
      const refAsset = uploads.find((u) => u.id === referenceAssetId);
      const directed = await requestDirectPrompt({
        prompt: promptInput.trim(),
        format: project.format,
        stylePreset: styleMood,
        directorModel: project.directorModel,
        referenceImage: refAsset?.dataUrl ?? null,
      });
      setPromptInput(directed.expandedPrompt);
      setProject((prev) => ({
        ...prev,
        expandedPrompt: directed.expandedPrompt,
        artDirectionNote: directed.artDirectionNote,
        detectedBrand: directed.brandName || prev.detectedBrand,
      }));
      showToast(
        directed.brandName
          ? `Enhanced prompt with ${directed.brandName} brand direction.`
          : 'Prompt enhanced with commercial studio direction.'
      );
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : 'Prompt enhancement failed.');
    } finally {
      setGenerationStatus(null);
    }
  };

  // Full Photorealistic Generation Flow (Brand/Copy Director -> Free Diffusion -> Clean Slate Composition)
  const handleGenerate = async (overrideModel?: ImageModel) => {
    if (!promptInput.trim()) return;
    const modelToUse = overrideModel ?? project.imageModel;
    setGenerationError(null);
    setFallbackNotice(null);

    try {
      const refAsset = uploads.find((u) => u.id === referenceAssetId) ?? null;
      let finalPrompt = promptInput.trim();
      let negativePrompt: string | undefined;
      let direction: DirectPromptResult | null = null;

      if (smartDirectEnabled) {
        setGenerationStatus(
          refAsset
            ? 'Analyzing your photo & brand direction with Gemini...'
            : 'Analyzing brief, brand palette & copy with Gemini...'
        );
        direction = await requestDirectPrompt({
          prompt: promptInput.trim(),
          format: project.format,
          stylePreset: styleMood,
          directorModel: project.directorModel,
          referenceImage: refAsset?.dataUrl ?? null,
        });
        finalPrompt = direction.expandedPrompt;
        negativePrompt = direction.negativePrompt;
      }

      setGenerationStatus(
        modelToUse === 'sd35-turbo'
          ? 'Rendering photorealistic image with SD 3.5 Turbo...'
          : modelToUse === 'flux-dev'
            ? 'Rendering high-detail studio photo with FLUX.1 Dev...'
            : 'Rendering photorealistic studio photo with FLUX.1 Schnell...'
      );

      const generated = await requestGenerateImage({
        prompt: finalPrompt,
        negativePrompt,
        format: project.format,
        width: project.width,
        height: project.height,
        imageModel: modelToUse,
        directorModel: project.directorModel,
        primaryColor: direction?.primaryColor,
        accentColor: direction?.accentColor,
      });

      if (generated.fallbackNotice) {
        setFallbackNotice(generated.fallbackNotice);
      }

      setProject((prev) => {
        setHistoryPast((past) => [...past.slice(-29), cloneLayers(prev.layers)]);
        setHistoryFuture([]);

        // Clean-slate fix: replace ALL old starter template & AI layers by default!
        let nextLayers: CanvasLayer[] = replaceLayersOnGenerate ? [] : [...prev.layers];

        if (autoAddCopy && direction) {
          const freshCampaignLayers = buildAutoCampaignLayers(
            direction,
            prev.width,
            prev.height,
            prev.format
          );
          nextLayers = replaceLayersOnGenerate
            ? freshCampaignLayers
            : [...nextLayers, ...freshCampaignLayers];
        }

        // If user attached a personal/product photo, place it neatly opposite the text zone!
        if (refAsset) {
          const alreadyPlaced = nextLayers.some(
            (l) => l.type === 'image' && l.src === refAsset.dataUrl
          );
          if (!alreadyPlaced) {
            const slotW = Math.round(prev.width * (prev.width > prev.height ? 0.34 : 0.54));
            const slotH = Math.round(prev.height * (prev.width > prev.height ? 0.76 : 0.4));
            const textOnRight = direction?.suggestedTextZone === 'right';
            const placeX =
              prev.width > prev.height
                ? textOnRight
                  ? Math.round(prev.width * 0.06)
                  : Math.round(prev.width * 0.6)
                : Math.round((prev.width - slotW) / 2);
            const placeY =
              prev.width > prev.height
                ? Math.round((prev.height - slotH) / 2)
                : Math.round(prev.height * 0.52);

            const subjectLayer: ImageLayer = {
              id: makeId('img'),
              type: 'image',
              name: refAsset.name.replace(/\.[^.]+$/, ''),
              src: refAsset.dataUrl,
              fit: 'cover',
              x: placeX,
              y: placeY,
              width: slotW,
              height: slotH,
              borderRadius: 24,
              borderColor: '#FFFFFF',
              borderWidth: prev.format === 'youtube' ? 8 : 4,
              shadowEnabled: true,
              flipX: false,
              rotation: 0,
              opacity: 1,
              visible: true,
              locked: false,
            };
            nextLayers = [subjectLayer, ...nextLayers];
          }
        }

        const historyEntry = {
          id: makeId('hist'),
          imageUrl: generated.imageDataUrl,
          prompt: finalPrompt,
          engineLabel: generated.engineLabel,
          createdAt: Date.now(),
        };

        // Give the project a crisp smart title if it was still a default template or untitled
        const isDefaultTitle =
          prev.title.startsWith('Untitled') ||
          STARTER_TEMPLATES.some((t) => t.title === prev.title);
        const nextTitle =
          isDefaultTitle && direction
            ? direction.brandName
              ? `${direction.brandName} — ${direction.headline.slice(0, 28)}`
              : direction.headline.slice(0, 36)
            : prev.title;

        return {
          ...prev,
          title: nextTitle,
          backgroundColor: direction?.primaryColor || prev.backgroundColor,
          baseImage: generated.imageDataUrl,
          baseImageHistory: [historyEntry, ...prev.baseImageHistory.slice(0, 9)],
          layers: nextLayers,
          lastPrompt: promptInput.trim(),
          expandedPrompt: finalPrompt,
          artDirectionNote: direction?.artDirectionNote ?? prev.artDirectionNote,
          detectedBrand: direction?.brandName || '',
          imageModel: generated.modelUsed,
          updatedAt: Date.now(),
        };
      });

      setSelectedLayerId(null);
      showToast(
        direction?.brandName
          ? `Generated ${direction.brandName} campaign with ${generated.engineLabel}.`
          : `Generated photorealistic artwork with ${generated.engineLabel}.`
      );
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGenerationStatus(null);
    }
  };

  // Iterative AI Remix (keeps all user layers intact)
  const handleRemix = async (instruction: string) => {
    setGenerationError(null);
    setFallbackNotice(null);
    setGenerationStatus('Remixing studio photograph while preserving your layers...');
    try {
      const remixed = await requestRemixImage({
        basePrompt: project.expandedPrompt || project.lastPrompt || project.title,
        editInstruction: instruction,
        format: project.format,
        width: project.width,
        height: project.height,
        imageModel: project.imageModel,
        directorModel: project.directorModel,
        currentImageDataUrl: project.baseImage?.startsWith('data:image/')
          ? project.baseImage
          : null,
        primaryColor: project.backgroundColor,
      });

      if (remixed.fallbackNotice) {
        setFallbackNotice(remixed.fallbackNotice);
      }

      const historyEntry = {
        id: makeId('hist'),
        imageUrl: remixed.imageDataUrl,
        prompt: remixed.updatedPrompt,
        engineLabel: `Remix · ${remixed.engineLabel}`,
        createdAt: Date.now(),
      };

      setProject((prev) => ({
        ...prev,
        baseImage: remixed.imageDataUrl,
        baseImageHistory: [historyEntry, ...prev.baseImageHistory.slice(0, 9)],
        expandedPrompt: remixed.updatedPrompt,
        updatedAt: Date.now(),
      }));
      showToast('Photo remixed — all your text, logo, and uploaded layers stayed intact.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Remix failed.';
      setGenerationError(msg);
      showToast(msg);
    } finally {
      setGenerationStatus(null);
    }
  };

  // Smart format switcher that proportionally rescales & clamps layers inside the new canvas bounds
  const handleChangeFormat = (format: FormatKey) => {
    const preset = getFormatPreset(format);
    setProject((prev) => {
      if (prev.width === preset.width && prev.height === preset.height) {
        return { ...prev, format: preset.key, aspectRatio: preset.aspectRatio };
      }

      const scaleX = preset.width / Math.max(1, prev.width);
      const scaleY = preset.height / Math.max(1, prev.height);
      const uniformScale = Math.min(scaleX, scaleY);

      const rescaledLayers = prev.layers.map((layer) => {
        if (layer.type === 'shape' && layer.shapeType === 'scrim-bottom') {
          return {
            ...layer,
            x: 0,
            y: Math.round(layer.y * scaleY),
            width: preset.width,
            height: Math.round(layer.height * scaleY),
          };
        }
        if (layer.type === 'shape' && layer.shapeType === 'scrim-left') {
          return {
            ...layer,
            x: 0,
            y: 0,
            width: Math.round(layer.width * scaleX),
            height: preset.height,
          };
        }

        const nextW = Math.min(preset.width - 40, Math.max(48, Math.round(layer.width * scaleX)));
        const nextH = Math.min(preset.height - 40, Math.max(36, Math.round(layer.height * scaleY)));
        const nextX = Math.max(
          20,
          Math.min(preset.width - nextW - 20, Math.round(layer.x * scaleX))
        );
        const nextY = Math.max(
          20,
          Math.min(preset.height - nextH - 20, Math.round(layer.y * scaleY))
        );

        if (layer.type === 'text') {
          return {
            ...layer,
            x: nextX,
            y: nextY,
            width: nextW,
            height: nextH,
            fontSize: Math.max(16, Math.round(layer.fontSize * uniformScale)),
          };
        }

        return {
          ...layer,
          x: nextX,
          y: nextY,
          width: nextW,
          height: nextH,
        };
      });

      return {
        ...prev,
        format: preset.key,
        aspectRatio: preset.aspectRatio,
        width: preset.width,
        height: preset.height,
        layers: rescaledLayers,
        updatedAt: Date.now(),
      };
    });
  };

  const handleApplyTemplate = (template: StarterTemplate) => {
    const nextProject = createProjectFromTemplate(template);
    setProject(nextProject);
    setPromptInput(template.promptStarter);
    setSelectedLayerId(null);
    setHistoryPast([]);
    setHistoryFuture([]);
    setActiveView('studio');
    showToast(`Loaded "${template.title}" template.`);
  };

  const handleExport = async (options: {
    format: 'png' | 'jpeg';
    quality: number;
    scale: number;
  }) => {
    setIsExporting(true);
    try {
      await downloadProjectImage(project, options);
      showToast(
        `Downloaded ${project.width * options.scale}×${project.height * options.scale} ${options.format.toUpperCase()} to your device.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not export image.');
    } finally {
      setIsExporting(false);
    }
  };

  const selectedLayer = project.layers.find((l) => l.id === selectedLayerId) ?? null;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F4F5F7] text-[#11141A]">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        project={project}
        onExport={handleExport}
        isExporting={isExporting}
      />

      {activeView === 'studio' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <StudioSidebar
            activeTool={activeTool}
            onChangeTool={setActiveTool}
            project={project}
            selectedLayerId={selectedLayerId}
            onSelectLayer={setSelectedLayerId}
            promptInput={promptInput}
            onChangePromptInput={setPromptInput}
            styleMood={styleMood}
            onChangeStyleMood={setStyleMood}
            smartDirectEnabled={smartDirectEnabled}
            onToggleSmartDirect={setSmartDirectEnabled}
            autoAddCopy={autoAddCopy}
            onToggleAutoAddCopy={setAutoAddCopy}
            replaceLayersOnGenerate={replaceLayersOnGenerate}
            onToggleReplaceLayers={setReplaceLayersOnGenerate}
            referenceAssetId={referenceAssetId}
            onSelectReferenceAsset={setReferenceAssetId}
            onChangeFormat={handleChangeFormat}
            onChangeImageModel={(model) =>
              setProject((prev) => ({ ...prev, imageModel: model }))
            }
            onChangeDirectorModel={(model: DirectorModel) =>
              setProject((prev) => ({ ...prev, directorModel: model }))
            }
            onGenerate={handleGenerate}
            onEnhanceOnly={handleEnhanceOnly}
            isGenerating={generationStatus !== null}
            generationError={generationError}
            fallbackNotice={fallbackNotice}
            onRemix={handleRemix}
            onSelectHistoryImage={(imageUrl, prompt) =>
              setProject((prev) => ({ ...prev, baseImage: imageUrl, expandedPrompt: prompt }))
            }
            onApplyTemplate={handleApplyTemplate}
            uploads={uploads}
            onUploadFiles={handleUploadFiles}
            onAddUploadToCanvas={handleAddUploadToCanvas}
            onDeleteUpload={async (id) => {
              await deleteUploadFromDb(id);
              setUploads((prev) => prev.filter((u) => u.id !== id));
              if (referenceAssetId === id) setReferenceAssetId(null);
            }}
            onAddTextPreset={handleAddTextPreset}
            onAddShape={handleAddShape}
            onUpdateLayer={handleUpdateLayer}
            onMoveLayerZ={handleMoveLayerZ}
            onDeleteLayer={handleDeleteLayer}
          />

          <CanvasStage
            project={project}
            selectedLayerId={selectedLayerId}
            onSelectLayer={setSelectedLayerId}
            onUpdateLayer={handleUpdateLayer}
            onUpdateTitle={(title) =>
              setProject((prev) => ({ ...prev, title, updatedAt: Date.now() }))
            }
            onUploadIntoPhotoSlot={handleUploadIntoPhotoSlot}
            canUndo={historyPast.length > 0}
            canRedo={historyFuture.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            generationStatus={generationStatus}
          />

          <PropertiesInspector
            project={project}
            selectedLayer={selectedLayer}
            onUpdateLayer={handleUpdateLayer}
            onDeleteLayer={handleDeleteLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onMoveLayerZ={handleMoveLayerZ}
            onChangeFormat={handleChangeFormat}
            onChangeBackgroundColor={(color) =>
              setProject((prev) => ({ ...prev, backgroundColor: color, updatedAt: Date.now() }))
            }
            onSelectHistoryImage={(imageUrl, prompt) =>
              setProject((prev) => ({ ...prev, baseImage: imageUrl, expandedPrompt: prompt }))
            }
            onClearBaseImage={() =>
              setProject((prev) => ({ ...prev, baseImage: null, updatedAt: Date.now() }))
            }
            onUploadIntoPhotoSlot={handleUploadIntoPhotoSlot}
            onReplaceImageLayer={handleReplaceImageLayer}
          />
        </div>
      )}

      {activeView === 'templates' && (
        <TemplatesView onSelectTemplate={handleApplyTemplate} />
      )}

      {activeView === 'projects' && (
        <ProjectsView
          projects={savedProjects}
          currentProjectId={project.id}
          onOpenProject={(proj) => {
            setProject(proj);
            setPromptInput(proj.lastPrompt || '');
            setSelectedLayerId(null);
            setHistoryPast([]);
            setHistoryFuture([]);
            setActiveView('studio');
          }}
          onCreateBlankProject={(format) => {
            const next = createBlankProject(format);
            setProject(next);
            setPromptInput('');
            setSelectedLayerId(null);
            setHistoryPast([]);
            setHistoryFuture([]);
            setActiveView('studio');
            setActiveTool('generate');
          }}
          onDuplicateProject={async (proj) => {
            const copy: StudioProject = {
              ...proj,
              id: makeId('proj'),
              title: `${proj.title} Copy`,
              layers: cloneLayers(proj.layers),
              updatedAt: Date.now(),
            };
            await saveProjectToDb(copy);
            setSavedProjects((prev) => [copy, ...prev]);
            showToast(`Duplicated "${proj.title}".`);
          }}
          onDeleteProject={async (id) => {
            await deleteProjectFromDb(id);
            setSavedProjects((prev) => prev.filter((p) => p.id !== id));
            showToast('Project deleted.');
          }}
          onDownloadProject={async (proj) => {
            try {
              await downloadProjectImage(proj, { format: 'png', quality: 1, scale: 1 });
              showToast(`Downloaded "${proj.title}" as PNG.`);
            } catch {
              showToast('Could not export project.');
            }
          }}
        />
      )}

      {/* Non-blocking completion toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-[#11141A] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg border border-white/10"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
