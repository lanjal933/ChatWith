# Auditoría MyIA v1.5: estado real, bugs y plan de mejora

**Fecha:** 2026-11-08 · **Auditó:** Claude (análisis) · **Implementa:** Devin
**Alcance:** `backend/` (sobre todo `routes/myia.js`, 2.830 líneas), el flujo de onboarding en `frontend/` y las migraciones SQL. Se leyó el código, no solo la documentación. Todavía no hay tests automáticos, así que nada de esto se ejecutó contra Supabase ni Mercado Pago reales.

> Las líneas citadas son de `backend/routes/myia.js`, salvo cuando se indica otro archivo.

---

## 0. 🚨 Acción inmediata (antes de tocar código). La hace el dueño, no Devin

1. **El repo `github.com/lanjal933/Crysantem-Backend` es PÚBLICO** (la API de GitHub responde 200 sin autenticación). Además, en el commit inicial `89bc7a1` hay `backend.zip`, `frontend.zip` y `backend/crysantem-backend.zip`, y los zips del backend traen **`backend/.env` con valores reales**: `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_SECRET`, `JWT_SECRET`, `API_TOKEN`, `BREVO_API_KEY`, `EMAIL_PASS` y las URLs de los webhooks de n8n.
   - Pasar el repo a privado **ya**.
   - **Rotar todos** esos secretos (Supabase: regenerar la service role key y la JWT secret; Google Cloud: el client secret; Brevo; contraseña SMTP; los paths de los webhooks de n8n).
   - Purgar el historial con `git filter-repo --path backend.zip --path frontend.zip --path backend/crysantem-backend.zip --path frontend/base_datos_users.xlsx --invert-paths` y hacer force-push.
   - Revisar los logs de Supabase en busca de accesos raros.
2. **`frontend/base_datos_users.xlsx`** (datos de usuarios) estaba en la carpeta pública del frontend y en el repo público. Ya se movió a `crysantem/_privado/` y quedó ignorado por git. Falta purgarlo del historial (punto anterior), borrarlo del hosting (Hostinger/Render) y evaluar si corresponde avisar a los afectados según la Ley 25.326.

---

## 1. Estado real vs documentación

| Tema | Qué dice la documentación (AGENTS.md / docs) | Qué hay en el código |
|---|---|---|
| Autenticación | Flujo con login y OAuth | **Ninguna ruta de `/api/myia/*` exige autenticación.** El `userId` llega en el body o en la URL y se le cree tal cual. `authenticateToken` existe, pero solo lo usa `routes/auth.js:50-51`. |
| Pago | Solo se activa con el webhook de MP | Hay 4 caminos para activarse **sin pagar** (ver C5). |
| Facturación anual | "Cobro único de 12 meses con descuento" | Cobra $40.833 **por mes** durante 12 meses (`2123-2128`). |
| Enterprise | Precio custom, botón a WhatsApp | `create-subscription` le pone $190.000/mes (`2084-2091`); `create-payment-preference` le pone $0 (`2239-2246`). |
| Templates | `myia-templates.html` como punto de entrada | Eliminados del flujo (estaban en `frontend/antiguos/`). |
| Tapfiliate | "Script cargado en index.html" | Ninguna landing cargaba `tapfiliate.js` (solo estaba el snippet de la cola). Ya lo agregué en `frontend/index.html`, pero la página de pago sigue sin cargarlo. |
| Webhook MP | Maneja `preapproval` y `payment` | `payment` crashea siempre (variable `mercadopago` sin definir) y `preapproval` probablemente nunca encuentra el `pageId` (ver A1). |
| Firma HMAC hacia n8n | Firma con secreto | `N8N_WEBHOOK_SECRET` no figura en ningún `.env` ni ejemplo. Sin esa variable, `createHmac` tira error y **todos los mensajes de chat devuelven 500** (ver A9). |
| Contador "user_message_limits" | Se migró tokens → mensajes | La tabla usa `email` como clave, pero se consulta por `userId`, así que nunca se actualiza (M3). |

---

## 2. Bugs encontrados

### 🔴 Críticos (seguridad o plata)

| # | Bug | Ubicación | Escenario de falla |
|---|---|---|---|
| C1 | Secretos en el repo público | zips en el historial | Cualquiera usa la `SERVICE_ROLE_KEY` y lee o borra toda la base. Ver sección 0. |
| C2 | Planilla con datos de usuarios servida públicamente | antes en `frontend/base_datos_users.xlsx` | `GET https://crysantem.tech/base_datos_users.xlsx` |
| C3 | Ninguna ruta de MyIA está autenticada | todo `myia.js` | Cualquiera puede listar, editar o borrar páginas de otros usuarios. |
| C4 | **Robo de tokens de Google** | `get-google-tokens` en `2667-2828`; alias público en `server.js:59-64` | `POST /internal/n8n/get-google-tokens {userId}` devuelve el `access_token` del cliente, con acceso a su Gmail, Drive y Calendar. El `user_id` se obtiene de `config-by-slug/:slug` (`646`), que es público y devuelve `*`. |
| C5 | **Activar planes sin pagar** | `mark-as-paid/:pageId` (`734`); `/config` acepta `payment_status`/`is_active` del cliente (`416-437`, `458-473`); `edit-page` hace `...updateData` sin filtrar (`704-710`); el frontend pone `paid` en modo "trial" (`frontend/js/myia-summary.js:399-405`) y los permisos de coworker se deciden con una bandera en localStorage (`myia-summary.js:272,318`) | `POST /api/myia/mark-as-paid/<id>`, o un `edit-page` con `{"messages_limit": 999999, "is_active": true}` |
| C6 | Usar un plan superior sin pagarlo | `chat-message` elige el webhook según el `plan` que manda el cliente (`215`) | Una página del plan Responde manda `plan: "automatiza"` y usa el flujo de Calendar. |
| C7 | Borrar páginas ajenas | `DELETE /delete/:id` (`112`) | Sin autenticación ni control de dueño. |
| C8 | Tokens y datos personales en logs públicos | `2713` loguea el `refresh_token`; `/debug-logs` (`2020`) expone `debug-config.log`, que se escribe en `329-344` con la config de integraciones | `GET /api/myia/debug-logs` |

### 🟠 Altos (cobros e integraciones rotas)

| # | Bug | Ubicación |
|---|---|---|
| A1 | La API de Pre-approvals de MP **no guarda `metadata`** (hay que confirmarlo en sandbox). Si es así, el webhook lee `pageId = undefined` y no actualiza ninguna página. Usar `external_reference`, que ya trae el pageId. | `2152`, `2355-2368` |
| A2 | El webhook solo entiende el formato IPN viejo (`topic`/`resource`). Las notificaciones v2 llegan como `type` + `data.id` (`subscription_preapproval`, `subscription_authorized_payment`), y los cobros mensuales fallidos no se procesan. | `2331-2337` |
| A3 | `mercadopago.payment.findById`: `mercadopago` nunca se importa, así que el topic `payment` siempre da 500. | `2483` |
| A4 | `create-payment-preference` lee `response.body` (axios usa `.data`), así que devuelve `initPoint: undefined`. | `2306-2313` |
| A5 | El webhook de MP no valida la firma `x-signature` aunque `MP_WEBHOOK_SECRET` está documentado. | `2326` |
| A6 | Las comisiones de Tapfiliate nunca se registran: la condición pide `action === 'created' && status === 'authorized'`, y al crearse la suscripción el estado es `pending`. Además, la página de pago no carga `tap`. | `2442`; `frontend/js/myia-payment-simple.js:37-42` |
| A7 | Las suscripciones mensuales tienen `end_date` a +1 año y **se cortan solas a los 12 meses**. El plan anual no coincide con lo documentado. | `2108-2135` |
| A8 | Los precios están duplicados en 4 lugares del backend (`750`, `835`, `2059`, `2214`) y en el frontend, y no coinciden (Enterprise $190k vs $0). | idem |
| A9 | El HMAC hacia n8n se calcula sobre un `payload` distinto del body que se envía (le faltan `system_prompt` y `business_name`), así que n8n no puede verificarlo. Y si `N8N_WEBHOOK_SECRET` no existe en producción, el chat entero cae. | `225-276`; `config/config.js:29` |

### 🟡 Medios

| # | Bug | Ubicación |
|---|---|---|
| M1 | XSS almacenado en las páginas generadas: `business_name`, `welcome_message`, `logo_url` y los links sociales se insertan sin escapar. | `1249`, `1297`, `1542-1552` |
| M2 | Race condition en el contador: se lee y después se escribe `+1`, así que dos mensajes simultáneos cuentan como uno. | `281-286` |
| M3 | `user_message_limits` se consulta con `.eq('email', userId)`, pero la tabla tiene un email y se le pasa un UUID. | `292-304` (la tabla se llena en `authController.js:68-76`) |
| M4 | Las columnas `plan` (default `'basic'`) y `payment_plan` conviven; n8n recibe `plan`, que nunca se actualiza. | `153`, `268`; `create_user_tables.sql:47` |
| M5 | `POST /mark-as-paid/temp` es código muerto: lo tapa `/:pageId`. Además usa ids que no son UUID y `user_id = 'user'`, lo que viola la FK. | `741-747`, `825-881` |
| M6 | Endpoints públicos devuelven `select('*')`: system_prompt, user_id y las URLs de Apps Script **con permiso de escritura** de los Sheets del cliente. | `593-670`, `1212-1217` |
| M7 | `check-coworker/:email` permite saber qué emails son coworkers; los permisos se deciden en el frontend. | `884` |
| M8 | Fallbacks hardcodeados: `MP_ACCESS_TOKEN = 'TEST-ACCESS_TOKEN'` (`23`), URLs de n8n (`27-30`, `2617`). | idem |
| M9 | 18 archivos JS del frontend hardcodean `crysantem-backend.onrender.com` en vez de usar `config.js`. | p. ej. `myia-summary.js:468,584`, `myia-editor.js:320` |
| M10 | `myia-responde/asiste/automatiza/intelligence.html` usan rutas absolutas `/js/...`, que se rompen si Express las sirve bajo `/frontend` (`server.js:70`). | esos 4 HTML |

### 🟢 Bajos o deuda técnica

- B1: `backend/routes/myia_clean.js` (425 líneas) no se usa.
- B2: hay scripts sueltos en `backend/` (`test-email.js`, `debug-env.js`, `check-*.js`, `update-google-tokens.js`, `run-migration-*.js`); van a `backend/scripts/`.
- B3: 22 archivos `migrate_*.sql` sin orden ni versionado, con índices duplicados (`idx_myia_page_config_subscription_id` está en 3 archivos).
- B4: `.htaccess` desactiva el cache de todo el JS y el CSS, lo que penaliza la performance.
- B5: falta `images/favicon.ico`, que la landing referencia.
- B6: `console.log` con mensajes de chat y emails en todas las rutas.
- B7: `generateUUID()` usa `Math.random`; conviene `crypto.randomUUID()` (`9-15`).
- B8: en el backend todavía hay código de la agencia: `routes/ai.js` + `controllers/aiController.js` y `/paula-chat` (`2603`).

---

## 3. Plan de mejora (orden de ejecución)

> Cada tarea es un commit chico. ⏱ = esfuerzo (S <1h, M ~medio día, L ~1 día+).

### Fase 0: dueño del proyecto (sin código)
0.1 Pasar el repo a privado, rotar secretos y purgar el historial (sección 0). ⏱S
0.2 Confirmar en Render qué variables existen (solo nombres): `N8N_WEBHOOK_SECRET`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `TAPFILIATE_API_KEY`. ⏱S

### Fase 1: seguridad (bloquea todo lo demás)
1. **Middleware de autenticación** para las rutas privadas de MyIA (`user-apps`, `config-by-id`, `config`, `edit-page`, `delete`, `stats`, `message-limit`, `user-message-limit`, `create-subscription`, `payment-status`, `accept-terms`, `check-terms`). Tomar el `userId` del token, **nunca del body**, y verificar que la página sea del usuario. Archivos: `backend/middleware/auth.js`, `routes/myia.js`, y el frontend para que mande `Authorization`. 🔴 ⏱L
2. Proteger `get-google-tokens` con un header secreto de n8n (ya existe `validateWebhookSimple` en `middleware/webhookValidator.js:64`) o eliminar la ruta `/internal`. `server.js:59-64`, `myia.js:2667`. 🔴 ⏱S
3. Eliminar `mark-as-paid/*`, `/debug-logs`, `/test` y la escritura de `debug-config.log`. 🔴 ⏱S
4. Lista blanca de campos en `/config` y `/edit-page`: nunca aceptar `payment_status`, `is_active`, `messages_limit`, `user_id`, `subscription_*` ni `minimum_months` desde el cliente. Sacar el modo "trial" del frontend o validarlo en el backend. Verificar coworkers en el servidor. 🔴 ⏱M
5. En `chat-message`, tomar el plan **de la base** (`payment_plan`), no del body. 🔴 ⏱S
6. Endpoints públicos (`config-by-slug`, `render`) con columnas explícitas: nada de `user_id`, URLs de Sheets ni `system_prompt`. 🟡 ⏱S
7. Limpiar los logs: sin tokens ni contenido de mensajes. 🔴 ⏱S

### Fase 2: cobros (Mercado Pago + afiliados)
8. Crear `backend/config/plans.js` como **única fuente** de precios, límites y permanencia. Que el frontend la lea por `GET /api/myia/plans`. Resuelve A8 y los precios de `myia-plans.js`. ⏱M
9. Reescribir el webhook: aceptar `type`/`data.id` y `topic`/`resource`, validar `x-signature`, tomar el pageId de `external_reference`, manejar `subscription_authorized_payment` (cobro fallido → suspender) y responder 200 rápido. Resuelve A1, A2, A3 y A5. ⏱L
10. Decidir el modelo anual y corregir `end_date` (A7). Ver pregunta 3. ⏱S
11. Arreglar o eliminar `create-payment-preference` (A4). ⏱S
12. Tapfiliate: cargar `tapfiliate.js` en la página de pago, guardar `click_id` en una cookie desde la landing y registrar la comisión cuando el preapproval pase a `authorized` (A6). ⏱M

### Fase 3: integridad de datos
13. Incrementar el contador de forma atómica con una función SQL (`increment_messages(page_id)`), y que el reset mensual también se haga ahí. (M2) ⏱M
14. Unificar `plan`/`payment_plan` y la clave de `user_message_limits` (M3, M4). Migración nueva. ⏱M
15. Escapar el HTML en `generatePageHTML` y validar que las URLs empiecen con `https://` (M1). ⏱S
16. Arreglar el HMAC hacia n8n: firmar exactamente el body que se envía y exigir `N8N_WEBHOOK_SECRET` al arrancar (A9). ⏱S
17. Consolidar las migraciones en `backend/migrations/NNN_*.sql` con un esquema base actual (B3). ⏱M

### Fase 4: limpieza y separación
18. Borrar `myia_clean.js` y mover los scripts a `backend/scripts/` (B1, B2). ⏱S
19. Reemplazar las URLs hardcodeadas por `getApiUrl()` de `config.js` (M9) y las rutas `/js/` por relativas (M10). ⏱M
20. Sacar del backend lo que es de la agencia (`routes/ai.js`, `aiController.js`, `/paula-chat`) o pasarlo a `crysantem/backend/` (B8). ⏱S
21. Partir `myia.js` en `routes/myia/{pages,chat,payments,stats,n8n}.js` y `services/`. ⏱L
22. Actualizar AGENTS.md y `docs/myia/` con el estado real. ⏱S

### Fase 5: red de seguridad
23. Tests mínimos con supertest y mocks de Supabase/MP: webhook (los 3 formatos), límite de mensajes, ownership y que `/config` ignore `payment_status`. ⏱M

---

## 4. Separación Crysantem / MyIA (ya hecha, sin commitear)

- `frontend/` ahora es **solo MyIA**. `frontend/index.html` es la landing de MyIA (antes `index-new.html`). Le agregué Tapfiliate y el canonical, y restauré en `css/landing.css` los estilos del menú, que se habían perdido. Verificado en el navegador.
- Lo que es de la agencia pasó a `crysantem/frontend/` (landing vieja, `index-optimized`, `dashboard.html`, `main-new.js`, `index-new.js`, `paula-chat.js` y los videos del portfolio). Las páginas de MyIA no dependían de ninguno de esos archivos (verificado con grep).
- Backups y zips en `crysantem/_archivo/`; la planilla en `crysantem/_privado/`. Los zips y la planilla quedaron **fuera del tracking de git** (en `.gitignore`), pero las copias locales se conservan.
- Docs: `docs/myia/` (18), `docs/infra/` (11), `crysantem/docs/` (5). En la raíz quedan solo `README.md`, `AGENTS.md` y `CLAUDE.md`.
- ⚠️ La landing de la agencia deja de estar en `crysantem.tech` cuando se despliegue. Si se necesita, publicarla en un subdominio (ver `crysantem/README.md`).

---

## 5. Preguntas abiertas

1. ¿El repo debía ser público? ¿Podés pasarlo a privado y rotar los secretos hoy?
2. En Render, ¿están `N8N_WEBHOOK_SECRET`, `MP_WEBHOOK_SECRET` y `TAPFILIATE_API_KEY`? (Solo los nombres, nunca los valores.) Si falta `N8N_WEBHOOK_SECRET`, el chat de todas las páginas está caído.
3. Plan anual: ¿**un cobro único** de $490.000 o **12 cobros** de $40.833? MP Pre-approvals permite `frequency: 12, frequency_type: 'months'` para el cobro único anual.
4. Enterprise: ¿precio custom por WhatsApp (sin checkout) o $190.000/mes?
5. ¿Qué sistema de login es la fuente de verdad: el JWT propio de `authController` o Supabase Auth? ¿Dónde guarda el token el frontend?
6. ¿Los workflows de n8n verifican `X-Webhook-Signature`? ¿Se puede exportar el JSON de los 4 workflows y del de Paula para auditarlos?
7. ¿El "modo prueba" (trial) es una función del negocio o quedó de desarrollo?
8. ¿La landing de la agencia y Paula siguen online en otro dominio, o se archivan del todo?
9. ¿Puedo tener acceso de lectura a Supabase (esquema real) para comparar las 22 migraciones con la base de producción?
