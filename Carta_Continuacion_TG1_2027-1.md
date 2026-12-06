Cali, 25 de noviembre de 2026

Señores  
**Comité de Programa de Ingeniería de Sistemas y Computación**  
Escuela de Ingeniería de Sistemas y Computación (EISC)  
Facultad de Ingeniería  
Universidad del Valle  
Ciudad

**Asunto:** Solicitud de Continuación de Trabajo de Grado I para el período 2027-1

Respetados miembros del Comité de Programa:

Yo, Brayan Steven Narváez Valdés, identificado con cédula de ciudadanía No. [Número de Cédula] y código estudiantil 2226675-3743, estudiante del Programa Académico de Ingeniería de Sistemas de la Universidad del Valle, me dirijo respetuosamente a ustedes para solicitar la autorización de **Continuación de Trabajo de Grado I para el período académico 2027-1**, en relación con mi trabajo de grado titulado:

> **«Diseño e implementación de una plataforma web 3D para la simulación de escenarios psicológicos mediante pacientes virtuales controlados por inteligencia artificial»**  
> _(Modalidad: Trabajo Profesional)_

Esta solicitud cuenta con el conocimiento y aval de mi director, el ingeniero Fabián Stiven Valencia Córdoba, y de mis codirectores, la doctora Paola Johanna Rodríguez Carrillo y el doctor Javier Mauricio Reyes Vera. Si bien la fecha límite ordinaria para tramitar la continuación venció el 23 de noviembre de 2026, radico esta carta avalada por mis directores junto con su registro en la plataforma de tesis, de acuerdo con la autorización recibida de la Dirección del Programa y lo dispuesto en la Resolución No. 137 de 2023.

---

## 1. Justificación de la solicitud

Durante el semestre 2026-2 prioricé y culminé al 100 % el desarrollo técnico de la aplicación web 3D (PsySim) y completé al 100 % su migración e integración desde la conexión inicial directa con Google Gemini hacia el consumo de los _endpoints_ de la API de inteligencia artificial desarrollada por el estudiante Juan José Moreno para las simulaciones y ayudas psicológicas.

Esta etapa exigió construir en el servidor un cliente completo para los _endpoints_ REST y de _streaming_ (SSE) del orquestador de pacientes simulados, incorporar el control de sesiones, la sincronización de perfiles y escenarios, el manejo de severidad emocional y los cierres automáticos, conservando a Gemini como respaldo automático ante fallos de disponibilidad. Adicionalmente, consolidé los flujos completos de práctica a distancia mediante códigos de acceso, el entorno 3D interactivo, el registro de métricas y la revisión docente con retroalimentación, respaldados con pruebas automatizadas y auditorías de seguridad y accesibilidad.

El esfuerzo técnico requerido para entregar el software completo e integrado dentro del semestre 2026-2 impidió finalizar antes de la fecha límite dos actividades puntuales de cierre:

1. La ejecución y el análisis de las pruebas de experiencia de uso con estudiantes y docentes de Psicología, cuyo protocolo e instrumentos ya están diseñados.
2. La incorporación de las observaciones de síntesis, estructura y formato señaladas por la codirectora Paola Johanna Rodríguez Carrillo sobre el documento escrito, junto con la redacción de las secciones pendientes asociadas a los resultados de las pruebas de usuario y las conclusiones finales.

Con la aplicación web 3D terminada y sujeta únicamente a ajustes menores de cierre, un plan de cuatro semanas al inicio del período 2027-1 permitirá completar la validación con usuarios, cerrar el documento final y tramitar su aval para entrega y sustentación.

---

## 2. Porcentaje de avance por objetivo específico

El objetivo general del proyecto es: _«Desarrollar un entorno web 3D que simule escenarios psicológicos con pacientes virtuales controlados por inteligencia artificial, para complementar las prácticas de los estudiantes de Psicología de la Universidad del Valle»_.

La siguiente tabla presenta el avance de cada objetivo específico, con base en la evidencia verificable en el repositorio del proyecto y en el documento de grado:

| Objetivo específico (texto oficial)                                                                                                                                                             |  Avance   | Evidencia técnica culminada y estado actual                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1.** Caracterizar y seleccionar las librerías o _frameworks_ para el desarrollo de aplicaciones web 3D.                                                                                       | **100 %** | Caracterización técnica de WebGL 2 y WebGPU; análisis comparativo de React Three Fiber (sobre Three.js), Babylon.js y OGL; ejecución de 12 pruebas controladas de rendimiento (`T-01` a `T-12`) en hardware con gráficos integrados (repositorios `poc-r3f` y `poc-babylon`); evaluación con matriz ponderada de criterios (React Three Fiber: 4,675 frente a Babylon.js: 3,975) e informe de selección completo en el Capítulo 3 y los Anexos B y C. Solo resta aplicar en el documento final la síntesis editorial sugerida para trasladar tablas extensas a los anexos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **2.** Diseñar e implementar el entorno web 3D, consumiendo una API REST que permita el control de pacientes virtuales mediante inteligencia artificial y la gestión de escenarios de práctica. | **100 %** | Arquitectura _Backend for Frontend_ implementada en Next.js 16, React 19, TypeScript y Supabase/PostgreSQL (21 tablas con políticas RLS y permisos por columna, roles de estudiante, docente y administrador, códigos de acceso de un solo uso para práctica a distancia y modo presencial). Entorno web 3D funcional en React Three Fiber (`src/components/3d/` y `src/components/simulacion/`) con 12 casos clínicos y cotidianos (`E-01` a `E-12`), constructor guiado de casos propios del docente, navegación en primera persona con colisiones, 12 personajes 3D con lenguaje no verbal por capas y rostro procedural (FACS), iluminación y clima emocional dinámico, audio sintetizado con Web Audio API, control adaptativo de calidad gráfica, HUD con tiempo de consulta, registro de indicadores (`/api/metrics/save`) y revisión docente frase por frase. Migración e integración al 100 % con los _endpoints_ de la API de IA de Juan José Moreno (`src/lib/orquestador/` y `/api/npc/chat`: `/auth/login`, `/profiles/create`, `/scenarios/create`, `/sessions/start`, `/conversation/{id}/stream`, `/conversation/{id}/history`, `/sessions/{id}/time` y `/sessions/{id}/end`), con respaldo automático en Google Gemini y panel de seguimiento en `/admin/ia`. Versión beta desplegada en Vercel (`psysim.vercel.app`) y prototipo de alta fidelidad actualizado en Figma. |
| **3.** Evaluar la aplicación web 3D mediante pruebas de software y de experiencia de uso, con métricas de usabilidad, accesibilidad y satisfacción del usuario.                                 | **55 %**  | **Completado:** verificación automatizada con 2212 pruebas unitarias y de componentes aprobadas en Vitest y Testing Library (cobertura superior al 70 % exigido: 97,7 % en `src/app/api`, 83,5 % en `src/lib` y 98,9 % en `src/store`), 115 pruebas de extremo a extremo aprobadas en Playwright, auditorías de seguridad y rendimiento (75 FPS sostenidos en los consultorios `E-01`, `E-04` y `E-08`), auditoría preliminar de accesibilidad sobre el flujo completo de `E-01` (24 estados con puntaje 100 en Lighthouse, cero infracciones automáticas en axe-core y recorrido con teclado y NVDA) y diseño de los 7 instrumentos de evaluación de experiencia de uso (consentimiento informado, guiones de moderación, hoja de observación, Escala de Usabilidad del Sistema SUS, ítems de práctica, rúbrica docente y _script_ de análisis estadístico en `docs/doc_grado/evaluacion/`). **Pendiente:** ejecución de las pruebas de usuario con estudiantes y docentes de Psicología, tabulación y análisis de resultados (efectividad, eficiencia, usabilidad SUS y satisfacción), verificación final sobre la versión congelada y redacción de las secciones pendientes de los capítulos 5 y 6.                                                                                                                                                                                     |

**Porcentaje de avance global del proyecto: 85 %** (promedio equitativo de los tres objetivos específicos: 100 %, 100 % y 55 %).

---

## 3. Cronograma propuesto para finalizar (Período 2027-1)

Considerando que el software y los instrumentos de evaluación ya están finalizados, presento un cronograma de cuatro semanas al inicio del período académico 2027-1 (febrero a marzo de 2027) para culminar las actividades pendientes:

|    Semana    | Período estimado        | Actividades principales                                                                                                                                                                                                                                 | Entregable verificable                                                                                |
| :----------: | :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------- |
| **Semana 1** | Febrero de 2027         | Ejecución de las pruebas de usuario moderadas con estudiantes y docentes de Psicología (registro, asignación de casos, práctica en el entorno 3D, revisión docente y diligenciamiento de cuestionarios SUS y rúbricas).                                 | Consentimientos informados, hojas de observación y respuestas recolectadas de estudiantes y docentes. |
| **Semana 2** | Febrero de 2027         | Tabulación y análisis de resultados de las pruebas de usuario (efectividad, eficiencia, usabilidad SUS y satisfacción) y aplicación de ajustes menores en la aplicación web 3D derivados de los hallazgos.                                              | Reporte de análisis de resultados y versión final congelada de la plataforma en producción.           |
| **Semana 3** | Febrero a marzo de 2027 | Redacción e integración de los resultados y la discusión en el Capítulo 5, cierre de conclusiones y trabajo futuro, e incorporación de las observaciones de síntesis, estructura y formato indicadas por la profesora Paola Johanna Rodríguez Carrillo. | Versión completa del documento final de trabajo de grado en PDF con sus anexos actualizados.          |
| **Semana 4** | Marzo de 2027           | Revisión final por parte del director y los codirectores, ajustes menores de forma y trámite de aval para entrega formal en la plataforma de tesis y programación de sustentación.                                                                      | Documento final avalado y radicado en la plataforma de trabajos de grado de la EISC.                  |

---

Agradezco la atención prestada a esta solicitud y quedo atento a cualquier información adicional que el Comité de Programa considere pertinente.

Atentamente,

&nbsp;

Firma: __________________________________________  
**Brayan Steven Narváez Valdés**  
C.C. [Número de Cédula]  
Código estudiantil: 2226675-3743  
Correo electrónico: brayan.steven.narvaez@correounivalle.edu.co  
Teléfono: [Teléfono]  
Estudiante de Ingeniería de Sistemas  
Universidad del Valle

---

## Visto Bueno y Aval de los Directores

Manifestamos nuestro conocimiento y aval a la presente solicitud de Continuación de Trabajo de Grado I para el período 2027-1, así como al reporte de avance y al cronograma de finalización presentados por el estudiante.

&nbsp;

Vo. Bo.: __________________________________________  
**Fabián Stiven Valencia Córdoba, Ing.**  
Director de Trabajo de Grado  
Correo electrónico: fabian.cordoba@correounivalle.edu.co

&nbsp;

Vo. Bo.: __________________________________________  
**Paola Johanna Rodríguez Carrillo, Ph.D.**  
Codirectora de Trabajo de Grado  
Correo electrónico: paola.rodriguez@correounivalle.edu.co

&nbsp;

Vo. Bo.: __________________________________________  
**Javier Mauricio Reyes Vera, Ph.D.**  
Codirector de Trabajo de Grado  
Correo electrónico: javier.reyes@correounivalle.edu.co
