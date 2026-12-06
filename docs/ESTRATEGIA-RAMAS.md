# Estrategia de ramas de TextilFlow

Se usa `develop` como rama de integración de desarrollo y `main` para versiones revisadas. Las funciones y correcciones se desarrollan en ramas cortas y se integran por pull request.

## Ramas

- `develop`: integra el trabajo de los sprints; ejecutar las pruebas automáticas en cada PR y push.
- `main`: contiene versiones revisadas a partir de develop. La integración no autoriza por sí sola un despliegue.
- `feature/SCRUM-<id>-descripcion`: funcionalidad o mejora, creada desde develop actualizado.
- `bugfix/SCRUM-<id>-descripcion`: corrección, creada desde develop; registrar el error y las pruebas en Jira y en el PR.
- `release/<version>`: opcional, para preparar y revisar la versión antes de integrarla a main.

## Flujo

1. Elegir una historia o error del sprint y crear la rama desde develop.
2. Registrar commits pequeños, por ejemplo `feat(SCRUM-29): ...` o `fix(SCRUM-14): ...`.
3. Abrir PR hacia develop con historia, cambios, pruebas, migraciones, dependencias y riesgos. Usar borrador si faltan verificaciones.
4. Resolver conflictos y revisar los resultados del CI. No marcar una historia como terminada sin sus criterios de aceptación.
5. Para liberar, revisar el incremento de develop, validar QA y abrir un PR hacia main. La publicación y el despliegue son pasos separados.

## Transición

El repositorio conserva historia y ramas existentes. La rama predeterminada todavía es `feature/TF-201-admin-dashboard`; deberá cambiarse cuando main esté actualizada y revisada. No reescribir ni borrar ramas compartidas.

El PR #4 se integró en develop. El PR #7 agrupa incrementos de varios sprints y permanece en revisión; su corrección #9 elimina el despliegue automático por push en el flujo propuesto. El PR #5 y el PR #6 del móvil mantienen sus dependencias y requieren resolver conflictos y validar su integración. Conservar los cambios locales que no están en GitHub.

## Jira y pruebas

El tablero SCRUM agrupa acceso y catálogo, cotizaciones y pedidos, taller y calidad, e integración y aceptación. Vincular cada PR a sus historias y distinguir pruebas unitarias, contratos, navegador y QA real. Las migraciones requieren validación en un entorno separado; fusionar código no las ejecuta.
