import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { consultarPlazoSalida } from '@/app/(protected)/simulacion/plazo-salida';
import { formatearHora } from '@/lib/fechas';
import { AppStoreProvider } from '@/store/app-store-provider';

import { BotonAjustes, BotonSalir } from './controles-hud';

vi.mock('@/app/(protected)/simulacion/plazo-salida', () => ({ consultarPlazoSalida: vi.fn() }));

const { disponible } = vi.hoisted(() => ({ disponible: { valor: true } }));
vi.mock('@/lib/audio/voz-sistema', () => ({
  callarVozSistema: vi.fn(),
  guardarModoVoz: vi.fn(),
  hablarConVozSistema: vi.fn(),
  leerModoVoz: () => 'inventada',
  suscribirModoVoz: () => () => {},
  vozSistemaDisponible: () => disponible.valor,
}));

async function abrir() {
  const usuario = userEvent.setup();
  render(<BotonAjustes />);
  await usuario.click(screen.getByRole('button', { name: 'Ajustes del consultorio y ayuda' }));
  return usuario;
}

describe('BotonAjustes (HU-17: menos botones en la barra de la simulación)', () => {
  beforeEach(() => {
    localStorage.clear();
    disponible.valor = true;
    document.exitPointerLock = vi.fn();
  });

  it('es un solo botón con nombre accesible', () => {
    render(<BotonAjustes />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Ajustes del consultorio y ayuda' })
    ).toBeInTheDocument();
  });

  it('libera el ratón al abrirse (con el ratón capturado no se puede usar un menú)', async () => {
    await abrir();
    expect(document.exitPointerLock).toHaveBeenCalled();
  });

  it('reúne el ambiente emocional y la voz del paciente', async () => {
    await abrir();
    expect(screen.getByRole('switch', { name: 'Ambiente emocional' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Voz del paciente' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Voz inventada/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Voz del sistema/ })).not.toBeChecked();
  });

  it('el ambiente emocional se activa y se desactiva, y lo anuncia', async () => {
    const usuario = await abrir();
    const interruptor = screen.getByRole('switch', { name: 'Ambiente emocional' });
    expect(interruptor).toBeChecked();
    expect(screen.getByText('Ambiente emocional activado')).toBeInTheDocument();

    await usuario.click(interruptor);
    expect(interruptor).not.toBeChecked();
    expect(screen.getByText('Ambiente emocional desactivado')).toBeInTheDocument();
  });

  it('aclara que el ambiente no mide el desempeño', async () => {
    await abrir();
    expect(screen.getByText(/No mide tu desempeño/)).toBeInTheDocument();
  });

  it('si el navegador no trae voz en español, solo ofrece el ambiente', async () => {
    disponible.valor = false;
    await abrir();
    expect(screen.getByRole('switch', { name: 'Ambiente emocional' })).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });
});

it('permite consultar los controles y abrir el manual desde el mismo menú', async () => {
  const usuario = await abrir();
  await usuario.click(screen.getByText('Controles'));
  expect(screen.getByText('caminar')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Manual de uso' })).toBeVisible();
});

it('al salir avisa si la consulta y el margen vencen antes que la inactividad', async () => {
  const usuario = userEvent.setup();
  const vence = new Date('2026-11-20T15:07:00Z');
  vi.mocked(consultarPlazoSalida).mockResolvedValueOnce({ vence, motivo: 'consulta' });
  render(
    <AppStoreProvider>
      <BotonSalir sesionId="s1" />
    </AppStoreProvider>
  );
  const salir = screen.getByRole('button', { name: 'Salir' });
  await usuario.click(salir);
  expect(consultarPlazoSalida).toHaveBeenCalledWith({ sesionId: 's1' });
  expect(await screen.findByText(/margen de cierre/)).toHaveTextContent(
    formatearHora(vence).replace(/\s/g, ' ')
  );
  await usuario.keyboard('{Escape}');
  expect(salir).toHaveFocus();
  vi.mocked(consultarPlazoSalida).mockRejectedValueOnce(new Error());
  await usuario.click(salir);
  expect(await screen.findByText(/Revisa tu conexión/)).toBeVisible();
});
