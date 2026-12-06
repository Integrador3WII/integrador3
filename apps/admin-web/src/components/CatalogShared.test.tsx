
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CatalogGate, Modal, Pagination, FormActions } from './CatalogShared';
import { hasCatalogAccess, catalogError, PAGE_SIZE } from '../lib/catalog';

vi.mock('../lib/catalog', () => ({
  hasCatalogAccess: vi.fn(),
  catalogError: vi.fn((error) =>
    error instanceof Error ? error.message : 'Error de catálogo',
  ),
  PAGE_SIZE: 10,
}));

describe('CatalogGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra el contenido cuando el acceso está permitido', async () => {
    vi.mocked(hasCatalogAccess).mockResolvedValue(true);

    render(
      <CatalogGate>
        <p>Contenido privado</p>
      </CatalogGate>,
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(await screen.findByText('Contenido privado')).toBeInTheDocument();
  });

  it('muestra un mensaje cuando el acceso está denegado', async () => {
    vi.mocked(hasCatalogAccess).mockResolvedValue(false);

    render(
      <CatalogGate>
        <p>Contenido privado</p>
      </CatalogGate>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /cuenta de administrador activa/,
    );

    expect(screen.queryByText('Contenido privado')).not.toBeInTheDocument();
  });

  it('muestra el error y permite reintentar', async () => {
    vi.mocked(hasCatalogAccess)
      .mockRejectedValueOnce(new Error('Fallo de conexión'))
      .mockResolvedValueOnce(true);

    render(
      <CatalogGate>
        <p>Contenido privado</p>
      </CatalogGate>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Fallo de conexión',
    );

    fireEvent.click(screen.getByRole('button', { name: /Reintentar/ }));

    expect(await screen.findByText('Contenido privado')).toBeInTheDocument();
    expect(hasCatalogAccess).toHaveBeenCalledTimes(2);
    expect(catalogError).toHaveBeenCalled();
  });

  it('ignora la respuesta si el componente se desmonta antes de recibirla', async () => {
    let resolveAccess!: (value: boolean) => void;

    vi.mocked(hasCatalogAccess).mockReturnValue(
      new Promise<boolean>((resolve) => {
        resolveAccess = resolve;
      }),
    );

    const { unmount } = render(
      <CatalogGate>
        <p>Contenido privado</p>
      </CatalogGate>,
    );

    unmount();
    resolveAccess(true);

    await Promise.resolve();

    expect(hasCatalogAccess).toHaveBeenCalledTimes(1);
  });

  it('ignora el error si el componente se desmonta antes del rechazo', async () => {
    let rejectAccess!: (error: Error) => void;

    vi.mocked(hasCatalogAccess).mockReturnValue(
      new Promise<boolean>((_, reject) => {
        rejectAccess = reject;
      }),
    );

    const { unmount } = render(
      <CatalogGate>
        <p>Contenido privado</p>
      </CatalogGate>,
    );

    unmount();
    rejectAccess(new Error('Fallo después del desmontaje'));

    await Promise.resolve();
    await Promise.resolve();

    expect(catalogError).not.toHaveBeenCalled();
  });
});

describe('Modal', () => {
  it('enfoca el diálogo cuando no encuentra un control inicial', () => {
    const querySpy = vi
      .spyOn(HTMLElement.prototype, 'querySelector')
      .mockReturnValueOnce(null);

    try {
      render(
        <Modal title="Sin control inicial" onClose={vi.fn()}>
          <p>Contenido informativo</p>
        </Modal>,
      );

      expect(screen.getByRole('dialog')).toHaveFocus();
    } finally {
      querySpy.mockRestore();
    }
  });

  it('muestra el diálogo, enfoca el primer control y restaura el foco al cerrar', async () => {
    const previous = document.createElement('button');
    document.body.appendChild(previous);
    previous.focus();

    const onClose = vi.fn();

    const { unmount } = render(
      <Modal title="Editar registro" onClose={onClose}>
        <input aria-label="Nombre" />
      </Modal>,
    );

    const closeButton = screen.getByRole('button', { name: /Cerrar/ });

    await waitFor(() => expect(closeButton).toHaveFocus());
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');

    unmount();

    expect(previous).toHaveFocus();
    previous.remove();
  });

  it('cierra con Escape cuando no está ocupado', () => {
    const onClose = vi.fn();

    render(
      <Modal title="Editar" onClose={onClose}>
        <input aria-label="Nombre" />
      </Modal>,
    );

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('no permite cerrar con Escape cuando está ocupado', () => {
    const onClose = vi.fn();

    render(
      <Modal title="Guardando" onClose={onClose} busy>
        <input aria-label="Nombre" />
      </Modal>,
    );

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Cerrar/ })).toBeDisabled();
  });

  it('cierra desde el botón cuando no está ocupado', () => {
    const onClose = vi.fn();

    render(
      <Modal title="Editar" onClose={onClose}>
        <input aria-label="Nombre" />
      </Modal>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Cerrar/ }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('mantiene el foco dentro del diálogo si desaparece el control enfocado', async () => {
    const { rerender } = render(
      <Modal title="Editar" onClose={vi.fn()}>
        <input aria-label="Nombre" />
      </Modal>,
    );

    const input = screen.getByRole('textbox', { name: 'Nombre' });
    input.focus();

    rerender(
      <Modal title="Editar" onClose={vi.fn()}>
        <p>Contenido actualizado</p>
      </Modal>,
    );

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toHaveFocus();
    });
  });

  it('envuelve el foco al final con Tab y al principio con Shift+Tab', () => {
    render(
      <Modal title="Navegación" onClose={vi.fn()}>
        <input aria-label="Primero" />
        <button type="button">Último</button>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');
    const closeButton = screen.getByRole('button', { name: /Cerrar/ });
    const last = screen.getByRole('button', { name: 'Último' });

    last.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });

    expect(closeButton).toHaveFocus();

    closeButton.focus();
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });

    expect(last).toHaveFocus();
  });

  it('no deja salir del diálogo con Tab cuando no hay controles', () => {
    render(
      <Modal title="Vacío" onClose={vi.fn()} busy>
        <p>Sin controles</p>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');

    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });

    dialog.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
  });

  it('envuelve el foco al último control cuando se usa Shift+Tab desde el diálogo', () => {
    render(
      <Modal title="Navegación" onClose={vi.fn()}>
        <input aria-label="Primero" />
        <button type="button">Último</button>
      </Modal>,
    );

    const dialog = screen.getByRole('dialog');
    const last = screen.getByRole('button', { name: 'Último' });

    dialog.focus();

    fireEvent.keyDown(dialog, {
      key: 'Tab',
      shiftKey: true,
    });

    expect(last).toHaveFocus();
  });
});

describe('Pagination', () => {
  it('deshabilita Anterior en la primera página y permite avanzar', () => {
    const onPage = vi.fn();

    render(<Pagination page={0} count={25} onPage={onPage} />);

    expect(screen.getByText(/25 registros/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));

    expect(onPage).toHaveBeenCalledWith(1);
  });

  it('permite retroceder y deshabilita Siguiente en la última página', () => {
    const onPage = vi.fn();

    render(<Pagination page={2} count={25} onPage={onPage} />);

    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));

    expect(onPage).toHaveBeenCalledWith(1);
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  });

  it('deshabilita ambos botones cuando está ocupado', () => {
    render(<Pagination page={1} count={50} onPage={vi.fn()} busy />);

    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  });

  it('muestra al menos una página cuando no hay registros', () => {
    render(<Pagination page={0} count={0} onPage={vi.fn()} />);

    expect(screen.getByText(/0 registros/)).toHaveTextContent(
      /gina 1 de 1/,
    );
  });

  it('utiliza el tamaño de página configurado', () => {
    render(<Pagination page={0} count={PAGE_SIZE + 1} onPage={vi.fn()} />);

    expect(screen.getByText(/11 registros/)).toHaveTextContent(
      /gina 1 de 2/,
    );
  });
});

describe('FormActions', () => {
  it('permite cancelar y muestra Guardar cambios', () => {
    const onClose = vi.fn();

    render(<FormActions busy={false} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole('button', { name: 'Guardar cambios' }),
    ).toBeEnabled();
  });

  it('deshabilita las acciones y muestra Guardando cuando está ocupado', () => {
    render(<FormActions busy onClose={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Guardando/ })).toBeDisabled();
  });
});

