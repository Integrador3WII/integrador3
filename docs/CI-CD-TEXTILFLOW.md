# CI/CD de TextilFlow

## Flujo por rama

- Los pull requests y cada push a `develop` ejecutan `.github/workflows/admin-web-ci.yml`. Incluye typecheck, pruebas unitarias, contratos PostgreSQL aislados, concurrencia, builds web, contratos API simulados, Cypress y build/smoke tests de las dos imágenes Docker. No despliega ni accede a Supabase real.
- Cada push a `main` ejecuta primero ese CI, publica dos imágenes inmutables, aplica Terraform y configura las dos VM con Ansible.
- El único disparador manual del workflow de publicación es `workflow_dispatch` para destruir. Solo funciona en `main` y requiere escribir `DESTROY TEXTILFLOW`; no se ha ejecutado.
- Los artefactos de CI incluyen resultados JUnit, evidencia Cypress y mediciones de rendimiento. Un test Cypress usa respuestas interceptadas y no equivale a E2E real.

## Dos imágenes, dos VM y un proyecto Supabase

El Dockerfile tiene targets independientes `cliente` y `admin`. Cada imagen contiene únicamente el `dist` del portal correspondiente y Nginx con fallback SPA y `/health`; las fuentes y assets de la app móvil/PWA no se copian al runtime. Ambos builds reciben la misma URL y clave publicable del único proyecto Supabase configurado. No se requiere otro proyecto QA ni una cuenta de prueba de Supabase para publicar.

Docker Hub publica:

- `<DOCKERHUB_USERNAME>/textilflow-cliente:sha-<commit>`
- `<DOCKERHUB_USERNAME>/textilflow-admin:sha-<commit>`

Los repositorios deben ser públicos: ambas VM hacen `docker compose pull` sin login. El workflow verifica que los tags se puedan leer anónimamente antes de crear infraestructura. Si se necesitan privados, habrá que implementar credenciales limitadas de lectura en ambas VM; el login de Actions no las autentica.

Terraform crea dos VM Ubuntu 24.04 públicas en una subnet pública compartida, cada una con una dirección IPv4 pública. Cliente sirve solo el target `cliente` en `http://IP_CLIENTE/`; Administración sirve solo `admin` en `http://IP_ADMIN/`. Cada host ejecuta su propio Cloudflare Quick Tunnel. La VCN, el Internet Gateway, la tabla de rutas y la lista de seguridad se crean en la tenancy nueva. La regla de SSH se restringe al CIDR real del runner; HTTP/80 es público. El estado usa la clave nueva `textilflow/two-public-portals/terraform.tfstate`; Terraform no crea el bucket. Ningún `.tfstate` ni plan se guarda en Git.

Ansible se conecta directamente por SSH a las dos IP públicas desde un runner Linux x64 propio con salida estática. La variable obligatoria `OCI_SSH_INGRESS_CIDR` debe contener el CIDR real de salida de ese runner; debe configurarse también en OCI y UFW. No usar `0.0.0.0/0` para SSH. Los runners estándar hospedados por GitHub no garantizan una IP fija, por lo que no son apropiados para este acceso. No se necesita OCI Bastion, NAT Gateway ni un runner adicional en OCI.

El workflow consulta el log del servicio `cloudflared` de cada máquina, comprueba los endpoints `/health` y publica las IP y las dos URL en el resumen. Las URL `trycloudflare.com` son temporales y pueden cambiar al reiniciar cada túnel. Quick Tunnel no requiere un token de Cloudflare ni un dominio propio.

## Configuración de GitHub Actions

La siguiente lista es el contrato requerido por el workflow; su presencia en Settings debe verificarse allí. No guardar valores en archivos del repositorio. Los nombres de `SUPABASE_READONLY_CUSTOMER_EMAIL` y `SUPABASE_READONLY_CUSTOMER_PASSWORD` ya no son requisito de este flujo de publicación.

### Variables

| Nombre | Origen/uso |
| --- | --- |
| `VITE_SUPABASE_URL` | URL del único proyecto Supabase de la aplicación |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave publicable de ese proyecto; nunca `service_role` |
| `VITE_STORE_CONTACT_EMAIL`, `VITE_STORE_CONTACT_WHATSAPP` | Datos de contacto opcionales definidos por el negocio |
| `DOCKERHUB_USERNAME` | Usuario Docker Hub que publica ambas imágenes |
| `OCI_REGION` | Región nueva; el workflow actual está fijado a `sa-santiago-1` |
| `OCI_SSH_INGRESS_CIDR` | CIDR real de salida del runner estático, obligatorio y sin default |
| `OCI_STATE_BUCKET`, `OCI_STATE_S3_ENDPOINT` | Bucket privado y endpoint S3-compatible de la tenancy nueva |

### Secrets

| Nombre | Origen/uso |
| --- | --- |
| `DOCKERHUB_TOKEN` | Access Token Docker Hub con permiso de escritura para publicar |
| `OCI_TENANCY_OCID`, `OCI_USER_OCID`, `OCI_COMPARTMENT_OCID`, `OCI_FINGERPRINT`, `OCI_API_PRIVATE_KEY` | Identidad y llave API de OCI nueva |
| `OCI_SSH_PUBLIC_KEY`, `OCI_SSH_PRIVATE_KEY` | Par dedicado para Terraform y Ansible |
| `OCI_STATE_ACCESS_KEY_ID`, `OCI_STATE_SECRET_ACCESS_KEY` | Customer Secret Key con acceso al bucket de estado nuevo |

Crear los entornos `production` y `production-destroy`; se recomienda requerir revisión humana en ambos. Verificar los nombres de variables/secrets, la identidad de la cuenta, el bucket/end-point, el CIDR del runner y la forma antes de permitir que `main` active el pipeline. Los valores actuales no se pueden inferir de los nombres.

## Dimensionamiento, precio y plan

El workflow fija por VM la forma candidata `VM.Standard.E4.Flex`, 1 OCPU, 4 GB de memoria y volumen de arranque de 60 GB a 10 VPU/GB. Para dos VM son 2 OCPU, 8 GB de memoria y 120 GB de almacenamiento de arranque. La compatibilidad de Ubuntu 24.04 x86, la cuota y la disponibilidad de capacidad de las dos instancias en `sa-santiago-1` deben confirmarse contra la cuenta nueva; el plan no garantiza capacidad al crear.

Según la [lista pública de precios OCI](https://apexapps.oracle.com/pls/apex/cetools/api/v1/products/?currencyCode=USD), consultada el 3 de diciembre de 2026:

| Recurso | Por VM | Ambas VM |
| --- | ---: | ---: |
| Compute E4 Flex, 1 OCPU + 4 GB RAM, 730 h | US$22.63/mes (US$0.031/h mientras corre) | US$45.26/mes |
| Block Volume, 60 GB, 10 VPU/GB | US$2.55/mes | US$5.10/mes |
| Subtotal de compute + volúmenes | US$25.18/mes | US$50.36/mes |

El subtotal equivale a aproximadamente US$0.069 por hora para ambas VM si permanecen activas durante un mes de 730 horas; el almacenamiento se factura mensualmente aunque se detengan las instancias. No incluye IP pública, tráfico saliente, backups, impuestos ni posibles diferencias de precio o descuentos de la cuenta. La tarifa de IP pública no quedó verificada para la región: añadir dos direcciones IPv4 públicas y confirmar el total en la [calculadora OCI](https://www.oracle.com/cloud/costestimator.html), seleccionando Chile Central (`sa-santiago-1`), dos E4 Flex (1 OCPU, 4 GB cada una), dos boot volumes de 60 GB con 10 VPU/GB y dos IP públicas.

No se ejecutó ni se generó un plan Terraform real: no hay credenciales de la tenancy nueva disponibles en este entorno y falta confirmar el valor real del CIDR de salida del runner. Antes de aplicar, el plan debe mostrar ambas instancias y sus IP públicas en la cuenta/región/compartment correctos, junto con la VCN, subnet, gateway, rutas y reglas de red.

Los créditos promocionales de aproximadamente US$300 podrían cubrir parte o todo el subtotal durante unos meses, según el saldo, vigencia, servicios elegibles y uso de tráfico que muestre la consola. No se puede prometer cobertura. Al agotar o vencer los créditos, los servicios de pago pueden generar cargos según el método de pago y las condiciones de la cuenta; no se debe asumir que OCI detendrá automáticamente las VM.

## Seguridad y límites

- Las variables `VITE_*` y la clave publicable se incrustan en JavaScript y son visibles en el navegador; nunca usar `service_role` ni secret keys.
- No se exige una segunda instancia Supabase de QA ni un usuario de prueba. Las pruebas unitarias, PostgreSQL desechable y Cypress interceptado siguen siendo aislados.
- `OCI_SSH_INGRESS_CIDR` es obligatorio y debe coincidir con la salida real del runner; nunca abrir SSH a Internet.
- HTTP/80 es público para cumplir el acceso por IP. Las URL de Quick Tunnel son un acceso adicional y no sustituyen ese endpoint.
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
