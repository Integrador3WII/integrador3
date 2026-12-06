
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const mocks = vi.hoisted(() => ({
  supabase: null as any,
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
  authCallback: null as any,
}));

vi.mock('./lib/supabase', () => ({
  get supabase() {
    return mocks.supabase;
  },
}));

vi.mock('./components/AdminDashboard', () => ({
  default: ({ session }: any) => (
    <div data-testid="admin-dashboard">
      Panel administrativo: {session?.user?.email ?? 'Demostración'}
    </div>
  ),
}));

vi.mock('./components/LoginPage', () => ({
  default: () => (
    <div data-testid="login-page">Página de inicio de sesión</div>
  ),
}));

describe('App', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.supabase = null;
    mocks.authCallback = null;

    mocks.getSession.mockResolvedValue({
      data: { session: null },
    });

    mocks.onAuthStateChange.mockImplementation((callback: any) => {
      mocks.authCallback = callback;

      return {
        data: {
          subscription: {
            unsubscribe: mocks.unsubscribe,
          },
        },
      };
    });
  });

  it('muestra el dashboard de demostración cuando Supabase no está configurado', () => {
    mocks.supabase = null;

    render(<App />);

    expect(screen.getByTestId('admin-dashboard')).toHaveTextContent(
      'Demostración',
    );

    expect(mocks.getSession).not.toHaveBeenCalled();
    expect(mocks.onAuthStateChange).not.toHaveBeenCalled();
  });

  it('muestra el estado de carga mientras verifica la sesión', () => {
    mocks.getSession.mockReturnValue(new Promise(() => {}));

    mocks.supabase = {
      auth: {
        getSession: mocks.getSession,
        onAuthStateChange: mocks.onAuthStateChange,
      },
    };

    render(<App />);

    expect(screen.getByText(/Verificando sesi/)).toBeInTheDocument();
  });

  it('muestra el dashboard cuando existe una sesión activa', async () => {
    const session = {
      user: { email: 'admin@test.com' },
    };

    mocks.getSession.mockResolvedValue({
      data: { session },
    });

    mocks.supabase = {
      auth: {
        getSession: mocks.getSession,
        onAuthStateChange: mocks.onAuthStateChange,
      },
    };

    render(<App />);

    expect(await screen.findByTestId('admin-dashboard')).toHaveTextContent(
      'admin@test.com',
    );

    expect(mocks.getSession).toHaveBeenCalled();
    expect(mocks.onAuthStateChange).toHaveBeenCalled();
  });

  it('muestra el inicio de sesión cuando no existe una sesión guardada', async () => {
    mocks.supabase = {
      auth: {
        getSession: mocks.getSession,
        onAuthStateChange: mocks.onAuthStateChange,
      },
    };

    render(<App />);

    expect(await screen.findByTestId('login-page')).toBeInTheDocument();
    expect(mocks.getSession).toHaveBeenCalled();
  });

  it('actualiza la pantalla cuando cambia el estado de autenticación', async () => {
    mocks.supabase = {
      auth: {
        getSession: mocks.getSession,
        onAuthStateChange: mocks.onAuthStateChange,
      },
    };

    render(<App />);

    expect(await screen.findByTestId('login-page')).toBeInTheDocument();

    const session = {
      user: { email: 'admin@test.com' },
    };

    act(() => {
      mocks.authCallback('SIGNED_IN', session);
    });

    expect(screen.getByTestId('admin-dashboard')).toHaveTextContent(
      'admin@test.com',
    );

    act(() => {
      mocks.authCallback('SIGNED_OUT', null);
    });

    expect(screen.getByTestId('login-page')).toBeInTheDocument();
  });

  it('cancela la suscripción al desmontar el componente', async () => {
    mocks.supabase = {
      auth: {
        getSession: mocks.getSession,
        onAuthStateChange: mocks.onAuthStateChange,
      },
    };

    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(mocks.onAuthStateChange).toHaveBeenCalled();
    });

    unmount();

    expect(mocks.unsubscribe).toHaveBeenCalled();
  });

  it('no actualiza la sesión si el componente ya fue desmontado', async () => {
    let resolveSession!: (value: any) => void;

    mocks.getSession.mockReturnValue(
      new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );

    mocks.supabase = {
      auth: {
        getSession: mocks.getSession,
        onAuthStateChange: mocks.onAuthStateChange,
      },
    };

    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(mocks.onAuthStateChange).toHaveBeenCalled();
    });

    unmount();

    await act(async () => {
      resolveSession({
        data: {
          session: {
            user: { email: 'admin@test.com' },
          },
        },
      });
    });

    expect(mocks.unsubscribe).toHaveBeenCalled();
  });
});
