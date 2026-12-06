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
<!-- page -->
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
<!-- page -->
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
<!-- page -->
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
<!-- page -->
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
<!-- page -->
### F.8. Corrida de ambientes complementarios del 4 de diciembre de 2026

| Comprobación | Estado | Resultado observado |
| --- | --- | --- |
| Concurrencia PostgreSQL | Bloqueada | Docker Desktop se intentó iniciar. WSL devolvió acceso denegado y el motor Linux quedó detenido. La suite terminó antes de crear el contenedor de prueba. |
| TF-CP-412 y TF-CP-413 | Bloqueadas en esa corrida histórica | La versión de la prueba de entonces exigía variables `QA_SUPABASE_*`; esta dependencia se eliminó después. La comprobación actual usa el proyecto compartido y es solo de lectura, pero aún requiere ejecutar la suite con una cuenta de mínimos privilegios. |
| TF-CP-501, TF-CP-502 y TF-CP-504 | Pendientes | Los casos requieren un ambiente Supabase de QA, usuarios de prueba y acceso al buzón de confirmación o a la evidencia de auditoría correspondiente. |
| TF-CP-503 | Parcial | Chrome aprobó el flujo con vista móvil emulada, teclado y restauración de foco. Firefox y Edge cerraron durante el arranque. Android e iOS físicos quedan pendientes. |
| TF-CP-505 | Parcial | Se ejecutaron dos veces los recorridos Playwright del cliente y Taller en Chrome con datos sintéticos. Pasaron las dos corridas. La comparación JUnit de Cypress entre Chrome y Firefox queda pendiente. |

Los recorridos en Chrome comprobaron solicitud, reintento, oferta, tareas, calidad y entrega. También verificaron registro, perfil, personalización de prenda y recuperación ante una foto ausente en el ambiente simulado.
