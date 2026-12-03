export type FormatKey = 'youtube' | 'poster' | 'ad-square' | 'ad-story' | 'blank';

export type ImageModel = 'flux-schnell' | 'sd35-turbo' | 'flux-dev';

export type DirectorModel = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export type FontStyle = 'luxury-serif' | 'modern-sans' | 'condensed-poster' | 'creator-impact';

export type ActiveView = 'studio' | 'templates' | 'projects';

export type ActiveTool =
  | 'generate'
  | 'templates'
  | 'uploads'
  | 'text'
  | 'elements'
  | 'remix'
  | 'layers';

export type ShapeType =
  | 'rectangle'
  | 'circle'
  | 'arrow'
  | 'starburst'
  | 'scrim-bottom'
  | 'scrim-left'
  | 'line'
  | 'photo-slot';

export interface BaseLayer {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  backgroundColor: string;
  backgroundPadding: number;
  backgroundRadius: number;
  strokeColor: string;
  strokeWidth: number;
  shadowBlur: number;
  shadowColor: string;
  letterSpacing: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  textTransform: 'none' | 'uppercase';
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  src: string;
  fit: 'cover' | 'contain';
  borderRadius: number;
  borderColor: string;
  borderWidth: number;
  shadowEnabled: boolean;
  flipX: boolean;
}

export interface ShapeLayer extends BaseLayer {
  type: 'shape';
  shapeType: ShapeType;
  fill: string;
  stroke: string;
  strokeWidth: number;
  borderRadius: number;
  slotLabel?: string;
}

export type CanvasLayer = TextLayer | ImageLayer | ShapeLayer;

export interface GenerationHistoryItem {
  id: string;
  imageUrl: string;
  prompt: string;
  engineLabel: string;
  createdAt: number;
}

export interface StudioProject {
  id: string;
  title: string;
  format: FormatKey;
  aspectRatio: string;
  width: number;
  height: number;
  backgroundColor: string;
  baseImage: string | null;
  baseImageHistory: GenerationHistoryItem[];
  layers: CanvasLayer[];
  lastPrompt: string;
  expandedPrompt: string;
  artDirectionNote: string;
  detectedBrand?: string;
  imageModel: ImageModel;
  directorModel: DirectorModel;
  updatedAt: number;
  previewUrl?: string;
}

export interface UploadedAsset {
  id: string;
  name: string;
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  createdAt: number;
}

export interface FormatPreset {
  key: FormatKey;
  label: string;
  shortLabel: string;
  aspectRatio: string;
  width: number;
  height: number;
  description: string;
}

export interface StarterTemplate {
  id: string;
  title: string;
  category: FormatKey;
  categoryLabel: string;
  description: string;
  aspectRatio: string;
  width: number;
  height: number;
  backgroundColor: string;
  baseImage: string | null;
  hasPhotoSlot?: boolean;
  promptStarter: string;
  layers: CanvasLayer[];
}

export interface DirectPromptResult {
  expandedPrompt: string;
  negativePrompt: string;
  headline: string;
  subheadline: string;
  badge: string;
  brandName: string;
  brandDomain: string;
  brandLogoDataUrl: string | null;
  primaryColor: string;
  accentColor: string;
  textColor: string;
  fontStyle: FontStyle;
  suggestedTextZone: 'left' | 'right' | 'top' | 'bottom';
  artDirectionNote: string;
  directorModelUsed: DirectorModel;
}
