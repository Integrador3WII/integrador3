# Plan de Pruebas de TextilFlow 2.0

Rev. 2.1 · 4 de diciembre de 2026

## Plan de Pruebas para TextilFlow 2.0

## Gestión de cotizaciones, pedidos y producción textil

## 1.0 INTRODUCCIÓN

### 1.1. Objetivo

Verificar que TextilFlow permita cotizar prendas, aprobar una oferta, convertirla en pedido y seguirla hasta la entrega. Los nueve tipos de prueba se detallan en el apartado 1.3. La aceptación reúne los resultados comprobados y los casos que requieren un ambiente de QA.

### 1.2. Descripción del Proyecto

TextilFlow integra tres aplicaciones que comparten Supabase.

- Portal cliente. Permite consultar prendas, guardar una selección, cotizar, responder a una oferta y seguir pedidos.

- Panel administrativo. Gestiona productos, usuarios, inventario, materiales, cotizaciones, pedidos e indicadores.

- Portal de Taller. Presenta la cola de pedidos y permite registrar tareas, controles de calidad y entregas.

### 1.3. Adaptación del Proceso

Tipos de pruebas planificadas

- **Pruebas Funcionales.** Verifican las 22 historias y sus criterios de aceptación mediante casos manuales y automatizados.

- **Pruebas de Integración.** Comprueban los contratos PostgreSQL/RPC y la conexión con Supabase Auth, PostgREST y Storage en QA.

- **Pruebas de Usabilidad.** Verifican navegación, formularios, teclado, foco y diseño responsivo en móvil, tableta y escritorio.

- **Pruebas de Seguridad.** Validan autenticación, autorización por rol, aislamiento de clientes, sesión y auditoría.

- **Pruebas de Rendimiento.** Miden tiempos de respuesta, throughput, estabilidad y capacidad en línea base, carga, pico, estrés controlado, resistencia y volumen. Incluyen recuperación ante fallos.

- **Pruebas Automatizadas.** Cubren interfaz y API con Cypress y escenarios Dado, Cuando y Entonces. CI conserva reportes JUnit.

- **Pruebas de Compatibilidad.** La matriz incluye Chrome y Firefox en CI y aceptación en Edge, Android Chrome y Safari en iOS.

- **Pruebas de Regresión.** Repiten recorridos de cotización, conversión, producción y entrega después de cambios.

- **Pruebas Unitarias.** Vitest comprueba cálculos, límites, borradores, cantidades por talla y máscaras de personalización.

### 1.4. Documentos de Referencia

- Test Plan Portal Wasiy, Rev. 1.0, del 13/11/2025. Referencia de formato, orden y REQ-001 a REQ-048.

- Plan de Pruebas del Portal Wasiy v2.0. Referencia de automatización y rendimiento, REQ-049 a REQ-057.

- Especificación Funcional del Portal Wasiy. Referencia para organizar módulos y criterios.

- Historias y casos de Admin Web y TextilFlow. Apéndices D y E.

- Migraciones, contratos y configuración de CI de TextilFlow. Apéndice F.

## 2.0 SUPUESTOS/DEPENDENCIAS

### Supuestos

1. Se dispone de datos sintéticos de catálogo, inventario, cotizaciones, pedidos, materiales y direcciones.

2. El ambiente de aceptación cuenta con perfiles de cliente, administrador, operario y cuenta inactiva de prueba.

3. El proyecto de QA utiliza las migraciones de la versión evaluada y un conjunto de datos representativo.

4. Chrome y Firefox están disponibles para regresión. Edge y los dispositivos físicos se revisan durante aceptación.

5. La línea base local corre con PGlite. Los umbrales de infraestructura se miden en QA.

### Dependencias

1. Código y migraciones identificados por versión o commit.

2. Ambiente de QA con Auth, PostgREST, Storage y permisos de prueba.

3. Cuentas sintéticas y confirmación de correo habilitada cuando aplique.

4. Servicios locales de prueba accesibles en los puertos 4317, 4318 y 4319.

5. Acceso a métricas de infraestructura para rendimiento y a evidencias JUnit por navegador.

6. Revisión de defectos por el equipo responsable y aprobación de la salida.

## 3.0 REQUISITOS DE PRUEBA

Los números REQ conservan la referencia de origen, y cada descripción expresa la comprobación equivalente para TextilFlow. El Apéndice C vincula requisitos con casos e identifica equivalencias parciales y funciones por implementar.

### 3.1. MÓDULO INGRESO AL PORTAL

- **REQ-001.** Iniciar sesión con Supabase Auth y rechazar credenciales inválidas.

- **REQ-002.** Dar acceso según el rol asignado al perfil de cliente, administrador u operario.

- **REQ-003.** Verificar el acceso entre portales según el rol autenticado. El cambio de rol activo en sesión requiere definición funcional.

- **REQ-004.** Verificar nombre del perfil cliente y rol en la lista administrativa de cuentas.

- **REQ-005.** Verificar el acceso a actividad desde la sesión. La campana y su contador requieren definición funcional.

### 3.2. MÓDULO DASHBOARD

- **REQ-006.** Verificar los pedidos, el trabajo en producción, las entregas y el importe entregado del panel.

- **REQ-007.** Verificar el estado de actividad de cliente y sus cotizaciones visibles.

- **REQ-008.** Verificar consulta y paginación de la cola de operario.

- **REQ-009.** Contrastar cantidades del panel y el corte del día de Bolivia con el contrato de indicadores.

- **REQ-010.** Verificar la lista de prendas disponibles para cotizar y su recuperación.

### 3.3. MÓDULO CATÁLOGO Y PRENDAS

- **REQ-011.** Verificar detalle de producto y variante, con SKU, talla, color y precio.

- **REQ-012.** Buscar prendas por nombre y recuperar la lista tras un resultado vacío.

- **REQ-013.** Combinar categoría, talla y orden en catálogo.

- **REQ-014.** Consultar ficha de prenda y vista previa de personalización como dato de referencia de TextilFlow.

- **REQ-015.** Verificar protección de datos de pedidos y diseños por propietario. La política de impresión de Folio Real es específica de Wasiy.

- **REQ-016.** Abrir una cotización desde una prenda específica y conservar su selección.

### 3.4. MÓDULO MIS COTIZACIONES Y PEDIDOS

- **REQ-017.** Mostrar pedidos en curso del cliente y pedidos con tareas del operario.

- **REQ-018.** Mostrar el pedido entregado y retirar la entrega completada de la cola.

- **REQ-019.** Verificar la cancelación con motivo y su estado visible en actividad.

- **REQ-020.** Filtrar pedidos por cliente, estado y fechas de Bolivia.

- **REQ-021.** Consultar detalle según rol, incluida la asignación de tareas de otra persona y su restricción de edición.

- **REQ-022.** Quitar una línea del borrador y bloquear el envío si queda vacío.

- **REQ-023.** Retomar un borrador después de recargar e ingresar, y reenviar con la misma clave de idempotencia.

- **REQ-024.** Verificar el historial fechado del pedido y el actor en el contrato de datos.

- **REQ-025.** Mostrar observaciones de transición y de devolución de calidad.

- **REQ-026.** Descargar un documento comercial generado cuando exista el módulo de exportación.

- **REQ-027.** Consultar detalle con prendas, total, modalidad y dirección de entrega.

### 3.5. MÓDULO AVISOS Y ACTIVIDAD

- **REQ-028.** Consultar ofertas disponibles en la actividad. La bandeja dedicada de avisos requiere definición.

- **REQ-029.** Mostrar confirmaciones y errores en contexto. El detalle de una notificación individual requiere definición.

- **REQ-030.** Filtrar notificaciones por pedido cuando exista una bandeja de notificaciones.

- **REQ-031.** Buscar notificaciones por texto o fecha cuando exista la bandeja.

- **REQ-032.** Actualizar el contador de avisos pendientes después de su lectura cuando exista el centro de notificaciones.

### 3.6. MÓDULO NUEVA COTIZACIÓN Y PEDIDO

- **REQ-033.** Abrir cotización desde catálogo e iniciar sesión para enviarla.

- **REQ-034.** Restringir operaciones administrativas y cola de Taller según rol.

- **REQ-035.** Validar propiedad de datos y dirección cuando se solicita entrega.

- **REQ-036.** Validar cantidades y precios del formulario, y transmitir talla, color y prenda al enviar.

- **REQ-037.** Verificar consulta a Supabase, respuesta al fallo y conformidad del entorno aislado.

- **REQ-038.** Restringir envío de oferta, conversión y pasos de calidad según estado y rol.

- **REQ-039.** Validar identidad de cuenta mediante Supabase Auth y confirmar correo en QA.

- **REQ-040.** Validar la condición de entrega a domicilio y permitir el flujo normal de recojo.

### 3.7. REQUERIMIENTOS NO FUNCIONALES

- **REQ-041.** Usar las vistas móviles sin desbordamiento y comprobar la navegación por teclado.

- **REQ-042.** Usar el configurador en tableta y escritorio.

- **REQ-043.** Ejecutar la regresión en Chrome y Firefox y verificar dispositivos en QA.

- **REQ-044.** Verificar historial y actor en transiciones y recepciones. La revisión de auditoría real requiere acceso a QA.

- **REQ-045.** Comprobar el tamaño de página, el límite de cantidades y los valores de configuración asociados.

- **REQ-046.** Medir p95 de consultas y errores con datos sintéticos y validar el umbral en QA.

- **REQ-047.** Verificar inicio, cierre, restricción de roles y caducidad de sesión en QA.

- **REQ-048.** Ejecutar contratos con fixtures y migraciones de TextilFlow, y contrastar datos históricos en QA.

### 3.8. REQUERIMIENTOS DE RENDIMIENTO

- **REQ-049.** Medir p95 de consulta ≤ 3 s bajo carga nominal. La meta de descargas e integraciones ≤ 5 s se contrasta donde existan esas transacciones.

- **REQ-050.** Medir tasa de error nominal menor a 1 %.

- **REQ-051.** Aplicar pico de 2,5 veces la carga y medir la recuperación.

- **REQ-052.** Medir cuatro ventanas. Ejecutar cuatro horas para validar deriva y crecimiento.

- **REQ-053.** Registrar CPU y RSS del proceso. Medir memoria del servicio y pool de conexiones en QA.

- **REQ-054.** Probar volumen sintético e inventario de datos de catálogo, cotizaciones y pedidos.

- **REQ-055.** Registrar el umbral de quiebre o la carga máxima probada, y confirmar recuperación.

### 3.9. REQUERIMIENTOS DE AUTOMATIZACIÓN

- **REQ-056.** Ejecutar escenarios de Cypress en Chrome y Firefox, registrar la cobertura de los casos UI y medir inestabilidad por corrida.

- **REQ-057.** Comprobar solicitudes y respuestas de interfaz, contratos SQL y conexión real de QA.

## 4.0 HERRAMIENTAS DE PRUEBA

### Herramientas Existentes

1. Cypress. Automatiza la interfaz del panel, Cliente y Taller, y verifica contratos API mediante solicitudes HTTP. Los escenarios BDD registran Dado, Cuando y Entonces.

2. Vitest y Testing Library. Prueban componentes, cálculos, la selección y las máscaras de prenda.

3. Node Test y PGlite. Ejecutan contratos de PostgreSQL, migraciones, roles, auditoría e idempotencia en una base aislada.

4. Playwright. Verifica flujos complementarios en Google Chrome y captura la evidencia de personalización móvil.

5. GitHub Actions. Ejecuta las pruebas y conserva los informes de Chrome y Firefox.

6. Node para rendimiento. Ejecuta línea base, carga, pico, estrés controlado, resistencia, volumen y degradación de dependencias.

### Herramientas y pruebas incorporadas

- Se conservaron 45 escenarios Cypress de interfaz y se añadieron cinco escenarios Cypress de API con una base PGlite aislada y migraciones del proyecto.

- Se incorporaron dos verificaciones ejecutables en Supabase de QA y un caso de navegación por teclado en Playwright.

- La trazabilidad automatizada comprueba el vínculo entre las historias, los casos y los 57 requisitos de referencia.

- El Apéndice F incluye comandos de Chrome, rutas de especificaciones y ubicación de los informes.

### 4.1. Matriz de cobertura por tipo de prueba

| Tipo solicitado | Casos y evidencia | Ejecución |
| --- | --- | --- |
| Funcionales | Apéndices D y E. Historias, criterios y casos manuales o automatizados. | Cypress, Vitest y aceptación manual. |
| Integración | TF-CP-401 y TF-CP-406 a 410 en local. TF-CP-412, 413 y 502 en Supabase de QA. | Node, Cypress API y ambiente QA. |
| Usabilidad | TF-CP-107 a 109, TF-CP-411 y TF-CP-503. | Viewports automatizados, teclado y dispositivos físicos. |
| Seguridad | TF-CP-110, 203, 402, 403, 407 a 409 y 504. | Sesión, autorización, aislamiento y auditoría. |
| Rendimiento | PERF-01 a PERF-07. Ver apartado 3.8 y resultados en F.4. | Perfil corto local y perfil completo de resistencia. |
| Automatizadas | 45 escenarios de interfaz y cinco de API. | Cypress BDD. Reportes JUnit de Chrome y Firefox. |
| Compatibilidad | TF-CP-107 a 109, TF-CP-411 y TF-CP-503. | Chrome y Firefox en CI. Edge y dispositivos en aceptación. |
| Regresión | TF-CP-103, 405, 410 y 505. | Repetición de los recorridos y comparación por caso. |
| Unitarias | TF-CP-301 a 305 y suites de Vitest de Admin Web y Cliente. | Prueba de lógica y componentes con datos de prueba. |

Los servicios CD, SEGIP y SINPLU pertenecen a Wasiy. En TextilFlow se homologa su cobertura de integración mediante Supabase Auth, PostgREST y Storage.

## 5.0 REQUISITOS DE RECURSOS

### Recursos Humanos

- QA funcional. Diseña, ejecuta y documenta los casos del catálogo.

- QA de automatización. Mantiene Cypress, Vitest, contratos y mediciones de rendimiento.

- Desarrollo e infraestructura. Prepara datos, entornos, migraciones y correcciones.

- Responsable funcional. Confirma cobertura y aprueba la salida.

### Recursos de Infraestructura

- Entorno local o CI con Node, npm, Chrome y Firefox.

- Proyecto Supabase de QA, cuentas de prueba, buzón de confirmación y Storage de prueba.

- Acceso a métricas del servicio y dispositivos físicos para aceptación.

### Esfuerzo Estimado

Las horas siguientes son una estimación de planificación para un ciclo completo. El detalle está en el Apéndice A.

- Preparación de pruebas, 12 horas.

- Ejecución funcional, 26 horas.

- Integración, 14 horas.

- Usabilidad, compatibilidad, seguridad y rendimiento, 16 horas de trabajo.

- Regresión y re-pruebas, 14 horas.

- Aceptación y cierre, 4 horas.

- Total estimado, 86 horas.

## 6.0 CRONOGRAMA DE PRUEBAS

### Fases de Prueba

**Fase 1. Preparación (semanas 1 y 2)**

- Revisar equivalencias y criterios, preparar datos, cuentas y entorno.

**Fase 2. Pruebas de Módulos (semanas 3 a 5)**

- Ingreso, dashboard, catálogo, pedidos, avisos en contexto y nueva cotización.

**Fase 3. Pruebas de Integración (semanas 6 y 7)**

- Validar Auth, RPC, PostgREST, Storage y el flujo de cotización a entrega.

**Fase 4. Pruebas No Funcionales (semana 8)**

- Completar usabilidad, compatibilidad, seguridad y rendimiento en QA.

**Fase 5. Regresión (semana 9)**

- Ejecutar Cypress en Chrome y Firefox, revalidar defectos y comparar evidencias.

**Fase 6. Aceptación (semana 10)**

- Revisar casos críticos, resolver desviaciones y registrar aprobación.

Duración referencial de 10 semanas. El Apéndice B contiene el cronograma y sus hitos.

## 7.0 RIESGOS/MITIGACIÓN

| N.º | Riesgo | Probabilidad | Impacto | Mitigación |
| --- | --- | --- | --- | --- |
| 1 | Supabase de QA o correo indisponibles | Media | Alto | Ejecutar contratos aislados y simular respuestas para casos de interfaz. Reservar otra ventana para la integración real. |
| 2 | Datos incompletos o permisos incorrectos | Alta | Alto | Preparar fixtures por rol y validar las migraciones y el catálogo de datos antes de ejecutar. |
| 3 | Defectos en conversión, stock o entrega | Media | Alto | Priorizar la prueba de punta a punta y volver a ejecutar los casos que compartan operaciones de stock. |
| 4 | Cambio en los requisitos durante la prueba | Media | Medio | Actualizar la matriz, revisar el alcance y repetir los casos afectados. |
| 5 | Escenarios de Wasiy sin equivalente en el producto | Alta | Medio | Registrar las brechas de notificaciones y exportación. Asociar un caso cuando se entregue la función. |
| 6 | Regresión de rendimiento por volumen | Media | Alto | Comparar p95, throughput y errores por operación con la línea base. |
| 7 | Restricción de red o falla del corredor de CI | Media | Alto | Verificar acceso a loopback y dependencias. Conservar evidencia por navegador y volver a ejecutar. |
| 8 | Diferencias entre navegador, teclado y dispositivo | Media | Medio | Probar Chrome y Firefox en CI y validar Edge, Android e iOS en aceptación. |

## 8.0 MÉTRICAS

### Métricas a Recopilar Durante Pruebas

**Métricas de Esfuerzo**

- Horas consumidas por fase y módulo. Horas dedicadas a correcciones y re-pruebas.

**Métricas de Defectos**

- Defectos por severidad y módulo. Defectos abiertos, corregidos y reabiertos.

- Motivo de bloqueo, responsable, fecha y evidencia asociada.

**Métricas de Cobertura**

- Requisitos trazados y casos ejecutados sobre el total aplicable.

- 84 casos catalogados y 50 escenarios Cypress implementados. De estos, 45 son de interfaz y cinco son de API.

- Cypress implementa 45 de los 48 casos de interfaz automatizados (93,8 %). Los tres restantes están implementados en Playwright. La cobertura ejecutada se obtiene de JUnit.

**Métricas de Progreso**

- Casos planificados y reales por semana. Comparación de corridas y tiempo de corrección.

- Porcentaje de casos aprobados al primer intento. Estabilidad por navegador.

- Meta de inestabilidad inferior al 5 % de los casos ejecutados en corridas comparables.

**Métricas de Rendimiento**

- Percentil 95 de respuesta, throughput, tasa de error, recuperación y comportamiento con volumen.

- Umbral nominal de referencia p95 ≤ 3 s y error < 1 %. Para descargas e integraciones existentes, p95 ≤ 5 s en QA.

- Pico de 2,5 veces la carga nominal, p95 ≤ 5 s, error < 3 % y recuperación dentro de cinco minutos.

- Resistencia de cuatro horas, límite de variación p95 del 10 % y observación de memoria. En QA se mide CPU, memoria y pool de conexiones.

### Métricas Post-Implementación

- Defectos detectados durante los primeros 30 días.

- Latencia por operación, indisponibilidad y satisfacción de usuarios.

- Cumplimiento de los umbrales de capacidad y recuperación acordados.

### Criterios de Salida

- 100 % de casos críticos aprobados y al menos 95 % del total aplicable ejecutado.

- Cero defectos críticos y menos de tres defectos altos abiertos.

- Regresión aprobada con evidencia de Chrome y Firefox. Registrar desviaciones en dispositivos.

- Validación remota de los contratos que utilizan servicios reales en QA.

- Cumplimiento de rendimiento acordado o desviación documentada y aceptada.

- Aprobación formal del responsable funcional.

## APÉNDICE A – REQUISITOS DETALLADOS DE RECURSOS

### Desglose de Esfuerzo por Actividad

**Fase 1. Preparación (12 horas)**

| Actividad | Responsable | Horas |
| --- | --- | --- |
| Revisión del plan y equivalencias | QA funcional | 4 |
| Diseño de casos y escenarios de automatización | QA automatización | 4 |
| Preparación de datos | Desarrollo | 2 |
| Configuración de ambiente y cuentas | Desarrollo | 2 |
| Subtotal |  | 12 |

**Fase 2. Pruebas Funcionales (26 horas)**

| Módulo | Responsable | Horas |
| --- | --- | --- |
| Ingreso al portal | QA funcional | 4 |
| Dashboard | QA funcional | 3 |
| Catálogo y prendas | QA funcional | 5 |
| Cotizaciones y pedidos | QA funcional | 5 |
| Avisos en contexto y actividad | QA funcional | 4 |
| Nueva cotización y flujo posterior | QA funcional | 5 |
| Subtotal |  | 26 |

**Fase 3. Pruebas de Integración (14 horas)**

| Integración | Responsable | Horas |
| --- | --- | --- |
| Supabase Auth | QA automatización | 4 |
| PostgREST y Storage | QA automatización | 3 |
| Migraciones, roles y contratos SQL | Desarrollo | 4 |
| Flujo de punta a punta | QA funcional | 3 |
| Subtotal |  | 14 |

**Fase 4. Pruebas No Funcionales (16 horas)**

| Tipo de prueba | Responsable | Horas |
| --- | --- | --- |
| Usabilidad y responsividad | QA funcional | 4 |
| Compatibilidad | QA funcional | 4 |
| Seguridad de acceso y auditoría | QA automatización | 4 |
| Rendimiento | QA automatización | 4 |
| Subtotal |  | 16 |

**Fase 5. Regresión y Re-pruebas (14 horas)**

| Actividad | Responsable | Horas |
| --- | --- | --- |
| Re-ejecución de casos críticos | QA automatización | 6 |
| Revisión de correcciones | QA funcional | 4 |
| Verificación de datos y evidencias | Desarrollo | 4 |
| Subtotal |  | 14 |

**Fase 6. Aceptación (4 horas)**

| Actividad | Responsable | Horas |
| --- | --- | --- |
| Revisión final de expedientes de prueba | QA funcional | 2 |
| Aprobación y registro de desviaciones | Responsable funcional | 2 |
| Subtotal |  | 4 |

**Total general. 86 horas**

### Distribución por Rol

- QA funcional, 47 horas.

- QA automatización, 25 horas.

- Desarrollo e infraestructura, 12 horas.

- Responsable funcional, 2 horas.

## APÉNDICE B – CRONOGRAMA DETALLADO DE PRUEBAS

### Diagrama de Gantt (10 semanas)

| Fase | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Preparación | ■ | ■ |  |  |  |  |  |  |  |  |
| Pruebas de módulos |  |  | ■ | ■ | ■ |  |  |  |  |  |
| Integración |  |  |  |  |  | ■ | ■ |  |  |  |
| No funcionales |  |  |  |  |  |  |  | ■ |  |  |
| Regresión |  |  |  |  |  |  |  |  | ■ |  |
| Aceptación |  |  |  |  |  |  |  |  |  | ■ |

### Hitos Principales

| Hito | Fecha objetivo | Descripción |
| --- | --- | --- |
| Inicio de pruebas | Semana 1 | Disponer de una versión identificada, datos y plan. |
| Pruebas funcionales completas | Semana 5 | Revisar los módulos y los casos críticos. |
| Integración completa | Semana 7 | Confirmar los servicios del entorno de QA. |
| Pruebas no funcionales | Semana 8 | Revisar ergonomía, seguridad, compatibilidad y rendimiento. |
| Regresión final | Semana 9 | Registrar informes y revalidar correcciones. |
| Aceptación | Semana 10 | Registrar la aprobación y las desviaciones. |

### Dependencias Críticas

1. El ambiente de pruebas debe estar disponible antes de la primera fase.

2. El código del módulo y sus migraciones deben conocerse antes de comenzar las pruebas funcionales.

3. Supabase de QA y los datos de prueba deben estar listos antes de la fase de integración.

4. Las correcciones críticas deben estar disponibles antes de la regresión final.

5. Los casos con notificaciones dedicadas o exportación dependen de la entrega de esas funciones.

**Elaborado para** Integrador 3, equipo TextilFlow

**Fecha** 4 de diciembre de 2026

**Versión** 2.1

Este plan usa como referencia el formato y los requisitos del Test Plan de Portal Wasiy. La distribución de horas y semanas corresponde a una estimación del ciclo de pruebas. Las historias, los casos, los comandos y el registro de ejecución se encuentran en los apéndices siguientes.

## APÉNDICE C – MATRIZ DE EQUIVALENCIAS

Los identificadores de la referencia se vinculan con casos del catálogo. «Automatizado» indica que existe un escenario o contrato implementado. El Apéndice F documenta su ejecución.

| Origen | Área TextilFlow | Casos asociados | Cobertura |
| --- | --- | --- | --- |
| REQ-001 | Ingreso | CP-001, CP-002, CP-003, TF-CP-111, TF-CP-114 | Automatizado |
| REQ-002 | Ingreso | CP-016, TF-CP-203, TF-CP-402 | Automatizado |
| REQ-003 | Ingreso | TF-CP-110, TF-CP-203, TF-CP-504 | Parcial |
| REQ-004 | Ingreso | CP-016, TF-CP-106, TF-CP-111 | Automatizado |
| REQ-005 | Ingreso | TF-CP-104, TF-CP-110 | Parcial |
| REQ-006 | Dashboard | CP-004 | Automatizado |
| REQ-007 | Dashboard | TF-CP-104, TF-CP-113 | Automatizado |
| REQ-008 | Dashboard | TF-CP-201, TF-CP-204, TF-CP-206 | Automatizado |
| REQ-009 | Dashboard | CP-004, TF-CP-003 | Automatizado |
| REQ-010 | Dashboard | TF-CP-101, TF-CP-115 | Automatizado |
| REQ-011 | Catálogo | CP-006, TF-CP-101, TF-CP-112 | Automatizado |
| REQ-012 | Catálogo | TF-CP-101 | Automatizado |
| REQ-013 | Catálogo | TF-CP-101 | Automatizado |
| REQ-014 | Catálogo | CP-006, TF-CP-404 | Automatizado |
| REQ-015 | Catálogo | TF-CP-402 | Parcial |

### Matriz de equivalencias (continuación)

| Origen | Área TextilFlow | Casos asociados | Cobertura |
| --- | --- | --- | --- |
| REQ-016 | Catálogo | TF-CP-102, TF-CP-112 | Automatizado |
| REQ-017 | Pedidos | TF-CP-113, TF-CP-201 | Automatizado |
| REQ-018 | Pedidos | TF-CP-113, TF-CP-201 | Automatizado |
| REQ-019 | Pedidos | CP-027, TF-CP-113 | Automatizado |
| REQ-020 | Pedidos | TF-CP-003 | Automatizado |
| REQ-021 | Pedidos | CP-010, TF-CP-203, TF-CP-204, TF-CP-402 | Automatizado |
| REQ-022 | Pedidos | TF-CP-112 | Automatizado |
| REQ-023 | Pedidos | TF-CP-102, TF-CP-103 | Automatizado |
| REQ-024 | Pedidos | CP-010, TF-CP-113, TF-CP-403 | Automatizado |
| REQ-025 | Pedidos | CP-010, CP-027, TF-CP-202 | Automatizado |
| REQ-026 | Pedidos | Pendiente de alcance | Sin equivalencia implementada |
| REQ-027 | Pedidos | CP-010, TF-CP-106, TF-CP-113 | Automatizado |
| REQ-028 | Avisos y actividad | TF-CP-104, TF-CP-105 | Parcial |
| REQ-029 | Avisos y actividad | CP-011, TF-CP-103, TF-CP-104, TF-CP-105 | Parcial |
| REQ-030 | Avisos y actividad | Pendiente de alcance | Sin equivalencia implementada |

### Matriz de equivalencias (continuación)

| Origen | Área TextilFlow | Casos asociados | Cobertura |
| --- | --- | --- | --- |
| REQ-031 | Avisos y actividad | Pendiente de alcance | Sin equivalencia implementada |
| REQ-032 | Avisos y actividad | Pendiente de alcance | Sin equivalencia implementada |
| REQ-033 | Flujo de cotización | TF-CP-102, TF-CP-111 | Automatizado |
| REQ-034 | Flujo de cotización | CP-007, CP-016, TF-CP-203, TF-CP-402 | Automatizado |
| REQ-035 | Flujo de cotización | TF-CP-106, TF-CP-116, TF-CP-402 | Automatizado |
| REQ-036 | Flujo de cotización | CP-028, TF-CP-001, TF-CP-103, TF-CP-302 | Automatizado |
| REQ-037 | Flujo de cotización | TF-CP-115, TF-CP-401, TF-CP-406, TF-CP-412, TF-CP-413, TF-CP-502 | Automatizado y QA |
| REQ-038 | Flujo de cotización | CP-012, CP-013, TF-CP-002, TF-CP-205, TF-CP-402 | Automatizado |
| REQ-039 | Flujo de cotización | TF-CP-111, TF-CP-114, TF-CP-412, TF-CP-501 | Automatizado y QA |
| REQ-040 | Flujo de cotización | TF-CP-103, TF-CP-116, TF-CP-405 | Automatizado |
| REQ-041 | No funcional | CP-005, TF-CP-107, TF-CP-204, TF-CP-411, TF-CP-503 | Automatizado y QA |
| REQ-042 | No funcional | TF-CP-108, TF-CP-109, TF-CP-503 | Automatizado y QA |
| REQ-043 | No funcional | TF-CP-107, TF-CP-108, TF-CP-109, TF-CP-503, TF-CP-505 | Automatizado y QA |
| REQ-044 | No funcional | CP-010, CP-014, TF-CP-403, TF-CP-504 | Automatizado y QA |
| REQ-045 | No funcional | TF-CP-206, TF-CP-302 | Automatizado |

### Matriz de equivalencias (continuación)

| Origen | Área TextilFlow | Casos asociados | Cobertura |
| --- | --- | --- | --- |
| REQ-046 | No funcional | PERF-01, PERF-02, PERF-06 | Automatizado y QA |
| REQ-047 | No funcional | CP-003, TF-CP-110, TF-CP-114, TF-CP-203, TF-CP-407, TF-CP-408, TF-CP-409, TF-CP-412, TF-CP-504 | Automatizado y QA |
| REQ-048 | No funcional | TF-CP-401, TF-CP-402, PERF-06 | Automatizado y QA |
| REQ-049 | Rendimiento | PERF-01, PERF-02, PERF-06, PERF-07 | Automatizado y QA |
| REQ-050 | Rendimiento | PERF-02 | Automatizado y QA |
| REQ-051 | Rendimiento | PERF-03 | Automatizado y QA |
| REQ-052 | Rendimiento | PERF-05 | Automatizado y QA |
| REQ-053 | Rendimiento | PERF-02, PERF-05 | Automatizado y QA |
| REQ-054 | Rendimiento | PERF-06 | Automatizado y QA |
| REQ-055 | Rendimiento | PERF-04 | Automatizado y QA |
| REQ-056 | Automatización | TF-CP-107, TF-CP-108, TF-CP-109, TF-CP-505 | Automatizado y QA |
| REQ-057 | Automatización | TF-CP-001, TF-CP-103, TF-CP-401, TF-CP-406, TF-CP-410, TF-CP-412, TF-CP-413, TF-CP-502 | Automatizado y QA |

## APÉNDICE D – HISTORIAS DE USUARIO

| ID | Historia y módulo | Criterios de aceptación |
| --- | --- | --- |
| R-A01 | **Acceso.** Como miembro del equipo, quiero iniciar y cerrar sesión para acceder al panel con mi cuenta. | Mostrar el formulario sin sesión. Admitir credenciales válidas, identificar el perfil y regresar al formulario al cerrar sesión. Rechazar credenciales inválidas con un mensaje. |
| R-A02 | **Resumen.** Como administrador, quiero consultar el estado operativo del día. | Mostrar pedidos del día, pedidos en producción, entregas e importe entregado. El cálculo de día usa America/La_Paz. Permitir actualizar tras un error. |
| R-A03 | **Usabilidad.** Como administrador, quiero navegar y consultar el panel desde distintos tamaños de pantalla. | Mantener operables los controles y el tema en resoluciones de escritorio y móvil. |
| R-A04 | **Catálogo.** Como administrador autorizado, quiero gestionar productos, categorías, variantes e imágenes. | Mostrar SKU, talla, color, precio y estado. Validar imágenes JPG, PNG o WebP de hasta 5 MB. Restringir operaciones cuando falta permiso. |
| R-A05 | **Prendas terminadas.** Como administrador, quiero registrar y consultar movimientos de prendas por SKU. | Mostrar el saldo y el historial. Confirmar entradas o salidas válidas y conservar el identificador en reintentos de resultado incierto. |
| R-A06 | **Pedidos.** Como administrador, quiero consultar pedidos y seguir su avance. | Mostrar detalle, materiales e historial. Aplicar transiciones permitidas, registrar observaciones y comunicar rechazos. |
| R-A07 | **Cotizaciones.** Como administrador, quiero enviar ofertas y convertir cotizaciones aprobadas en pedidos. | Enviar precios y vigencia. Mostrar el identificador de pedido al convertir y permitir consultar el diseño cuando existe. |
| R-A08 | **Materiales y producción.** Como administrador, quiero recibir insumos y definir la receta por variante. | Mostrar disponible como saldo físico menos reservado. Registrar recepciones, versionar recetas con merma y distinguir fabricación de salida desde stock. |

### Historias de usuario (continuación)

| ID | Historia y módulo | Criterios de aceptación |
| --- | --- | --- |
| R-A09 | **Usuarios.** Como administrador, quiero gestionar cuentas internas según mis permisos. | Listar y gestionar cuentas. Un administrador regular no tiene la opción de asignar el rol administrador al crear usuarios. El servicio define la autorización efectiva. |
| TF-HU-01 | **Cliente · Catálogo.** Como visitante, quiero buscar y filtrar prendas para elegir un producto publicado. | La lista presenta solo prendas publicadas. Se puede buscar, filtrar por categoría y talla, ordenar y limpiar filtros. |
| TF-HU-02 | **Cliente · Acceso.** Como cliente, quiero registrarme e iniciar o cerrar sesión para gestionar mis solicitudes. | La cuenta válida habilita el perfil. El acceso privado desaparece al salir. El registro por correo se valida en QA si está habilitado. |
| TF-HU-03 | **Cliente · Cotización.** Como cliente, quiero cotizar varias prendas, tallas y colores en una sola solicitud. | La selección se conserva al recargar. Se solicita acceso antes de enviar. El reintento conserva la clave de idempotencia. La imagen admite previsualización y ausencia de foto. |
| TF-HU-04 | **Cliente · Oferta y seguimiento.** Como cliente, quiero responder a ofertas y consultar mis pedidos e historial. | La respuesta acepta o rechaza una oferta enviada. Se muestra confirmación y el historial incluye los estados del pedido correspondiente. |
| TF-HU-05 | **Cliente · Perfil y entrega.** Como cliente, quiero gestionar mi perfil, mi dirección de entrega y el recojo en taller. | El perfil devuelve los datos guardados. Solo el propietario puede consultarlos. La dirección queda asociada a la operación correspondiente. |
| TF-HU-06 | **Administración · Venta mayorista.** Como administrador, quiero valorar cada talla de una solicitud y convertir la oferta aceptada en pedido. | La oferta conserva cantidades y precios por talla. La conversión crea un pedido una sola vez. El rechazo mantiene la cotización disponible y la base de datos consistente. |
| TF-HU-07 | **Taller · Cola y tareas.** Como operario, quiero consultar mis pedidos y completar tareas para enviarlos a control de calidad. | La cola exige un rol habilitado. Una tarea ajena carece de edición. El envío a calidad requiere completar las tareas. |

### Historias de usuario (continuación)

| ID | Historia y módulo | Criterios de aceptación |
| --- | --- | --- |
| TF-HU-08 | **Taller · Calidad y entrega.** Como operario, quiero aprobar o devolver un pedido en calidad y registrar su entrega. | La aprobación exige las verificaciones. La devolución exige observación y reabre tareas. La entrega exige estado listo. |
| TF-HU-09 | **Usabilidad y compatibilidad.** Como usuario, quiero completar el flujo desde móvil, tableta y escritorio. | Controles utilizables sin desbordamiento horizontal. La matriz contempla Chrome, Firefox y verificación manual en dispositivos. |
| TF-HU-10 | **Interoperabilidad y API.** Como responsable de operación, quiero datos consistentes entre cliente, administración y taller. | Se verifican contratos de PostgreSQL/RPC, cuerpo de las solicitudes y errores. En QA se valida el protocolo HTTP real de Supabase, Auth, Storage y servicios aplicables. |
| TF-HU-11 | **Seguridad y auditoría.** Como responsable de datos, quiero que cada rol vea y modifique solamente lo autorizado. | Verificar autenticación, cierre de sesión, autorización por rol y propietario, historial y actor. Validar configuración de sesión, auditoría y accesos en QA. |
| TF-HU-12 | **Rendimiento.** Como equipo QA, quiero medir latencia, throughput, errores, uso de recursos y recuperación con datos sintéticos. | Evaluar PERF-01 a PERF-07. Calibrar la carga real de TextilFlow y validar los SLA en un entorno aislado con supervisión. |
| TF-HU-13 | **Automatización y regresión.** Como equipo QA, quiero ejecutar suites reproducibles con evidencia por caso. | Cypress BDD abre Google Chrome y genera JUnit en CI. Mantener la cobertura UI ≥ 70 % de los casos clasificados como automatizables, trazabilidad y estabilidad < 5 % medida con ejecuciones repetidas. |

## APÉNDICE E – CASOS DE PRUEBA

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **CP-001** R-A01 | Cypress Prioridad crítica | **Acceso sin sesión.** **Pasos.** Abrir Admin Web en una ventana privada. **Resultado esperado.** Se muestra Iniciar sesión. El menú y los datos del panel permanecen ocultos. |
| **CP-002** R-A01 | Cypress Prioridad alta | **Credenciales incorrectas.** **Pasos.** Usar el correo de QA con una contraseña de prueba incorrecta y enviar. **Resultado esperado.** Se muestra el mensaje de error y se puede reintentar desde el formulario. |
| **CP-003** R-A01 | Cypress Prioridad crítica | **Inicio y cierre de sesión.** **Pasos.** Ingresar como superadministrador de QA. Ver perfil. Pulsar Salir y recargar. **Resultado esperado.** Se muestra la identidad y el rol. El formulario vuelve tras salir y tras recargar. |
| **CP-004** R-A02 | Cypress Prioridad alta | **Indicadores y recuperación.** **Pasos.** Simular un error de indicadores. Pulsar Actualizar resumen tras restablecer la respuesta. **Resultado esperado.** El error desaparece. La respuesta de prueba muestra 15 pedidos, 4 en producción, 3 entregas y Bs 520. |
| **CP-005** R-A03 | Cypress Prioridad media | **Navegación y tema móvil.** **Pasos.** Abrir a 390 × 844. Entrar en Pedidos, activar modo oscuro y volver a Resumen. **Resultado esperado.** Los controles siguen visibles, el tema cambia y no hay desplazamiento horizontal de página. |
| **CP-006** R-A04 | Cypress Prioridad alta | **Consultar variante.** **Pasos.** Abrir las variantes de Polera de algodón. Editar POL-AZ-M, comprobar los datos y cancelar. **Resultado esperado.** Se muestran SKU, color Azul petróleo y Bs 50. El editor se cierra al cancelar. |
| **CP-007** R-A04 | Cypress Prioridad crítica | **Permiso del catálogo denegado.** **Pasos.** Abrir Catálogo con la consulta de acceso configurada para denegar permiso. **Resultado esperado.** Se muestra un aviso y los productos y la acción de creación quedan ocultos. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **CP-008** R-A05 | Cypress Prioridad alta | **Historial de prendas.** **Pasos.** Consultar POL-AZ-M en Prendas terminadas. Abrir Historial. **Resultado esperado.** Se solicita el historial del SKU correcto y se muestran motivo y saldo de 15. |
| **CP-009** R-A05 | Cypress Prioridad crítica | **Entrada de prendas.** **Pasos.** Con 15 unidades de POL-AZ-M, registrar una entrada de 5 y escribir el motivo. **Resultado esperado.** Se confirma el movimiento y el saldo del SKU se actualiza a 20. |
| **CP-010** R-A06 | Cypress Prioridad crítica | **Transición e historial.** **Pasos.** Abrir ORD-000012, seleccionar En producción y escribir Inicio de producción. **Resultado esperado.** Se envía el cambio del pedido correcto, aparece la confirmación y el historial muestra la observación. |
| **CP-011** R-A06 | Cypress Prioridad alta | **Rechazo de transición.** **Pasos.** Intentar el cambio a En producción cuando el servicio devuelve un conflicto. **Resultado esperado.** Se muestra el rechazo y se omite el aviso de actualización exitosa. |
| **CP-012** R-A07 | Cypress Prioridad crítica | **Enviar oferta.** **Pasos.** Abrir COT-000021. Cambiar a Bs 45,25 el precio de POL-AZ-M y enviar. **Resultado esperado.** La oferta se asocia a la cotización correcta con el precio editado. Se confirma el envío. |
| **CP-013** R-A07 | Cypress Prioridad crítica | **Convertir a pedido.** **Pasos.** Abrir COT-000022 aprobada. Pulsar Convertir a pedido. **Resultado esperado.** La solicitud usa el ID de la cotización y la interfaz muestra el identificador de pedido devuelto. |
| **CP-014** R-A08 | Cypress Prioridad alta | **Recepción de material.** **Pasos.** Abrir Tela de algodón con 20 m físicos y 4 reservados. Recibir 2,5 m con motivo. **Resultado esperado.** Se confirma la recepción y el disponible cambia de 16 a 18,5 m. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **CP-015** R-A08 | Cypress Prioridad alta | **Publicar receta.** **Pasos.** Editar la receta de POL-AZ-M y publicar con 1,5 m de tela y 10 % de merma. **Resultado esperado.** La receta utiliza la variante, el insumo y los valores correctos. Se confirma la nueva versión. |
| **CP-016** R-A09 | Cypress Prioridad alta | **Roles en alta de usuario.** **Pasos.** Ingresar como administrador regular. Abrir Usuarios y Nuevo usuario. **Resultado esperado.** Se lista la cuenta de prueba y el selector permite Operador y Cliente. Administrador no aparece. |
| **CP-017** R-A04 | Manual QA Prioridad alta | **Alta de producto con imagen.** **Pasos.** En QA, crear una categoría exclusiva. Crear un producto con esa categoría y adjuntar la polera negra del catálogo demo. Recargar. **Resultado esperado.** La categoría y el producto persisten. La miniatura es visible después de recargar y corresponde al archivo adjunto. |
| **CP-018** R-A04 | Manual QA Prioridad media | **Imagen de formato no admitido.** **Pasos.** En QA, editar una prenda y seleccionar un archivo de prueba de tipo GIF. Guardar. **Resultado esperado.** Se muestra un error de formato y se conserva la imagen publicada para el producto. |
| **CP-019** R-A05 | Manual QA Prioridad crítica | **Reintento de movimiento incierto.** **Pasos.** Con inventario de QA, simular pérdida de respuesta tras enviar una entrada. Recargar la pestaña y reintentar la operación pendiente. **Resultado esperado.** El reintento conserva el mismo ID y el mismo contenido. El saldo y el historial reflejan un único movimiento. |
| **CP-020** R-A06 | Manual QA Prioridad alta | **Filtrar pedidos por fecha.** **Pasos.** Sembrar pedidos a ambos lados de las 00:00 de Bolivia. En Pedidos aplicar el filtro del día indicado. **Resultado esperado.** La búsqueda incluye las órdenes del día local seleccionado y excluye las del día anterior y posterior. |
| **CP-021** R-A07 | Manual QA Prioridad alta | **Consultar un diseño personalizado.** **Pasos.** Usar una cotización de QA con una personalización ya asociada. Abrir el detalle en Admin Web. **Resultado esperado.** Se muestran el diseño y los datos asociados al ítem correcto. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **CP-022** R-A08 | Manual QA Prioridad alta | **Cambiar modalidad de variante.** **Pasos.** En QA, elegir una variante con receta activa y stock. Accionar Fabricar bajo pedido y recargar Materiales y producción. **Resultado esperado.** La variante conserva la modalidad y se refleja en el contador de variantes bajo pedido. |
| **CP-023** R-A09 | Manual QA Prioridad crítica | **Alta y baja de operador.** **Pasos.** Con superadministrador de QA, crear un operador exclusivo. Verificarlo en la lista, desactivarlo y recargar. **Resultado esperado.** La cuenta aparece primero activa y luego inactiva. La baja conserva la fila y su historial. |
| **CP-024** R-A03 | Manual QA Prioridad media | **Compatibilidad de navegadores.** **Pasos.** En QA, abrir Admin Web en Edge y Firefox. Repetir navegación por cada módulo a 1366 px y a 390 px. **Resultado esperado.** El acceso y los controles principales permanecen utilizables y el contenido no se corta en el área visible. |
| **CP-025** R-A02 | Manual QA Prioridad alta | **Conciliar los indicadores del día.** **Pasos.** En QA, preparar pedidos y entregas en dos días locales. Comparar los cuatro indicadores con los registros sembrados. **Resultado esperado.** Los conteos e importes coinciden con los registros del día en Bolivia y el importe corresponde al valor de pedidos entregados. |
| **CP-026** R-A05 | Cypress Prioridad crítica | **Recuperar entrada de inventario tras perder la respuesta.** **Pasos.** Simular una respuesta HTTP 502 después de aplicar una entrada de 5 unidades. Recargar, abrir la operación pendiente y reintentar. **Resultado esperado.** El reintento usa el mismo identificador y los mismos datos. El saldo pasa de 15 a 20 y se muestra un único movimiento. |
| **CP-027** R-A06 | Cypress Prioridad crítica | **Validar el motivo de cancelación.** **Pasos.** Intentar cancelar ORD-000012 con un motivo compuesto de espacios. Ingresar un motivo válido y confirmar. **Resultado esperado.** El primer intento muestra un error y no envía la transición. El segundo deja el pedido cancelado y registra el motivo en el historial. |
| **CP-028** R-A07 | Cypress Prioridad alta | **Corregir el precio inválido de una oferta.** **Pasos.** Introducir 45.255 en el precio unitario de COT-000021 e intentar enviar. Corregir el precio a 0 y reenviar. **Resultado esperado.** El precio con tres decimales muestra un error sin enviar la oferta. Se acepta el valor de frontera 0 y la oferta aparece como enviada. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **CP-029** R-A09 | Cypress Prioridad alta | **Gestionar un alta de usuario rechazada.** **Pasos.** Completar el alta de un operador y simular una respuesta 403 del servicio de cuentas. **Resultado esperado.** Se muestra el motivo devuelto por el servicio. El formulario conserva los datos y el operador no aparece en el listado. |
| **TF-CP-001** TF-HU-06 | Cypress Prioridad crítica | **Oferta mayorista por talla.** **Pasos.** Abrir solicitud con M=2 y L=3. Confirmar colores y precios 50 y 70. Enviar. **Resultado esperado.** La solicitud RPC incluye las dos líneas y el panel muestra Enviada al cliente. |
| **TF-CP-002** TF-HU-06 | Cypress Prioridad crítica | **Conversión rechazada.** **Pasos.** Convertir una oferta aprobada con respuesta HTTP 400 por stock. **Resultado esperado.** Se ve el motivo. Se conserva el estado y sigue disponible el botón. No aparece un pedido nuevo. |
| **TF-CP-003** R-A06 | Cypress Prioridad alta | **Búsqueda avanzada de pedidos.** **Pasos.** Combinar estado entregado, nombre Ana y el día 4 de diciembre de 2026. Quitar los filtros. **Resultado esperado.** La consulta usa el inicio y fin exclusivos del día de Bolivia y presenta solo coincidencias. Quitar filtros restaura el listado. |
| **TF-CP-101** TF-HU-01 | Cypress Prioridad alta | **Buscar, filtrar y ordenar.** **Pasos.** Consultar polera M y chaqueta L. Combinar filtros incompatibles. Limpiar. Ordenar y buscar algodón. **Resultado esperado.** Estado vacío, recuperación y producto correcto. |
| **TF-CP-102** TF-HU-03 | Cypress Prioridad crítica | **Persistencia del borrador.** **Pasos.** Añadir dos unidades como invitado. Recargar y enviar la selección. **Resultado esperado.** El borrador contiene dos unidades y se abre el acceso. |
| **TF-CP-103** TF-HU-03 | Cypress Prioridad crítica | **Reintento de cotización.** **Pasos.** Con un borrador de dos unidades, iniciar sesión, simular error 503 y reenviar. **Resultado esperado.** La clave de idempotencia es igual y se muestra una cotización. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **TF-CP-104** TF-HU-04 | Cypress Prioridad crítica | **Aprobar una oferta.** **Pasos.** Abrir la actividad de un cliente con oferta enviada y pedido entregado. Aprobar. **Resultado esperado.** El pedido se ve y la oferta queda aprobada, sin botones de respuesta. |
| **TF-CP-105** TF-HU-04 | Cypress Prioridad alta | **Rechazar una oferta.** **Pasos.** Abrir una oferta enviada y rechazar. **Resultado esperado.** La API recibe la decisión y la oferta deja de aceptar acciones. |
| **TF-CP-106** TF-HU-05 | Cypress Prioridad alta | **Guardar dirección.** **Pasos.** Completar el perfil con dirección en Sucre. Guardar y volver al perfil. **Resultado esperado.** La ciudad devuelta sigue visible y se confirma el guardado. |
| **TF-CP-107** TF-HU-09 | Cypress Prioridad alta | **Vista móvil.** **Pasos.** Completar selección de prenda en 390 × 844. **Resultado esperado.** Acciones visibles y documento sin desbordamiento. |
| **TF-CP-108** TF-HU-09 | Cypress Prioridad alta | **Vista tableta.** **Pasos.** Completar selección de prenda en 768 × 1024. **Resultado esperado.** Acciones visibles y documento sin desbordamiento. |
| **TF-CP-109** TF-HU-09 | Cypress Prioridad alta | **Vista escritorio.** **Pasos.** Completar selección de prenda en 1440 × 900. **Resultado esperado.** Acciones visibles y documento sin desbordamiento. |
| **TF-CP-110** TF-HU-11 | Cypress Prioridad crítica | **Cierre de sesión.** **Pasos.** Entrar en Mi perfil, cerrar sesión y recargar. **Resultado esperado.** Se muestra Acceder. Desaparecen el perfil y la actividad privada. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **TF-CP-111** TF-HU-02 | Cypress Prioridad alta | **Registro inmediato.** **Pasos.** Abrir registro, ingresar nombre, correo y contraseña ficticios y abrir el perfil. **Resultado esperado.** Auth recibe el alta. El nombre de la cuenta creada aparece en Mi perfil. |
| **TF-CP-112** TF-HU-03 | Cypress Prioridad alta | **Editar y quitar un borrador.** **Pasos.** Agregar dos poleras, cambiar la cantidad a cuatro y retirar la línea. Recargar. **Resultado esperado.** El total cambia a cuatro y luego a cero. Se bloquea enviar una selección vacía. |
| **TF-CP-113** TF-HU-04 | Cypress Prioridad crítica | **Detalle e historial de pedidos.** **Pasos.** Consultar actividad con pedidos en producción, entregados y cancelados. Abrir el historial del entregado. **Resultado esperado.** Se muestran los estados, la prenda, la dirección y cinco transiciones fechadas. |
| **TF-CP-114** TF-HU-02 | Cypress Prioridad alta | **Credenciales inválidas de cliente.** **Pasos.** Enviar credenciales de prueba que Auth rechaza con HTTP 400. **Resultado esperado.** La interfaz pide revisar las credenciales, permite corregir y mantiene la actividad privada. |
| **TF-CP-115** TF-HU-01 | Cypress Prioridad alta | **Recuperación del catálogo.** **Pasos.** Simular un 503 del catálogo y volver a consultarlo al restablecer el servicio. **Resultado esperado.** Aparecen el aviso y el botón de reintento. Cuando la consulta funciona, se muestran las prendas publicadas. |
| **TF-CP-116** TF-HU-05 | Cypress Prioridad alta | **Entrega sin dirección.** **Pasos.** Iniciar sesión sin dirección, elegir entrega a domicilio y enviar una selección de dos prendas. **Resultado esperado.** Se solicita completar la dirección, se conserva el borrador y no se envía la solicitud. |
| **TF-CP-201** TF-HU-08 | Cypress Prioridad crítica | **Producción a entrega.** **Pasos.** Iniciar producción, completar tarea, marcar los tres controles, aprobar y entregar. **Resultado esperado.** El botón de calidad está bloqueado durante la tarea. La secuencia respeta estados y el pedido sale de la cola. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **TF-CP-202** TF-HU-08 | Cypress Prioridad crítica | **Devolución de calidad.** **Pasos.** Devolver un pedido con observación de costura. **Resultado esperado.** La cola muestra motivo y tarea reabierta. No permite reenviar a calidad antes de completarla. |
| **TF-CP-203** TF-HU-11 | Cypress Prioridad crítica | **Cola protegida.** **Pasos.** Entrar en Taller con cuenta cliente. Simular el rechazo del servidor. **Resultado esperado.** Se muestra falta de permiso sin datos de pedidos. |
| **TF-CP-204** TF-HU-07 | Cypress Prioridad alta | **Tarea ajena.** **Pasos.** Consultar una tarea asignada a otra persona en un ancho móvil. **Resultado esperado.** Se ve la asignación, no hay controles de edición y no hay desbordamiento. |
| **TF-CP-205** TF-HU-08 | Cypress Prioridad crítica | **Lista obligatoria de calidad.** **Pasos.** Aprobar un control con dos verificaciones sin marcar. Completar después las tres. **Resultado esperado.** El formulario bloquea el primer intento. Solo envía la aprobación con la lista completa. |
| **TF-CP-206** TF-HU-07 | Cypress Prioridad alta | **Paginación de Taller.** **Pasos.** Consultar una cola con 21 pedidos. Avanzar a la página dos y volver a la primera. **Resultado esperado.** Las consultas usan desplazamientos 0 y 20. La vista muestra los registros correspondientes y bloquea avanzar desde la última página. |
| **TF-CP-301** TF-HU-03 | Vitest Prioridad alta | **Recuperar borrador.** **Pasos.** Cargar un borrador con M=2 y L=3. **Resultado esperado.** Se recuperan los valores exactos y suman cinco unidades. |
| **TF-CP-302** TF-HU-03 | Vitest Prioridad alta | **Límites de talla y cantidad.** **Pasos.** Probar talla inválida, cantidades negativas, fraccionarias, mayores a 100000 y selección vacía. **Resultado esperado.** Todas las combinaciones inválidas se descartan. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **TF-CP-303** TF-HU-03 | Vitest Prioridad media | **Borrador corrupto.** **Pasos.** Leer JSON inválido de almacenamiento local. **Resultado esperado.** Se recupera una selección nueva utilizable. |
| **TF-CP-304** TF-HU-03 | Vitest Prioridad alta | **Empaquetar máscara.** **Pasos.** Serializar nueve píxeles y probar dos máscaras inválidas. **Resultado esperado.** La máscara original se reproduce de forma exacta y los valores inválidos se rechazan. |
| **TF-CP-305** TF-HU-03 | Vitest Prioridad media | **Segmentación de prenda.** **Pasos.** Procesar una imagen 3 × 3 con fondo blanco y centro oscuro. **Resultado esperado.** La máscara conserva únicamente el centro. |
| **TF-CP-401** TF-HU-10 | Node/PGlite Prioridad crítica | **Contrato de cotización y entrega.** **Pasos.** Ejecutar test:db con clientes, operador y administración ficticios. **Resultado esperado.** La base comprueba reserva única, flujo de producción, calidad, entrega e historial. |
| **TF-CP-402** TF-HU-11 | Node/PGlite Prioridad crítica | **Aislamiento entre propietarios y roles.** **Pasos.** Ejecutar test:db con cliente dueño, otro cliente, anónimo y perfiles inactivos. **Resultado esperado.** Las funciones limitan lecturas y cambios a los roles y propietarios permitidos. |
| **TF-CP-403** TF-HU-11 | Node/PGlite Prioridad crítica | **Historial de transición y actor.** **Pasos.** Realizar y repetir la transición del pedido en el contrato. **Resultado esperado.** Exactamente un evento contiene estado, actor y observación. |
| **TF-CP-404** TF-HU-03 | Playwright Prioridad alta | **Colorear prenda y manejar foto ausente.** **Pasos.** Abrir prenda, pintar tela, comparar original, guardar y simular una foto ausente. **Resultado esperado.** Se conserva el sombreado y el fondo. La cotización sigue disponible sin foto. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **TF-CP-405** TF-HU-10 | Playwright Prioridad crítica | **Interfaz cliente y taller.** **Pasos.** Recorrer ambos portales en Chrome con contratos simulados. **Resultado esperado.** Solicitud, reintento, aprobación, producción y entrega finalizan sin errores de aplicación. |
| **TF-CP-406** TF-HU-10 | Cypress API Prioridad alta | **Catálogo público HTTP.** **Pasos.** Consultar storefront_products como visitante con una prenda publicada y un borrador. **Resultado esperado.** HTTP 200 con la prenda publicada y su variante. El borrador se excluye. |
| **TF-CP-407** TF-HU-11 | Cypress API Prioridad crítica | **Actividad sin sesión.** **Pasos.** Invocar customer_activity sin credenciales de sesión. **Resultado esperado.** HTTP 401 con código de autorización 42501. No se devuelven datos de actividad. |
| **TF-CP-408** TF-HU-11 | Cypress API Prioridad crítica | **Aislamiento de cotizaciones.** **Pasos.** Consultar actividad desde dos identidades de cliente con cotizaciones sintéticas distintas. **Resultado esperado.** Cada cliente recibe solo su propia cotización. |
| **TF-CP-409** TF-HU-11 | Cypress API Prioridad crítica | **Autorización de la cola.** **Pasos.** Consultar staff_work_orders como cliente y como operario. **Resultado esperado.** El cliente recibe HTTP 403. El operario recibe HTTP 200 y el pedido de prueba. |
| **TF-CP-410** TF-HU-06 | Cypress API Prioridad crítica | **Idempotencia de cotización.** **Pasos.** Repetir una solicitud mayorista con el mismo identificador y reenviarla después con una cantidad distinta. **Resultado esperado.** El reintento conserva el identificador. La modificación devuelve HTTP 400 y queda una sola cotización nueva. |
| **TF-CP-411** TF-HU-09 | Playwright Prioridad alta | **Configurador con teclado.** **Pasos.** Abrir el configurador de prenda con Enter, pulsar Tab y cerrar con Escape. **Resultado esperado.** El foco permanece dentro del diálogo mientras está abierto y vuelve al botón después de cerrar. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **TF-CP-412** TF-HU-10 | Node/Supabase QA Prioridad crítica | **Integración Auth y PostgREST.** **Pasos.** Iniciar sesión con un cliente confirmado de QA. Consultar actividad y cola de taller. Cerrar sesión y repetir la consulta privada. **Resultado esperado.** Auth confirma la identidad. PostgREST devuelve la actividad, deniega la cola del taller y exige nueva autenticación tras cerrar sesión. |
| **TF-CP-413** TF-HU-10 | Node/Supabase QA Prioridad alta | **Integración PostgREST y Storage.** **Pasos.** Consultar una prenda publicada en QA y descargar su foto pública de product-images. **Resultado esperado.** Su ruta corresponde a una respuesta HTTP 200 con contenido de imagen y bytes. |
| **TF-CP-501** TF-HU-02 | Manual QA Prioridad alta | **Confirmación real por correo.** **Pasos.** Registrar cuenta ficticia con confirmación habilitada y abrir el correo desde el buzón de QA. **Resultado esperado.** El enlace vuelve a la URL autorizada y el cliente puede entrar. Repetir con enlace vencido. |
| **TF-CP-502** TF-HU-10 | Manual QA Prioridad crítica | **Supabase de QA y flujo real.** **Pasos.** Usar datos sintéticos para crear, aprobar, convertir y entregar una solicitud. Consultar desde otro cliente. **Resultado esperado.** Auth, PostgREST, Storage, transacciones y visibilidad operan con los roles esperados. Adjuntar requerimientos, IDs y evidencia anonimizada. |
| **TF-CP-503** TF-HU-09 | Manual QA Prioridad alta | **Dispositivos y teclado.** **Pasos.** Revisar Windows Chrome/Firefox/Edge, Android Chrome e iOS Safari. Repetir alta y cotización con teclado. **Resultado esperado.** Comprobar lector de pantalla disponible, foco visible, orden, zoom, cierre de diálogos y controles táctiles. |
| **TF-CP-504** TF-HU-11 | Manual QA Prioridad crítica | **Sesión y auditoría reales.** **Pasos.** Usar cuentas QA autorizadas; contrastar expiración y cierre, historial y actor, y acceso con otra cuenta de prueba. **Resultado esperado.** Sesión expirada exige acceso y eventos auditados concuerdan con usuario, fecha y operación. |
| **TF-CP-505** TF-HU-13 | Manual QA Prioridad alta | **Conformidad de regresión.** **Pasos.** Repetir al menos dos veces los mismos casos Chrome/Firefox y comparar reportes JUnit por caso. **Resultado esperado.** Se documentan resultados, reintentos inestables y cobertura; el equipo aprueba o registra desviaciones. |

### Casos de prueba (continuación)

| ID e historia | Tipo y prioridad | Caso, pasos y resultado esperado |
| --- | --- | --- |
| **PERF-01** TF-HU-12 | Node/PGlite Prioridad alta | **Línea base.** **Pasos.** Ejecutar perfil smoke y registrar las tres transacciones con un usuario virtual. **Resultado esperado.** Hay mediciones p95/throughput por operación y error cero. |
| **PERF-02** TF-HU-12 | Node/PGlite Prioridad crítica | **Carga nominal.** **Pasos.** Ejecutar la mezcla de catálogo, actividad y taller al nivel nominal de laboratorio. **Resultado esperado.** p95 por operación ≤ 3 s y error < 1 %. |
| **PERF-03** TF-HU-12 | Node/PGlite Prioridad crítica | **Pico y recuperación.** **Pasos.** Subir a 2,5 veces la carga nominal y volver al nivel inicial. **Resultado esperado.** En el pico p95 ≤ 5 s y error < 3 %. Recuperación nominal antes de cinco minutos. |
| **PERF-04** TF-HU-12 | Node/PGlite Prioridad alta | **Estrés controlado.** **Pasos.** Aumentar concurrencia hasta el límite local de la prueba o la primera degradación. **Resultado esperado.** Se informa el nivel comprobado o el primer escalón que incumple, y se comprueba la recuperación. |
| **PERF-05** TF-HU-12 | Node/PGlite Prioridad alta | **Resistencia.** **Pasos.** Medir cuatro ventanas. Usar perfil local durante cuatro horas para evaluar estabilidad prolongada. **Resultado esperado.** El perfil largo limita a 10 % la variación p95 y aplica un presupuesto RSS local. |
| **PERF-06** TF-HU-12 | Node/PGlite Prioridad alta | **Volumen de datos.** **Pasos.** Aumentar a 500 registros por tabla en smoke o a 10000 en local. **Resultado esperado.** Las tres operaciones cumplen los umbrales nominales del perfil. |
| **PERF-07** TF-HU-12 | Node/PGlite Prioridad alta | **Dependencia lenta o indisponible.** **Pasos.** Simular primero 503 y después latencia en la actividad. Medir catálogo y taller y restablecer la dependencia. **Resultado esperado.** Se contabilizan los 503 esperados. La actividad se restablece y los demás servicios mantienen su SLA local. |

## APÉNDICE F – CYPRESS Y REGISTRO DE EJECUCIÓN

### F.1. Ejecución de Cypress en Google Chrome

Instalar las dependencias con npm ci desde la raíz del repositorio. Abrir la aplicación de Cypress y seleccionar el archivo que se quiere ver en Chrome.

**Portal cliente y Taller.** npm run test:qa:open

**Panel administrativo.** npm run test:qa:open:admin

**Contratos HTTP de API.** npm run test:qa:api:open

**Corrida completa en Chrome.** npm run test:qa:chrome

**Regresión de portales en Firefox.** npm run test:portals:e2e -- --browser firefox

El flujo en CI genera JUnit para interfaz y API por navegador. Las evidencias se conservan como textilflow-cypress-chrome y textilflow-cypress-firefox. La interfaz usa respuestas simuladas. La suite API usa solicitudes HTTP al servidor local y ejecuta funciones RPC reales sobre PGlite. Las identidades locales son ficticias.

### F.2. Escenarios agregados en esta revisión

| Caso | Contexto | Verificación |
| --- | --- | --- |
| TF-CP-406 | API de catálogo | Prendas publicadas y exclusión del borrador. |
| TF-CP-407 | API de sesión | Acceso anónimo a la actividad rechazado. |
| TF-CP-408 | API de clientes | Aislamiento de cotizaciones por propietario. |
| TF-CP-409 | API de taller | Acceso del operario y restricción al cliente. |
| TF-CP-410 | API de cotización | Reintento idempotente, conflicto rechazado y una única cotización nueva. |
| TF-CP-411 | Usabilidad | Apertura por teclado, foco interno y retorno del foco al cerrar. |
| TF-CP-412 | Supabase de QA | Identidad Auth, permisos PostgREST y cierre de sesión. |
| TF-CP-413 | Supabase de QA | Consulta de la prenda y recuperación de su imagen de Storage. |

### F.3. Resultados de ejecución del 4 de diciembre de 2026

| Suite o comprobación | Ambiente | Resultado |
| --- | --- | --- |
| Trazabilidad | Node | Vínculos entre 22 historias, 84 casos y 57 requisitos. Verificación de que los escenarios de API tengan pasos BDD y casos documentados. |
| Cliente Vitest | jsdom | Diez pruebas aprobadas en la revisión, incluido el flujo de borrador. |
| Cliente y Taller | Playwright en Chrome | Dos recorridos aprobados, incluido el uso de teclado y el retorno de foco en el configurador. |
| Compatibilidad adicional | Playwright en Edge | El ejecutable cerró al iniciarse en esta sesión. Corrida pendiente en el ambiente de aceptación. |
| API local | Node y PGlite | Cinco escenarios aprobados por transporte directo contra las RPC y migraciones locales. |
| Cypress HTTP | Chrome y Firefox | Suite de API incorporada a CI. La corrida local se detuvo al conectar Cypress con Chrome DevTools en 127.0.0.1. La evidencia de CI queda pendiente. |
| Panel, catálogo y base de datos | Vitest, Node y PGlite | La corrida base previa aprobó 53 pruebas de panel, 4 de catálogo y 42 de contratos. |
| Rendimiento corto | PGlite con transporte directo | Siete escenarios aprobados en el perfil corto. |
| Integración remota y dispositivos | Supabase de QA y dispositivos físicos | Pendiente con credenciales y datos de QA, correos de prueba y dispositivos. |

**Corrección de usabilidad verificada.** Al cerrar el diálogo de configuración, el foco vuelve al botón que lo abrió. Se conserva TF-CP-103 para comprobar el reintento explícito de cotización.

### F.4. Rendimiento del perfil corto

| Escenario | Resultado | Estado |
| --- | --- | --- |
| PERF-01 | p95 de 72 ms y 14,13 operaciones por segundo | Aprobado en prueba corta |
| PERF-02 | p95 de 47 ms y 27,65 operaciones por segundo | Aprobado en prueba corta |
| PERF-03 | p95 de 170 ms en pico y 47 ms al regresar | Aprobado en prueba corta |
| PERF-04 | Hasta 16 usuarios del perfil, p95 de 493 ms en el último escalón | Umbral de quiebre pendiente |
| PERF-05 | Cuatro ventanas cortas, p95 entre 37 y 79 ms | Corrida de cuatro horas pendiente |
| PERF-06 | 500 filas por tabla, p95 de 559 ms | Aprobado en prueba corta |
| PERF-07 | p95 de 188 ms con retraso y 25 ms al restablecer | Aprobado en prueba corta |

El JSON en cypress/results/performance/report.json conserva los resultados por transacción. La medición directa corresponde al motor local. Queda pendiente la validación de latencia HTTP, recursos y pool en QA.

### F.5. Formato de registro

| Campo | Contenido que debe registrarse |
| --- | --- |
| Identificación | ID del caso, historia, requisito y prioridad según la matriz. |
| Contexto | Fecha y hora, versión o commit, ambiente, navegador y datos de prueba. |
| Resultado observado | Comportamiento, código de respuesta o valor medido. |
| Evidencia | XML, JSON, captura, ID ficticio o registro comprobable. |
| Estado | Aprobado, Fallido, Bloqueado o Pendiente. Asociar el defecto si corresponde. |

### F.6. Funciones sin equivalencia implementada

| Referencia | Caso previsto | Resultado esperado cuando exista la función |
| --- | --- | --- |
| REQ-026 | Generar y descargar un documento del pedido aprobado. | El archivo se abre, pertenece al pedido seleccionado y respeta los permisos. |
| REQ-030 | Filtrar notificaciones por pedido en la bandeja. | Se presentan solo los avisos del pedido seleccionado. |
| REQ-031 | Buscar notificaciones por texto o fecha. | La búsqueda devuelve únicamente las coincidencias. |
| REQ-032 | Abrir un aviso pendiente y volver a la lista. | El estado pasa a leído y el contador se actualiza una sola vez. |

Los avisos en contexto de TextilFlow se prueban con los casos vinculados a REQ-005, REQ-028 y REQ-029. La campana, la bandeja dedicada y su detalle se validarán cuando exista el módulo.

### F.7. Ejecución complementaria por tipo de prueba

| Comando | Resultado esperado |
| --- | --- |
| npm run test:admin | Vitest del panel. Reporte de componentes y lógica. |
| npm --workspace apps/client-web run test:unit | Vitest de Cliente. Reporte de cotización, borrador y máscaras. |
| npm --workspace apps/admin-web run test:db | Contratos PostgreSQL con datos aislados y aserciones de auditoría. |
| npm run test:qa:api | Cinco escenarios RPC en Node contra PGlite, con transporte directo. |
| npm run test:qa:api:cypress -- --browser chrome | Cinco escenarios de API a través de HTTP. |
| npm run test:qa:browser | Recorridos en Chrome e interacción con teclado. |
| npm run test:qa:perf -- --transport direct | Siete escenarios del perfil corto e informe de latencia local. |
| npm run test:qa:perf -- --profile local | Perfil completo con resistencia de cuatro horas, más las otras fases de carga. |
| npm run test:supabase:readonly | Dos comprobaciones de solo lectura contra Auth, PostgREST y Storage del proyecto configurado. |

La comprobación real usa `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` y los secrets `SUPABASE_READONLY_CUSTOMER_EMAIL`/`SUPABASE_READONLY_CUSTOMER_PASSWORD` del único proyecto configurado. Lee el usuario autenticado, la actividad del cliente (máximo una fila), permisos de denegación, catálogo público y una foto pública de `product-images`; no modifica registros ni ejecuta seeds o migraciones. Requiere un cliente confirmado de privilegios mínimos y una prenda publicada con foto. La revisión manual conserva la confirmación por correo, auditoría, Edge y pruebas en dispositivos.
