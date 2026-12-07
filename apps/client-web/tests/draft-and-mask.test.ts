// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { breakdown, draftKey, emptyDraft, readDraft, units, type Draft } from '../src/bulkDraft';
import { garmentMask, packMask, unpackMask, validateDesignFile, validateQualityEvidenceFile } from '@textilflow/shared/garment';
import { formatOrderQrPayload, parseOrderQrPayload, renderQrSvgDataUri } from '@textilflow/shared/qr';

const storedDraft: Draft = {
  id: 'draft-1',
  batches: [{
    id: 'batch-1', productId: 'product-1', name: 'Polera',
    sizes: { M: 2, L: 3 }, color: 'Azul', design: null, image: null,
  }],
  delivery: 'delivery', pending: true, notes: 'Bordado',
};

describe('Borrador de cotización', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('TF-CP-301 recupera un borrador válido con las tallas y las unidades originales', () => {
    localStorage.setItem(draftKey, JSON.stringify(storedDraft));
    const draft = readDraft();
    expect(draft).toEqual(storedDraft);
    expect(units(draft.batches[0].sizes)).toBe(5);
    expect(breakdown({ UNICA: 1, TALLER: 2 })).toBe('1 Única · 2 Por definir');
  });

  it.each([
    ['talla desconocida', { MEDIANA: 2 }],
    ['cantidad negativa', { M: -2 }],
    ['cantidad fraccionaria', { M: 1.5 }],
    ['cantidad superior al máximo', { M: 100001 }],
    ['distribución vacía', {}],
  ])('TF-CP-302 descarta un borrador con %s', (_, sizes) => {
    const draft = { ...storedDraft, batches: [{ ...storedDraft.batches[0], sizes }] };
    localStorage.setItem(draftKey, JSON.stringify(draft));
    expect(readDraft()).toMatchObject({ batches: [], delivery: 'pickup', pending: false });
  });

  it('TF-CP-303 recupera una selección utilizable si el JSON guardado está dañado', () => {
    localStorage.setItem(draftKey, '{');
    expect(readDraft()).toMatchObject({ batches: [], notes: '', pending: false });
    expect(emptyDraft().id).not.toBe(emptyDraft().id);
  });
});

describe('Máscara de personalización', () => {
  it('TF-CP-304 conserva la máscara cuando el número de píxeles no es múltiplo de ocho', () => {
    const mask = Uint8Array.of(1, 0, 1, 0, 0, 1, 1, 0, 1);
    const design = { renderer: 1 as const, color: '#980000', image_path: 'polera.png', width: 3, height: 3, mask: packMask(mask) };
    expect(unpackMask(design)).toEqual(mask);
    expect(() => unpackMask({ ...design, mask: 'AQ==' })).toThrow('Máscara incompleta.');
    expect(() => unpackMask({ ...design, width: 513 })).toThrow('Máscara inválida.');
  });

  it('TF-CP-305 excluye el fondo adyacente a los bordes y conserva el centro de la prenda', () => {
    const data = new Uint8ClampedArray(9 * 4).fill(255);
    data.set([30, 40, 50, 255], 4 * 4);
    const pixels = { width: 3, height: 3, data } as ImageData;
    expect(garmentMask(pixels)).toEqual(Uint8Array.of(0, 0, 0, 0, 1, 0, 0, 0, 0));
  });
});

describe('Validadores de adjuntos y QR compartido', () => {
  it('valida PNG/JPEG hasta 5 MB para diseño de cliente y evidencia de calidad', () => {
    expect(validateDesignFile({ type: 'image/png', size: 1024 })).toBeNull();
    expect(validateDesignFile({ type: 'image/jpeg', size: 5 * 1024 * 1024 })).toBeNull();
    expect(validateDesignFile({ type: 'image/svg+xml', size: 100 })).toMatch(/PNG o JPEG/);
    expect(validateDesignFile({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
    expect(validateQualityEvidenceFile({ type: 'image/webp', size: 2048 })).toBeNull();
    expect(validateQualityEvidenceFile({ type: 'application/pdf', size: 100 })).toMatch(/PNG, JPEG o WebP/);
  });

  it('formatea, valida y genera SVG QR sin URLs ni datos personales', () => {
    const payload = formatOrderQrPayload('ord-000123');
    expect(payload).toBe('TF1:ORD:ORD-000123');
    expect(parseOrderQrPayload(payload)).toBe('ORD-000123');
    expect(parseOrderQrPayload('  ord-000123  ')).toBe('ORD-000123');
    expect(parseOrderQrPayload('https://evil.example/ORD-000123')).toBeNull();
    expect(parseOrderQrPayload('javascript:alert(1)')).toBeNull();
    expect(parseOrderQrPayload('OTRO-123')).toBeNull();
    const svgUri = renderQrSvgDataUri(payload);
    expect(svgUri.startsWith('data:image/svg+xml;utf8,')).toBe(true);
  });
});
