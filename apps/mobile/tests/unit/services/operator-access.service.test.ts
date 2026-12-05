import {
  describe,
  test,
  expect,
  jest,
  beforeEach,
} from '@jest/globals';

import type {
  Session,
  User,
} from '@supabase/supabase-js';

import {
  createOperatorAccessService,
  type OperatorAccessDependencies,
} from '../../../src/services/operator-access.service';

import type {
  ProfileRow,
} from '../../../src/types/supabase';

const USER_ID = 'operator-test-001';

const CREDENTIALS = {
  email: 'operador@example.com',
  password: 'password-test',
};

const USER: User = {
  id: USER_ID,
  email: CREDENTIALS.email,
  aud: 'authenticated',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-12-04T10:00:00Z',
};

const SESSION: Session = {
  access_token: 'access-token-ficticio',
  refresh_token: 'refresh-token-ficticio',
  expires_in: 3600,
  token_type: 'bearer',
  user: USER,
};

const PROFILE: ProfileRow = {
  id: USER_ID,
  full_name: 'Operador TextilFlow',
  phone: null,
  role: 'operator',
  is_active: true,
  is_superadmin: false,
  avatar_path: null,
  created_at: '2026-12-04T10:00:00Z',
  updated_at: '2026-12-04T10:00:00Z',
};

const authenticate =
  jest.fn<OperatorAccessDependencies['authenticate']>();

const closeSession =
  jest.fn<OperatorAccessDependencies['closeSession']>();

const getProfile =
  jest.fn<OperatorAccessDependencies['getProfile']>();

function createService() {
  return createOperatorAccessService({
    authenticate,
    closeSession,
    getProfile,
  });
}

describe('Servicio de acceso remoto del operador', () => {

  beforeEach(() => {
    jest.resetAllMocks();

    authenticate.mockResolvedValue({
      success: true,
      user: USER,
      session: SESSION,
    });

    closeSession.mockResolvedValue(true);

    getProfile.mockResolvedValue(PROFILE);
  });

  test('ACCESS-01: permite un operador autorizado', async () => {
    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.operator.id).toBe(USER_ID);
      expect(result.operator.role).toBe('operator');
    }
  });

  test('ACCESS-02: entrega la sesión autorizada', async () => {
    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(true);

    if (result.success) {
      expect(result.session).toBe(SESSION);
      expect(result.user).toBe(USER);
    }
  });

  test('ACCESS-03: transmite las credenciales al autenticador', async () => {
    await createService().login(CREDENTIALS);

    expect(authenticate).toHaveBeenCalledWith(CREDENTIALS);
  });

  test('ACCESS-04: consulta el perfil con el token autenticado', async () => {
    await createService().login(CREDENTIALS);

    expect(getProfile).toHaveBeenCalledWith(
      SESSION.access_token
    );
  });

  test('ACCESS-05: rechaza credenciales incorrectas', async () => {
    authenticate.mockResolvedValue({
      success: false,
      message: 'Credenciales incorrectas.',
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(getProfile).not.toHaveBeenCalled();
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-06: rechaza un cliente', async () => {
    getProfile.mockResolvedValue({
      ...PROFILE,
      role: 'customer',
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-07: rechaza un administrador', async () => {
    getProfile.mockResolvedValue({
      ...PROFILE,
      role: 'admin',
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-08: rechaza un superadministrador', async () => {
    getProfile.mockResolvedValue({
      ...PROFILE,
      is_superadmin: true,
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-09: rechaza un operador inactivo', async () => {
    getProfile.mockResolvedValue({
      ...PROFILE,
      is_active: false,
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-10: rechaza un perfil inexistente', async () => {
    getProfile.mockResolvedValue(null);

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-11: rechaza un perfil de otra identidad', async () => {
    getProfile.mockResolvedValue({
      ...PROFILE,
      id: 'otro-usuario',
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-12: rechaza datos de perfil inválidos', async () => {
    getProfile.mockResolvedValue({
      role: 'operator',
      is_active: 'true',
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-13: deniega acceso si falla el backend', async () => {
    getProfile.mockRejectedValue(
      new Error('Error de conexión')
    );

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-14: controla errores del autenticador', async () => {
    authenticate.mockRejectedValue(
      new Error('Servicio no disponible')
    );

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(getProfile).not.toHaveBeenCalled();
    expect(closeSession).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-15: rechaza una sesión sin access token', async () => {
    authenticate.mockResolvedValue({
      success: true,
      user: USER,
      session: {
        ...SESSION,
        access_token: '',
      },
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(getProfile).not.toHaveBeenCalled();
  });

  test('ACCESS-16: rechaza una sesión sin refresh token', async () => {
    authenticate.mockResolvedValue({
      success: true,
      user: USER,
      session: {
        ...SESSION,
        refresh_token: '',
      },
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(getProfile).not.toHaveBeenCalled();
  });

  test('ACCESS-17: rechaza una identidad de sesión diferente', async () => {
    authenticate.mockResolvedValue({
      success: true,
      user: USER,
      session: {
        ...SESSION,
        user: {
          ...USER,
          id: 'otro-usuario',
        },
      },
    });

    const result = await createService().login(CREDENTIALS);

    expect(result.success).toBe(false);
    expect(getProfile).not.toHaveBeenCalled();
  });

  test('ACCESS-18: no cierra una sesión autorizada', async () => {
    await createService().login(CREDENTIALS);

    expect(closeSession).not.toHaveBeenCalled();
  });

  test('ACCESS-19: bloquea intentos tras un cierre fallido', async () => {
    getProfile.mockResolvedValue(null);

    closeSession.mockResolvedValue(false);

    const service = createService();

    const first = await service.login(CREDENTIALS);

    expect(first).toMatchObject({
      success: false,
      cleanupFailed: true,
    });

    const second = await service.login(CREDENTIALS);

    expect(second.success).toBe(false);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  test('ACCESS-20: impide inicios de sesión simultáneos', async () => {
    const service = createService();

    const first = service.login(CREDENTIALS);
    const second = await service.login(CREDENTIALS);

    expect(second.success).toBe(false);
    expect(authenticate).toHaveBeenCalledTimes(1);

    const result = await first;

    expect(result.success).toBe(true);
  });

});
