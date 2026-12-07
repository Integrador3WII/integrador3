# Despliegue de los portales TextilFlow en OCI

El despliegue consta de dos imágenes y dos VM independientes:

| Portal | Target Docker | Repositorio público Docker Hub | URL local |
| --- | --- | --- | --- |
| Cliente | `cliente` | `<usuario>/textilflow-cliente:sha-<commit>` | `http://localhost:8081` |
| Administración | `admin` | `<usuario>/textilflow-admin:sha-<commit>` | `http://localhost:8080` |

Las imágenes runtime contienen solo el portal indicado. La app móvil/PWA de taller se conserva en el repositorio, pero no se construye ni despliega en las VM. Ambos portales usan el mismo `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; no incluir nunca `service_role` ni una clave secreta en el frontend.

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

Nginx sirve cada build en `/` y devuelve el `index.html` para rutas SPA al recargar. Los assets inexistentes devuelven 404. La ruta `/health` responde `ok`.

## Publicación y acceso desde las VM

GitHub Actions publica en `main` los tags inmutables de cada commit. Crear los dos repositorios Docker Hub como públicos antes del primer despliegue: las VM no reciben ni almacenan credenciales de Docker Hub y hacen pull anónimo. El pipeline comprueba ese acceso antes de aprovisionar las VM. Un login en GitHub Actions por sí solo no autentica la VM.

La app Cliente se despliega en `textilflow-cliente`; Administración en `textilflow-admin`. Terraform crea una IP pública para cada una y Ansible configura en cada host únicamente su imagen y Quick Tunnel. El pipeline obtiene cada IP de una salida Terraform separada y consulta el log `cloudflared` del host correspondiente, sin mezclar los logs.

Cloudflare Quick Tunnel no necesita token ni dominio, pero las direcciones `trycloudflare.com` son temporales y pueden cambiar al reiniciar el túnel. HTTPS es público entre navegador y Cloudflare; el origen en la VM atiende HTTP por el puerto 80.

## OCI, SSH y Terraform

La configuración candidata para cada VM es `VM.Standard.E4.Flex`, 1 OCPU (2 vCPU en x86), 4 GB de RAM y un volumen de arranque de 60 GB con rendimiento Balanced de 10 VPU/GB. El total propuesto es 2 OCPU, 8 GB de RAM y 120 GB de almacenamiento de arranque en dos VM Ubuntu 24.04 x86, cada una con una IPv4 pública efímera. E4 Flex es una forma de pago; su disponibilidad, cuota y capacidad en `sa-santiago-1` no están confirmadas para esta tenancy.

La región `sa-santiago-1` corresponde a Chile Central (Santiago) y OCI documenta un dominio de disponibilidad en esa región. Esto no confirma que la forma E4 Flex, la imagen Ubuntu 24.04 compatible ni capacidad de cómputo estén disponibles para la cuenta. Terraform consulta el dominio y la imagen compatibles y se detendrá con un error explícito si no encuentra los datos; un `plan` correcto tampoco garantiza capacidad al crear las VM.

El inventario estático de Terraform contempla siete recursos OCI: VCN, Internet Gateway, tabla de rutas, lista de seguridad, subnet pública y dos instancias. Las IPv4 públicas se asignan a las VNIC de las instancias; no se modelan como recursos independientes. El bucket de estado debe existir previamente y no forma parte de esos recursos. No es un plan real: no se ha ejecutado Terraform.

### Costos y créditos

No se presenta un importe estimado porque no se pudo consultar la calculadora con la región/configuración ni verificar los precios y condiciones de esta cuenta. Para obtener una cotización reproducible en la [calculadora de costos OCI](https://www.oracle.com/cloud/costestimator.html), seleccionar:

1. Región Chile Central (Santiago), `sa-santiago-1`.
2. Compute: VM.Standard.E4.Flex, 1 OCPU y 4 GB de memoria por instancia, cantidad 2 y 730 horas/mes.
3. Block Volume: dos volúmenes de arranque de 60 GB, rendimiento de 10 VPU/GB.
4. Dos direcciones IPv4 públicas, si la calculadora muestra ese concepto por separado.
5. Añadir por separado cualquier respaldo, tráfico de salida, impuestos o servicio adicional que se vaya a usar.

El saldo promocional no se puede confirmar desde aquí. Oracle anuncia créditos de prueba de hasta US$300 válidos hasta 30 días o hasta agotarse, lo que ocurra primero. Los recursos de pago creados con esos créditos pueden ser reclamados al terminar la prueba si la cuenta no se actualiza a una cuenta de pago. Verificar el saldo, vencimiento y método de facturación en la consola OCI; no asumir que las VM se detendrán automáticamente.

La VM necesita una regla SSH para Ansible. `OCI_SSH_INGRESS_CIDR` es obligatorio y no tiene default; no abrir `0.0.0.0/0` para evitar configurar un runner. Los runners públicos de GitHub no ofrecen de forma general una IP de origen fija: usar un runner propio o una opción con IP fija y limitar la regla. `ssh-keyscan` es TOFU y no verifica por sí solo la identidad del servidor; fijar la huella por un canal confiable antes de producción.

El estado se guarda en el bucket y endpoint S3-compatible de la cuenta OCI nueva, con clave `textilflow/two-portals/terraform.tfstate`. El nombre proporcionado es `textilflow-tfstate-nueva`, pero no se ha confirmado que el bucket exista ni que pertenezca a la cuenta nueva. Verificar los valores de tenancy, compartment, región, bucket, endpoint y claves de estado antes de permitir la ejecución desde `main`. No se reutiliza el path de estado anterior, no se suben archivos `.tfstate` al repositorio y no se ejecuta `apply`, `destroy` ni el despliegue desde esta preparación.

Para obtener el plan pendiente, hace falta configurar una identidad autenticada de la tenancy nueva, confirmar el OCID del compartment `textilflow`, crear o confirmar el bucket y proporcionar un CIDR SSH restringido. No se debe reemplazar ese CIDR por `0.0.0.0/0`. Terraform comprueba que el OCID pertenezca a un compartment activo, accesible y llamado `textilflow`. Los outputs `destino_oci` y `dimensionamiento_vm` mostrarán tenancy, región, compartment y tamaño por VM; revisar esos identificadores contra la cuenta nueva y comprobar los siete recursos previstos antes de autorizar cualquier aplicación.

## Actions

- Cada push a `develop` y los PR ejecutan CI sin despliegue.
- Un push a `main` ejecuta CI, comprobaciones Supabase de solo lectura, build y push de dos imágenes, `terraform plan`/`apply`, Ansible y healthchecks; el resumen reporta las dos IP y las dos URL.
- `workflow_dispatch` únicamente ofrece destrucción con la confirmación `DESTROY TEXTILFLOW`, restringida a la rama `main` y al entorno `production-destroy`.
- Crear los entornos `production` y `production-destroy` en GitHub; se recomienda configurar aprobación requerida.

No ejecutar `apply`, `destroy`, la publicación de imágenes ni el workflow de despliegue hasta revisar el plan y confirmar que las credenciales corresponden a la cuenta nueva.
