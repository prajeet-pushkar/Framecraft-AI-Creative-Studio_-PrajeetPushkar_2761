import type { CanvasLayer, ImageLayer, ShapeLayer, StudioProject, TextLayer } from '../types/studio';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image for export: ${src.slice(0, 64)}`));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let dw = w;
  let dh = h;
  if (imgRatio > boxRatio) {
    dh = w / imgRatio;
  } else {
    dw = h * imgRatio;
  }
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawShapeLayer(ctx: CanvasRenderingContext2D, layer: ShapeLayer) {
  const hw = layer.width / 2;
  const hh = layer.height / 2;

  if (layer.shapeType === 'scrim-bottom') {
    const grad = ctx.createLinearGradient(0, -hh, 0, hh);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, layer.fill);
    ctx.fillStyle = grad;
    ctx.fillRect(-hw, -hh, layer.width, layer.height);
    return;
  }

  if (layer.shapeType === 'scrim-left') {
    const grad = ctx.createLinearGradient(-hw, 0, hw, 0);
    grad.addColorStop(0, layer.fill);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(-hw, -hh, layer.width, layer.height);
    return;
  }

  if (layer.shapeType === 'rectangle' || layer.shapeType === 'photo-slot') {
    drawRoundedRectPath(ctx, -hw, -hh, layer.width, layer.height, layer.borderRadius);
    if (layer.fill && layer.fill !== 'transparent') {
      ctx.fillStyle = layer.fill;
      ctx.fill();
    }
    if (layer.strokeWidth > 0 && layer.stroke !== 'transparent') {
      if (layer.shapeType === 'photo-slot') {
        ctx.setLineDash([14, 10]);
      }
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    return;
  }

  if (layer.shapeType === 'circle') {
    ctx.beginPath();
    ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
    if (layer.fill && layer.fill !== 'transparent') {
      ctx.fillStyle = layer.fill;
      ctx.fill();
    }
    if (layer.strokeWidth > 0 && layer.stroke !== 'transparent') {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth;
      ctx.stroke();
    }
    return;
  }

  if (layer.shapeType === 'line') {
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.lineTo(hw, 0);
    ctx.strokeStyle = layer.fill || layer.stroke;
    ctx.lineWidth = Math.max(4, layer.height);
    ctx.lineCap = 'round';
    ctx.stroke();
    return;
  }

  if (layer.shapeType === 'arrow') {
    const shaftH = layer.height * 0.36;
    const headX = hw - layer.width * 0.34;
    ctx.beginPath();
    ctx.moveTo(-hw, -shaftH / 2);
    ctx.lineTo(headX, -shaftH / 2);
    ctx.lineTo(headX, -hh);
    ctx.lineTo(hw, 0);
    ctx.lineTo(headX, hh);
    ctx.lineTo(headX, shaftH / 2);
    ctx.lineTo(-hw, shaftH / 2);
    ctx.closePath();
    ctx.fillStyle = layer.fill;
    ctx.fill();
    if (layer.strokeWidth > 0 && layer.stroke !== 'transparent') {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    return;
  }

  if (layer.shapeType === 'starburst') {
    const spikes = 14;
    const outerRx = hw;
    const outerRy = hh;
    const innerRx = hw * 0.72;
    const innerRy = hh * 0.72;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const rx = i % 2 === 0 ? outerRx : innerRx;
      const ry = i % 2 === 0 ? outerRy : innerRy;
      const px = Math.cos(angle) * rx;
      const py = Math.sin(angle) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = layer.fill;
    ctx.fill();
    if (layer.strokeWidth > 0 && layer.stroke !== 'transparent') {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth;
      ctx.stroke();
    }
  }
}

async function drawImageLayer(ctx: CanvasRenderingContext2D, layer: ImageLayer) {
  const img = await loadImage(layer.src);
  const hw = layer.width / 2;
  const hh = layer.height / 2;

  ctx.save();
  if (layer.flipX) {
    ctx.scale(-1, 1);
  }

  if (layer.shadowEnabled) {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    drawRoundedRectPath(ctx, -hw, -hh, layer.width, layer.height, layer.borderRadius);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  drawRoundedRectPath(ctx, -hw, -hh, layer.width, layer.height, layer.borderRadius);
  ctx.clip();
  if (layer.fit === 'contain') {
    drawImageContain(ctx, img, -hw, -hh, layer.width, layer.height);
  } else {
    drawImageCover(ctx, img, -hw, -hh, layer.width, layer.height);
  }
  ctx.restore();

  if (layer.borderWidth > 0 && layer.borderColor !== 'transparent') {
    drawRoundedRectPath(ctx, -hw, -hh, layer.width, layer.height, layer.borderRadius);
    ctx.strokeStyle = layer.borderColor;
    ctx.lineWidth = layer.borderWidth;
    ctx.stroke();
  }

  ctx.restore();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(' ');
    let currentLine = '';
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    lines.push(currentLine);
  }
  return lines;
}

function drawTextLayer(ctx: CanvasRenderingContext2D, layer: TextLayer) {
  const displayText =
    layer.textTransform === 'uppercase' ? layer.text.toUpperCase() : layer.text;
  const hw = layer.width / 2;
  const hh = layer.height / 2;
  const pad = layer.backgroundColor !== 'transparent' ? layer.backgroundPadding : 0;

  ctx.font = `${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily}", sans-serif`;
  ctx.textBaseline = 'top';
  ctx.textAlign = layer.align;

  const usableWidth = Math.max(40, layer.width - pad * 2);
  const lines = wrapTextLines(ctx, displayText, usableWidth);
  const lineH = layer.fontSize * layer.lineHeight;
  const totalTextHeight = lines.length * lineH;

  if (layer.backgroundColor && layer.backgroundColor !== 'transparent') {
    const boxH = Math.max(layer.height, totalTextHeight + pad * 2);
    ctx.save();
    if (layer.shadowBlur > 0 && layer.shadowColor !== 'transparent') {
      ctx.shadowColor = layer.shadowColor;
      ctx.shadowBlur = layer.shadowBlur;
      ctx.shadowOffsetY = 4;
    }
    drawRoundedRectPath(ctx, -hw, -hh, layer.width, boxH, layer.backgroundRadius);
    ctx.fillStyle = layer.backgroundColor;
    ctx.fill();
    ctx.restore();
  }

  let anchorX = -hw + pad;
  if (layer.align === 'center') anchorX = 0;
  else if (layer.align === 'right') anchorX = hw - pad;

  const startY =
    layer.backgroundColor !== 'transparent'
      ? -hh + Math.max(pad, (layer.height - totalTextHeight) / 2)
      : -hh + pad;

  if (layer.shadowBlur > 0 && layer.shadowColor !== 'transparent' && layer.backgroundColor === 'transparent') {
    ctx.shadowColor = layer.shadowColor;
    ctx.shadowBlur = layer.shadowBlur;
    ctx.shadowOffsetY = 4;
  }

  lines.forEach((line, idx) => {
    const yPos = startY + idx * lineH;
    if (layer.strokeWidth > 0 && layer.strokeColor !== 'transparent') {
      ctx.lineJoin = 'round';
      ctx.strokeStyle = layer.strokeColor;
      ctx.lineWidth = layer.strokeWidth * 2;
      ctx.strokeText(line, anchorX, yPos);
    }
    ctx.fillStyle = layer.color;
    ctx.fillText(line, anchorX, yPos);
  });
}

export async function renderProjectToDataUrl(
  project: StudioProject,
  options: {
    format: 'png' | 'jpeg';
    quality?: number;
    scale?: number;
    skipPhotoSlots?: boolean;
  }
): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts) {
    await document.fonts.ready;
  }

  const scale = options.scale ?? 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(project.width * scale);
  canvas.height = Math.round(project.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas context is unavailable.');
  }

  ctx.save();
  ctx.scale(scale, scale);

  // 1. Canvas background fill
  ctx.fillStyle = project.backgroundColor || '#11141A';
  ctx.fillRect(0, 0, project.width, project.height);

  // 2. Base AI / template artwork
  if (project.baseImage) {
    try {
      const baseImg = await loadImage(project.baseImage);
      drawImageCover(ctx, baseImg, 0, 0, project.width, project.height);
    } catch (err) {
      console.warn('Base image could not be drawn in export:', err);
    }
  }

  // 3. Editable layers in z-order
  for (const layer of project.layers) {
    if (!layer.visible) continue;
    if (options.skipPhotoSlots && layer.type === 'shape' && layer.shapeType === 'photo-slot') {
      continue;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    ctx.translate(cx, cy);
    if (layer.rotation) {
      ctx.rotate((layer.rotation * Math.PI) / 180);
    }

    if (layer.type === 'shape') {
      drawShapeLayer(ctx, layer);
    } else if (layer.type === 'image') {
      try {
        await drawImageLayer(ctx, layer);
      } catch (err) {
        console.warn('Skipped broken image layer during export:', err);
      }
    } else if (layer.type === 'text') {
      drawTextLayer(ctx, layer);
    }

    ctx.restore();
  }

  ctx.restore();

  const mime = options.format === 'jpeg' ? 'image/jpeg' : 'image/png';
  return canvas.toDataURL(mime, options.format === 'jpeg' ? (options.quality ?? 0.92) : undefined);
}

export async function downloadProjectImage(
  project: StudioProject,
  options: { format: 'png' | 'jpeg'; quality: number; scale: number }
): Promise<string> {
  const dataUrl = await renderProjectToDataUrl(project, {
    format: options.format,
    quality: options.quality,
    scale: options.scale,
    skipPhotoSlots: true,
  });

  const safeSlug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'framecraft-design';

  const ext = options.format === 'jpeg' ? 'jpg' : 'png';
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `${safeSlug}-${project.width * options.scale}x${project.height * options.scale}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return dataUrl;
}
