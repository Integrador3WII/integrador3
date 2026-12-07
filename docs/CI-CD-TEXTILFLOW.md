# CI/CD de TextilFlow

## Flujo por rama

- Los pull requests y cada push a `develop` ejecutan `.github/workflows/admin-web-ci.yml`. Incluye typecheck, pruebas unitarias, contratos PostgreSQL aislados, concurrencia, builds web, contratos API simulados, Cypress y build/smoke tests de las dos imágenes Docker. No despliega ni accede a Supabase real.
- Cada push a `main` ejecuta primero ese CI y después las comprobaciones Supabase de solo lectura, publica dos imágenes inmutables, aplica un plan Terraform y configura ambas VM con Ansible.
- El único disparador manual del workflow de publicación es `workflow_dispatch` para destruir. Solo funciona en `main` y requiere escribir `DESTROY TEXTILFLOW`; no se ejecutó.
- Los artefactos de CI incluyen resultados JUnit, evidencia Cypress y mediciones de rendimiento. Un test Cypress usa respuestas interceptadas y no equivale a E2E real.

## Dos imágenes y una VM privada

El Dockerfile tiene targets independientes `cliente` y `admin`. Cada imagen contiene únicamente el `dist` del portal correspondiente y Nginx con fallback SPA y `/health`; las fuentes y assets de la app móvil/PWA no se copian al runtime.

Docker Hub publica:

- `<DOCKERHUB_USERNAME>/textilflow-cliente:sha-<commit>`
- `<DOCKERHUB_USERNAME>/textilflow-admin:sha-<commit>`

Los repositorios deben ser públicos: las VM hacen `docker compose pull` sin login. El workflow verifica que los tags se puedan leer anónimamente antes de crear infraestructura. Si se necesitan privados, habrá que implementar credenciales limitadas de lectura en ambas VM; el login de Actions no las autentica.

Terraform crea una VCN, dos subnets privadas, rutas por NAT y Service Gateway, OCI Bastion y una VM Ubuntu 24.04 llamada `textilflow-portals`. La VM no tiene IP pública. Ansible llega por una sesión temporal de Bastion y los dos portales comparten host. El backend remoto usa el bucket S3-compatible confirmado y la clave nueva `textilflow/private-portals/terraform.tfstate`; Terraform no crea el bucket. Ningún `.tfstate` ni plan se guarda en Git.

Ansible espera SSH y cloud-init, instala Docker/Compose/Git/UFW, permite SSH únicamente desde la subnet de Bastion, crea `/opt/textilflow`, descarga ambas imágenes y levanta los dos portales con puertos enlazados solo a loopback. Cada portal tiene un Cloudflare Quick Tunnel independiente. La app móvil/PWA de taller no se construye ni despliega.

El workflow consulta por Bastion el log de cada túnel, comprueba los endpoints `/health` y publica ambas URL en el resumen. Las URL `trycloudflare.com` son temporales y pueden cambiar al reiniciar el túnel. HTTPS termina en Cloudflare; la VM no tiene puertos web entrantes, IP pública ni Load Balancer. Quick Tunnel no requiere un token de Cloudflare ni un dominio propio.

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
| `OCI_BASTION_CLIENT_CIDR` | CIDR fijo del runner permitido para abrir sesiones Bastion; obligatorio y sin default |
| `OCI_STATE_BUCKET`, `OCI_STATE_S3_ENDPOINT` | Deben apuntar al bucket privado `textilflow-tfstate-nueva` de la tenancy nueva |

Los jobs `provision` y `deploy` requieren un runner Linux x64 propio con la etiqueta `textilflow-static-egress`. Su IP/CIDR de salida debe coincidir con `OCI_BASTION_CLIENT_CIDR`; no se usa un runner hospedado estándar para el acceso Bastion. El runner debe tener Python/pipx, OpenSSH y conectividad HTTPS a OCI, Docker Hub y Cloudflare.

### Secrets

| Nombre | Origen/uso |
| --- | --- |
| `SUPABASE_READONLY_CUSTOMER_EMAIL`, `SUPABASE_READONLY_CUSTOMER_PASSWORD` | Cuenta confirmada de cliente con permisos mínimos, solo para las comprobaciones de lectura |
| `DOCKERHUB_TOKEN` | Access Token Docker Hub con permiso de escritura para publicar |
| `OCI_TENANCY_OCID`, `OCI_USER_OCID`, `OCI_COMPARTMENT_OCID`, `OCI_FINGERPRINT`, `OCI_API_PRIVATE_KEY` | Identidad y llave API de OCI nueva |
| `OCI_SSH_PUBLIC_KEY`, `OCI_SSH_PRIVATE_KEY` | Par dedicado para Ansible y sesiones de port forwarding; la pública autoriza la VM |
| `OCI_STATE_ACCESS_KEY_ID`, `OCI_STATE_SECRET_ACCESS_KEY` | Customer Secret Key con acceso al bucket de estado nuevo |

El test remoto usa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`, no credenciales QA ni un segundo proyecto. Solo inicia sesión localmente, consulta `auth.getUser`, llama `customer_activity` con límite 1, verifica que `staff_work_orders` y una llamada anónima sean denegadas, lee el catálogo público y descarga una imagen pública de `product-images`. No inserta, actualiza ni elimina datos; no ejecuta seeds ni migraciones. Usar una cuenta cliente confirmada sin privilegios administrativos. La contraseña y el email se guardan como Actions secrets.

Crear los entornos `production` y `production-destroy`; se recomienda requerir revisión humana en ambos. Verificar los nombres de variables/secrets, la identidad de la cuenta, el bucket/end-point y el shape antes de permitir que `main` active el pipeline. Los valores actuales no se pueden inferir de los nombres.

El workflow fija el dimensionamiento candidato en una VM de pago `VM.Standard.E4.Flex`, 1 OCPU, 4 GB de RAM y volumen de arranque de 60 GB a 10 VPU/GB. No se permite sobreescribirlo con variables antiguas de Actions. La tarifa y disponibilidad para `sa-santiago-1` deben confirmarse en la calculadora de costos y la consola OCI; también se debe verificar el costo de NAT Gateway/Bastion y la salida de datos. No hay un plan Terraform real: no existe perfil autenticado de OCI en el entorno y no se han proporcionado credenciales nuevas ni el CIDR fijo del runner. No ejecutar el pipeline hasta revisar plan, costo, cuenta, región, compartment, bucket de estado y lista de acceso de Bastion.

## Seguridad y límites

- Las variables `VITE_*` y la clave publicable se incrustan en JavaScript y son visibles en el navegador; nunca usar `service_role` ni secret keys.
- No se exige una segunda instancia Supabase de QA. Las pruebas unitarias, SQL/PGlite, PostgreSQL desechable y Cypress interceptado siguen siendo aislados.
- `OCI_BASTION_CLIENT_CIDR` es obligatorio. Los runners hospedados públicos no tienen un origen fijo confiable por defecto; no usar `0.0.0.0/0`. Usar un runner propio o una salida fija y restringir la allowlist.
- La sesión Bastion es temporal y limita el acceso SSH a la subnet dedicada; no se abren SSH ni puertos web a Internet.
- Los Quick Tunnels no son URLs estables. Para URLs persistentes se necesitaría un túnel nombrado y un dominio gestionado en Cloudflare, decisión que no forma parte de este diseño.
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
