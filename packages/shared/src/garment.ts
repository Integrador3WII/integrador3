export type CustomerAttachment = { path: string; mime: 'image/png' | 'image/jpeg'; size: number };
export type ColorDesign = { renderer: 1; color: string; image_path: string; width: number; height: number; mask: string; attachment?: CustomerAttachment | null };
export type GarmentDesign = ColorDesign | { attachment: CustomerAttachment };

export const MAX_DESIGN_BYTES = 5 * 1024 * 1024;
export const DESIGN_MIME_TYPES = ['image/png', 'image/jpeg'] as const;
export const QUALITY_EVIDENCE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export function validateDesignFile(file: { type: string; size: number; name?: string }): string | null {
  const mime = file.type.toLowerCase();
  if (!DESIGN_MIME_TYPES.includes(mime as (typeof DESIGN_MIME_TYPES)[number])) {
    return 'Solo se permiten imágenes PNG o JPEG.';
  }
  if (!Number.isFinite(file.size) || file.size < 1 || file.size > MAX_DESIGN_BYTES) {
    return 'El archivo debe pesar como máximo 5 MB.';
  }
  return null;
}

export function validateQualityEvidenceFile(file: { type: string; size: number }): string | null {
  const mime = file.type.toLowerCase();
  if (!QUALITY_EVIDENCE_MIME_TYPES.includes(mime as (typeof QUALITY_EVIDENCE_MIME_TYPES)[number])) {
    return 'Solo se permiten imágenes PNG, JPEG o WebP.';
  }
  if (!Number.isFinite(file.size) || file.size < 1 || file.size > MAX_DESIGN_BYTES) {
    return 'La evidencia debe pesar como máximo 5 MB.';
  }
  return null;
}

export async function decodeImageFile(file: File): Promise<void> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth < 1 || image.naturalHeight < 1) throw new Error('Imagen vacía.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function packMask(mask: Uint8Array): string {
  const bytes = new Uint8Array(Math.ceil(mask.length / 8));
  mask.forEach((value, index) => { if (value) bytes[index >> 3] |= 1 << (index % 8); });
  return btoa(String.fromCharCode(...bytes));
}

export function unpackMask(design: ColorDesign): Uint8Array {
  if (!Number.isInteger(design.width) || !Number.isInteger(design.height)
    || design.width < 1 || design.height < 1 || design.width > 512 || design.height > 512) throw new Error('Máscara inválida.');
  const bytes = atob(design.mask);
  const length = design.width * design.height;
  if (bytes.length !== Math.ceil(length / 8)) throw new Error('Máscara incompleta.');
  return Uint8Array.from({ length }, (_, index) => (bytes.charCodeAt(index >> 3) >> (index % 8)) & 1);
}

// Remove only background connected to the image border. A manual brush handles
// complex backgrounds or garments whose color closely matches that background.
export function garmentMask(data: ImageData, tolerance = 35): Uint8Array {
  const { width, height, data: pixels } = data;
  const corners = [0, width - 1, (height - 1) * width, width * height - 1];
  const background = [0, 1, 2].map(channel => corners.map(i => pixels[i * 4 + channel]).sort((a, b) => a - b)[1]);
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let start = 0, end = 0;
  const visit = (i: number) => {
    if (visited[i]) return;
    const p = i * 4;
    if (pixels[p + 3] > 10 && Math.hypot(...background.map((value, channel) => value - pixels[p + channel])) > tolerance) return;
    visited[i] = 1; queue[end++] = i;
  };
  for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
  while (start < end) {
    const i = queue[start++], x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < width * (height - 1)) visit(i + width);
  }
  return visited.map((value, i) => !value && pixels[i * 4 + 3] > 10 ? 1 : 0);
}

export function recolorGarment(source: ImageData, mask: Uint8Array, hex: string): ImageData {
  if (!/^#[\da-f]{6}$/i.test(hex) || mask.length !== source.width * source.height) throw new Error('Color o máscara inválidos.');
  const target = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
  const output = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
  const luminance = (i: number) => .2126 * source.data[i] + .7152 * source.data[i + 1] + .0722 * source.data[i + 2];
  let total = 0, count = 0;
  mask.forEach((value, i) => { if (value) { total += luminance(i * 4); count++; } });
  const average = Math.max(1, total / Math.max(1, count));
  mask.forEach((value, i) => {
    if (!value) return;
    const shade = luminance(i * 4) / average;
    for (let channel = 0; channel < 3; channel++) {
      // Small highlights retain fabric detail even for near-black selections.
      output.data[i * 4 + channel] = Math.min(255, target[channel] * Math.min(1, shade)
        + Math.max(0, shade - 1) * (32 + (255 - target[channel]) * .3));
    }
  });
  return output;
}

export async function loadGarment(url: string, width?: number, height?: number): Promise<ImageData> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  const scale = Math.min(1, 512 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = width ?? Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = height ?? Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Tu navegador no permite procesar esta imagen.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
