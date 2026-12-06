
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LoginPage from './LoginPage';

const mocks = vi.hoisted(() => ({
  supabase: null as any,
  signInWithPassword: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({
  get supabase() {
    return mocks.supabase;
  },
}));

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.supabase = {
      auth: {
        signInWithPassword: mocks.signInWithPassword,
      },
    };

    mocks.signInWithPassword.mockResolvedValue({
      error: null,
    });
  });

  it('muestra correctamente la pantalla de inicio de sesión', () => {
    render(<LoginPage />);

    expect(
      screen.getByRole('heading', { name: /iniciar sesi.n/i }),
    ).toBeInTheDocument();

    expect(screen.getByLabelText(/correo electr/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/contrase.a/i)).toBeInTheDocument();

    expect(
      screen.getByRole('button', { name: 'Ingresar al panel' }),
    ).toBeInTheDocument();
  });

  it('muestra un error cuando Supabase no está configurado', async () => {
    mocks.supabase = null;

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/correo electr/i), {
      target: { value: 'admin@test.com' },
    });

    fireEvent.change(screen.getByLabelText(/contrase.a/i), {
      target: { value: '1234567890' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Ingresar al panel' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /configurado/,
    );

    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it('muestra un error cuando falla el inicio de sesión', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      error: new Error('Credenciales incorrectas'),
    });

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/correo electr/i), {
      target: { value: 'admin@test.com' },
    });

    fireEvent.change(screen.getByLabelText(/contrase.a/i), {
      target: { value: 'clave-incorrecta' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Ingresar al panel' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /No se pudo iniciar/,
    );

    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: 'admin@test.com',
      password: 'clave-incorrecta',
    });
  });

  it('permite iniciar sesión cuando las credenciales son aceptadas', async () => {
    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText(/correo electr/i), {
      target: { value: 'admin@test.com' },
    });

    fireEvent.change(screen.getByLabelText(/contrase.a/i), {
      target: { value: 'clave-correcta' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Ingresar al panel' }));

    await waitFor(() => {
      expect(mocks.signInWithPassword).toHaveBeenCalledWith({
        email: 'admin@test.com',
        password: 'clave-correcta',
      });
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
