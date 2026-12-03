import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '25mb' }));

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

type FormatKey = 'youtube' | 'poster' | 'ad-square' | 'ad-story' | 'blank';
type DirectorModel = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
type ImageModel = 'flux-schnell' | 'sd35-turbo' | 'flux-dev';
type FontStyle = 'luxury-serif' | 'modern-sans' | 'condensed-poster' | 'creator-impact';

const FORMAT_PLAYBOOKS: Record<FormatKey, string> = {
  youtube:
    'YouTube Thumbnail (16:9 landscape). High click-through visual punch, dramatic studio rim lighting, vivid focal subject positioned cleanly on one side, generous uncluttered negative space on the opposite side for bold headline text, shallow depth of field, 8k commercial photography. Never render any text, letters, or watermarks inside the photograph.',
  poster:
    'Editorial Event / Print Poster (3:4 portrait). Iconic visual poster photography, dramatic architectural lighting and rich atmosphere, focal subject framed in the lower two-thirds, generous clean upper negative space for poster typography. Never render any text, letters, or watermarks inside the photograph.',
  'ad-square':
    'Square Commercial Product Advertisement (1:1). Authentic international luxury commercial studio product photography, tactile textures, natural reflections, condensation or dramatic studio highlights, hero product placed cleanly on the center-right or lower-right, smooth uncluttered studio gradient negative space on the left for brand headline typography. Never render any text, gibberish words, or watermarks inside the photograph.',
  'ad-story':
    'Vertical Social Story / Reel Advertisement (9:16). Editorial vertical commercial product photography, hero subject framed cleanly in the middle-to-lower zone, smooth sunlit or moody atmospheric negative space in the upper third for headline copy. Never render any text, buttons, or watermarks inside the photograph.',
  blank:
    'Custom Commercial Studio Photography. Cohesive art direction with strong focal hierarchy, studio lighting, rich realistic textures, and clean negative space ready for custom graphic overlays. Never render any text, letters, or watermarks inside the photograph.',
};

const DEFAULT_NEGATIVE_PROMPT =
  'text, letters, words, typography, watermark, signature, blurry, low quality, cartoon, flat vector, clip art, ugly, deformed, distorted, cluttered background, oversaturated';

const HF_REPO_MAP: Record<ImageModel, { repo: string; label: string; steps: number }> = {
  'flux-schnell': {
    repo: 'black-forest-labs/FLUX.1-schnell',
    label: 'FLUX.1 Schnell (HF Official)',
    steps: 4,
  },
  'sd35-turbo': {
    repo: 'stabilityai/stable-diffusion-3.5-large-turbo',
    label: 'SD 3.5 Large Turbo (HF Official)',
    steps: 4,
  },
  'flux-dev': {
    repo: 'black-forest-labs/FLUX.1-dev',
    label: 'FLUX.1 Dev (HF Official)',
    steps: 24,
  },
};

function sanitizeDirectorModel(model: unknown): DirectorModel {
  return model === 'gemini-3.1-flash-lite' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
}

function sanitizeImageModel(model: unknown): ImageModel {
  if (model === 'sd35-turbo' || model === 'flux-dev') return model;
  return 'flux-schnell';
}

function sanitizeFormat(format: unknown): FormatKey {
  if (
    format === 'youtube' ||
    format === 'poster' ||
    format === 'ad-square' ||
    format === 'ad-story' ||
    format === 'blank'
  ) {
    return format;
  }
  return 'youtube';
}

function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /503|429|UNAVAILABLE|high demand|overloaded|timeout|ECONNRESET/i.test(msg);
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithRetry<T>(
  preferredModel: DirectorModel,
  runner: (model: DirectorModel) => Promise<T>
): Promise<{ result: T; modelUsed: DirectorModel }> {
  const fallbackModel: DirectorModel =
    preferredModel === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

  const attempts: Array<{ model: DirectorModel; delayMs: number }> = [
    { model: preferredModel, delayMs: 0 },
    { model: preferredModel, delayMs: 600 },
    { model: fallbackModel, delayMs: 400 },
    { model: fallbackModel, delayMs: 1000 },
  ];

  let lastError: unknown;
  for (const step of attempts) {
    if (step.delayMs > 0) await sleep(step.delayMs);
    try {
      const result = await runner(step.model);
      return { result, modelUsed: step.model };
    } catch (err) {
      lastError = err;
      if (!isTransientError(err)) {
        throw err;
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Gemini service is temporarily busy. Please try again.');
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function computeDiffusionDims(width: number, height: number): { w: number; h: number } {
  const ratio = width / Math.max(1, height);
  if (ratio > 1.55) return { w: 1024, h: 576 };
  if (ratio > 1.15) return { w: 1024, h: 768 };
  if (ratio < 0.65) return { w: 576, h: 1024 };
  if (ratio < 0.88) return { w: 768, h: 1024 };
  return { w: 1024, h: 1024 };
}

async function fetchBrandLogoDataUrl(rawDomain: string): Promise<string | null> {
  const domain = rawDomain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];

  if (!domain || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) || domain.length > 100) {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=256`;
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'FramecraftStudio/1.0' },
    });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || 'image/png';
    if (!contentType.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 700) return null;
    return `data:${contentType};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Tier 1: Official Hugging Face Inference Router (requires free HF_TOKEN in Settings > Secrets)
async function callHfOfficialInference(
  modelId: ImageModel,
  prompt: string,
  negativePrompt: string,
  w: number,
  h: number,
  hfToken: string
): Promise<{ imageDataUrl: string; engineLabel: string }> {
  const cfg = HF_REPO_MAP[modelId];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 28000);

  try {
    const body: Record<string, unknown> = {
      inputs: prompt,
      parameters: {
        width: w,
        height: h,
        num_inference_steps: cfg.steps,
        ...(modelId === 'sd35-turbo' ? { negative_prompt: negativePrompt } : {}),
      },
    };

    const res = await fetch(`https://router.huggingface.co/hf-inference/models/${cfg.repo}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hfToken}`,
        'Content-Type': 'application/json',
        Accept: 'image/jpeg',
        'User-Agent': 'FramecraftStudio/1.0',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`HF Router HTTP ${res.status}: ${errText.slice(0, 140)}`);
    }

    const contentType = res.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/')) {
      const bodyText = await res.text().catch(() => '');
      throw new Error(`HF Router returned non-image response: ${bodyText.slice(0, 140)}`);
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1500) {
      throw new Error('HF Router returned an empty image.');
    }

    return {
      imageDataUrl: `data:${contentType};base64,${buf.toString('base64')}`,
      engineLabel: cfg.label,
    };
  } finally {
    clearTimeout(timer);
  }
}

// Tier 2: Public (or HF_TOKEN-authenticated) Gradio ZeroGPU Space
async function callGradioSpace(
  spaceHost: string,
  endpoint: string,
  dataArgs: unknown[],
  timeoutMs: number,
  hfToken?: string
): Promise<{ imageDataUrl: string; seedUsed?: number }> {
  const authHeaders: Record<string, string> = {
    'User-Agent': 'FramecraftStudio/1.0',
    ...(hfToken ? { Authorization: `Bearer ${hfToken}` } : {}),
  };

  const submitController = new AbortController();
  const submitTimer = setTimeout(() => submitController.abort(), 10000);
  let eventId: string;

  try {
    const submitRes = await fetch(`https://${spaceHost}/gradio_api/call${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
      body: JSON.stringify({ data: dataArgs }),
      signal: submitController.signal,
    });
    if (!submitRes.ok) {
      throw new Error(`${spaceHost} submit failed (HTTP ${submitRes.status})`);
    }
    const submitJson = (await submitRes.json()) as { event_id?: string };
    if (!submitJson.event_id) {
      throw new Error(`${spaceHost} did not return a job event_id`);
    }
    eventId = submitJson.event_id;
  } finally {
    clearTimeout(submitTimer);
  }

  const streamController = new AbortController();
  const streamTimer = setTimeout(() => streamController.abort(), timeoutMs);
  let imageUrl: string | null = null;
  let seedUsed: number | undefined;

  try {
    const streamRes = await fetch(`https://${spaceHost}/gradio_api/call${endpoint}/${eventId}`, {
      method: 'GET',
      headers: {
        Accept: 'text/event-stream',
        ...authHeaders,
      },
      signal: streamController.signal,
    });
    if (!streamRes.ok) {
      throw new Error(`${spaceHost} stream failed (HTTP ${streamRes.status})`);
    }

    const sseText = await streamRes.text();
    const blocks = sseText.split(/\r?\n\r?\n/);
    for (const block of blocks) {
      const eventMatch = /^event:\s*(.+)$/m.exec(block);
      const dataMatch = /^data:\s*(.+)$/m.exec(block);
      const ev = eventMatch?.[1]?.trim();
      const rawData = dataMatch?.[1]?.trim();

      if (ev === 'error') {
        const errMsg =
          rawData && rawData !== 'null'
            ? rawData.slice(0, 220)
            : 'ZeroGPU quota exceeded or runtime error';
        throw new Error(errMsg);
      }

      if (ev === 'complete' && rawData) {
        const parsed = JSON.parse(rawData) as unknown[];
        const first = parsed[0] as { url?: string; path?: string } | string | undefined;
        if (typeof first === 'string' && first.startsWith('http')) {
          imageUrl = first;
        } else if (first && typeof first === 'object') {
          if (first.url && first.url.startsWith('http')) {
            imageUrl = first.url;
          } else if (first.path) {
            imageUrl = `https://${spaceHost}/gradio_api/file=${first.path}`;
          }
        }
        if (typeof parsed[1] === 'number') {
          seedUsed = parsed[1];
        }
        break;
      }
    }
  } finally {
    clearTimeout(streamTimer);
  }

  if (!imageUrl) {
    throw new Error(`${spaceHost} completed without an image URL.`);
  }

  const imgController = new AbortController();
  const imgTimer = setTimeout(() => imgController.abort(), 14000);
  try {
    const imgRes = await fetch(imageUrl, {
      signal: imgController.signal,
      headers: authHeaders,
    });
    if (!imgRes.ok) {
      throw new Error(`Failed to download generated image (HTTP ${imgRes.status})`);
    }
    const contentType = imgRes.headers.get('content-type') || 'image/webp';
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length < 1500) {
      throw new Error('Downloaded image binary was unexpectedly empty.');
    }
    return {
      imageDataUrl: `data:${contentType};base64,${buf.toString('base64')}`,
      seedUsed,
    };
  } finally {
    clearTimeout(imgTimer);
  }
}

// Tier 3: Fast-Window AI Horde Photorealistic Diffusion Check (cancels immediately if queue > 22s)
async function tryFastAiHorde(
  prompt: string,
  negativePrompt: string,
  width: number,
  height: number
): Promise<{ imageDataUrl: string; engineLabel: string } | null> {
  const ratio = width / Math.max(1, height);
  const hordeW = ratio > 1.2 ? 640 : ratio < 0.8 ? 512 : 512;
  const hordeH = ratio > 1.2 ? 512 : ratio < 0.8 ? 640 : 512;

  const submitCtrl = new AbortController();
  const submitTimer = setTimeout(() => submitCtrl.abort(), 7000);
  let jobId = '';

  try {
    const res = await fetch('https://aihorde.net/api/v2/generate/async', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: '0000000000',
        'Client-Agent': 'FramecraftStudio:1.0',
      },
      body: JSON.stringify({
        prompt: `${prompt.slice(0, 480)} ### ${negativePrompt.slice(0, 200)}`,
        params: {
          width: hordeW,
          height: hordeH,
          steps: 18,
          cfg_scale: 7,
          sampler_name: 'k_euler_a',
          n: 1,
        },
        models: ['Photon', 'AbsoluteReality', 'Epic Diffusion', 'stable_diffusion'],
        nsfw: false,
        censor_nsfw: true,
        r2: true,
        slow_workers: false,
      }),
      signal: submitCtrl.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { id?: string };
    if (!json.id) return null;
    jobId = json.id;
  } catch {
    return null;
  } finally {
    clearTimeout(submitTimer);
  }

  const cancelJob = () => {
    fetch(`https://aihorde.net/api/v2/generate/status/${jobId}`, {
      method: 'DELETE',
      headers: { apikey: '0000000000', 'Client-Agent': 'FramecraftStudio:1.0' },
    }).catch(() => undefined);
  };

  try {
    // Poll briefly — bail out right away if wait_time > 22s so we NEVER stall Cloud Run!
    const deadline = Date.now() + 22000;
    while (Date.now() < deadline) {
      await sleep(2200);
      const checkRes = await fetch(`https://aihorde.net/api/v2/generate/check/${jobId}`, {
        headers: { 'Client-Agent': 'FramecraftStudio:1.0' },
      });
      if (!checkRes.ok) {
        cancelJob();
        return null;
      }
      const check = (await checkRes.json()) as {
        done?: boolean;
        faulted?: boolean;
        wait_time?: number;
        queue_position?: number;
      };
      if (check.faulted) {
        cancelJob();
        return null;
      }
      if (check.done) {
        const statusRes = await fetch(`https://aihorde.net/api/v2/generate/status/${jobId}`, {
          headers: { 'Client-Agent': 'FramecraftStudio:1.0' },
        });
        if (!statusRes.ok) return null;
        const status = (await statusRes.json()) as {
          generations?: Array<{ img?: string; model?: string }>;
        };
        const gen = status.generations?.[0];
        if (!gen?.img) return null;

        if (gen.img.startsWith('http')) {
          const imgRes = await fetch(gen.img);
          if (!imgRes.ok) return null;
          const ct = imgRes.headers.get('content-type') || 'image/webp';
          const buf = Buffer.from(await imgRes.arrayBuffer());
          return {
            imageDataUrl: `data:${ct};base64,${buf.toString('base64')}`,
            engineLabel: `AI Horde · ${gen.model || 'Diffusion'} (Backup)`,
          };
        }
        return {
          imageDataUrl: `data:image/webp;base64,${gen.img}`,
          engineLabel: `AI Horde · ${gen.model || 'Diffusion'} (Backup)`,
        };
      }
      if ((check.wait_time ?? 999) > 25 || (check.queue_position ?? 999) > 25) {
        cancelJob();
        return null;
      }
    }
    cancelJob();
    return null;
  } catch {
    cancelJob();
    return null;
  }
}

// Tier 4: Clean Editorial Studio Lighting Backdrop (Zero crude cartoon shapes, guaranteed instant)
function buildStudioBackdropDataUrl(
  width: number,
  height: number,
  primaryHex: string,
  accentHex: string
): string {
  const base = isHexColor(primaryHex) ? primaryHex : '#0F172A';
  const accent = isHexColor(accentHex) ? accentHex : '#FF4D2E';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="bgBase" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${base}"/>
      <stop offset="55%" stop-color="#0C1116"/>
      <stop offset="100%" stop-color="${base}"/>
    </linearGradient>
    <radialGradient id="keyGlow" cx="76%" cy="46%" r="54%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.44"/>
      <stop offset="48%" stop-color="${base}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="rimGlow" cx="22%" cy="84%" r="48%">
      <stop offset="0%" stop-color="${base}" stop-opacity="0.52"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="beam" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.09"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="vignette" cx="50%" cy="50%" r="72%">
      <stop offset="55%" stop-color="#000000" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.52"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bgBase)"/>
  <rect width="${width}" height="${height}" fill="url(#keyGlow)"/>
  <rect width="${width}" height="${height}" fill="url(#rimGlow)"/>
  <polygon points="${Math.round(width * 0.48)},0 ${width},0 ${width},${Math.round(height * 0.72)} ${Math.round(width * 0.24)},${height}" fill="url(#beam)"/>
  <circle cx="${Math.round(width * 0.75)}" cy="${Math.round(height * 0.5)}" r="${Math.round(Math.min(width, height) * 0.34)}" fill="none" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="2"/>
  <circle cx="${Math.round(width * 0.75)}" cy="${Math.round(height * 0.5)}" r="${Math.round(Math.min(width, height) * 0.44)}" fill="none" stroke="#FFFFFF" stroke-opacity="0.045" stroke-width="1.5"/>
  <rect width="${width}" height="${height}" fill="url(#vignette)"/>
</svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`;
}

async function generatePhotorealImage(
  prompt: string,
  negativePrompt: string,
  width: number,
  height: number,
  preferredEngine: ImageModel,
  seed: number,
  primaryColor?: string,
  accentColor?: string
): Promise<{
  imageDataUrl: string;
  seed: number;
  modelUsed: ImageModel;
  engineLabel: string;
  fallbackNotice?: string;
}> {
  const { w, h } = computeDiffusionDims(width, height);
  const cleanPrompt = prompt.slice(0, 900);
  const cleanNeg = (negativePrompt || DEFAULT_NEGATIVE_PROMPT).slice(0, 400);
  const hfToken = process.env.HF_TOKEN?.trim() || '';

  const order: ImageModel[] = [
    preferredEngine,
    ...(['flux-schnell', 'sd35-turbo', 'flux-dev'] as ImageModel[]).filter(
      (m) => m !== preferredEngine
    ),
  ];

  // TIER 1: Official Hugging Face Inference Router when HF_TOKEN is configured in Secrets
  if (hfToken) {
    for (const engineId of order) {
      try {
        const res = await callHfOfficialInference(
          engineId,
          cleanPrompt,
          cleanNeg,
          w,
          h,
          hfToken
        );
        return {
          imageDataUrl: res.imageDataUrl,
          seed,
          modelUsed: engineId,
          engineLabel: res.engineLabel,
        };
      } catch (err) {
        console.warn(`HF Router ${engineId} failed:`, err instanceof Error ? err.message : err);
      }
    }
  }

  // TIER 2: Public / Authenticated Gradio ZeroGPU Spaces (short-circuits immediately on ZeroGPU quota!)
  const spaceRunners: Record<
    ImageModel,
    { label: string; run: () => Promise<{ imageDataUrl: string; seedUsed?: number }> }
  > = {
    'flux-schnell': {
      label: 'FLUX.1 Schnell (Free)',
      run: () =>
        callGradioSpace(
          'black-forest-labs-flux-1-schnell.hf.space',
          '/infer',
          [cleanPrompt, seed, true, w, h, 4],
          22000,
          hfToken || undefined
        ),
    },
    'sd35-turbo': {
      label: 'SD 3.5 Large Turbo (Free)',
      run: () =>
        callGradioSpace(
          'stabilityai-stable-diffusion-3-5-large-turbo.hf.space',
          '/infer',
          [cleanPrompt, cleanNeg, seed, true, w, h, 0, 4],
          22000,
          hfToken || undefined
        ),
    },
    'flux-dev': {
      label: 'FLUX.1 Dev (Free)',
      run: () =>
        callGradioSpace(
          'black-forest-labs-flux-1-dev.hf.space',
          '/infer',
          [cleanPrompt, seed, true, w, h, 3.5, 20],
          26000,
          hfToken || undefined
        ),
    },
  };

  let zeroGpuQuotaHit = false;
  for (const engineId of order) {
    try {
      const { imageDataUrl, seedUsed } = await spaceRunners[engineId].run();
      return {
        imageDataUrl,
        seed: seedUsed ?? seed,
        modelUsed: engineId,
        engineLabel: spaceRunners[engineId].label,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`Gradio Space ${engineId} failed:`, msg);
      if (/ZeroGPU|quota|exceeded|0s left/i.test(msg)) {
        zeroGpuQuotaHit = true;
        // All 3 ZeroGPU Spaces share one IP quota — immediately break to backup tier!
        break;
      }
    }
  }

  // TIER 3: Fast-Window AI Horde Photorealistic Diffusion Backup
  const hordeResult = await tryFastAiHorde(cleanPrompt, cleanNeg, width, height);
  if (hordeResult) {
    return {
      imageDataUrl: hordeResult.imageDataUrl,
      seed,
      modelUsed: preferredEngine,
      engineLabel: hordeResult.engineLabel,
      fallbackNotice: zeroGpuQuotaHit
        ? 'Anonymous Hugging Face ZeroGPU quota was reached, so Framecraft automatically switched to the free AI Horde backup engine. Add a free HF_TOKEN in Settings > Secrets (no credit card) for faster FLUX & SD 3.5 photography.'
        : 'Primary GPU engine was busy, so Framecraft automatically used the free AI Horde backup engine.',
    };
  }

  // TIER 4: Clean Brand Studio Atmosphere Fallback (Never crashes, never returns HTML 502)
  const backdropUrl = buildStudioBackdropDataUrl(
    width,
    height,
    primaryColor || '#0F172A',
    accentColor || '#FF4D2E'
  );
  return {
    imageDataUrl: backdropUrl,
    seed,
    modelUsed: preferredEngine,
    engineLabel: 'Studio Backdrop (Backup)',
    fallbackNotice: hfToken
      ? 'Remote diffusion servers are temporarily busy, so Framecraft rendered a clean brand studio backdrop. Click Generate again in a moment to retry FLUX / SD 3.5 photography.'
      : 'Free anonymous Hugging Face ZeroGPU quota is temporarily exhausted (0s left). Framecraft rendered a clean brand studio backdrop with your logo & copy—add a free Hugging Face token (HF_TOKEN, no credit card) in Settings > Secrets to unlock high-quota FLUX & SD 3.5 photography.',
  };
}

// 1. Smart Brand & Campaign Prompt Director (Verbatim User Copy + Brand Palette + Logo Lookup)
app.post('/api/direct-prompt', async (req, res) => {
  try {
    const { prompt, format, stylePreset, directorModel, referenceImage } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Please enter a prompt to direct.' });
      return;
    }

    const ai = getGeminiClient();
    const safeFormat = sanitizeFormat(format);
    const preferredModel = sanitizeDirectorModel(directorModel);
    const playbook = FORMAT_PLAYBOOKS[safeFormat];

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

    let hasReference = false;
    if (typeof referenceImage === 'string' && referenceImage.startsWith('data:image/')) {
      const parsed = parseDataUrl(referenceImage);
      if (parsed) {
        hasReference = true;
        parts.push({
          inlineData: {
            mimeType: parsed.mimeType === 'image/jpg' ? 'image/jpeg' : parsed.mimeType,
            data: parsed.data,
          },
        });
      }
    }

    const instructionText = `User's creative prompt / brief:
"""
${prompt.trim()}
"""

Target Format: ${playbook}
Visual Style Preference: ${typeof stylePreset === 'string' && stylePreset.trim() ? stylePreset.trim() : 'Commercial Studio'}
${
  hasReference
    ? 'IMPORTANT: The user attached a personal/subject photo that will be layered onto the foreground canvas. Inspect the photo lighting and mood so the photographic backdrop harmonizes naturally and leaves clean space for the photo and typography.'
    : 'Compose a realistic commercial studio photograph with intentional uncluttered negative space on the designated text side so editable typography reads cleanly.'
}

CRITICAL RULES:
1. VERBATIM COPY PRESERVATION: If the user's brief explicitly specifies a Headline / Main Headline or Supporting Text / Subheadline (e.g. inside quotes or under headings like "Main Headline:" or "Supporting Text:"), you MUST copy their exact words verbatim into "headline" and "subheadline"! Only invent copy if the user did NOT provide explicit copy.
2. BRAND RECOGNITION: If the prompt mentions a real company or brand (e.g. Starbucks, Nike, Apple, Coca-Cola, Sony, Adidas, Spotify, Red Bull), return its exact official "brandName" and clean root website "brandDomain" (e.g. "starbucks.com", "nike.com") so we can fetch its authentic logo, AND use its iconic brand color hex palette (or the exact hex codes written in the prompt!). If no real company is mentioned, set "brandName" and "brandDomain" to empty string "".
3. PHOTOREALISTIC DIFFUSION PROMPT ("expandedPrompt"): Write a crisp, ultra-detailed photography prompt (60–95 words) tailored for FLUX / Stable Diffusion 3.5: specify exact subject details, materials, textures (ice cubes, condensation, brushed aluminum, matte leather, etc.), exact brand color palette background, studio key/rim lighting, camera lens look (85mm commercial studio photo), and exact subject placement (e.g. subject on right half, smooth uncluttered dark/brand-colored negative space on left half). Explicitly state "no text, no words, no letters, no watermark".
4. TYPOGRAPHY VIBE ("fontStyle"): Choose the single best match:
   - "luxury-serif" for coffee, beverages, fashion, beauty, exhibitions, refined luxury campaigns
   - "modern-sans" for tech products, headphones, sneakers, consumer electronics, clean commercial ads
   - "condensed-poster" for concerts, festivals, music nights, sports posters
   - "creator-impact" for YouTube thumbnails and high-energy creator videos

Return strict JSON matching the schema.`;

    parts.push({ text: instructionText });

    const { result: response, modelUsed } = await generateWithRetry(preferredModel, (model) =>
      ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction:
            'You are an executive creative director at a top global advertising agency specializing in photorealistic commercial campaigns, posters, and YouTube thumbnails. Preserve user-supplied headlines verbatim, identify real brands accurately, and write studio-grade FLUX photography prompts.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              expandedPrompt: { type: Type.STRING },
              negativePrompt: { type: Type.STRING },
              headline: { type: Type.STRING },
              subheadline: { type: Type.STRING },
              badge: { type: Type.STRING },
              brandName: { type: Type.STRING },
              brandDomain: { type: Type.STRING },
              primaryColor: { type: Type.STRING },
              accentColor: { type: Type.STRING },
              textColor: { type: Type.STRING },
              fontStyle: { type: Type.STRING },
              suggestedTextZone: { type: Type.STRING },
              artDirectionNote: { type: Type.STRING },
            },
            required: [
              'expandedPrompt',
              'negativePrompt',
              'headline',
              'subheadline',
              'badge',
              'brandName',
              'brandDomain',
              'primaryColor',
              'accentColor',
              'textColor',
              'fontStyle',
              'suggestedTextZone',
              'artDirectionNote',
            ],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const brandDomain = typeof parsed.brandDomain === 'string' ? parsed.brandDomain.trim() : '';
    const brandName = typeof parsed.brandName === 'string' ? parsed.brandName.trim() : '';

    const brandLogoDataUrl = brandDomain ? await fetchBrandLogoDataUrl(brandDomain) : null;

    const validFontStyle: FontStyle =
      parsed.fontStyle === 'luxury-serif' ||
      parsed.fontStyle === 'modern-sans' ||
      parsed.fontStyle === 'condensed-poster' ||
      parsed.fontStyle === 'creator-impact'
        ? parsed.fontStyle
        : safeFormat === 'youtube'
          ? 'creator-impact'
          : safeFormat === 'poster'
            ? 'condensed-poster'
            : 'modern-sans';

    res.json({
      expandedPrompt: parsed.expandedPrompt || prompt.trim(),
      negativePrompt: parsed.negativePrompt || DEFAULT_NEGATIVE_PROMPT,
      headline: parsed.headline || 'CRAFTED TO STAND OUT',
      subheadline: parsed.subheadline || 'Designed in Framecraft Studio',
      badge: parsed.badge || (brandName ? brandName.toUpperCase() : 'FEATURED'),
      brandName,
      brandDomain,
      brandLogoDataUrl,
      primaryColor: isHexColor(parsed.primaryColor) ? parsed.primaryColor : '#11141A',
      accentColor: isHexColor(parsed.accentColor) ? parsed.accentColor : '#FF4D2E',
      textColor: isHexColor(parsed.textColor) ? parsed.textColor : '#FFFFFF',
      fontStyle: validFontStyle,
      suggestedTextZone: ['left', 'right', 'top', 'bottom'].includes(parsed.suggestedTextZone)
        ? parsed.suggestedTextZone
        : safeFormat === 'ad-square' || safeFormat === 'youtube'
          ? 'left'
          : 'top',
      artDirectionNote:
        parsed.artDirectionNote ||
        'Balanced studio photography with dedicated negative space for legible headline typography.',
      directorModelUsed: modelUsed,
    });
  } catch (err) {
    console.error('Error in /api/direct-prompt:', err);
    const message = err instanceof Error ? err.message : 'Failed to direct prompt with Gemini.';
    res.status(500).json({ error: message });
  }
});

// 2. Real Photorealistic Multi-Engine Image Generation + Automatic Resilient Fallback
app.post('/api/generate-image', async (req, res) => {
  try {
    const {
      prompt,
      negativePrompt,
      width,
      height,
      imageModel,
      seed,
      primaryColor,
      accentColor,
    } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required to generate an image.' });
      return;
    }

    const safeW = Number.isFinite(Number(width)) ? Math.min(2048, Math.max(512, Number(width))) : 1024;
    const safeH = Number.isFinite(Number(height)) ? Math.min(2048, Math.max(512, Number(height))) : 1024;
    const usedSeed =
      Number.isFinite(Number(seed)) && Number(seed) > 0
        ? Math.floor(Number(seed))
        : Math.floor(Math.random() * 900000000) + 10000;

    const chosenModel = sanitizeImageModel(imageModel);
    const result = await generatePhotorealImage(
      prompt.trim(),
      typeof negativePrompt === 'string' ? negativePrompt : DEFAULT_NEGATIVE_PROMPT,
      safeW,
      safeH,
      chosenModel,
      usedSeed,
      typeof primaryColor === 'string' ? primaryColor : undefined,
      typeof accentColor === 'string' ? accentColor : undefined
    );

    res.json(result);
  } catch (err) {
    console.error('Error in /api/generate-image:', err);
    const message = err instanceof Error ? err.message : 'Image generation failed.';
    // Return 500 JSON (never 502) so reverse proxies never overwrite our error with an HTML page
    res.status(500).json({ error: message });
  }
});

// 3. AI Remix / Iterative Photorealistic Scene Refinement
app.post('/api/remix-image', async (req, res) => {
  try {
    const {
      basePrompt,
      editInstruction,
      format,
      width,
      height,
      imageModel,
      directorModel,
      currentImageDataUrl,
      primaryColor,
      accentColor,
    } = req.body ?? {};

    if (typeof editInstruction !== 'string' || !editInstruction.trim()) {
      res.status(400).json({ error: 'Please describe how you want to modify the artwork.' });
      return;
    }

    const ai = getGeminiClient();
    const safeFormat = sanitizeFormat(format);
    const preferredDirector = sanitizeDirectorModel(directorModel);
    const safeW = Number.isFinite(Number(width)) ? Math.min(2048, Math.max(512, Number(width))) : 1024;
    const safeH = Number.isFinite(Number(height)) ? Math.min(2048, Math.max(512, Number(height))) : 1024;
    const chosenModel = sanitizeImageModel(imageModel);

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

    if (
      typeof currentImageDataUrl === 'string' &&
      /^data:image\/(png|jpeg|jpg|webp);base64,/.test(currentImageDataUrl)
    ) {
      const parsed = parseDataUrl(currentImageDataUrl);
      if (parsed) {
        parts.push({
          inlineData: {
            mimeType: parsed.mimeType === 'image/jpg' ? 'image/jpeg' : parsed.mimeType,
            data: parsed.data,
          },
        });
      }
    }

    parts.push({
      text: `Original visual scene description: "${typeof basePrompt === 'string' && basePrompt.trim() ? basePrompt.trim() : 'Current studio photograph'}"
User's requested edit: "${editInstruction.trim()}"
Target Format: ${FORMAT_PLAYBOOKS[safeFormat]}

Rewrite a single vivid commercial photography prompt (60–90 words) for FLUX / Stable Diffusion that preserves the core product/subject and clean text negative space while faithfully applying the user's requested lighting, backdrop, or styling change. Explicitly forbid any embedded text, letters, or watermarks. Output ONLY the final photography prompt text with no quotes or markdown.`,
    });

    const { result: rewriteRes } = await generateWithRetry(preferredDirector, (model) =>
      ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction:
            'You are a commercial creative director rewriting photography prompts for iterative visual refinements.',
        },
      })
    );

    const updatedPrompt = (rewriteRes.text ?? `${basePrompt ?? ''} ${editInstruction}`).trim();
    const usedSeed = Math.floor(Math.random() * 900000000) + 10000;

    const generated = await generatePhotorealImage(
      updatedPrompt,
      DEFAULT_NEGATIVE_PROMPT,
      safeW,
      safeH,
      chosenModel,
      usedSeed,
      typeof primaryColor === 'string' ? primaryColor : undefined,
      typeof accentColor === 'string' ? accentColor : undefined
    );

    res.json({
      ...generated,
      updatedPrompt,
    });
  } catch (err) {
    console.error('Error in /api/remix-image:', err);
    const message = err instanceof Error ? err.message : 'Failed to remix image.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hfTokenConfigured: Boolean(process.env.HF_TOKEN?.trim()),
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Framecraft server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
