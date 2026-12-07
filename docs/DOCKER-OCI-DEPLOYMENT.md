# Despliegue de los portales TextilFlow en OCI

El despliegue usa dos imágenes Docker en una VM privada Ubuntu 24.04:

| Portal | Target Docker | Repositorio público Docker Hub | Puerto local de origen |
| --- | --- | --- | --- |
| Cliente | `cliente` | `<usuario>/textilflow-cliente:sha-<commit>` | `127.0.0.1:8081` |
| Administración | `admin` | `<usuario>/textilflow-admin:sha-<commit>` | `127.0.0.1:8080` |

Las imágenes runtime contienen solo el portal indicado. La app móvil/PWA de taller se conserva en el repositorio, pero no se construye ni despliega en la VM. Ambos portales usan el mismo `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; no incluir nunca `service_role` ni una clave secreta en el frontend.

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

## Arquitectura y acceso

Terraform prepara una VM `VM.Standard.E4.Flex`, candidata a 1 OCPU (2 vCPU x86), 4 GB de RAM y volumen de arranque de 60 GB a 10 VPU/GB. La VM no recibe IP pública. Una subnet privada dedicada aloja el endpoint de OCI Bastion y otra subnet privada aloja la VM; la regla de red y UFW permiten SSH a la VM solo desde la subnet de Bastion. NAT Gateway permite la salida necesaria para actualizaciones, Docker Hub y Cloudflare; Service Gateway ofrece la ruta a servicios OCI requerida por Bastion.

GitHub Actions crea una sesión temporal de SSH Port Forwarding de OCI Bastion y ejecuta Ansible a través del túnel. `OCI_BASTION_CLIENT_CIDR` debe ser el CIDR fijo del runner o de su salida de red, limitado al menor rango posible. No usar `0.0.0.0/0`. Los runners estándar hospedados por GitHub no garantizan una IP fija; hace falta un runner propio o una salida estática compatible.

Ansible instala Docker, Compose y UFW. Los contenedores web solo enlazan en loopback (`127.0.0.1`); no se abren puertos web entrantes en OCI. Cada portal tiene un Cloudflare Quick Tunnel de salida independiente. No se necesita un dominio ni un token de Cloudflare, pero los hosts `trycloudflare.com` son temporales y pueden cambiar al reiniciar los túneles. No hay una IP pública de OCI para acceder a las páginas.

## Publicación y Supabase

El workflow construye las imágenes `cliente` y `admin` para `linux/amd64` y `linux/arm64`, pero el plan de infraestructura selecciona E4 Flex x86. Crea los dos repositorios Docker Hub como públicos antes de permitir la publicación: la VM hace pull anónimo y no recibe credenciales de Docker Hub. Ambos builds usan el mismo proyecto Supabase y solo su clave publicable.

## OCI, costo y estado de Terraform

`sa-santiago-1` corresponde a Chile Central (Santiago). E4 Flex y Ubuntu 24.04 x86 son la combinación candidata configurada; su disponibilidad, cuota, capacidad y la imagen compatible deben confirmarse contra la cuenta nueva con autenticación. Un `plan` válido tampoco garantiza capacidad al crear la VM.

La infraestructura declarada contiene diez recursos OCI: una VCN, NAT Gateway, Service Gateway, tabla de rutas privada, dos listas de seguridad, dos subnets privadas, un Bastion y una VM. No crea Load Balancer, Internet Gateway, VM pública ni dirección IP pública. El bucket de estado existe fuera de Terraform; el backend usa `textilflow-tfstate-nueva` y la clave nueva `textilflow/private-portals/terraform.tfstate`. No reutilizar el estado anterior ni guardar `.tfstate` o planes en Git.

No se obtuvo una tarifa verificable ni se ejecutó `terraform plan`; por ello no se afirma un costo total ni una disponibilidad. Para obtener una cotización reproducible en la [calculadora de costos OCI](https://www.oracle.com/cloud/costestimator.html), seleccionar:

1. Región Chile Central (Santiago), `sa-santiago-1`.
2. Compute: `VM.Standard.E4.Flex`, 1 OCPU y 4 GB de memoria, cantidad 1 y 730 horas/mes.
3. Block Volume: un volumen de arranque de 60 GB con 10 VPU/GB.
4. Añadir NAT Gateway y Bastion si están disponibles como conceptos de la calculadora; verificar su costo en la página de precios OCI si no aparecen.
5. Incluir salida de datos de Internet, backups, impuestos y cualquier servicio adicional según el uso real.
6. No incluir IP pública ni Load Balancer: esta arquitectura no los crea.

Los créditos promocionales de hasta aproximadamente US$300 dependen del saldo y vencimiento que muestre la consola. No se puede asegurar cuánto cubrirán sin la tarifa y el uso de salida. Al agotarse o vencer, los servicios de pago pueden generar cargos si la cuenta está actualizada con un método de pago; si sigue siendo una cuenta de prueba, Oracle puede suspender o reclamar recursos. Confirmar saldo, fecha y condiciones en OCI y no asumir que las VM se detendrán automáticamente.

Antes de ejecutar el plan hacen falta credenciales API de la tenancy nueva y el valor real de `OCI_BASTION_CLIENT_CIDR`. La salida de Terraform informa tenancy, región, compartment, forma, memoria y almacenamiento para confirmar el destino y el dimensionamiento. El plan debe revisarse antes de permitir cualquier aplicación.

## GitHub Actions y límites

- Los PR y cada push a `develop` ejecutan CI sin despliegue.
- El workflow de producción está preparado para validar, publicar las dos imágenes, planificar/aplicar Terraform y desplegar mediante Bastion cuando se active desde `main`. No se ejecutó durante esta preparación.
- `workflow_dispatch` ofrece la destrucción solo desde `main`, con confirmación `DESTROY TEXTILFLOW`; no se ejecutó.
- Crear los entornos `production` y `production-destroy`; se recomienda exigir aprobación humana.
- No se ejecutó `terraform plan`, `apply`, `destroy`, despliegue ni migración remota.
