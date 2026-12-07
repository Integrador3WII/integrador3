# Pruebas de Admin Web

El registro [casos.json](casos.json) relaciona los requisitos de Admin Web con 29 casos. Cypress cubre CP-001 a CP-016 y CP-026 a CP-029. Usa la matriz del formulario de revisión para registrar los resultados manuales de CP-017 a CP-025.

## Ejecución local

Desde la raíz del repositorio, con Node.js 22 y npm:

```sh
npm ci
npm run test:admin
npm --workspace apps/admin-web run test:db
npm run build:admin
npm run test:admin:e2e -- --browser chrome
```

Cypress inicia Vite en `127.0.0.1:4317` y lo cierra al terminar la corrida. Usa credenciales ficticias y respuestas de red controladas por cada caso. El argumento `--browser chrome` usa la instalación local de Google Chrome. Para ver el navegador durante la corrida, añade `--headed`. Si el puerto está ocupado, configura `ADMIN_CYPRESS_PORT` con otro puerto libre.

## Evidencia

```sh
npm run test:admin:e2e -- --browser chrome --reporter junit --reporter-options "mochaFile=cypress/results/admin/chrome/junit-[hash].xml,toConsole=true"
```

Se genera un XML por spec y, si hay fallos, capturas en `cypress/results/admin/screenshots`. CI conserva el directorio como artefacto `admin-web-cypress`. Los XML distinguen los resultados por ID de caso.

## Validación en QA

Usa un proyecto de datos aislado, cuentas de prueba y registros identificables. Los casos CP-017 a CP-025 requieren datos persistentes de QA o pruebas manuales de compatibilidad. Verifica los criterios de aceptación de cada caso y registra resultado, fecha, evidencia y defecto si corresponde. Las respuestas simuladas de Cypress verifican la experiencia del navegador y las solicitudes enviadas. Las pruebas de contrato complementan esa evidencia con reglas de base de datos aisladas. Para aprobar un despliegue todavía se necesita ejecutar los casos pendientes, medir rendimiento en QA y registrar la conformidad del equipo.
