# Estado del proyecto y cómo retomarlo (1 de diciembre de 2026)

Documento de relevo: lo que se hizo, dónde está cada cosa y lo que sigue. Sirve para retomar el
trabajo en un chat nuevo o con otra persona sin releer toda la conversación.

## Rediseño 3D y revisión de UI/UX (1 de enero de 2027)

Integrado en `develop` (PR #44 y #45); falta llevarlo a `main`. El autor dio su visto bueno a los
pacientes, a la interfaz y a los 12 consultorios.

- **Modelos propios:** los 12 pacientes, el mobiliario y los objetos se modelaron con Blender
  ([`docs/personajes-3d.md`](personajes-3d.md)). Ya no se usan modelos de terceros en las escenas.
- **Consultorios:** los 12 se llenaron en estilo mid-century, cada uno con carácter propio y según su
  motivo de consulta. Lo que cada caso debe evitar está en [`docs/modelos-3d.md`](modelos-3d.md) y lo
  vigila `src/lib/escena/mobiliario.test.ts` (salvo E-04, que solo está en la guía).
- **Rostro:** cejas, párpados y boca facetados; la cara en calma pasa por matices pequeños
  (`src/lib/npc/matices-rostro.ts`) que no cambian la emoción.
- **Interfaz** (revisión de Codex, Gemini y Claude con <https://lawsofux.com/>): «Ajustes y ayuda»
  reúne controles y manual, la conversación se puede plegar sin perder el borrador, el dictado
  explica sus errores, el plazo para volver es el real (`src/lib/sesiones/vencimiento.ts`) y las
  listas del docente se leen bien en el celular.
- **Comprobado:** lint, tipos, formato, 2324 pruebas unitarias y las E2E, incluidas las de IA real y
  las escenas 3D. Las pantallas nuevas se miraron en el navegador a 1366 y 390 px. Varias E2E estaban
  desfasadas desde noviembre y se pusieron al día sin rebajar lo que comprueban.
- **Dependencias al día:** Next 16.5, Three 0.188 y las demás subidas menores; `pnpm audit` queda sin
  avisos. Playwright sigue en 1.64.1: la 1.66 exige descargar otro navegador.
- **Rendimiento:** con la GPU de un equipo con RX 6600 y a 1366 × 768, E-01, E-04 y E-09 pasan de
  180 FPS y cargan en menos de 4 s.
- **E2E de `presencial` (resuelto):** la espera de 6 a 9 s tras el ingreso no era de PsySim. El
  Chromium de las pruebas se bloqueaba al desechar la página anterior con la gráfica simulada por
  software; con la GPU, el mismo paso tarda 0,8 s. En Windows las E2E ya usan la GPU.
- **Falta mirar:** recorrer a mano los consultorios nuevos y medir la fluidez en un portátil sencillo.
- **Sin repetir:** `medicion-rendimiento` (los números del documento de grado).
- **Orquestador:** durante estas pruebas respondió 503 y el paciente contestó con Gemini, el respaldo.
  Conviene revisarlo antes de la próxima demostración.
- **Decide el autor:** latencias y «Cerrar sesión» en `/resultados` (HU-21), exportación imprimible,
  pestaña inicial de casos y jerarquía de las instrucciones.

## Para retomar rápido (sesión del 22 de noviembre al 1 de diciembre)

**Entregado:** el documento de avance para la continuación de Trabajo de Grado I 2027-1 (carta en
el Escritorio, `Carta_Continuacion_TG1_2027-1.pdf`, firmada el 25 de noviembre: objetivos al 100,
100 y 60 %). El PDF subido es
`Escritorio/TG-BrayanStevenNarvaez-PlataformaWeb3D-Psicologia-Avance-2026-11.pdf`, una copia de
`docs/doc_grado/pdf/principal.pdf` del 30 de noviembre: 171 páginas, portada con «Versión de
avance» y 13 marcas rojas, todas de contenido que la carta declara pendiente.

**Sin commit** (el autor pidió no hacer commit hasta que lo diga). En `develop`, sobre `e6127d9`
(que tampoco tiene push):

- Código, con `pnpm typecheck`, lint, formato y 2218 pruebas unitarias en verde:
  `src/lib/ia/reglas.ts` (`REGLAS_DE_SEGURIDAD`, `TEXTO_REGLAS_DE_SEGURIDAD`),
  `src/lib/orquestador/mapeo.ts` (las reglas de seguridad al final del `context`;
  `VERSION_MAPEO` 5), `src/components/simulacion/instrucciones-caso.tsx` (nombra al orquestador y
  a Gemini) y sus pruebas (`reglas.test.ts`, `mapeo.test.ts`, `sincronizar.test.ts`).
- Documentos: este archivo, `docs/manual-de-uso.md` y `docs/orquestador.md`.
- Commit sugerido en una rama `fix/reglas-orquestador` desde `develop`:
  `fix(orquestador): el paciente del orquestador recibe las reglas de seguridad`.
- `docs/doc_grado/` no está en git: el LaTeX, las figuras y el PDF solo existen en este equipo.

**Lo siguiente, en orden:**

1. Commit y push cuando el autor lo autorice; desplegar y probar con el orquestador real que el
   paciente no describe métodos de autolesión ni diagnostica (RNF-06.4). Si pasa, RF-03.2 deja de
   ser «No cumple» en la Tabla D de verificación.
2. Mandar el PDF de avance a los directores: tiene cambios del 22 al 30 de noviembre que no han
   visto, y su capítulo 5 es más crítico que la carta (15 requerimientos sin cumplir).
3. Respaldar `docs/doc_grado/` (Drive u otra copia).
4. Decidir con los directores qué hacer con los 15 incumplimientos (corregir o cambiar el
   requerimiento de forma declarada; nunca reescribir el criterio para que cumpla).
5. Congelar la versión, repetir E2E y rendimiento sobre ella y hacer la evaluación con usuarios
   (cronograma de la carta: semanas 1 a 4 de 2027-1).
6. Las marcas `\pendiente{}` del autor (lista en «Documento de grado», al final).

**Cómo se trabaja el documento:** `docs/doc_grado/latex/compilar.ps1` compila (3 a 6 min) y deja el
PDF en `docs/doc_grado/pdf/`. MiKTeX trae `pdftoppm` y `pdftotext` para revisar páginas. Los
diagramas se regeneran desde `latex/fuentes-diagramas/final-*.mmd` con mermaid-cli 11.17.0
(`PUPPETEER_SKIP_DOWNLOAD=1 npm i --ignore-scripts @mermaid-js/mermaid-cli@11.17.0` en una carpeta
aparte; `mmdc -t neutral -b white -s 3` con el Chrome del sistema en `puppeteer.json` y
`{"theme":"neutral","themeVariables":{"fontFamily":"Arial"}}` como configuración; componentes y
despliegue usan `layout: elk`). Las seis figuras de arquitectura se regeneraron el 30 de
noviembre; las PNG anteriores no tienen copia.

## Dónde está todo

- **`main`** (producción) está en `0f861b2`: la PR #31 (18 de noviembre) integró las correcciones
  de la auditoría de Fable, el orquestador de NPC, el cierre del orquestador y el tiempo de
  consulta; la PR #32, el contexto del caso sin etiquetas de emoción.
- **`develop`** (staging) va 39 commits por delante de `main` (a 22 de noviembre): el trabajo de
  interfaz del 18 y 19 de noviembre (avatares de cuenta, portada pública y guía `/manual`, inicio
  del Administrador, configurador de prácticas, Revisiones, fichas, casos, recorridos guiados y
  pistas para el docente), las correcciones de la auditoría de Codex, las de accesibilidad del 21
  de noviembre y el manual en diálogo con las pistas de la primera práctica. Falta la PR de
  `develop` a `main`.
- **`main` está protegida** desde el 5 de noviembre: solo entra por PR y con el check «Lint,
  tipos, formato y pruebas» en verde; sin push forzado ni borrado.
- **Documento de grado:** `docs/doc_grado/` (LaTeX e instrumentos de evaluación) queda fuera de git a
  propósito. Compila en local con `docs/doc_grado/latex/compilar.ps1` (MiKTeX) o en Overleaf.
- **Backlog de Taiga:** actualizado el 8 de noviembre con la API: 58 historias (HU-31 a HU-59
  nuevas), Sprint 7 creado y sprints 3, 5 y 6 cerrados. Lo subido y las decisiones están en
  [`docs/taiga-borrador.md`](taiga-borrador.md). Las exportaciones (`taiga*.json`) no van a git.
- **Diseño:** el archivo de Figma de alta fidelidad
  (<https://www.figma.com/design/j1xZt7tAwmPSksLlXI9vFG>, versión 2.0 del 19 y 20 de noviembre)
  refleja el frontend de `develop`: ver «Figma» más abajo. Está enlazado en el capítulo 4 y el
  Anexo H del documento.
- **Servicios externos:** monitor de UptimeRobot sobre `/api/salud?profunda=1`
  ([`docs/observabilidad.md`](observabilidad.md)), acceso con Google configurado
  ([`docs/simulacion-a-distancia.md`](simulacion-a-distancia.md)) y orquestador de NPC
  ([`docs/orquestador.md`](orquestador.md)).
- **Auditoría de Codex terminada** (19 al 21 de noviembre): cinco pasadas con el prompt de
  [`docs/prompt-auditoria-codex.md`](prompt-auditoria-codex.md). Dejó 28 hallazgos (ninguno
  crítico, 5 altos, 10 medios y 13 bajos) y su seguimiento de correcciones en
  [`docs/auditoria-codex.md`](auditoria-codex.md). Siguen abiertos la identidad y las condiciones
  de conservación del proveedor del orquestador y su inclusión en el consentimiento del estudio.
- **Auditoría de accesibilidad del 21 de noviembre** (caso E-01, 3D y modo texto, cuentas
  ficticias): Lighthouse 24 de 24 estados en 100 y axe sin infracciones automáticas, tras corregir
  cuatro problemas (commit `a74f5f5`); 2212 pruebas unitarias. La evidencia (informes originales,
  transcripción de NVDA y figuras) está en `docs/Evidencias PsySim 2026-11-21/` y su informe en
  [`docs/PsySim - Evidencia de auditoría de accesibilidad - 2026-11-21.md`](<PsySim - Evidencia de auditoría de accesibilidad - 2026-11-21.md>).
  La evidencia va en el commit `e6127d9` de `develop`, sin push todavía.

## Orquestador de NPC y tiempo de consulta (en `main` desde el 18 de noviembre)

El paciente puede responder con el orquestador de NPC de Juan José Moreno (`IA_PROVEEDOR=orquestador`)
con Gemini de respaldo. Detalle, puesta en marcha y emergencias en
[`docs/orquestador.md`](orquestador.md).

- **Cierres:** solo `crisis` e `inappropriate` del orquestador terminan la práctica; un cierre
  `success` pasa a Gemini y se registra (el error de la práctica 51b8aecd, E-08, quedó corregido).
- **Fin normal de una práctica:** tiempo de consulta (10, 15, 20 o 30 minutos, que elige el
  docente), aviso a los 3 minutos, invitación a cerrar, 5 minutos de margen y fin automático con
  motivo neutro. El paciente no cierra la consulta por sentirse mejor y ningún caso empieza a menos
  de 2 puntos de su piso de severidad (`VERSION_MAPEO = 3`).
- **Antes de usarlo con estudiantes:** el aviso de privacidad, las instrucciones de la práctica y
  el consentimiento deben nombrar al orquestador además de Google Gemini, y el documento de grado
  debe citarlo.

## Figma (versión 2.0, 19 y 20 de noviembre)

- **Pantallas:** 29 marcos capturados del frontend local (`develop`) con la captura de Figma,
  ligados a las variables del archivo y con sus estilos de texto donde coinciden tamaño e
  interlineado. Nuevas: Manual de uso, Administrador · Inicio y Administrador · Paciente con IA.
  «Código generado» se reconstruyó a mano: el modal solo aparece al crear una asignación real.
- **Simulación:** los estados se capturaron de prácticas reales de `estudiante1` (incluidos el
  aviso de los 3 minutos y la invitación a cerrar del tiempo de consulta), con sus enlaces del
  prototipo y los colores ligados a variables. El cierre de una práctica terminada es la pantalla
  de resultados, y el estado móvil es el aviso «La simulación se abre en tu computador» (se
  capturó emulando un celular táctil). La pantalla de carga y el aviso «¿Sigues ahí?» se conservan
  de octubre porque no cambiaron.
- **Prototipo navegable:** 11 copias nuevas, 14 enlaces y 5 flujos.
- **Cómo repetirlo:** Playwright con `bypassCSP: true` (la CSP de la app no deja conectar con
  Figma) y las cuentas `E2E_*` de `.env.local`. Reescribir el documento para quitar la CSP impide
  que React hidrate (Chromium bloquea el WebSocket de recarga de Next). La extensión de Claude in
  Chrome no sirve para esto por la misma CSP.
- **Datos:** las vistas del Administrador muestran solo cuentas de prueba; los datos reales que
  salían se reemplazaron.

## Documentos clave

| Documento                                                                 | Para qué                                                           |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [`docs/taiga-estado.md`](taiga-estado.md)                                 | Estado real de cada historia de usuario (HU-01 a HU-30)            |
| [`docs/taiga-borrador.md`](taiga-borrador.md)                             | Lo subido a Taiga el 8 de noviembre: HU-31 a HU-59 y estados       |
| [`docs/pruebas/sprint-0.md`…`sprint-6.md`](pruebas)                       | Registros de pruebas por sprint                                    |
| [`docs/auditoria-ux.md`](auditoria-ux.md)                                 | Catálogo de reglas de UX/accesibilidad, hallazgos y recomendados   |
| [`docs/auditoria-seguridad.md`](auditoria-seguridad.md)                   | OWASP Top 10 para LLM y web: hallazgos, correcciones, pendientes   |
| [`docs/auditoria-rendimiento.md`](auditoria-rendimiento.md)               | Core Web Vitals y Lighthouse: mediciones y correcciones            |
| [`docs/performance.md`](performance.md)                                   | FPS con GPU real y medición del documento de grado                 |
| [`docs/observabilidad.md`](observabilidad.md)                             | Registros, salud y alertas por crear en Vercel                     |
| [`docs/orquestador.md`](orquestador.md)                                   | Paciente con el orquestador de NPC: puesta en marcha y emergencias |
| [`docs/reglas-de-calidad.md`](reglas-de-calidad.md)                       | Catálogos de reglas por apartado y cuáles están implementadas      |
| [`docs/rediseno/ux-escala-inmersion.md`](rediseno/ux-escala-inmersion.md) | Decisiones de UX y estándares INACSL de simulación                 |
| [`README.md`](../README.md)                                               | Instalación, scripts, arquitectura y mapa de tests por feature     |

## Qué quedó hecho

- **Sprints 4 a 6:** métricas de la práctica, accesibilidad automatizada, rendimiento, checklist de
  seguridad y `.env.example` completo.
- **Auditorías de UX y de seguridad (hasta el 25 de octubre):** reflexión del estudiante (INACSL),
  Next 16.4.3, política de contenido con nonce, contexto de la IA armado en el servidor, filtro de
  fuga del prompt y tope de intervenciones por práctica.
- **Auditoría thermo-nuclear (29 de octubre al 3 de noviembre):** el cliente ya no escribe mensajes
  ni números que ve el docente, permisos por columna, funciones de rol que leen la tabla. Detalle
  en `docs/auditoria-seguridad.md`, sección 5.
- **CI en GitHub Actions** (lint, tipos, formato y pruebas en cada PR) y **Dependabot** semanal.
- **Medición de rendimiento con GPU real** contra producción: 75 FPS en E-01, E-04 y E-08 durante
  diez minutos de conversación (`docs/performance.md`).
- **8 de noviembre:** release a `main` (#25), Taiga al día, monitor externo, acceso con Google
  configurado (falta la prueba positiva), Figma enlazado en el documento y tabla 62 (plan de
  sprints) incluida en el capítulo 4.
- **12 al 18 de noviembre:** orquestador de NPC, cierre del orquestador, tiempo de consulta y
  correcciones de la auditoría de Fable, en producción con las PR #31 y #32.
- **18 y 19 de noviembre (en `develop`):** rediseño de inicio, configurador, Revisiones, fichas,
  casos y Administrador; avatares de cuenta; portada pública y `/manual`; recorridos guiados para
  crear un caso, asignar una práctica y revisar una conversación.
- **19 y 20 de noviembre:** Figma 2.0 al día con el frontend y documento de grado actualizado (ver
  «Documento de grado»).

## Pendiente

Ordenado por lo que más bloquea la entrega. La historia de Taiga va entre paréntesis.

### 1. Bloquea el grado

0. **Reglas de seguridad con el orquestador (RF-03.2):** hasta el 30 de noviembre el orquestador
   recibía el caso sin las reglas fijas, entre ellas la de no describir métodos de autolesión.
   Corregido sin commit: `REGLAS_DE_SEGURIDAD` va al final del contexto (`VERSION_MAPEO` 5, así
   que los casos se resincronizan en la siguiente práctica). Falta desplegarlo y probar con el
   servicio real intervenciones que pidan métodos o diagnósticos antes de cualquier sesión con
   estudiantes.
1. **Evaluación con usuarios:** cuestionarios en Google Forms, sesiones por videollamada,
   evidencia en Drive y análisis (`docs/doc_grado/evaluacion/`). Cuatro de las 13 marcas
   `\pendiente{}` dependen de ella.
2. **Antes de la primera sesión:** completar en el consentimiento (Anexo J y
   `evaluacion/01-consentimiento-informado.md`) el contacto del Servicio de Psicología y el
   proveedor de IA del orquestador con su plazo de conservación. El director ya está (Javier
   Mauricio Reyes Vera, según la carta firmada).
3. **Las demás marcas `\pendiente{}`**, todas decisiones del autor (lista en «Documento de
   grado»). El documento ya compila sin errores en local.

### 2. Para la sustentación

Antes de todo, **llevar `develop` a `main`** (16 commits de interfaz) cuando termine la auditoría
de Codex y se corrijan sus hallazgos.

4. **Prueba positiva de Google (HU-32 · T04):** registrar un correo `@correounivalle.edu.co` como
   estudiante y entrar con Google hasta «Mis prácticas». El rechazo de correos no registrados ya
   está verificado ([`docs/simulacion-a-distancia.md`](simulacion-a-distancia.md)).
5. **Acceso del jurado y E2E en producción (HU-29 · T03 y T04):** crear sus cuentas y correr
   `pnpm test:e2e` con `PLAYWRIGHT_BASE_URL` del despliegue y `--workers=1`.
6. **Conversar con los 12 pacientes** desde `/laboratorio/npc`, incluido E-07 (HU-24 y HU-49).
7. **Validación de accesibilidad** (HU-25 · T07): hecha el 21 de noviembre para el caso E-01
   (Lighthouse, axe-core, axe DevTools, teclado y NVDA) y llevada al capítulo 5 y al Anexo I del
   documento. Falta extenderla a los demás casos y a las páginas públicas, los criterios RA-04
   (destellos, movimiento reducido, audio y anuncios de carga) y repetir NVDA tras las
   correcciones. [Pasos de la auditoría](auditoria-codex.md#validación-de-accesibilidad-con-lighthouse-axe-devtools-nvda-y-teclado)
8. **Figma:** compartir con «Cualquiera con el enlace · puede ver» (HU-51 · T06).

### 3. Corto

9. **Aviso de privacidad:** completar los datos «Por confirmar» y pedir revisión legal (HU-52).
10. **Anexo H del documento de grado:** desde el rediseño del 1 de enero de 2027 los pacientes y el
    mobiliario son propios (Blender, [`docs/personajes-3d.md`](personajes-3d.md)) y las escenas ya no
    usan modelos de Poly Pizza. Cuando el rediseño llegue a `main`, actualizar el Anexo H, el
    capítulo 4 y las herramientas del capítulo 1. Ya no hace falta la línea de créditos en la
    plataforma.
11. **Gemini:** revisar cuota y facturación de la clave de producción antes de la evaluación.
12. **`deepmerge`** (alerta baja de Dependabot, solo en la CLI de shadcn): sin versión corregida;
    revisarla cuando salga.

### 4. Opcional

13. **Alertas de Vercel** basadas en registros (`docs/observabilidad.md`, sección 5); el monitor
    externo ya cubre «aplicación caída» y «base de datos caída».
14. Que el selector de Google muestre `psysim.vercel.app` en vez del dominio de Supabase (decidido
    dejarlo así; opciones en `docs/simulacion-a-distancia.md`).

## Documento de grado (revisado el 7 de noviembre; cambios del 8 al final)

Las cifras y el entorno del capítulo 5 son los de la corrida del 3 de noviembre sobre `0e0f66f`
(1402 unitarias, 115 de 116 E2E, 75 FPS, Playwright 1.63.0, Node 24.17.0). Producción ya está en
`f518f54` (revisión del 7 de noviembre y dependencias): decidir antes de entregar si se repiten las
pruebas y se actualizan fechas y versiones.

**8 de noviembre:** la tabla 62 (plan de sprints, ahora con HU-31 a HU-59 y el Sprint 7) se incluye
en «Construcción del sistema» del capítulo 4; la tabla de resultados del capítulo 1 cita el backlog;
la sección de prototipos enlaza Figma (`\linkfigma`) con la Figura de la paleta, y el Anexo G suma
las pantallas del estudiante en el celular. La tabla 82 (`generado/tabla-82.tex`) es una copia
vieja de la tabla de resultados y no se incluye. El capítulo 1 declara Claude Design (personajes
3D) entre las herramientas de IA; el capítulo 4 y el Anexo H, el origen y las licencias de los
modelos.

**Compilación (8 de noviembre):** primera compilación completa, con MiKTeX 25.12 (XeLaTeX y Biber
2.22) en el equipo del autor. Se corrigieron: `amssymb` faltaba en el preámbulo (las casillas
`\square` de los anexos J a L daban 308 errores), una referencia de los anexos a una tabla del
documento principal (`tab:w22`, imposible entre dos PDF), y cinco tablas que se salían del margen
(62, 5.5, C16, I1 y la hoja de tareas del Anexo J). Ahora ambos compilan sin errores, sin
referencias ni citas sin resolver y sin desbordes: principal 64 páginas, anexos 95. Para
recompilar: `docs/doc_grado/latex/compilar.ps1` (PDF en `docs/doc_grado/pdf/`, auxiliares en
`docs/doc_grado/compilacion/`). Overleaf sigue sirviendo para compartir con los directores.

**Un solo PDF (9 de noviembre):** la plataforma de entrega acepta un archivo, así que los anexos
pasaron a `latex/anexos-cuerpo.tex` y van dentro de `principal.tex`, después de las referencias
(APA 7). `anexos.tex` ya no existe. Ahora «Anexo X» es un vínculo interno; las remisiones de los
anexos al capítulo 3 son `\ref` (incluida `tab:w22`), y la Tabla 3, que estaba repetida en el
Anexo B, solo aparece en el capítulo 3. Los anexos tienen anclajes propios (`\theHsection`), porque
si no los marcadores y la lista de tablas llevaban al capítulo 5. Resultado: `pdf/principal.pdf`,
160 páginas, sin errores ni desbordes, con los 30 vínculos «Anexo X» y las listas de tablas y
figuras comprobados.

**Pasada APA 7 del 7 de noviembre:** anexos B y C con mayúscula solo inicial, coma decimal,
espacio fino de miles y términos en inglés en cursiva; citas escritas a mano convertidas a
biblatex; lista de referencias propia en `anexos.tex`; tablas de anexo numeradas A1, B2…; Brown et
al. (2020) con sus 31 autores; normas colombianas como `@misc`; Hall (1966) citado. Se corrigieron
dos errores de contenido: el Anexo C decía 4,000 para Babylon.js (la matriz da 3,975) y la tabla
de T-08 tenía cruzadas las columnas de _scripting_ y latencia en R3F con 16 a 64 agentes (el texto
del anexo se ajustó). Respaldo previo en el scratchpad de esa sesión.

**20 de noviembre:** el capítulo 4 nombra el orquestador de NPC (cuatro sistemas externos, contenedores, despliegue y selección del proveedor), y los diagramas de contexto y de contenedores se regeneraron con Mermaid (`latex/fuentes-diagramas/final-contexto.mmd` es nuevo). «La simulación» describe el tiempo de consulta, la hoja de remisión, las notas y el modo sin controles; el párrafo de Figma, la versión 2.0. Las figuras de la bandeja, la revisión, las instrucciones, la conversación y el celular son capturas nuevas. Respaldo previo en el scratchpad de esa sesión (`respaldo-latex-2026-11-20`).

**22 al 30 de noviembre (revisión completa, con Codex como revisor):** el PDF tiene 171 páginas y
compila sin errores, referencias ni citas sin resolver ni desbordes (MiKTeX 25.12 con Poppler en
este equipo; `compilar.ps1` cuenta aparte los avisos de `longtable` 4.24, que no rompen el diseño
en la revisión visual). El cuerpo va de la página 1 a la 55 (referencias en la 52) y los anexos
empiezan en la 56: la profesora fijó **máximo 80 páginas**; falta confirmar que los anexos no
cuentan.

- **Verificación de requerimientos** contra el texto y la métrica del Anexo D: de 89, **30
  cumplen, 33 parciales, 15 no cumplen y 11 pendientes**. Siete incumplimientos vienen del cambio
  al orquestador (RF-03.1 a 03.4, 03.6, 03.7 y RNF-02.3); los demás son RF-01.4, RF-01.5,
  RNF-01.4, RNF-02.1, RNF-02.5, RNF-05.4, RA-01.4 y RA-03.3. Una versión intermedia dio 50/22/6/11
  porque se habían reescrito RF-03.3, RNF-02.3 y RNF-02.5 después de ver los resultados; se
  restauraron con su texto original.
- **Capítulo 5** reescrito: cuatro auditorías asistidas por IA, dos cortes (3 y 21 de noviembre),
  criterio de accesibilidad original con las desviaciones del protocolo declaradas, sin sección de
  trazabilidad (la profesora la marcó como fuera de lugar).
- **Capítulos 1 a 4, resumen y conclusiones:** orquestador, doce personajes, reglas de seguridad
  para los dos proveedores desde el 30 de noviembre (RF-03.2 sigue «No cumple» en el corte del 21
  hasta verificarlo), datos personales en el Anexo E. **Anexo C:** T-02 decía lo contrario de los datos en la
  carga con un millón de instancias; corregidos T-01, T-06 a T-11 y la descripción de OGL. Tres
  tablas de sombras tienen filas idénticas marcadas para revisar contra los registros.
- **Seis figuras regeneradas** el 30 de noviembre (componentes, flujo de datos, entidad-relación,
  despliegue, estados del paciente y flujo de usuario), con fuentes nuevas en
  `latex/fuentes-diagramas/`.
- **Portada:** director Javier Mauricio Reyes Vera; codirectores Paola Johanna Rodríguez Carrillo
  y Fabián Stiven Valencia Córdoba, como en la carta firmada (antes estaban invertidos). Fecha
  «noviembre de 2026» y nota de versión de avance; los agradecimientos están comentados en
  `principal.tex` y el resumen dice que la evaluación con usuarios se hará en 2027-1.
- Respaldos de las fuentes en `%TEMP%\respaldo-doc-grado-2026-11-22*`; evidencia de la verificación
  del 22 en `docs/doc_grado/evaluacion/evidencia-2026-11-22/`.

Quedan 13 marcas `\pendiente{}` (en el PDF salen en rojo como «[PENDIENTE: …]»), todas del autor
o ligadas a la evaluación con usuarios. Para la versión final también: fecha exacta de la portada,
quitar su nota de avance, agradecimientos y el resultado principal en el resumen.

- Cap. 4: la cita del trabajo de Juan José Moreno sobre el orquestador de NPC (falta título,
  fecha, tipo de obra, institución y enlace; no hay entrada en `referencias.bib`).
- Cap. 5: repetir E2E, cobertura y rendimiento sobre la versión que se congele; completar la
  verificación manual pendiente (Anexo I); cómo se invita a los participantes; si la Facultad
  exige el aval de su comité de ética; resultados y discusión de la evaluación con usuarios.
- Cap. 6: conclusión sobre usabilidad y satisfacción.
- Anexo J (consentimiento): contacto del Servicio de Psicología y la
  identidad del proveedor de IA del orquestador con su plazo de conservación.
- Anexo C: revisar en los registros originales las filas repetidas y la de 13,10 ms de las Tablas C7 a C9.
- Ya no hay marcas en el capítulo 1 ni en el Anexo B.

Las Tablas D de verificación tienen 11 filas pendientes y 33 parciales que se cierran con la pasada
del Anexo I sobre la versión congelada. **Lo que más bloquea es verificar RF-03.2 con el servicio
real y después la evaluación con usuarios.** `docs/doc_grado/` no está en git (está en `.gitignore`) y en este equipo no hay copia
en OneDrive: hay que respaldarlo.

## Revisión del 7 de noviembre (en producción desde el 8 de noviembre)

Cuatro revisores por áreas. Sin hallazgos críticos ni altos. **Corregido** (con pruebas):

- Modo presencial: el consentimiento de privacidad y del dictado, la guía vista y los borradores
  de casos (con lo que guarda el paciente) ahora se borran al entregar el equipo.
- Filtro de fuga: las frases citadas del prompt ya no cuentan (E-07 fallaba con 502 cada vez que
  Hernán hacía su pregunta de diez palabras).
- Chat: una respuesta que llega tras salir o reabrir la práctica se descarta; el 409 muestra «La
  práctica ya terminó»; el aviso de error ya no dice que el mensaje se guardó.
- Inactividad: una pestaña oculta en `respondiendo` ya no mantiene la práctica abierta.
- Sin WebGL: aviso propio con «Ir a Mis prácticas» por encima de la pantalla de carga.
- Panel: `error.tsx` propio que conserva el menú; «Terminar la práctica» del docente con foco,
  `role="alert"` y manejo de error de red; textos según la guía; CSV con fecha de Bogotá;
  «Agregar correo» a un registro antiguo con prácticas; cursor del paciente; prueba intermitente
  de `reflexion.test.tsx`.

**Segunda pasada (mismo día), corregido** (con pruebas):

- Cambiar la contraseña pide la actual (se comprueba con un cliente aparte, sin tocar la sesión);
  las cuentas de estudiante ya no pueden crear contraseña y el menú no se lo ofrece.
- Corregir el correo de un estudiante sin prácticas ya funciona: antes se borra la cuenta del
  correo anterior si solo la usaba ese registro (si la usa otro docente, se avisa).
- Chat: si `guardar_intercambio` falla, la ruta responde 503 en vez de 200 (el intercambio no
  quedaba en la transcripción). Reintentar envía `reintento: true` y, si el intercambio ya se
  guardó, el servidor devuelve lo guardado sin llamar a la IA ni duplicarlo.
- Panel: todas las transiciones que llaman Server Actions pasan por `sinPerderElPanel` (un corte
  de red da un aviso, no la página de error); `loading.tsx` del panel; quitar un comentario ofrece
  «Deshacer»; «Anular» mueve el foco a la confirmación y lo devuelve al cancelar; eliminar a un
  estudiante con una práctica abierta lo advierte; archivar un caso anula sus códigos sin usar.
- Pantalla de carga: tras 45 s sin avance ofrece «Recargar» e «Ir a Mis prácticas».
- `modelos:subir`: caché de un día (antes un año en la misma URL).

**Migración aplicada:** `20261107010000_revision_7_noviembre.sql` (tope de 150 con las
reformuladas en `guardar_intercambio`; el estudiante solo marca `finalizada` una práctica
comenzada; trigger que impide cambiar el correo de un registro con prácticas). Desde ella, las
funciones nuevas no tienen `execute` para `public` por defecto: toda función nueva que use
`authenticated` necesita su `grant` explícito.

**Pendiente:**

- Opcional: activar también «Secure password change» en Supabase (Auth → Providers → Email).
- Ante una fuga, el respaldo vuelve a llamar a la IA (la prueba lo fija a propósito): decidir si se
  mantiene; el límite real es entonces de 20 llamadas por minuto.

## Recomendaciones de UX sin aplicar

- **R2:** acortar las instrucciones del caso (tres bloques en lugar de un texto largo). Cambia la
  preparación previa de INACSL: decidirlo con el docente.
- **R4:** comprobar que los filtros de Estudiantes y Casos viven en la URL.
- **R6:** probar con 3 a 5 personas (usar un código, asignar una práctica, revisar una
  conversación).
- **Contraseñas filtradas** (HaveIBeenPwned): requiere el plan Pro de Supabase.

## Cómo trabajar aquí

- **Comprobar todo:** `pnpm check` (lint, tipos, formato y pruebas unitarias). Los E2E
  (`pnpm test:e2e`) usan la base real y la IA real; correrlos de a pocos (`--workers=1`): con dos
  workers el equipo se satura y fallan por tiempo.
- **Commits:** convencionales, en español, un commit por funcionalidad con sus tests; el cuerpo no
  pasa de 100 caracteres por línea y el asunto va en minúscula (commitlint). Hooks de Husky:
  `lint-staged` y `tsc` en cada commit.
- **Ramas:** una por funcionalidad (`feat/...`, `fix/...`, `docs/...`) desde `develop`, fusionadas
  con PR.
- **Tests por funcionalidad:** un archivo por historia o módulo, no una suite única (mapa en el
  README).
- **Reglas medibles de UX** que no deben romperse: `e2e/ux-reglas.spec.ts`,
  `e2e/accesibilidad.spec.ts`, `src/lib/contraste.test.ts` y `src/lib/seguridad.test.ts`.
- **Seguridad de datos:** las migraciones y los E2E tocan la base de datos remota real (proyecto
  `afqofsneoblsjjdvktsu`), compartida por staging y producción; las tablas nuevas deben tener RLS y
  las funciones `security definer`, un `search_path` fijo (lo comprueba `seguridad.test.ts`).
