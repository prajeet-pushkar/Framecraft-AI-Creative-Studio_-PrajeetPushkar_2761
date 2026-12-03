import type { DirectorModel, DirectPromptResult, FormatKey, ImageModel } from '../types/studio';

async function parseJsonSafe<T>(res: Response, fallbackError: string): Promise<T> {
  const raw = await res.text();
  let parsed: unknown = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    // Non-JSON response (e.g. HTML gateway timeout page)
    if (!res.ok) {
      throw new Error(
        res.status === 504 || res.status === 502 || res.status === 503
          ? 'The image generator took too long or is temporarily busy. Please try again in a few seconds.'
          : `${fallbackError} (HTTP ${res.status})`
      );
    }
    throw new Error(fallbackError);
  }

  if (!res.ok) {
    const serverErr =
      parsed && typeof parsed === 'object' && 'error' in parsed && typeof parsed.error === 'string'
        ? parsed.error
        : fallbackError;
    throw new Error(serverErr);
  }

  return parsed as T;
}

export async function requestDirectPrompt(payload: {
  prompt: string;
  format: FormatKey;
  stylePreset: string;
  directorModel: DirectorModel;
  referenceImage?: string | null;
}): Promise<DirectPromptResult> {
  const res = await fetch('/api/direct-prompt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonSafe<DirectPromptResult>(res, 'Could not direct prompt with Gemini.');
}

export async function requestGenerateImage(payload: {
  prompt: string;
  negativePrompt?: string;
  format: FormatKey;
  width: number;
  height: number;
  imageModel: ImageModel;
  directorModel: DirectorModel;
  seed?: number;
  primaryColor?: string;
  accentColor?: string;
}): Promise<{
  imageDataUrl: string;
  seed: number;
  modelUsed: ImageModel;
  engineLabel: string;
  fallbackNotice?: string;
}> {
  const res = await fetch('/api/generate-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonSafe(res, 'Image generation failed.');
}

export async function requestRemixImage(payload: {
  basePrompt: string;
  editInstruction: string;
  format: FormatKey;
  width: number;
  height: number;
  imageModel: ImageModel;
  directorModel: DirectorModel;
  currentImageDataUrl?: string | null;
  primaryColor?: string;
  accentColor?: string;
}): Promise<{
  imageDataUrl: string;
  updatedPrompt: string;
  seed: number;
  modelUsed: ImageModel;
  engineLabel: string;
  fallbackNotice?: string;
}> {
  const res = await fetch('/api/remix-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonSafe(res, 'Artwork remix failed.');
}
