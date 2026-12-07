# CI/CD de TextilFlow

## Flujo por rama

- Los pull requests y cada push a `develop` ejecutan `.github/workflows/admin-web-ci.yml`. Incluye typecheck, pruebas unitarias, contratos PostgreSQL aislados, concurrencia, builds web, contratos API simulados, Cypress y build/smoke tests de las dos imágenes Docker. No despliega ni accede a Supabase real.
- Cada push a `main` ejecuta primero ese CI y después las comprobaciones Supabase de solo lectura, publica dos imágenes inmutables, aplica un plan Terraform y configura ambas VM con Ansible.
- El único disparador manual del workflow de publicación es `workflow_dispatch` para destruir. Solo funciona en `main` y requiere escribir `DESTROY TEXTILFLOW`; no se ejecutó.
- Los artefactos de CI incluyen resultados JUnit, evidencia Cypress y mediciones de rendimiento. Un test Cypress usa respuestas interceptadas y no equivale a E2E real.

## Dos imágenes y dos máquinas

El Dockerfile tiene targets independientes `cliente` y `admin`. Cada imagen contiene únicamente el `dist` del portal correspondiente y Nginx con fallback SPA y `/health`; las fuentes y assets de la app móvil/PWA no se copian al runtime.

Docker Hub publica:

- `<DOCKERHUB_USERNAME>/textilflow-cliente:sha-<commit>`
- `<DOCKERHUB_USERNAME>/textilflow-admin:sha-<commit>`

Los repositorios deben ser públicos: las VM hacen `docker compose pull` sin login. El workflow verifica que los tags se puedan leer anónimamente antes de crear infraestructura. Si se necesitan privados, habrá que implementar credenciales limitadas de lectura en ambas VM; el login de Actions no las autentica.

Terraform crea una VCN, subnet pública, Internet Gateway, rutas, reglas de red y dos Ubuntu 24.04: `textilflow-cliente` y `textilflow-admin`. Las salidas `cliente_public_ip` y `admin_public_ip` alimentan grupos separados de Ansible (`clients` y `admins`). El backend remoto usa el bucket S3-compatible configurado y la clave `textilflow/two-portals/terraform.tfstate`; el bucket y las claves deben pertenecer a la cuenta OCI nueva. El bucket no lo crea Terraform. Ningún `.tfstate` ni plan se guarda en Git.

Ansible espera SSH y cloud-init, instala Docker/Compose/Git/iptables, persiste reglas 80/443, crea `/opt/textilflow-cliente` y `/opt/textilflow-admin`, descarga la imagen indicada por el inventario, arranca el portal y un Quick Tunnel independiente, y comprueba `/health`.

El workflow consulta el log del túnel del host Cliente y del host Admin por separado. Sus URL `trycloudflare.com` son temporales y pueden cambiar al reiniciar el túnel. HTTPS termina en Cloudflare; el origen atiende HTTP en el puerto 80. Quick Tunnel no requiere un token de Cloudflare ni un dominio propio.

## Configuración de GitHub Actions

Los nombres son referencias requeridas por el workflow; su presencia en Settings debe verificarse allí. No guardar valores en archivos del repositorio.

### Variables

| Nombre | Origen/uso |
| --- | --- |
| `VITE_SUPABASE_URL` | URL del único proyecto Supabase de la aplicación |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave publicable de ese proyecto; nunca `service_role` |
| `VITE_STORE_CONTACT_EMAIL`, `VITE_STORE_CONTACT_WHATSAPP` | Datos de contacto opcionales definidos por el negocio |
| `DOCKERHUB_USERNAME` | Usuario Docker Hub que publica ambas imágenes |
| `OCI_REGION` | Debe ser `sa-santiago-1`; el workflow rechaza otra región |
| `OCI_SSH_INGRESS_CIDR` | CIDR de origen restringido para SSH; obligatorio, sin default abierto |
| `OCI_STATE_BUCKET`, `OCI_STATE_S3_ENDPOINT` | Deben apuntar al bucket privado `textilflow-tfstate-nueva` de la tenancy nueva |

### Secrets

| Nombre | Origen/uso |
| --- | --- |
| `SUPABASE_READONLY_CUSTOMER_EMAIL`, `SUPABASE_READONLY_CUSTOMER_PASSWORD` | Cuenta confirmada de cliente con permisos mínimos, solo para las comprobaciones de lectura |
| `DOCKERHUB_TOKEN` | Access Token Docker Hub con permiso de escritura para publicar |
| `OCI_TENANCY_OCID`, `OCI_USER_OCID`, `OCI_COMPARTMENT_OCID`, `OCI_FINGERPRINT`, `OCI_API_PRIVATE_KEY` | Identidad y llave API de OCI nueva |
| `OCI_SSH_PUBLIC_KEY`, `OCI_SSH_PRIVATE_KEY` | Par dedicado para Ansible; la pública autoriza la VM |
| `OCI_STATE_ACCESS_KEY_ID`, `OCI_STATE_SECRET_ACCESS_KEY` | Customer Secret Key con acceso al bucket de estado nuevo |

El test remoto usa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`, no credenciales QA ni un segundo proyecto. Solo inicia sesión localmente, consulta `auth.getUser`, llama `customer_activity` con límite 1, verifica que `staff_work_orders` y una llamada anónima sean denegadas, lee el catálogo público y descarga una imagen pública de `product-images`. No inserta, actualiza ni elimina datos; no ejecuta seeds ni migraciones. Usar una cuenta cliente confirmada sin privilegios administrativos. La contraseña y el email se guardan como Actions secrets.

Crear los entornos `production` y `production-destroy`; se recomienda requerir revisión humana en ambos. Verificar los nombres de variables/secrets, la identidad de la cuenta, el bucket/end-point y el shape antes de permitir que `main` active el pipeline. Los valores actuales no se pueden inferir de los nombres.

El workflow fija el dimensionamiento candidato en dos VM de pago `VM.Standard.E4.Flex`, cada una con 1 OCPU, 4 GB de RAM, volumen de arranque de 60 GB a 10 VPU/GB e IPv4 pública efímera. No se permite sobreescribirlo con variables antiguas de Actions. La tarifa y disponibilidad para `sa-santiago-1` deben confirmarse en la calculadora de costos y la consola OCI. No hay un plan Terraform real: no existe perfil autenticado de OCI en el entorno y no se han proporcionado credenciales nuevas. No ejecutar el pipeline hasta revisar plan, costo, cuenta, región, compartment, bucket de estado y CIDR SSH.

## Seguridad y límites

- Las variables `VITE_*` y la clave publicable se incrustan en JavaScript y son visibles en el navegador; nunca usar `service_role` ni secret keys.
- No se exige una segunda instancia Supabase de QA. Las pruebas unitarias, SQL/PGlite, PostgreSQL desechable y Cypress interceptado siguen siendo aislados.
- `OCI_SSH_INGRESS_CIDR` es obligatorio. Los runners hospedados públicos no tienen un origen fijo confiable por defecto; no usar `0.0.0.0/0` como solución de producción. Preferir un runner con IP fija o propio y restringir el CIDR.
- `ssh-keyscan` registra la primera clave de host que observa (TOFU); no verifica independientemente la identidad del servidor. Antes de producción, fijar/verificar la huella por un canal confiable.
- El puerto 443 está permitido en OCI/iptables como se solicita, pero el contenedor Nginx sirve HTTP; el túnel cifra el tramo público hasta Cloudflare.
- El backend OCI S3-compatible no ofrece bloqueo distribuido configurado aquí. La concurrencia serializa este workflow, pero no protege contra Terraform ejecutado fuera de Actions.
- El estado remoto debe ser independiente del estado de la cuenta anterior. No ejecutar el workflow desde `main` hasta revisar credenciales, bucket, entorno, plan y reglas de red.

## Comprobaciones locales

Desde PowerShell en `C:\INTEGRADOR3`:

```powershell
npm ci
npm run typecheck:admin
npm run test:admin
npm --workspace apps/client-web run test:unit
npm --workspace apps/admin-web run test:db
npm --workspace apps/admin-web run test:concurrency
npm run test:qa:api
npm run test:admin:e2e -- --browser chrome
npm run test:portals:e2e -- --browser chrome
npm run test:qa:api:cypress -- --browser chrome
docker compose config
docker compose up -d --build
```

`npm run test:supabase:readonly` es opcional localmente y contacta el proyecto configurado. No ejecutarlo sin entender que hará únicamente las lecturas descritas arriba y sin usar la cuenta de mínimos privilegios.
