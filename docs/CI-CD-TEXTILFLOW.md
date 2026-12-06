# Pruebas y despliegue de TextilFlow

## Qué ejecuta cada rama

- Un push a `dev` o `develop` ejecuta `.github/workflows/admin-web-ci.yml`, sin filtros de rutas. También se ejecuta en las solicitudes de cambio que afecten al proyecto. El workflow ejecuta pruebas unitarias, contratos SQL con PGlite, compilaciones, trazabilidad, contratos API simulados, rendimiento aislado y Cypress en Chrome y Firefox.
- Un push a `main` llama al mismo workflow; si todas las tareas pasan, exige las pruebas de lectura contra un proyecto Supabase de QA independiente. Solo después publica en Docker Hub, aplica Terraform y configura la VM con Ansible.
- En Actions se pueden descargar `textilflow-unit-integration-results` (JUnit), los artefactos `textilflow-cypress-*` (JUnit y capturas) y `textilflow-performance-smoke`. Los detalles también aparecen en los logs de cada tarea.
- Las pruebas SQL son de integración en una base local aislada PGlite. Cypress intercepta peticiones: no demuestra por sí solo integración real ni sustituye las pruebas en QA. La app Expo Android es otro proyecto en `mobile-android-8fec676`; sus pruebas y su workflow deben subirse al repositorio móvil. La web `/taller/` no es la app Expo.
- Hay más de 15 pruebas en cada grupo web: 71 unitarias admin, 57 SQL aisladas (48 existentes y 9 de materiales), y más de 15 casos de navegador definidos. Los totales pueden cambiar. La ejecución en este entorno no pudo confirmar Cypress: inicialmente no encontró el ejecutable en su caché aislada y, al indicar la caché del usuario, terminó sin ejecutar las pruebas. Hasta comprobarlo en Actions o localmente no se puede afirmar que las E2E pasan. La suite antigua de taller web todavía simula aprobación por el operario y **no certifica** el flujo actual Expo/administrador.

## Configuración en GitHub

En **Settings → Secrets and variables → Actions**, crear estas variables del repositorio:

| Variable | Valor |
|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto Supabase de la aplicación |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave publicable o anon de ese proyecto |
| `QA_SUPABASE_URL` | URL de un proyecto Supabase **distinto**, con migraciones y datos de QA |
| `QA_SUPABASE_PUBLISHABLE_KEY` | Clave publicable o anon del proyecto de QA |
| `OCI_REGION` | Región OCI, por ejemplo `sa-santiago-1` |
| `OCI_STATE_BUCKET` | Nombre de un bucket privado ya creado para el estado |
| `OCI_STATE_S3_ENDPOINT` | Endpoint compatible con S3 de Object Storage, por ejemplo `https://NAMESPACE.compat.objectstorage.sa-santiago-1.oraclecloud.com` |
| `DOCKERHUB_USERNAME` | Usuario de Docker Hub; se utiliza también para construir el nombre público de la imagen |
| `VITE_STORE_CONTACT_EMAIL` y `VITE_STORE_CONTACT_WHATSAPP` | Opcionales |

Crear estos **Secrets** del repositorio:

| Secret | Contenido |
|---|---|
| `DOCKERHUB_TOKEN` | Token de acceso de Docker Hub |
| `QA_SUPABASE_CUSTOMER_EMAIL`, `QA_SUPABASE_CUSTOMER_PASSWORD` | Cuenta de cliente del proyecto QA |
| `OCI_TENANCY_OCID`, `OCI_USER_OCID`, `OCI_COMPARTMENT_OCID` | Identificadores OCI |
| `OCI_FINGERPRINT`, `OCI_API_PRIVATE_KEY` | Huella y contenido completo de la clave privada de API OCI |
| `OCI_SSH_PUBLIC_KEY`, `OCI_SSH_PRIVATE_KEY` | Par SSH dedicado para entrar como `ubuntu` a la VM |
| `OCI_STATE_ACCESS_KEY_ID`, `OCI_STATE_SECRET_ACCESS_KEY` | Customer Secret Key de OCI con acceso al bucket de estado |

Preparar una prenda publicada con foto en QA. El workflow comprueba autenticación, permisos de cliente, catálogo y Storage, y rechaza la misma URL para QA y aplicación. No registrar una `service_role` como clave pública. Las claves Vite son públicas y se incorporan a la imagen; las demás nunca deben incorporarse al contenedor ni al repositorio.

Crear en GitHub los entornos `production` y `production-destroy`; configurar revisores obligatorios si se desea una aprobación en GitHub. Los datos anteriores deben estar disponibles para los jobs. No poner el estado de Terraform en el repositorio. El bucket debe existir antes de ejecutar; Terraform no lo crea. El backend S3 de OCI configurado aquí no activa bloqueo distribuido: la concurrencia de GitHub serializa este workflow, pero no protege frente a ejecuciones Terraform desde otra máquina o repositorio. No ejecutar simultáneamente desde otros lugares.

## Recursos y exposición

Terraform prepara VCN, subnet pública, Internet Gateway, rutas, lista de seguridad e instancia Ubuntu 24.04. Su forma predeterminada es `VM.Standard.E2.1.Micro`; la disponibilidad depende de la región y de la capacidad de OCI. Los puertos 80 y 443 se permiten tanto en OCI como en la VM; SSH se abre al CIDR `ssh_ingress_cidr` (por defecto `0.0.0.0/0`, necesario para runners públicos variables: restringirlo y usar un runner con IP fija cuando sea posible).

Ansible instala Docker, Compose, Git e iptables, conserva reglas y ejecuta la imagen inmutable publicada junto a Cloudflare Quick Tunnel. La dirección `trycloudflare.com` es **temporal y puede cambiar** al reiniciar; no es un dominio propio ni una URL estable. Se registra en el resumen de Actions. HTTPS lo termina Cloudflare para esa URL; el origen expone HTTP en el puerto 80 y no se configura TLS directo en 443. Para una dirección estable, configurar un dominio y un túnel Cloudflare con nombre antes de considerarlo producción.

El workflow obtiene la clave SSH del servidor mediante `ssh-keyscan` durante la conexión inicial; eso no autentica su huella frente a un atacante de red. Para mayor seguridad, verificar y fijar la huella mediante un canal confiable. Mantener actualizada la imagen `cloudflare/cloudflared:latest` y evaluar fijarla por digest antes de producción.

## Destruir infraestructura

En **Actions → Main - probar, publicar y desplegar → Run workflow**, seleccionar la rama `main`, elegir `destroy` y escribir exactamente `DESTROY TEXTILFLOW`. Se ejecuta `terraform destroy` únicamente sobre lo registrado en ese estado. El job usa el entorno `production-destroy`; la destrucción no borra el bucket de estado, Docker Hub ni Supabase. Es una operación irreversible sobre la VM y su contenido.

## Comprobaciones locales

```powershell
cd C:\INTEGRADOR3
npm ci
npm run test:admin
npm --workspace apps/client-web run test:unit
npm --workspace apps/admin-web run test:db
npm run test:qa:trace
npm run test:admin:e2e -- --browser chrome
npm run test:portals:e2e -- --browser chrome
npm run test:qa:api:cypress -- --browser chrome
npm run build:admin
npm run build:portals
```

Cypress requiere su ejecutable instalado y un navegador; `npm ci` suele descargarlo. Para la prueba de concurrencia, iniciar Docker y ejecutar `npm --workspace apps/admin-web run test:concurrency`; usa un contenedor desechable. Las pruebas de QA remoto necesitan las variables `QA_SUPABASE_*` y no deben apuntar a la base compartida como si fuera un entorno de pruebas. Las pruebas aisladas incluyen un fixture del flujo de calidad que aplica las migraciones recientes y verifica QR, reasignación, evidencias y autorización. Estas pruebas no sustituyen una prueba integral contra un proyecto Supabase de QA.

Queda pendiente validar en GitHub el primer workflow con los secretos configurados, la disponibilidad del shape en OCI, Terraform/Ansible y el túnel. Ninguna de esas operaciones se ha ejecutado con estas credenciales durante la preparación local.
