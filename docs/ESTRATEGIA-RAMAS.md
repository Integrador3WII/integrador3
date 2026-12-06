# Estrategia de ramas de TextilFlow

Objetivo: integrar funcionalidades y correcciones mediante pull requests hacia main, conservar la trazabilidad y preparar versiones sin activar despliegues de manera accidental.

## Ramas y nombres

- `main`: línea principal compartida. Cada integración requiere revisión y pruebas. Un commit en main no implica autorización para desplegar.
- `feature/SCRUM-<id>-descripcion`: funcionalidad o mejora, creada desde main actualizado.
- `bugfix/SCRUM-<id>-descripcion`: corrección de un error, creada desde main actualizado. Si aún no existe el ticket, crearlo primero.
- `release/<version>`: opcional para preparar una versión; corregir lo necesario mediante PR y volver a integrar en main. Crear etiqueta de versión únicamente después de la aceptación.

## Ciclo de trabajo

1. Elegir una historia o error en Jira y crear la rama desde main.
2. Realizar cambios y pruebas en commits pequeños; usar mensajes como `feat(SCRUM-29): ...` y `fix(SCRUM-32): ...`.
3. Abrir un PR hacia main con enlace a Jira, alcance, pruebas, migraciones y riesgos. Marcar como borrador si falta validación.
4. Resolver conflictos en la rama de trabajo, ejecutar los checks y solicitar revisión. Integrar únicamente cuando se cumplan los criterios de aceptación.
5. Para liberar, validar QA y acordar la versión. La publicación y el despliegue son pasos separados y requieren configuración explícita.

## Transición desde las ramas existentes

A 6 de diciembre de 2026 la rama predeterminada es `feature/TF-201-admin-dashboard`, `main` está detrás de `develop`, y existen PR #4 a #7 abiertos. No renombrar, borrar ni reescribir ramas compartidas. Los PR #6 y #7 dependen de otras ramas; #4 y #5 presentan conflictos. Auditar cada diff y resolver sus dependencias y conflictos antes de cambiar sus destinos. Integrar el trabajo verificado a main mediante PR, preservando el historial y evitando duplicar commits. No considerar realizados los cambios locales sin publicar.

Antes de integrar a main, desactivar el despliegue automático por push en la configuración efectiva de GitHub Actions y verificarlo; el workflow de despliegue preparado en la rama de trabajo contiene publicación Docker y cambios de infraestructura. Después de estabilizar main, configurarla como rama predeterminada y aplicar protección y checks disponibles. No ejecutar ni fusionar infraestructura hasta revisar el flujo de publicación y obtener un candidato aceptado.

## Jira y pruebas

Vincular cada PR al ticket correspondiente; usar los sprints planificados del tablero SCRUM para agrupar acceso y catálogo, cotizaciones y pedidos, taller y calidad, e integración y aceptación. El estado de una historia refleja evidencia real, no solo la existencia de código. Ejecuciones unitarias, contratos, navegador y QA real deben distinguirse en el PR.
