import { describe, expect, it } from 'vitest';
import { formatOrderQrPayload, parseOrderQrPayload, renderQrSvgDataUri } from '@textilflow/shared/qr';

describe('QR de pedidos', () => {
  it.each([
    ['ORD-005058', '90551aba'],
    ['ORD-123456789012', 'd2bc147'],
  ])('conserva el QR verificado con un lector independiente para %s', (number, expected) => {
    const svg = decodeURIComponent(renderQrSvgDataUri(formatOrderQrPayload(number)));
    let hash = 2166136261;
    for (const character of svg) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
    expect((hash >>> 0).toString(16)).toBe(expected);
    expect(svg).toContain('viewBox="0 0 33 33"');
  });

  it('acepta el número o el contenido del QR y rechaza formatos externos', () => {
    expect(parseOrderQrPayload(' ord-005058 ')).toBe('ORD-005058');
    expect(parseOrderQrPayload('tf1:ord:ord-005058')).toBe('ORD-005058');
    expect(parseOrderQrPayload('https://example.com/ORD-005058')).toBeNull();
  });
});
