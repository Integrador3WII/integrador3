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

El workflow usa Ubuntu 24.04 y prepara una VCN, subnet pública, Internet Gateway, ruta por defecto, reglas 22/80/443 y dos instancias con shape configurable. La consulta de imagen Ubuntu filtra por el shape elegido. La disponibilidad del shape y del dominio seleccionado depende de la región y capacidad de la cuenta; no puede comprobarse sin acceso a OCI.

La VM necesita una regla SSH para Ansible. `OCI_SSH_INGRESS_CIDR` es obligatorio y no tiene default; no abrir `0.0.0.0/0` para evitar configurar un runner. Los runners públicos de GitHub no ofrecen de forma general una IP de origen fija: usar un runner propio o una opción con IP fija y limitar la regla. `ssh-keyscan` es TOFU y no verifica por sí solo la identidad del servidor; fijar la huella por un canal confiable antes de producción.

El estado se guarda en el bucket y endpoint S3-compatible de la cuenta OCI nueva, con clave `textilflow/two-portals/terraform.tfstate`. Verificar los valores de tenancy, compartment, región, bucket, endpoint y claves de estado antes de permitir la ejecución desde `main`. No se reutiliza el path de estado anterior, no se suben archivos `.tfstate` al repositorio y no se ejecuta Terraform desde esta preparación.

## Actions

- Cada push a `develop` y los PR ejecutan CI sin despliegue.
- Un push a `main` ejecuta CI, comprobaciones Supabase de solo lectura, build y push de dos imágenes, `terraform plan`/`apply`, Ansible y healthchecks; el resumen reporta las dos IP y las dos URL.
- `workflow_dispatch` únicamente ofrece destrucción con la confirmación `DESTROY TEXTILFLOW`, restringida a la rama `main` y al entorno `production-destroy`.
- Crear los entornos `production` y `production-destroy` en GitHub; se recomienda configurar aprobación requerida.

No ejecutar `apply`, `destroy`, la publicación de imágenes ni el workflow de despliegue hasta revisar el plan y confirmar que las credenciales corresponden a la cuenta nueva.
