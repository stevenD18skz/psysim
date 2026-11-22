# PsySim · Evidencia de la auditoría de accesibilidad

**Fecha:** 21 de noviembre de 2026, hora de Bogotá.  
**Alcance:** caso E-01 «Duelo y pérdida», desde la asignación del docente hasta la lectura de la retroalimentación por el estudiante. Se usaron cuentas ficticias en PsySim local, con Supabase y el proveedor de IA configurados para la prueba. El recorrido se repitió con la escena 3D activa y en modo texto, con WebGL desactivado y la ausencia de WebGL 2 comprobada.

## Qué se realizó

1. Se ejecutó el ciclo E2E con IA real. Se comprobó el reintento tras perder la respuesta en el navegador, la conservación de un único intercambio, la publicación de la nota 4,5 y la lectura de la frase comentada desde la cuenta del estudiante. La ejecución inicial reforzada pasó en 59,7 s.
2. Se auditó la accesibilidad con Lighthouse, axe-core, la extensión axe DevTools, teclado y NVDA. Los informes se tomaron en vistas protegidas con las cuentas de prueba iniciadas.
3. Se publicó la base local en `develop`, se corrigieron los cuatro hallazgos y se repitió el recorrido. El E2E final con IA real pasó en aproximadamente un minuto. Se verificó la eliminación de las sesiones y los códigos ficticios generados durante las pruebas.

## Herramientas y evidencia

| Herramienta                                  | Procedimiento y resultado                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Chrome 158.0.8127.37 y Lighthouse 13.6.0** | Se midió Accesibilidad en 12 estados por modo mediante capturas del estado de la página. Se contrastó «Código listo» desde el panel Lighthouse de Chrome DevTools. El panel mostró 22/22 comprobaciones para ese diálogo. Se conservaron los informes HTML y JSON por rol.                                                  |
| **axe-core 4.14.0**                          | Se escanearon los mismos estados con etiquetas WCAG 2.x A y AA. Los JSON registran regla, impacto, selector y comprobaciones que requieren revisión manual. Se detectaron `listitem` y `color-contrast`.                                                                                                                    |
| **axe DevTools 4.140.0, motor 4.13.0**       | Desde el panel de la extensión se ejecutó **Scan full page** con «Código listo», selector de frase, nota inválida y confirmación de publicación. Los cuatro escaneos indicaron 0 problemas automáticos con WCAG 2.1 AA. El aviso transitorio de éxito se capturó con axe-core en otra ejecución del mismo flujo.            |
| **Teclado y Playwright**                     | Se probaron Tab, Mayús + Tab, Enter, Espacio, Escape y Mayús + flechas. Se comprobó la selección de la frase, el guardado de la anotación, la cancelación de la publicación y el retorno del foco.                                                                                                                          |
| **NVDA 2026.3.1**                            | El Visualizador de voz permitió verificar la lectura de las indicaciones, el anuncio de la respuesta del paciente, la alerta «La nota máxima es 5,0» y la explicación de qué se publica. En 3D se verificó además la lectura de la frase comentada y el comentario del docente. Se guardó la transcripción de los anuncios. |

Referencias de las herramientas. [Lighthouse User Flows](https://github.com/GoogleChrome/lighthouse/blob/main/docs/user-flows.md) · [Extensión axe DevTools](https://www.deque.com/axe/devtools/extension/chrome/) · [Guía de NVDA y Visualizador de voz](https://download.nvaccess.org/releases/2025.3/documentation/userGuide.html#SpeechViewer)

## Hallazgos y correcciones

| Hallazgo inicial                                                                                                                                           | Corrección aplicada                                                                                                                      | Cómo se verificó                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Historial sin semántica de lista.** axe marcó `listitem` en las burbujas del estudiante y del paciente porque el historial se exponía como `role="log"`. | El historial se expone como lista accesible. El anuncio de la respuesta completa del paciente conserva su región viva independiente.     | El E2E encontró la lista «Historial de la conversación» con sus dos elementos. La conversación pasó de **96 a 100** en Lighthouse en ambos modos.    |
| **Contraste insuficiente.** axe marcó `color-contrast` en el aviso «Comentario agregado.» con **4,25:1**.                                                  | El aviso ahora usa los colores de éxito del tema y alcanza **6,20:1**.                                                                   | La regla de contraste de axe pasó con el aviso visible. El estado de nota inválida pasó de **97 a 100** en ambos modos.                              |
| **Pérdida de foco al cerrar una frase comentada.** Escape cerraba el cuadro y el foco quedaba en `BODY`.                                                   | El cuadro recuerda cuál control lo abrió y recupera el foco cuando se pierde al cerrar.                                                  | Escape devolvió el foco a la frase en ambas modalidades. El E2E también validó el retorno al botón de la lista lateral cuando se abre desde allí.    |
| **Escape inconsistente en «Código listo».** El fallo se reprodujo después de tabular hasta «Listo».                                                        | El diálogo abre con foco en el título y maneja Escape desde sus propios controles. El menú «Compartir» conserva su cierre independiente. | En 3D y texto, Escape cerró el diálogo y devolvió el foco a «Generar código». El E2E comprobó que Escape cierra primero «Compartir» si está abierto. |

## Resultado de la revalidación

| Métrica                 | Auditoría inicial                                                                    | Después de las correcciones                                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lighthouse · 24 estados | 19 estados en 100/100. Los cinco restantes obtuvieron 96 o 97.                       | **24 de 24 en 100/100.**                                                                                                                                                                                              |
| axe-core · 24 estados   | Dos reglas con infracciones automáticas en el recorrido.                             | **24 estados sin infracciones automáticas.**                                                                                                                                                                          |
| Teclado                 | El flujo se completó, con los dos problemas de cierre y retorno de foco registrados. | Los dos comportamientos se comprobaron nuevamente en los estados afectados.                                                                                                                                           |
| NVDA                    | Anuncios observados y transcritos durante la pasada inicial.                         | La revalidación de las correcciones usó Chrome, Playwright, Lighthouse y axe-core. La evidencia de voz corresponde a la pasada inicial.                                                                               |
| Calidad de código       | Publicación de la base `f8f56ca`.                                                    | **2.212 pruebas unitarias**, E2E con IA real y GitHub Actions satisfactorios. La última revisión publicada, `7616964`, estabilizó una prueba del configurador. El código de las correcciones corresponde a `a74f5f5`. |

La medición inicial usó `e23d278` con cambios locales. La revalidación corresponde al árbol de código publicado en `a74f5f5`. Las puntuaciones se refieren a este recorrido, con estas cuentas y esta configuración. Los JSON de axe incluyen comprobaciones manuales pendientes. La salud autenticada de staging se registra aparte en la validación de entrega.

[Base publicada](https://github.com/stevenD18skz/psysim/commit/f8f56ca) · [Correcciones](https://github.com/stevenD18skz/psysim/commit/a74f5f5) · [CI final](https://github.com/stevenD18skz/psysim/actions/runs/44953508201) · [Registro en el repositorio](https://github.com/stevenD18skz/psysim/blob/7616964/docs/auditoria-codex.md#validación-de-accesibilidad-con-lighthouse-axe-devtools-nvda-y-teclado)

## Figuras y anexos para el documento de grado

En el capítulo de resultados pueden usarse las dos primeras figuras juntas para mostrar el cambio. Las figuras de axe y NVDA funcionan como anexos metodológicos. Conserva los ZIP como respaldo de los informes originales y usa los enlaces de GitHub para identificar la revisión evaluada.

| Figura                                                                                      | Pie sugerido                                                                                                                                           |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [1. Lighthouse antes](Evidencias%20PsySim%202026-11-21/figuras/01-lighthouse-antes.png)     | Accesibilidad de la conversación en 3D antes de corregir la estructura del historial. Captura del informe HTML original de Lighthouse.                 |
| [2. Lighthouse después](Evidencias%20PsySim%202026-11-21/figuras/02-lighthouse-despues.png) | Revalidación del mismo estado con el historial expuesto como lista. Captura del informe HTML de Lighthouse.                                            |
| [3. Hallazgos de axe](Evidencias%20PsySim%202026-11-21/figuras/03-axe-hallazgos.png)        | Reglas, elementos y resultados antes y después. Figura elaborada a partir de las exportaciones JSON de axe-core.                                       |
| [4. Anuncios de NVDA](Evidencias%20PsySim%202026-11-21/figuras/04-nvda-anuncios.png)        | Extractos del registro de voz de NVDA durante la pasada inicial 3D. Figura elaborada a partir de la transcripción cotejada con el Visualizador de voz. |
| [5. Selector de frase](Evidencias%20PsySim%202026-11-21/figuras/05-selector-de-frase.webp)  | Selector abierto en la cuenta docente. Captura incrustada en el informe original de revalidación de Lighthouse.                                        |
| [6. Frase comentada](Evidencias%20PsySim%202026-11-21/figuras/06-frase-comentada.webp)      | Comentario abierto en la vista del estudiante. Captura incrustada en el informe original de revalidación de Lighthouse.                                |

- [Informes de la auditoría inicial](Evidencias%20PsySim%202026-11-21/01-auditoria-inicial.zip)
- [Informes de la revalidación](Evidencias%20PsySim%202026-11-21/02-revalidacion.zip)
- [Transcripción de NVDA](Evidencias%20PsySim%202026-11-21/03-anuncios-nvda.txt)
- [Comprobaciones de foco de la auditoría inicial](Evidencias%20PsySim%202026-11-21/04-foco-inicial.json)
- [Salida del primer E2E con IA real](Evidencias%20PsySim%202026-11-21/05-e2e-local.txt)
