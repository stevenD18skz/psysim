import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { generarAsignacion } from '@/lib/asignaciones/actions';
import { guardarVariante } from '@/lib/casos/actions';
import { entregarEquipo } from '@/lib/equipo-compartido/actions';
import { AppStoreProvider } from '@/store/app-store-provider';
import { type EscenarioCatalogo, type EstudianteRegistrado } from '@/types';

import { ConfiguradorSesion } from './configurador-sesion';

const push = vi.fn();
const refresh = vi.fn();
const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh, replace }),
  unstable_rethrow: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/asignaciones/actions', () => ({ generarAsignacion: vi.fn() }));
vi.mock('@/lib/equipo-compartido/actions', () => ({ entregarEquipo: vi.fn() }));
// jsdom no tiene matchMedia: el docente está en un computador.
vi.mock('@/hooks/use-es-computador', () => ({ useEsComputador: () => true }));
vi.mock('@/lib/estudiantes/actions', () => ({
  registrarEstudiante: vi.fn(),
  actualizarEstudiante: vi.fn(),
}));
vi.mock('@/lib/casos/actions', () => ({
  guardarVariante: vi.fn(),
  archivarCaso: vi.fn(),
  crearCaso: vi.fn(),
  actualizarCaso: vi.fn(),
  probarPaciente: vi.fn(),
}));

const mockGenerar = vi.mocked(generarAsignacion);
const mockGuardar = vi.mocked(guardarVariante);

function escenario(
  codigo: string,
  titulo: string,
  id: string,
  extra: Partial<EscenarioCatalogo> = {}
): EscenarioCatalogo {
  return {
    id,
    codigo,
    titulo,
    descripcion: `Descripción de ${titulo}.`,
    categoria: 'clinico',
    dificultad: 'basico',
    competenciaCentral: 'Escucha activa',
    configuracion3d: `scenes/${codigo.toLowerCase()}.json`,
    propio: false,
    borrador: null,
    creadoEn: '2026-09-30T10:00:00.000Z',
    npc: {
      id: `${id.slice(0, -1)}9`,
      nombre: `Paciente ${codigo}`,
      edad: 40,
      perfilClinico: `Perfil clínico de ${codigo}.`,
      promptSistema: `Prompt original del paciente del escenario ${codigo}.`,
    },
    ...extra,
  };
}

const E01 = escenario('E-01', 'Duelo y pérdida', '11111111-1111-4111-8111-111111111111');
const E02 = escenario('E-02', 'Ansiedad generalizada', '22222222-2222-4222-8222-222222222222');
const PROPIO = escenario(
  'C-90000001',
  'Mi caso de ansiedad',
  '33333333-3333-4333-8333-333333333333',
  {
    propio: true,
    npc: {
      id: '33333333-3333-4333-8333-333333333339',
      nombre: 'Paciente propio',
      edad: 30,
      perfilClinico: 'Perfil del caso propio.',
      promptSistema: 'Prompt del caso propio redactado por el docente.',
    },
  }
);

function estudiante(
  datos: Partial<EstudianteRegistrado> & Pick<EstudianteRegistrado, 'id' | 'codigo' | 'nombre'>
): EstudianteRegistrado {
  return {
    correo: `${datos.codigo}@correounivalle.edu.co`,
    cuentaVinculada: true,
    avatarId: null,
    creadoEn: '2026-10-01T15:00:00.000Z',
    metricas: {
      sesiones: 3,
      finalizadas: 2,
      enCurso: 0,
      pendientesRetroalimentacion: 0,
      notaPromedio: 4.2,
      codigosPendientes: 0,
      segundosPractica: 80 * 60,
      casos: 2,
      intervenciones: 24,
      ultimaSesion: '2026-10-05T15:00:00.000Z',
    },
    ...datos,
  };
}

const ANA = estudiante({
  id: '55555555-5555-4555-8555-555555555555',
  codigo: '202012345',
  nombre: 'Ana María Pérez',
  avatarId: 'brujula',
});
/** Registro antiguo (sin correo): aún no puede recibir códigos. */
const SIN_CUENTA = estudiante({
  id: '66666666-6666-4666-8666-666666666666',
  codigo: '201911111',
  nombre: 'Pedro Sin Cuenta',
  correo: null,
  cuentaVinculada: false,
});

function renderizar(
  escenarios: EscenarioCatalogo[] = [E01, E02],
  casoInicialId?: string,
  estudiantes: EstudianteRegistrado[] = [],
  estudianteInicial: EstudianteRegistrado | null = null
) {
  return render(
    <AppStoreProvider>
      <ConfiguradorSesion
        escenarios={escenarios}
        casoInicialId={casoInicialId}
        estudiantes={estudiantes}
        estudianteInicial={estudianteInicial}
      />
    </AppStoreProvider>
  );
}

describe('ConfiguradorSesion', () => {
  beforeEach(() => {
    // Radix usa ResizeObserver al abrir los tooltips y jsdom no lo implementa.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      }
    );
    push.mockReset();
    refresh.mockReset();
    mockGenerar.mockReset();
    mockGuardar.mockReset();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('muestra los escenarios y expande el perfil del NPC al seleccionar uno (HU-06 · T02)', async () => {
    const usuario = userEvent.setup();
    renderizar();

    const casos = within(screen.getByRole('radiogroup', { name: /\bCaso\b/ }));
    expect(casos.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByLabelText('Comportamiento del paciente')).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('radio', { name: /Duelo y pérdida/ }));

    expect(screen.getByRole('heading', { name: 'Paciente E-01' })).toBeVisible();
    // El comportamiento va plegado: se despliega con «Ajustar» y el texto completo se abre en modal.
    await usuario.click(screen.getByRole('button', { name: 'Ajustar para esta práctica' }));
    await usuario.click(
      screen.getByRole('button', { name: 'Ver o editar el texto completo (avanzado)' })
    );
    expect(screen.getByLabelText('Comportamiento del paciente')).toHaveValue(E01.npc.promptSistema);
    await usuario.click(screen.getByRole('button', { name: 'Listo' }));

    // Solo un escenario seleccionado a la vez.
    await usuario.click(screen.getByRole('radio', { name: /Ansiedad generalizada/ }));
    expect(screen.getByRole('radio', { name: /Duelo y pérdida/ })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /Ansiedad generalizada/ })).toBeChecked();
    await usuario.click(
      screen.getByRole('button', { name: 'Ver o editar el texto completo (avanzado)' })
    );
    expect(screen.getByLabelText('Comportamiento del paciente')).toHaveValue(E02.npc.promptSistema);
  });

  it('muestra errores inline si se intenta generar el código sin completar el formulario (HU-06 · T03)', async () => {
    const usuario = userEvent.setup();
    renderizar([E01, E02], undefined, [ANA]);

    await usuario.click(screen.getByRole('button', { name: /Generar código/ }));

    expect(await screen.findByText('Selecciona un escenario para continuar.')).toBeVisible();
    expect(screen.getByText('Elige al estudiante que va a practicar.')).toBeVisible();
    expect(mockGenerar).not.toHaveBeenCalled();
  });

  it('asigna el caso al estudiante y muestra el código para enviárselo', async () => {
    mockGenerar.mockResolvedValue({
      ok: true,
      datos: {
        id: '77777777-7777-4777-8777-777777777777',
        codigo: 'abc-defg-hij',
        expiraEn: '2026-10-14T20:00:00.000Z',
      },
    });
    const usuario = userEvent.setup();
    renderizar([E01, E02], undefined, [ANA]);

    await usuario.click(screen.getByRole('radio', { name: /Duelo y pérdida/ }));
    await usuario.type(screen.getByRole('combobox'), 'perez');
    await usuario.click(screen.getByRole('option', { name: /Ana María Pérez/ }));
    expect(screen.getByTestId('estudiante-elegido')).toHaveTextContent('Ana María Pérez');

    await usuario.click(screen.getByRole('radio', { name: '3 días' }));
    // La consulta dura 15 minutos si el docente no elige otra duración.
    expect(screen.getByRole('radio', { name: '15 min' })).toBeChecked();
    await usuario.click(screen.getByRole('radio', { name: '20 min' }));
    await usuario.click(screen.getByRole('button', { name: /Generar código/ }));

    expect(mockGenerar).toHaveBeenCalledWith({
      escenarioId: E01.id,
      promptSistema: E01.npc.promptSistema,
      estudianteId: ANA.id,
      vigenciaDias: 3,
      duracionMinutos: 20,
      solicitudId: expect.any(String),
    });
    const dialogo = await screen.findByRole('dialog', { name: /Código listo para/ });
    expect(within(dialogo).getByTestId('codigo-acceso')).toHaveTextContent('abc-defg-hij');
    expect(within(dialogo).getByText(/\/unirse\/abc-defg-hij$/)).toBeVisible();
    const accionesEnvio = within(dialogo)
      .getAllByRole('button')
      .map(b => b.textContent?.trim());
    expect(accionesEnvio.slice(0, 3)).toEqual(['Copiar código', 'Copiar enlace', 'Compartir']);
    expect(within(dialogo).getByRole('link', { name: /Ver ficha de/ })).toHaveAttribute(
      'href',
      `/estudiantes/${ANA.id}`
    );
    // La simulación no se abre sola en el equipo del docente: solo si él lo entrega.
    expect(push).not.toHaveBeenCalled();

    // Modo presencial: el docente confirma y entrega este computador al estudiante.
    const claveBorrador = 'psysim:borrador-retro:docente:practica:general';
    const claveAnotaciones = 'psysim:borrador-retro:docente:practica:anotaciones';
    sessionStorage.setItem(claveBorrador, 'Comentario pendiente');
    sessionStorage.setItem(claveAnotaciones, 'Anotación pendiente');
    vi.mocked(entregarEquipo)
      .mockResolvedValueOnce({ ok: false, error: 'No pudimos preparar el equipo.' })
      .mockResolvedValueOnce({ ok: true, datos: null });
    replace.mockImplementationOnce(() => {
      expect(sessionStorage.getItem(claveBorrador)).toBeNull();
      expect(sessionStorage.getItem(claveAnotaciones)).toBeNull();
    });

    const confirmarEntrega = async () => {
      await usuario.click(
        within(dialogo).getByRole('button', { name: /Practicar en este equipo/ })
      );
      const confirmacion = await screen.findByRole('alertdialog', {
        name: /¿Ana practica en este computador\?/,
      });
      await usuario.click(
        within(confirmacion).getByRole('button', { name: /Cerrar mi sesión y entregar/ })
      );
    };

    await confirmarEntrega();
    expect(sessionStorage.getItem(claveBorrador)).toBe('Comentario pendiente');
    expect(sessionStorage.getItem(claveAnotaciones)).toBe('Anotación pendiente');
    expect(replace).not.toHaveBeenCalled();
    await confirmarEntrega();
    expect(entregarEquipo).toHaveBeenCalledWith({ id: '77777777-7777-4777-8777-777777777777' });
    expect(replace).toHaveBeenCalledWith('/entrega');
  });

  it('la vigencia por defecto es de 7 días', async () => {
    mockGenerar.mockResolvedValue({ ok: false, error: 'x' });
    const usuario = userEvent.setup();
    renderizar([E01], E01.id, [ANA], ANA);

    expect(screen.getByRole('radio', { name: '7 días' })).toBeChecked();
    await usuario.click(screen.getByRole('button', { name: /Generar código/ }));
    expect(mockGenerar).toHaveBeenCalledWith(expect.objectContaining({ vigenciaDias: 7 }));
  });

  it('mantiene la solicitud al reintentar y usa otra al cambiar la asignación', async () => {
    mockGenerar.mockResolvedValue({ ok: false, error: 'No pudimos confirmar el resultado.' });
    const usuario = userEvent.setup();
    renderizar([E01], E01.id, [ANA], ANA);
    const generar = screen.getByRole('button', { name: /Generar código/ });
    const intentarGenerar = async (intento: number) => {
      await usuario.click(generar);
      await waitFor(() => expect(mockGenerar).toHaveBeenCalledTimes(intento));
      await waitFor(() => expect(generar).toBeEnabled());
    };

    await intentarGenerar(1);
    await intentarGenerar(2);
    const tresDias = screen.getByRole('radio', { name: '3 días' });
    await waitFor(() => expect(tresDias).toBeEnabled());
    await usuario.click(tresDias);
    expect(tresDias).toBeChecked();
    await intentarGenerar(3);

    const solicitudes = mockGenerar.mock.calls.map(
      ([valores]) => (valores as { solicitudId: string }).solicitudId
    );
    expect(solicitudes[1]).toBe(solicitudes[0]);
    expect(solicitudes[2]).not.toBe(solicitudes[0]);
    expect(mockGenerar).toHaveBeenLastCalledWith(expect.objectContaining({ vigenciaDias: 3 }));
  });

  it('muestra el error del servidor si no se pudo generar el código', async () => {
    mockGenerar.mockResolvedValue({ ok: false, error: 'No pudimos generar el código.' });
    const usuario = userEvent.setup();
    renderizar([E01], E01.id, [ANA], ANA);

    await usuario.click(screen.getByRole('button', { name: /Generar código/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos generar el código.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('permite deseleccionar el caso pulsándolo de nuevo y oculta el paso del paciente', async () => {
    const usuario = userEvent.setup();
    renderizar();

    const duelo = screen.getByRole('radio', { name: /Duelo y pérdida/ });
    await usuario.click(duelo);
    expect(duelo).toBeChecked();
    await usuario.click(screen.getByRole('button', { name: 'Ajustar para esta práctica' }));
    await usuario.click(
      screen.getByRole('button', { name: 'Ver o editar el texto completo (avanzado)' })
    );
    expect(screen.getByRole('dialog', { name: /Texto completo de Paciente/ })).toBeVisible();
    expect(screen.getByLabelText('Comportamiento del paciente')).toBeVisible();
    await usuario.click(screen.getByRole('button', { name: 'Listo' }));

    await usuario.click(duelo);
    expect(duelo).not.toBeChecked();
    expect(
      screen.queryByRole('button', { name: 'Ver o editar el texto completo (avanzado)' })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Guardar como mi caso/ })).toBeDisabled();

    // Se puede volver a elegir el mismo u otro caso.
    await usuario.click(duelo);
    expect(duelo).toBeChecked();
  });

  it('invita a crear un caso cuando "Mis casos" está vacío', async () => {
    const usuario = userEvent.setup();
    renderizar();

    // Por defecto muestra «Casos predefinidos» y no mezcla ambas secciones a la vez.
    expect(screen.queryByText(/Aquí vivirán tus casos/)).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: /Mis casos/ }));
    expect(screen.getByText(/Aquí vivirán tus casos/)).toBeVisible();
    expect(screen.getByRole('link', { name: /Crear mi primer caso/ })).toBeVisible();
    expect(screen.getByRole('link', { name: /Crear mi primer caso/ })).toHaveAttribute(
      'href',
      '/configuracion/casos/nuevo'
    );
  });

  it('lista los casos propios primero cuando hay, y los separa de los predefinidos', async () => {
    const usuario = userEvent.setup();
    renderizar([E01, PROPIO]);

    const pestanas = within(screen.getByRole('group', { name: 'Secciones de casos' }))
      .getAllByRole('button')
      .map(b => b.textContent);
    expect(pestanas[0]).toMatch(/^Mis casos/);
    expect(pestanas[1]).toMatch(/^Casos predefinidos/);

    // Con casos propios creados, abre directo en «Mis casos» sin mezclar secciones.
    expect(screen.getByRole('radio', { name: /Mi caso de ansiedad/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Duelo y pérdida/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Aquí vivirán tus casos/)).not.toBeInTheDocument();
    // Con casos, la creación es una tarjeta punteada junto a ellos.
    expect(screen.getByRole('link', { name: /Crear caso nuevo/ })).toHaveAttribute(
      'href',
      '/configuracion/casos/nuevo'
    );
    expect(
      screen.getByRole('link', { name: 'Editar el caso Mi caso de ansiedad' })
    ).toHaveAttribute('href', `/configuracion/casos/${PROPIO.id}`);
    expect(
      screen.getByRole('link', { name: 'Usar de base el caso Mi caso de ansiedad' })
    ).toHaveAttribute('href', `/configuracion/casos/nuevo?desde=${PROPIO.id}`);

    await usuario.click(
      screen.getByRole('button', { name: 'Eliminar el caso Mi caso de ansiedad' })
    );
    expect(screen.getByRole('alert')).toHaveTextContent('¿Eliminar?');
    expect(screen.getByRole('button', { name: 'Sí, eliminar' })).toHaveFocus();
    // Las acciones van fuera del <label>: pulsarlas no selecciona el caso.
    expect(screen.getByRole('radio', { name: /Mi caso de ansiedad/ })).not.toBeChecked();

    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(
      screen.getByRole('button', { name: 'Eliminar el caso Mi caso de ansiedad' })
    ).toBeVisible();

    await usuario.click(screen.getByRole('button', { name: /Casos predefinidos/ }));
    expect(screen.getByRole('radio', { name: /Duelo y pérdida/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Mi caso de ansiedad/ })).not.toBeInTheDocument();
  });

  it('llega con un caso propio preseleccionado y su prompt cargado', async () => {
    const usuario = userEvent.setup();
    renderizar([E01, PROPIO], PROPIO.id);

    expect(screen.getByRole('radio', { name: /Mi caso de ansiedad/ })).toBeChecked();
    await usuario.click(screen.getByRole('button', { name: 'Ajustar para esta práctica' }));
    await usuario.click(
      screen.getByRole('button', { name: 'Ver o editar el texto completo (avanzado)' })
    );
    expect(screen.getByLabelText('Comportamiento del paciente')).toHaveValue(
      PROPIO.npc.promptSistema
    );
  });

  it('habilita "Guardar como mi caso" solo con un caso seleccionado', async () => {
    const usuario = userEvent.setup();
    renderizar();

    const boton = screen.getByRole('button', { name: /Guardar como mi caso/ });
    expect(boton).toBeDisabled();

    await usuario.click(screen.getByRole('radio', { name: /Duelo y pérdida/ }));
    expect(boton).toBeEnabled();
  });

  it('guarda el prompt editado como caso propio y recarga la lista', async () => {
    const usuario = userEvent.setup();
    mockGuardar.mockResolvedValue({
      ok: true,
      datos: { id: '55555555-5555-4555-8555-555555555555' },
    });
    renderizar();

    await usuario.click(screen.getByRole('radio', { name: /Duelo y pérdida/ }));
    await usuario.click(screen.getByRole('button', { name: 'Ajustar para esta práctica' }));
    await usuario.click(
      screen.getByRole('button', { name: 'Ver o editar el texto completo (avanzado)' })
    );
    const dialogoPrompt = screen.getByRole('dialog', { name: /Texto completo de Paciente/ });
    const prompt = within(dialogoPrompt).getByLabelText('Comportamiento del paciente');
    await usuario.clear(prompt);
    await usuario.type(prompt, 'Un prompt ajustado por el docente para el grupo A.');
    await usuario.click(within(dialogoPrompt).getByRole('button', { name: 'Listo' }));
    // Editado a mano: los ajustes rápidos quedan en pausa y se usa el texto.
    expect(screen.getByText('Usará el texto que editaste.')).toBeVisible();

    await usuario.click(screen.getByRole('button', { name: /Guardar como mi caso/ }));
    const nombre = screen.getByLabelText('Nombre del caso');
    await usuario.clear(nombre);
    await usuario.type(nombre, 'Duelo — grupo A{Enter}');

    expect(mockGuardar).toHaveBeenCalledWith({
      escenarioId: E01.id,
      titulo: 'Duelo — grupo A',
      prompt: 'Un prompt ajustado por el docente para el grupo A.',
    });
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('ajusta al paciente sin escribir instrucciones y lo envía con el código', async () => {
    mockGenerar.mockResolvedValue({ ok: false, error: 'Servidor de prueba sin respuesta.' });
    const usuario = userEvent.setup();
    renderizar([E01], E01.id, [ANA], ANA);

    await usuario.click(screen.getByRole('button', { name: 'Ajustar para esta práctica' }));
    await usuario.click(screen.getByRole('radio', { name: /Más reservado/ }));
    await usuario.click(screen.getByRole('button', { name: 'desconfiado' }));
    await usuario.type(
      screen.getByLabelText('Una indicación con tus palabras (opcional)'),
      'Hoy llega tarde'
    );

    // El resumen dice en lenguaje cotidiano qué cambiará.
    expect(screen.getByText(/Así cambiará .* en esta práctica:/)).toBeVisible();
    expect(screen.getByText('Se muestra desconfiado.')).toBeVisible();

    await usuario.click(screen.getByRole('button', { name: /Generar código/ }));
    const enviado = (mockGenerar.mock.calls[0]![0] as { promptSistema: string }).promptSistema;
    expect(enviado.startsWith(E01.npc.promptSistema)).toBe(true);
    expect(enviado).toContain('Ajustes del docente para esta práctica');
    expect(enviado).toContain('te cuesta más abrirte');
    expect(enviado).toContain('Indicación del docente: Hoy llega tarde.');
  }, 20_000);

  it('«Volver al original» deshace los ajustes', async () => {
    const usuario = userEvent.setup();
    renderizar([E01], E01.id);

    await usuario.click(screen.getByRole('button', { name: 'Ajustar para esta práctica' }));
    await usuario.click(screen.getByRole('radio', { name: /Se abre más/ }));
    await usuario.click(
      screen.getByRole('button', { name: 'Ver o editar el texto completo (avanzado)' })
    );
    const dialogoPrompt = screen.getByRole('dialog', { name: /Texto completo de Paciente/ });
    const texto = within(dialogoPrompt).getByLabelText('Comportamiento del paciente');
    expect((texto as HTMLTextAreaElement).value).toContain('Ajustes del docente');

    await usuario.click(within(dialogoPrompt).getByRole('button', { name: 'Volver al original' }));
    expect(texto).toHaveValue(E01.npc.promptSistema);
    await usuario.click(within(dialogoPrompt).getByRole('button', { name: 'Listo' }));
    expect(screen.getByText(/se comportará como describe el caso/)).toBeVisible();
  });

  it('con muchos casos, el paso 1 tiene buscador', async () => {
    const usuario = userEvent.setup();
    const muchos = Array.from({ length: 7 }, (_, i) => ({
      ...E01,
      id: `0000000${i}-0000-4000-8000-000000000000`,
      codigo: `E-1${i}`,
      titulo: i === 3 ? 'Caso de insomnio' : `Caso ${i}`,
    }));
    renderizar(muchos);

    await usuario.type(screen.getByLabelText('Buscar un caso'), 'insomnio');
    expect(screen.getAllByRole('radio', { name: /^E-1\d/ })).toHaveLength(1);
    expect(screen.getByRole('radio', { name: /Caso de insomnio/ })).toBeInTheDocument();
  });

  it('al añadir una sugerencia en indicaciones y borrar un carácter, no vuelve a aparecer hasta vaciar el campo', async () => {
    const usuario = userEvent.setup();
    renderizar([E01], E01.id);

    await usuario.click(screen.getByRole('button', { name: 'Ajustar para esta práctica' }));
    const sugerencia = '+ Llega tarde y apurado; al principio quiere irse pronto.';
    await usuario.click(screen.getByRole('button', { name: sugerencia }));
    expect(screen.queryByRole('button', { name: sugerencia })).not.toBeInTheDocument();

    const campo = screen.getByLabelText('Una indicación con tus palabras (opcional)');
    await usuario.type(campo, '{Backspace}');
    expect(screen.queryByRole('button', { name: sugerencia })).not.toBeInTheDocument();

    await usuario.clear(campo);
    expect(screen.getByRole('button', { name: sugerencia })).toBeInTheDocument();
  });

  it('abre las 15 reglas exactas de la IA en un diálogo ordenado por categorías', async () => {
    const usuario = userEvent.setup();
    renderizar([E01], E01.id);

    await usuario.click(
      screen.getByRole('button', { name: 'Ver las 15 reglas exactas que recibe la IA' })
    );
    expect(
      screen.getByRole('dialog', { name: /Las 15 reglas exactas que recibe la IA/ })
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Personaje y naturalidad' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ritmo y vínculo clínico' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Límites clínicos y reserva' })).toBeInTheDocument();
  });

  it('permite añadir un dato que guarda el paciente con su condición', async () => {
    const usuario = userEvent.setup();
    renderizar([E01], E01.id);

    await usuario.click(screen.getByRole('button', { name: 'Ajustar para esta práctica' }));
    await usuario.click(screen.getByRole('button', { name: 'Añadir algo que guarda' }));

    await usuario.type(screen.getByLabelText('Qué guarda'), 'Discutió con su hermana');
    await usuario.type(screen.getByLabelText('Lo cuenta solo si…'), 'le preguntan por su familia');

    expect(screen.getByText('Guarda: Discutió con su hermana.')).toBeVisible();
  });

  describe('estudiantes', () => {
    it('sin estudiantes con cuenta invita a registrarlos', () => {
      renderizar([E01, E02], undefined, [SIN_CUENTA]);

      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(screen.getByText(/Aún no tienes estudiantes\./)).toBeVisible();
      expect(screen.getByRole('button', { name: /Registrar estudiante/ })).toBeVisible();
    });

    it('el buscador solo ofrece a los estudiantes con cuenta', async () => {
      const usuario = userEvent.setup();
      renderizar([E01, E02], undefined, [ANA, SIN_CUENTA]);

      await usuario.click(screen.getByRole('combobox'));
      const opcionAna = screen.getByRole('option', { name: /Ana María Pérez/ });
      expect(opcionAna).toBeVisible();
      expect(opcionAna.querySelector('svg.lucide-compass')).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: /Pedro Sin Cuenta/ })).not.toBeInTheDocument();
    });

    it('se elige con el teclado: flechas y Enter (sin enviar el formulario)', async () => {
      const usuario = userEvent.setup();
      renderizar([E01, E02], undefined, [ANA]);

      await usuario.click(screen.getByRole('combobox'));
      await usuario.keyboard('2020{ArrowDown}{Enter}');

      expect(screen.getByTestId('estudiante-elegido')).toHaveTextContent('Ana María Pérez');
      expect(mockGenerar).not.toHaveBeenCalled();
    });

    it('"Cambiar" quita al estudiante elegido', async () => {
      const usuario = userEvent.setup();
      renderizar([E01, E02], undefined, [ANA], ANA);

      expect(screen.getByTestId('estudiante-elegido')).toHaveTextContent('Ana María Pérez');
      await usuario.click(screen.getByRole('button', { name: /Cambiar/ }));
      expect(screen.queryByTestId('estudiante-elegido')).not.toBeInTheDocument();
      expect(screen.getByRole('combobox')).toBeVisible();
    });

    it('el botón lateral del buscador abre y cierra la lista de estudiantes', async () => {
      const usuario = userEvent.setup();
      renderizar([E01, E02], undefined, [ANA]);

      expect(screen.queryByRole('option', { name: /Ana María Pérez/ })).not.toBeInTheDocument();

      await usuario.click(screen.getByRole('button', { name: 'Mostrar lista de estudiantes' }));
      expect(screen.getByRole('option', { name: /Ana María Pérez/ })).toBeVisible();

      await usuario.click(screen.getByRole('button', { name: 'Ocultar lista de estudiantes' }));
      expect(screen.queryByRole('option', { name: /Ana María Pérez/ })).not.toBeInTheDocument();
    });

    it('un estudiante preseleccionado sin cuenta no queda elegido', () => {
      renderizar([E01, E02], undefined, [ANA, SIN_CUENTA], SIN_CUENTA);
      expect(screen.queryByTestId('estudiante-elegido')).not.toBeInTheDocument();
    });
  });

  it('ofrece cambiar de pestaña si la búsqueda solo coincide en la otra sección', async () => {
    const usuario = userEvent.setup();
    const otros = Array.from({ length: 6 }, (_, i) =>
      escenario(`E-2${i}`, `Caso oficial ${i}`, `9999999${i}-0000-4000-8000-000000000000`)
    );
    renderizar([PROPIO, E01, ...otros]);

    // Con casos propios abre en «Mis casos»; al buscar un caso predefinido ofrece saltar allí.
    await usuario.type(screen.getByLabelText('Buscar un caso'), 'Duelo');
    await usuario.click(screen.getByRole('button', { name: 'Ver 1 en Casos predefinidos' }));
    expect(screen.getByRole('radio', { name: /Duelo y pérdida/ })).toBeVisible();
  });

  it('pagina los casos propios cuando hay más de 12 y reinicia la página al buscar', async () => {
    const propios = Array.from({ length: 14 }, (_, i) => {
      const numero = String(i + 1).padStart(2, '0');
      return escenario(
        `C-900000${numero}`,
        `Caso propio ${numero}`,
        `44444444-4444-4444-8444-4444444444${numero}`,
        {
          propio: true,
          creadoEn: `2026-10-${String(28 - i).padStart(2, '0')}T10:00:00.000Z`,
        }
      );
    });
    const usuario = userEvent.setup();
    renderizar([E01, ...propios]);

    expect(screen.getByText('1–12 de 14 casos')).toBeVisible();
    expect(screen.getByRole('radio', { name: /Caso propio 01/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Caso propio 13/ })).not.toBeInTheDocument();

    await usuario.click(screen.getByRole('button', { name: 'Página 2' }));
    expect(screen.getByText('13–14 de 14 casos')).toBeVisible();
    expect(screen.getByRole('radio', { name: /Caso propio 13/ })).toBeInTheDocument();

    await usuario.type(screen.getByLabelText('Buscar un caso'), 'Caso propio 01');
    expect(screen.getByRole('radio', { name: /Caso propio 01/ })).toBeInTheDocument();
  });

  it('envuelve las acciones de casos propios y deja la barra final pegajosa solo desde sm', () => {
    const { container } = renderizar([E01, PROPIO]);
    const barra = container.querySelector('[data-tour="config-generar"]');
    expect(barra).toBeInTheDocument();
    expect(barra).toHaveClass('sm:sticky');
    expect(barra).not.toHaveClass('sticky');
    expect(
      within(barra as HTMLElement).getByRole('button', { name: /Guardar como mi caso/ })
    ).toBeInTheDocument();
    expect(
      within(barra as HTMLElement).getByRole('button', { name: /Generar código/ })
    ).toBeInTheDocument();

    const filaAcciones = screen
      .getByRole('button', { name: 'Eliminar el caso Mi caso de ansiedad' })
      .closest('div');
    expect(filaAcciones).toHaveClass('flex-wrap');
  });
});
