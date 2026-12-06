import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { findRemoteTaskByQR } from '../../../src/services/qr.service';
import { searchOperatorOrder } from '../../../src/services/operator-data.service';

jest.mock('../../../src/services/operator-data.service', () => ({
  searchOperatorOrder: jest.fn(),
}));

const search = jest.mocked(searchOperatorOrder);

beforeEach(() => { search.mockReset(); });

describe('búsqueda del QR en Supabase', () => {
  test.each(['TF1:ORD:ORD-005058', ' ord-005058 '])('consulta el pedido normalizado: %s', async value => {
    search.mockResolvedValue([{ id: 'task-1', code: 'ORD-005058', operatorId: 'operator-1', status: 'assigned' }] as never);
    const result = await findRemoteTaskByQR(value, 'operator-1');
    expect(search).toHaveBeenCalledWith('ORD-005058', 'operator-1');
    expect(result.success && result.task.id).toBe('task-1');
  });

  test('rechaza un QR ajeno antes de consultar la base', async () => {
    const result = await findRemoteTaskByQR('https://example.com/ORD-005058', 'operator-1');
    expect(result.success).toBe(false);
    expect(search).not.toHaveBeenCalled();
  });

  test('comunica cuando el pedido no está asignado', async () => {
    search.mockResolvedValue([]);
    const result = await findRemoteTaskByQR('ORD-005058', 'operator-1');
    expect(result.success).toBe(false);
    if (!result.success) expect(result.message).toMatch(/no encontrado o no autorizado/i);
  });
});
