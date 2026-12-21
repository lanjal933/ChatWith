# Cómo desplegar el backend endurecido de ChatWith

> ✅ **Desplegado el 2026-11-09.** Backend `d72eccb` en Render (`/healthz` → `missingEnv: []`), migración 001 en Supabase y frontend en Hostinger (`crysantem.tech`, deploy desde el zip de `git archive HEAD:frontend`).
> Chat verificado en producción el 2026-11-09 (`intelligence-andaporfa`): responde, recuerda la conversación y no mezcla visitantes. Las respuestas vacías venían de la API key de Gemini caída y de errores en el workflow de n8n (corregidos en "Workflow Crysantem 04 (corregido)").
> Pendiente: prueba de punta a punta en el sandbox de MP (sección 6), facturación + tope de gasto en Gemini, aplicar las mismas correcciones a los workflows Responde/Asiste/Automatiza y rotar el path del webhook de Intelligence.

Esta versión cambia cómo se autentican, se cobran y se activan las páginas. **Backend, frontend, base de datos, n8n y Mercado Pago tienen que actualizarse juntos**, en este orden. Si se despliega solo una parte, algo se rompe (por ejemplo, n8n deja de recibir los tokens de Google).

> Antes de todo: serie **S0** de [PLAN_CHATWITH.md](PLAN_CHATWITH.md) (repo privado + rotación de secretos). Los valores nuevos van directo a Render, nunca al repo.

## 1. Supabase: migración

✅ **Aplicada el 2026-11-09** en el proyecto `Crysantem_Website` (pazpomltsuerftqgkvmq) con la conexión de Supabase. También creó las tablas de estadísticas y las columnas de diseño que faltaban. No hace falta repetirla.

Para aplicarla en otro proyecto:
1. Abrí Supabase → SQL Editor.
2. Pegá y ejecutá [backend/migrations/001_chatwith_hardening.sql](backend/migrations/001_chatwith_hardening.sql). Se puede repetir sin romper nada.
3. Verificalo con: `select * from consume_page_message('<id de una página>');`. Tiene que devolver `allowed = true` y sumar 1 a `messages_used_this_month`; después restalo a mano si era una página real.

La migración activa RLS en todas las tablas. El backend no se ve afectado porque usa la service role. Si algo externo usaba la anon key para leer tablas, va a dejar de funcionar (a propósito).

## 2. Render: variables de entorno
Las que son **nuevas u obligatorias** ahora:

| Variable | Valor | Si falta… |
|---|---|---|
| `JWT_SECRET` | secreto nuevo (rotado) | nadie puede iniciar sesión |
| `N8N_WEBHOOK_SECRET` | secreto largo aleatorio, **el mismo en n8n** | n8n no puede pedir tokens de Google (503) |
| `WEBHOOK_RESPONDE`, `WEBHOOK_ASISTE`, `WEBHOOK_AUTOMATIZA`, `WEBHOOK_INTELLIGENCE` | URLs de los workflows de n8n (con el path rotado) | el chat responde 503 (ya no hay URLs de respaldo en el código) |
| `WEBHOOK_PAULA` | webhook de Paula (agencia) | `/paula-chat` responde 503 |
| `MP_ACCESS_TOKEN` | token de producción de MP | no se puede cobrar |
| `MP_WEBHOOK_SECRET` | "clave secreta" del panel de Webhooks de MP | el webhook no valida firmas (sigue funcionando porque siempre relee la API de MP, pero es menos seguro) |
| `APP_URL` | URL del **frontend**, por ejemplo `https://crysantem.tech` | MP no sabe a dónde volver |
| `API_PUBLIC_URL` | URL pública del **backend**, por ejemplo `https://crysantem-backend.onrender.com` | MP manda las notificaciones al frontend y se pierden |
| `ALLOWED_ORIGINS` | `https://crysantem.tech,https://www.crysantem.tech` | CORS bloquea el frontend |

`GET /healthz` devuelve `missingEnv`, la lista de variables que faltan.

## 3. n8n: dos cambios obligatorios
1. **Pedir tokens de Google:** el nodo HTTP que llama a `/internal/n8n/get-google-tokens` (o `/api/myia/get-google-tokens`) tiene que mandar el header
   `X-Internal-Secret: <N8N_WEBHOOK_SECRET>`. Sin ese header, ahora responde 401.
2. **Payload del chat:** `userId` ahora es siempre el **dueño de la página**, que es el que conectó Google, así que los tokens van a funcionar para cualquier visitante. Se agregaron `pageId`, `visitorId` (o `null`) y `super_prompt`. Los workflows que ya usaban `userId` para pedir tokens no necesitan más cambios.
3. *(Recomendado)* Verificar la firma: `X-Webhook-Signature = HMAC-SHA256(N8N_WEBHOOK_SECRET, X-Webhook-Timestamp + body_crudo)`.

## 4. Mercado Pago
1. Developers → tu aplicación → Webhooks → URL: `https://<API_PUBLIC_URL>/api/myia/mercadopago-webhook`.
2. Eventos: **Planes y suscripciones** (`subscription_preapproval` y `subscription_authorized_payment`). Guardá la clave secreta en `MP_WEBHOOK_SECRET`.
3. Igual el backend manda `notification_url` en cada suscripción, por si el panel no está configurado.

## 5. Desplegar
1. Backend (Render): `npm ci && npm test` tiene que dar **21/21 en verde**, y después desplegar.
2. Frontend (Hostinger): subir `frontend/` completo. Los scripts que cambiaron tienen `?v=20261108` para que los navegadores no usen la versión vieja.

## 6. Prueba de punta a punta (sandbox de MP)
- [ ] Iniciar sesión → Planes → Asiste mensual → Diseño → Prompt → Integraciones → Pago con un **usuario de prueba** de MP.
- [ ] Al volver, `myia-payment-success.html` muestra "Pago confirmado".
- [ ] Resumen → Crear: la página queda con tu slug y **activa**.
- [ ] Abrir la página pública y chatear: responde y el contador sube en el panel.
- [ ] Una conexión a Google (Sheets) funciona desde una ventana de incógnito **sin loguearte como dueño**.
- [ ] Pausar la suscripción en MP: la página se suspende (BOT_SUSPENDED).
- [ ] Borrar la página desde Mis Apps: la suscripción queda cancelada en MP.
- [ ] Un segundo usuario no puede abrir `config-by-id` de la página del primero (404).

## Qué cambió para el usuario final
- Las páginas nuevas **solo se activan cuando MP confirma el pago**. Antes se activaban al crearlas.
- El modo "trial" del frontend se eliminó. Los coworkers se verifican en el servidor (tabla `myia_coworkers`).
- La sesión dura 12 horas. Al vencer, el usuario vuelve a iniciar sesión y no pierde lo que tenía en el navegador.
- Plan anual: **un solo cobro anual** ($490.000 / $790.000 / $1.250.000). Se cambia en `backend/config/plans.js`.
- Enterprise no tiene checkout: se contrata por WhatsApp.
