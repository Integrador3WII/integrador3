import { describe, expect, it } from 'vitest';
import { buildPrintDocument, collectPrintRows, printDate } from '@textilflow/shared/printDocument';
import { parseDirectCost } from './adminReports';

describe('print documents', () => {
  it('escapes customer content and preserves a printable table structure', () => {
    const html = buildPrintDocument({
      title: 'Pedido <002>', facts: [['Cliente', '<img onerror="alert(1)">']],
      tables: [{ title: 'Historial', columns: ['Observación'], rows: [["Cambio > 0 & revisión"]] }],
    });
    expect(html).toContain('Pedido &lt;002&gt;');
    expect(html).toContain('&lt;img onerror=&quot;alert(1)&quot;&gt;');
    expect(html).not.toContain('<img');
    expect(html).toContain('<th scope="col">Observación</th>');
    expect(html).toContain('Cambio &gt; 0 &amp; revisión');
  });

  it('fetches all results independently of the page open on screen', async () => {
    const pages = [[1, 2], [3, 4], [5]];
    await expect(collectPrintRows(async page => ({ rows: pages[page], count: 5 }))).resolves.toEqual([1, 2, 3, 4, 5]);
  });

  it('uses the Bolivia calendar day for timestamps close to UTC midnight', () => {
    expect(printDate('2026-12-05T01:00:00Z')).toMatch(/^4\/12\/26/);
  });
});

describe('direct costs', () => {
  it('accepts explicit zero and decimal comma', () => {
    expect(parseDirectCost('0')).toBe(0);
    expect(parseDirectCost('123,45')).toBe(123.45);
  });

  it.each(['', '-5', '1.234', '1e4', '10000000000'])('rejects %j', value => {
    expect(() => parseDirectCost(value)).toThrow();
  });
});
