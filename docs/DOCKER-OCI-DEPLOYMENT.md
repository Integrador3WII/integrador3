# Despliegue de los portales TextilFlow en OCI

El diseño usa dos VM públicas Ubuntu 24.04, cada una con una web, su propia IP pública y su propio Cloudflare Quick Tunnel:

| VM | Target Docker | Repositorio público Docker Hub | Acceso directo |
| --- | --- | --- | --- |
| Cliente | `cliente` | `<usuario>/textilflow-cliente:sha-<commit>` | `http://IP_CLIENTE/` |
| Administración | `admin` | `<usuario>/textilflow-admin:sha-<commit>` | `http://IP_ADMIN/` |

Las imágenes runtime contienen solo el portal indicado. La app móvil/PWA de taller se conserva en el repositorio, pero no se construye ni despliega. Ambos portales usan el mismo `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; no incluir nunca `service_role` ni una clave secreta en el frontend. No se requiere un segundo proyecto QA ni un usuario de prueba de Supabase para publicar.

## Prueba local

Copiar la configuración pública del mismo proyecto Supabase a un `.env.local` ignorado por Git y ejecutar:

```powershell
docker compose config
docker compose up -d --build
```

Comprobar los dos portales y healthchecks:

```powershell
curl.exe http://localhost:8080/health
curl.exe http://localhost:8081/health
```

El Dockerfile ya tiene targets separados `cliente` y `admin`; cada uno copia únicamente su propio build al runtime Nginx. Nginx sirve cada build en `/`, devuelve el `index.html` para rutas SPA y expone `/health`. No fue necesario modificar el Dockerfile ni `deploy/nginx.conf` para separar los portales.

## Arquitectura y acceso

Terraform configura `VM.Standard.E4.Flex` por VM, candidato a 1 OCPU (2 vCPU x86), 4 GB de memoria y volumen de arranque de 60 GB a 10 VPU/GB. El total sería 2 OCPU, 8 GB de memoria y 120 GB de almacenamiento. Cada VM usa una imagen Canonical Ubuntu 24.04 compatible con la forma seleccionada; OCI debe confirmar imagen, cuota y capacidad en `sa-santiago-1` al consultar la cuenta nueva.

Terraform crea una VCN, Internet Gateway, tabla de rutas, subnet pública y lista de seguridad compartida por ambas instancias. Cada VM recibe una IPv4 pública. Las reglas permiten HTTP/80 desde Internet para acceso directo; SSH/22 solo desde `OCI_SSH_INGRESS_CIDR`. UFW replica la restricción SSH en ambas máquinas. No se crean OCI Bastion, NAT Gateway, Service Gateway ni Load Balancer.

Ansible se conecta directamente por SSH desde un runner Linux x64 propio con salida estática y etiqueta `textilflow-static-egress`. Su CIDR real debe establecerse como `OCI_SSH_INGRESS_CIDR`; no inventar ni abrirlo a `0.0.0.0/0`. Los runners estándar hospedados por GitHub no garantizan una IP fija. El runner necesita Python/pipx, Ansible, OpenSSH y conectividad HTTPS a OCI, Docker Hub y Cloudflare; no hace falta otra VM runner en OCI.

Cada máquina ejecuta únicamente su imagen y servicio `cloudflared` independiente con Quick Tunnel. El workflow valida los endpoints `/health` y publica las IP y URL temporales de ambos portales en el resumen de Actions. Las URL `trycloudflare.com` pueden cambiar al reiniciar un túnel. HTTP por IP permanece disponible de forma independiente.

## Publicación y Supabase

El workflow construye las imágenes `cliente` y `admin` para `linux/amd64` y `linux/arm64`, aunque el shape configurado es x86. Los dos repositorios Docker Hub deben existir como públicos antes de permitir la publicación: las VM hacen pull anónimo y no reciben credenciales de Docker Hub. Ambos builds usan el mismo proyecto Supabase y solo su clave publicable. La publicación no depende de credenciales de cliente de solo lectura ni de un proyecto de QA.

## OCI, costo y estado de Terraform

`sa-santiago-1` corresponde a Chile Central (Santiago). E4 Flex y Ubuntu 24.04 x86 son la combinación candidata configurada; su disponibilidad, cuota, capacidad e imagen compatible deben confirmarse contra la cuenta nueva. Un `plan` válido tampoco garantiza capacidad al crear las VM.

Según la [lista pública de precios OCI](https://apexapps.oracle.com/pls/apex/cetools/api/v1/products/?currencyCode=USD), consultada el 3 de diciembre de 2026:

| Recurso | Por VM | Ambas VM |
| --- | ---: | ---: |
| Compute E4 Flex, 1 OCPU + 4 GB RAM, 730 h | US$22.63/mes (US$0.031/h mientras corre) | US$45.26/mes |
| Block Volume, 60 GB, 10 VPU/GB | US$2.55/mes | US$5.10/mes |
| Subtotal de compute + volúmenes | US$25.18/mes | US$50.36/mes |

El subtotal equivale a aproximadamente US$0.069 por hora para ambas VM si permanecen activas durante un mes de 730 horas; el almacenamiento se factura mensualmente aunque se detengan las instancias. No incluye dos IP públicas, tráfico saliente, backups, impuestos ni posibles diferencias de precio o descuentos de la cuenta. Añadir dos direcciones IPv4 públicas y confirmar el costo total en la [calculadora OCI](https://www.oracle.com/cloud/costestimator.html), eligiendo Chile Central (`sa-santiago-1`), dos E4 Flex (1 OCPU, 4 GB cada una), dos boot volumes de 60 GB con 10 VPU/GB y dos IP públicas.

Unos US$300 de crédito cubrirían aproximadamente 5.9 meses del subtotal si se mantuvieran los recursos todo el mes, antes de IP, tráfico y otros cargos. La cobertura real depende del saldo vigente, vencimiento, elegibilidad y uso. Al agotarse o vencer, pueden generarse cargos según las condiciones y el método de pago de la cuenta; no se debe asumir que OCI detendrá automáticamente las VM.

El backend remoto usa el bucket privado `textilflow-tfstate-nueva` y la clave aislada `textilflow/two-public-portals/terraform.tfstate`; Terraform no crea el bucket. No reutilizar el estado anterior ni guardar `.tfstate` o planes en Git. La salida de Terraform informa tenancy, región, compartment, forma, memoria, almacenamiento y ambas IP para revisar el destino.

No se ejecutó ni se generó un plan Terraform real: no hay credenciales de la tenancy nueva disponibles en este entorno y falta confirmar el CIDR real de salida del runner. Antes de aplicar, el plan debe revisarse para confirmar que crea ambas VM públicas, la imagen Ubuntu, la red y las reglas en la tenancy, región y compartment correctos.

## GitHub Actions y límites

- Los PR y cada push a `develop` ejecutan CI sin despliegue.
- El workflow de producción está preparado para validar, publicar las dos imágenes, aplicar Terraform y desplegar mediante SSH/Ansible cuando se active desde `main`. No se ejecutó durante esta preparación.
- `workflow_dispatch` ofrece la destrucción solo desde `main`, con confirmación `DESTROY TEXTILFLOW`; no se ejecutó.
- Crear los entornos `production` y `production-destroy`; se recomienda exigir aprobación humana.
- No se ejecutó `terraform plan`, `apply`, `destroy`, despliegue ni migración remota.
