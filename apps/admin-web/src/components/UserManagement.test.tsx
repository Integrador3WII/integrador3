
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import UserManagement from './UserManagement';

const mocks = vi.hoisted(() => ({
  listManagedUsers: vi.fn(),
  createManagedUser: vi.fn(),
  updateManagedUser: vi.fn(),
  deactivateManagedUser: vi.fn(),
}));

vi.mock('../lib/adminUsers', () => ({
  roleLabel: { admin: 'Administrador', operator: 'Operador', customer: 'Cliente' },
  listManagedUsers: mocks.listManagedUsers,
  createManagedUser: mocks.createManagedUser,
  updateManagedUser: mocks.updateManagedUser,
  deactivateManagedUser: mocks.deactivateManagedUser,
}));

const user = {
  id: 'user-1',
  email: 'operador@test.com',
  full_name: 'Usuario Prueba',
  phone: '70000000',
  role: 'operator' as const,
  is_active: true,
  created_at: '2026-01-01',
  updated_at: '2026-01-01',
};

function openCreateForm() {
  fireEvent.click(screen.getByRole('button', { name: /nuevo usuario/i }));
}

function fillCreateForm() {
  fireEvent.change(screen.getByLabelText(/nombre completo/i), {
    target: { value: 'Nuevo Usuario' },
  });
  fireEvent.change(screen.getByLabelText(/correo/i), {
    target: { value: 'nuevo@test.com' },
  });
  fireEvent.change(screen.getByLabelText(/^contraseña$/i), {
    target: { value: '1234567890' },
  });
}

describe('UserManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listManagedUsers.mockResolvedValue([]);
    mocks.createManagedUser.mockResolvedValue(user);
    mocks.updateManagedUser.mockResolvedValue(user);
    mocks.deactivateManagedUser.mockResolvedValue(user);
  });

  it('permite cambiar el rol y el teléfono al editar un usuario', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);

    render(<UserManagement isSuperadmin />);

    fireEvent.click(await screen.findByRole('button', { name: /editar/i }));

    fireEvent.change(screen.getByLabelText(/rol/i), {
      target: { value: 'admin' },
    });

    fireEvent.change(screen.getByLabelText(/teléfono/i), {
      target: { value: '71112233' },
    });

    fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    await waitFor(() => {
      expect(mocks.updateManagedUser).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          role: 'admin',
          phone: '71112233',
        }),
      );
    });
  });

  it('carga y muestra la lista de usuarios', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);

    render(<UserManagement />);

    expect(await screen.findByText('Usuario Prueba')).toBeInTheDocument();
    expect(screen.getByText('operador@test.com')).toBeInTheDocument();
    expect(screen.getByText('Operador')).toBeInTheDocument();
    expect(screen.getByText('Activo')).toBeInTheDocument();
  });

  it('muestra valores alternativos cuando el usuario no tiene nombre ni teléfono', async () => {
    mocks.listManagedUsers.mockResolvedValue([
      { ...user, full_name: null, phone: null },
    ]);

    render(<UserManagement />);

    expect(await screen.findByText('Sin nombre')).toBeInTheDocument();
    expect(screen.getByText('operador@test.com')).toBeInTheDocument();
  });

  it('abre la edición con nombre y teléfono vacíos cuando vienen como null', async () => {
    mocks.listManagedUsers.mockResolvedValue([
      { ...user, full_name: null, phone: null },
    ]);

    render(<UserManagement />);

    await screen.findByText('operador@test.com');

    fireEvent.click(screen.getByRole('button', { name: /editar/i }));

    expect(screen.getByLabelText('Nombre completo')).toHaveValue('');
    expect(screen.getByLabelText('Teléfono')).toHaveValue('');
  });

  it('muestra el estado vacío cuando no hay usuarios', async () => {
    render(<UserManagement />);

    expect(await screen.findByText('No hay usuarios para mostrar.')).toBeInTheDocument();
    expect(screen.getByText('0 cuentas')).toBeInTheDocument();
  });

  it('muestra un error cuando falla la carga con Error', async () => {
    mocks.listManagedUsers.mockRejectedValue(new Error('Error de carga'));

    render(<UserManagement />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Error de carga');
  });

  it('muestra el error genérico cuando falla la carga con un valor no Error', async () => {
    mocks.listManagedUsers.mockRejectedValue('fallo');

    render(<UserManagement />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cargar los usuarios.',
    );
  });

  it('abre y cierra el formulario de creación', async () => {
    render(<UserManagement />);

    await waitFor(() => expect(mocks.listManagedUsers).toHaveBeenCalled());

    openCreateForm();

    expect(screen.getByRole('heading', { name: 'Agregar usuario' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /cerrar/i }));

    expect(screen.queryByRole('heading', { name: 'Agregar usuario' })).not.toBeInTheDocument();
  });

  it('crea un usuario correctamente', async () => {
    render(<UserManagement />);

    openCreateForm();
    fillCreateForm();

    fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    await waitFor(() => {
      expect(mocks.createManagedUser).toHaveBeenCalledWith(
        expect.objectContaining({
          full_name: 'Nuevo Usuario',
          email: 'nuevo@test.com',
          password: '1234567890',
          role: 'operator',
        }),
      );
    });

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Usuario creado correctamente.',
    );
  });

  it('muestra el error del servidor al fallar la creación', async () => {
    mocks.createManagedUser.mockRejectedValue(new Error('No se pudo crear'));

    render(<UserManagement />);

    openCreateForm();
    fillCreateForm();

    fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo crear');
  });

  it('muestra un error genérico cuando la creación falla con un valor no Error', async () => {
    mocks.createManagedUser.mockRejectedValue('fallo');

    render(<UserManagement />);

    openCreateForm();
    fillCreateForm();

    fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo guardar el usuario.',
    );
  });

  it('abre el formulario de edición y actualiza un usuario', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);

    render(<UserManagement />);

    fireEvent.click(await screen.findByRole('button', { name: /editar/i }));

    expect(screen.getByRole('heading', { name: 'Actualizar usuario' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/nombre completo/i), {
      target: { value: 'Nombre Actualizado' },
    });

    fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    await waitFor(() => {
      expect(mocks.updateManagedUser).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({
          full_name: 'Nombre Actualizado',
          password: undefined,
        }),
      );
    });

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Usuario actualizado correctamente.',
    );
  });

  it('envía la nueva contraseña cuando se introduce al editar', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);

    render(<UserManagement />);

    fireEvent.click(await screen.findByRole('button', { name: /editar/i }));

    fireEvent.change(screen.getByLabelText(/nueva contrase/i), {
      target: { value: 'nueva-clave-123' },
    });

    fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    await waitFor(() => {
      expect(mocks.updateManagedUser).toHaveBeenCalledWith(
        'user-1',
        expect.objectContaining({ password: 'nueva-clave-123' }),
      );
    });
  });

  it('permite cambiar el estado activo de una cuenta al editar', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);

    render(<UserManagement />);

    fireEvent.click(await screen.findByRole('button', { name: /editar/i }));

    const checkbox = screen.getByRole('checkbox', { name: /cuenta activa/i });

    expect(checkbox).toBeChecked();

    fireEvent.click(checkbox);

    expect(checkbox).not.toBeChecked();
  });

  it('muestra un error cuando falla la actualización', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);
    mocks.updateManagedUser.mockRejectedValue(new Error('Error al actualizar'));

    render(<UserManagement />);

    fireEvent.click(await screen.findByRole('button', { name: /editar/i }));
    fireEvent.click(screen.getByRole('button', { name: /guardar cambios/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Error al actualizar');
  });

  it('permite cancelar la edición', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);

    render(<UserManagement />);

    fireEvent.click(await screen.findByRole('button', { name: /editar/i }));
    fireEvent.click(screen.getByRole('button', { name: /cancelar/i }));

    expect(screen.queryByRole('heading', { name: 'Actualizar usuario' })).not.toBeInTheDocument();
  });

  it('desactiva un usuario y muestra su nombre', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);

    render(<UserManagement />);

    fireEvent.click(await screen.findByRole('button', { name: /desactivar/i }));

    await waitFor(() => {
      expect(mocks.deactivateManagedUser).toHaveBeenCalledWith('user-1');
    });

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Usuario Prueba fue desactivado.',
    );
  });

  it('usa el correo cuando el usuario no tiene nombre', async () => {
    mocks.listManagedUsers.mockResolvedValue([
      { ...user, full_name: null },
    ]);

    render(<UserManagement />);

    fireEvent.click(await screen.findByRole('button', { name: /desactivar/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'operador@test.com fue desactivado.',
    );
  });

  it('no muestra la acción desactivar para usuarios inactivos', async () => {
    mocks.listManagedUsers.mockResolvedValue([
      { ...user, is_active: false },
    ]);

    render(<UserManagement />);

    await screen.findByText('Inactivo');

    expect(screen.queryByRole('button', { name: /desactivar/i })).not.toBeInTheDocument();
  });

  it('muestra un error cuando falla la desactivación', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);
    mocks.deactivateManagedUser.mockRejectedValue(new Error('No se pudo desactivar'));

    render(<UserManagement />);

    fireEvent.click(await screen.findByRole('button', { name: /desactivar/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo desactivar');
  });

  it('muestra un error genérico cuando la desactivación falla con un valor no Error', async () => {
    mocks.listManagedUsers.mockResolvedValue([user]);
    mocks.deactivateManagedUser.mockRejectedValue('fallo');

    render(<UserManagement />);

    fireEvent.click(await screen.findByRole('button', { name: /desactivar/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudo desactivar el usuario.',
    );
  });
});



