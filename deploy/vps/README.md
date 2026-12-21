# Frontend en el VPS (KVM 1)

Desde el 2026-11-09, `crysantem.tech` y `www.crysantem.tech` se sirven desde el VPS de Hostinger. El plan Unlimited Web Hosting venció y no se renovó.

| | |
|---|---|
| VPS | `srv1883075.hstgr.cloud` · `179.198.112.125` (Ubuntu 24.04) |
| Proxy | Traefik de **Easypanel** (puertos 80/443, Let's Encrypt). El mismo que publica n8n |
| Contenedor | `chatwith-web` (nginx:1.27-alpine) en la red `easypanel`, en `/opt/chatwith-web` |
| DNS | `@` ALIAS y `www` CNAME → `srv1883075.hstgr.cloud.` (MX/SPF/DKIM del email sin tocar) |

## Publicar cambios del frontend
Commiteá los cambios de `frontend/` y corré:

```bash
bash deploy/vps/deploy.sh
```

Sube lo que está commiteado en `HEAD:frontend`, lo reemplaza de forma atómica (`site` ↔ `site.old`) y recarga nginx. Usa la clave `~/.ssh/chatwith_vps`, que está agregada al usuario root del VPS. Para revocarla: Hostinger → VPS → claves SSH.

## Archivos
- `nginx.conf`: reemplaza al `frontend/.htaccess`. Rutas `/responde-*`, `/asiste-*`, `/automatiza-*` e `/intelligence-*` → plantilla de chat; caché corta para HTML y de 7 días para assets con `?v=`.
- `docker-compose.yml`: etiquetas de Traefik (routers `chatwith` y `chatwith-http`, con redirección a HTTPS).

## Cuidado
- **No reiniciar ni modificar Easypanel ni sus servicios** (n8n, Evolution API) desde acá. Este contenedor es independiente.
- Volver atrás: `ssh root@179.198.112.125 'cd /opt/chatwith-web && rm -rf site && mv site.old site && docker exec chatwith-web nginx -s reload'`.
