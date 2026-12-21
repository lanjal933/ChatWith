# ChatWith: plan para llegar a un producto comercializable

**Fecha:** 2026-11-08 · **Arma:** Claude · **Implementa:** Devin · **Decide:** el dueño del proyecto
**Base:** [AUDITORIA_MYIA.md](AUDITORIA_MYIA.md). Los IDs C/A/M/B de ese documento se citan acá entre corchetes.

ChatWith es el nuevo nombre comercial de MyIA. El trabajo se ordena en **11 series**: una serie es un bloque que se puede cerrar y revisar solo. Las series 0 a 3 bloquean el lanzamiento; sin ellas no se puede cobrarle a nadie.

**Leyenda:** 🔴 bloquea el lanzamiento · 🟠 necesario para vender con confianza · 🟢 mejora · ⏱ S <1h · M ~½ día · L 1-2 días · XL 3+ días · 👤 la hace el dueño (no Devin)

## Avance (actualizado 2026-11-08)

**Hecho en código, con 21 tests en `backend/test/`.** Para desplegarlo: [DEPLOY_CHATWITH.md](DEPLOY_CHATWITH.md).

| Serie | Hecho | Pendiente |
|---|---|---|
| S0 | — | **Todo (lo hace el dueño)** |
| S1 | S1.1-S1.10, S1.12 (auth JWT en todas las rutas privadas + control de dueño, secreto interno para n8n, rutas peligrosas eliminadas, campos protegidos, plan desde la base, respuestas públicas filtradas, HTML escapado + DOMPurify, rate limit del chat) | S1.11 logger con niveles · S1.13 revisión de CORS/CSP |
| S2 | S2.2 (backend: `config/plans.js` + `GET /api/myia/plans`), S2.3, S2.4 (suspende cuando MP pausa o cancela), S2.5, S2.6, S2.9 (Tapfiliate de punta a punta), S2.10 (preferencia eliminada), sincronización al volver de MP, cancelación en MP al borrar la página | S2.1 confirmar decisiones · S2.2 que la landing y los planes lean `/plans` · S2.7/S2.8 cambio de plan y baja desde el panel · S2.11 pruebas en sandbox |
| S3 | S3.1 (función SQL atómica + devolución si n8n falla), S3.2 (plan unificado), S3.3, S3.5 (RLS) | S3.4 consolidar migraciones · S3.6 backups · S3.7 borrado de cuenta |
| S9 | S9.1, S9.2, S9.3 | S9.4 E2E · S9.5 dividir el resto · S9.6 código muerto |
| Extra | n8n recibe al **dueño** como `userId` (antes usaba al visitante y las integraciones de Google fallaban para clientes reales); modal de login roto en Planes/Resumen/Mis Apps por `const style` duplicado; 404 de `paula-chat.js` | — |

## Mapa de dependencias

```
S0 Emergencia ─► S1 Seguridad ─► S2 Cobros ─► S5 Legal/fiscal ─► 🚀 Lanzamiento
                      │              │
                      ├─► S3 Datos ──┤
                      │              └─► S6 Producto/UX
                      └─► S4 Google OAuth (verificación: empezar YA, tarda semanas)
S7 Rebrand técnico · S8 Operación · S9 Calidad · S10 Go-to-market   (en paralelo desde S1)
```

---

## S0: Emergencia (hoy) 🔴
| ID | Tarea | Quién | ⏱ |
|---|---|---|---|
| S0.1 | Pasar el repo de GitHub a privado | 👤 | S |
| S0.2 | Rotar **todos** los secretos filtrados: Supabase (service role + JWT secret), Google client secret, `JWT_SECRET`, `API_TOKEN`, Brevo, SMTP, `MP_WEBHOOK_SECRET`, paths de los webhooks de n8n y el token de Google de `backend/update-google-tokens.js` [C1] | 👤 | M |
| S0.3 | Purgar el historial (`git filter-repo`) de los zips y las planillas, y hacer force-push [C1, C2] | 👤 o Devin con permiso | S |
| S0.4 | Borrar `base_datos_users.xlsx` del hosting y evaluar el aviso a los afectados [C2] | 👤 | S |
| S0.5 | Confirmar en Render: `N8N_WEBHOOK_SECRET`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `TAPFILIATE_API_KEY` [A9] | 👤 | S |

**Listo cuando:** el repo es privado, ningún secreto viejo funciona y el chat de una página real responde.

## S1: Seguridad de la API 🔴 (bloquea S2, S3 y S6)
| ID | Tarea | Archivos | ⏱ |
|---|---|---|---|
| S1.1 | Definir **una** fuente de identidad (JWT propio o Supabase Auth; ver pregunta 5 de la auditoría) y crear el middleware `requireUser` | `middleware/auth.js` | M |
| S1.2 | Aplicar `requireUser` + verificación de dueño (`page.user_id === req.user.id`) en todas las rutas privadas [C3, C7] | `routes/myia.js` | L |
| S1.3 | El frontend manda `Authorization: Bearer` en cada request (un helper `apiFetch()` en `config.js`) | `frontend/js/*` | M |
| S1.4 | Proteger `get-google-tokens` con un secreto compartido con n8n + lista de IPs permitidas [C4] | `server.js`, `myia.js` | S |
| S1.5 | Eliminar `mark-as-paid/*`, `/debug-logs`, `/test` y la escritura de `debug-config.log` [C5, C8] | `myia.js` | S |
| S1.6 | Lista blanca de campos en `/config` y `/edit-page`. El plan, el pago, los límites y `is_active` solo los escribe el backend [C5] | `myia.js` | M |
| S1.7 | Coworkers y "trial" verificados en el servidor, no por localStorage [C5, M7] | `myia.js`, `myia-summary.js` | M |
| S1.8 | `chat-message` toma el plan de la base de datos, no del body [C6] | `myia.js:215` | S |
| S1.9 | Respuestas públicas con columnas explícitas (sin `user_id`, URLs de Sheets ni `system_prompt`) [M6] | `myia.js:593-670, 1212` | S |
| S1.10 | Escapar el HTML en las páginas generadas y validar URLs [M1] | `generatePageHTML` | S |
| S1.11 | Logs sin tokens ni contenido de mensajes; usar un logger con niveles (pino) [C8, B6] | backend | M |
| S1.12 | Rate limit por página e IP en `chat-message` (evita que un bot gaste los mensajes de un cliente) | `middleware/rateLimiter.js` | S |
| S1.13 | CORS solo con los dominios propios; CSP revisada para la landing nueva (GSAP/Lenis desde CDN) | `server.js`, `.htaccess` | S |

**Listo cuando:** un usuario A no puede leer, editar, borrar ni activar nada de un usuario B. Lo prueba un test por endpoint (S9.2).

## S2: Cobros y suscripciones 🔴
| ID | Tarea | ⏱ |
|---|---|---|
| S2.1 | 👤 Decidir el anual: un cobro de $490.000 o 12 de $40.833. Enterprise: ¿a medida o $190.000? [A7, A8] | S |
| S2.2 | `backend/config/plans.js` como única fuente de precios, límites, permanencia y features, expuesta en `GET /api/plans`. La landing (`frontend/index.html`) y `myia-plans.js` leen de ahí [A8] | M |
| S2.3 | Reescribir el webhook de MP: formatos `type/data.id` y `topic/resource`, validación de `x-signature`, pageId desde `external_reference`, idempotencia (tabla `payment_events`) [A1-A5] | L |
| S2.4 | Manejar `subscription_authorized_payment`: si falla un cobro, período de gracia de N días, después suspender y avisar por email | M |
| S2.5 | Sacar el `end_date` a +1 año en las mensuales [A7] | S |
| S2.6 | Que el bot solo se active con un pago confirmado (el estado nace en `pending`) | S |
| S2.7 | Cambio de plan (upgrade o downgrade) y **cancelación desde el panel** con baja en MP (ver S5.3) | L |
| S2.8 | Respetar la permanencia mínima (3 o 6 meses) en la cancelación, con un mensaje claro | M |
| S2.9 | Tapfiliate de punta a punta: cookie con `click_id` desde la landing, script en la página de pago y comisión al autorizarse [A6] | M |
| S2.10 | Arreglar o eliminar `create-payment-preference` [A4] | S |
| S2.11 | Pruebas en el sandbox de MP: alta, cobro, fallo, pausa, cancelación y reactivación (con un checklist documentado) | M |

**Listo cuando:** el estado de la página refleja el de MP en los 6 escenarios de S2.11, sin intervención manual.

## S3: Datos e integridad 🔴
| ID | Tarea | ⏱ |
|---|---|---|
| S3.1 | Contador atómico de mensajes con una función SQL `increment_messages(page_id)` que incluya el reset mensual [M2] | M |
| S3.2 | Unificar `plan`/`payment_plan` y la clave de `user_message_limits` [M3, M4] | M |
| S3.3 | IDs con `crypto.randomUUID()` y FKs válidas [M5, B7] | S |
| S3.4 | Esquema base actual + migraciones numeradas en `backend/migrations/` (con Supabase CLI) [B3] | L |
| S3.5 | RLS activado en todas las tablas, aunque el backend use la service role (defensa en profundidad) | M |
| S3.6 | Backups automáticos de Supabase (PITR o dump diario) con una prueba de restauración | 👤 S |
| S3.7 | Borrado de cuenta y de página que limpie los tokens de Google, los logs y las estadísticas (derecho de supresión) | M |

## S4: Google OAuth y verificación 🔴 (empezar YA: Google tarda semanas)
| ID | Tarea | ⏱ |
|---|---|---|
| S4.1 | Inventario de scopes por plan; usar el mínimo: `drive.file` en lugar de `drive`, `calendar.events` en lugar de `calendar` y `gmail.send` | M |
| S4.2 | 👤 Pantalla de consentimiento con la marca ChatWith, dominio verificado, política de privacidad y video demo | M |
| S4.3 | 👤 Enviar la app a **verificación de Google**. Los scopes restringidos de Gmail/Drive exigen una auditoría de seguridad (CASA) con costo anual. Si no se aprueba, Gmail queda fuera del lanzamiento | XL (externo) |
| S4.4 | Refresh tokens cifrados en reposo (pgcrypto o KMS) y revocación al dar de baja | M |
| S4.5 | Manejar `invalid_grant` (token revocado): marcar la integración como desconectada y avisarle al cliente | S |

## S5: Legal y fiscal (Argentina) 🔴. Validar con un abogado o contador
| ID | Tarea | Quién |
|---|---|---|
| S5.1 | Términos, privacidad y cookies con la marca ChatWith: procesador de datos de los clientes de tus clientes, IA, retención y subprocesadores (Google, Supabase, Render, n8n, proveedor del modelo de IA) | 👤 + Devin para publicarlos |
| S5.2 | **Botón de arrepentimiento** visible en la web (Res. SCI 424/2020) | Devin |
| S5.3 | **Botón de baja** en la web, igual de simple que el alta (Res. 316/2022) | Devin (con S2.7) |
| S5.4 | **Factura electrónica (AFIP/ARCA)** automática por cada cobro (por ejemplo, con un servicio de facturación integrado al webhook de MP) | 👤 decide el proveedor · Devin integra |
| S5.5 | Registro de bases de datos ante la AAIP (Ley 25.326) | 👤 |
| S5.6 | Marca **ChatWith**: búsqueda de antecedentes y registro en INPI, más el dominio (por ejemplo, `chatwith.com.ar` o `.app`) | 👤 |
| S5.7 | Aceptación de los términos versionada (ya existe `terms_acceptances`) obligatoria antes de pagar | Devin |

## S6: Producto y experiencia 🟠
| ID | Tarea | ⏱ |
|---|---|---|
| S6.1 | Onboarding: un solo flujo con barra de progreso y guardado en el servidor (hoy depende de localStorage y se pierde) | L |
| S6.2 | Restaurar los **templates por rubro** (estaban en `myia-templates.*`, archivados) como primer paso opcional | M |
| S6.3 | Panel: uso de mensajes, estado de la suscripción, facturas y botón de baja en una sola vista | L |
| S6.4 | Widget embebible (`<script src=".../chatwith.js">`) para que el cliente lo ponga en **su** web y no solo en la página alojada | L |
| S6.5 | Emails transaccionales con la marca ChatWith: bienvenida, pago ok, pago fallido, 80% y 100% del límite, baja | M |
| S6.6 | Diseño unificado de las páginas internas con el sistema visual de la landing (tokens de `chatwith-landing.css`) | L |
| S6.7 | Mensajes de error amigables en todo el flujo (sin `alert()` ni JSON crudo) | M |
| S6.8 | Responsive y accesibilidad (teclado, contraste, foco) en builder, prompt, integraciones y pago | M |

## S7: Rebrand técnico a ChatWith 🟢 (después de S1-S3, para no mezclar)
| ID | Tarea | ⏱ |
|---|---|---|
| S7.1 | Textos visibles MyIA → ChatWith | ✅ hecho (2026-11-08) |
| S7.2 | Renombrar los archivos `myia-*.html/js` a `app/*.html` con redirecciones 301 en `.htaccess` | M |
| S7.3 | `/api/myia/*` → `/api/v1/*`, manteniendo un alias temporal | M |
| S7.4 | Tablas `myia_*` → `chatwith_*` (o neutras) con una migración y vistas de compatibilidad | M |
| S7.5 | Logo e isotipo definitivos (hoy hay un isotipo SVG provisorio en la landing), favicon y OG image con la marca | 👤 diseño · Devin integra |
| S7.6 | Separar en el backend lo de la agencia (`routes/ai.js`, Paula) [B8] | S |

## S8: Operación e infraestructura 🟠
| ID | Tarea | ⏱ |
|---|---|---|
| S8.1 | Monitoreo de errores (Sentry) en el backend y el frontend | S |
| S8.2 | Uptime + página de estado para la API, n8n y el webhook de MP | S |
| S8.3 | Health check `/healthz` que pruebe Supabase y n8n | S |
| S8.4 | Entornos separados de staging y producción (Supabase, MP sandbox y n8n) | M |
| S8.5 | CI en GitHub Actions: lint + tests en cada PR | S |
| S8.6 | **Unit economics:** costo por mensaje (modelo de IA + n8n + infraestructura) vs. precio por plan, y alertas por consumo anómalo | 👤 + M |
| S8.7 | n8n: exportar los workflows al repo, versionarlos y verificar la firma HMAC (A9) | M |
| S8.8 | Cache correcto en `.htaccess` (hoy desactiva el cache de todo el JS/CSS) [B4] | S |

## S9: Calidad 🟠
| ID | Tarea | ⏱ |
|---|---|---|
| S9.1 | Base de tests (supertest + mocks de Supabase/MP) | M |
| S9.2 | Tests de autorización: un usuario no toca recursos de otro (por endpoint) | M |
| S9.3 | Tests del webhook (3 formatos, idempotencia y firma inválida) | M |
| S9.4 | Test E2E del onboarding completo con Playwright: plan → diseño → prompt → integraciones → pago sandbox → página activa | L |
| S9.5 | Dividir `myia.js` (2.830 líneas) por dominio [plan de auditoría #21] | L |
| S9.6 | Borrar el código muerto: `myia_clean.js`, scripts sueltos y URLs hardcodeadas [B1, B2, M9, M10] | M |

## S10: Salida al mercado 🟢
| ID | Tarea | Quién |
|---|---|---|
| S10.1 | Landing ChatWith con efectos de scroll | ✅ hecho (`frontend/index.html`) |
| S10.2 | Demo en vivo real en la landing (un asistente ChatWith que responda sobre ChatWith) | Devin |
| S10.3 | Analytics con consentimiento (GA4 o Plausible) + eventos del embudo: visita → plan → pago → página publicada | Devin |
| S10.4 | SEO: sitemap, OG image, datos estructurados y páginas por rubro | Devin |
| S10.5 | Casos reales y testimonios **verificados** (no inventados) a partir de los primeros clientes | 👤 |
| S10.6 | Videos virales sobre el producto con HyperFrames (skills ya instaladas) | 👤 + Claude |
| S10.7 | Canal de soporte (WhatsApp Business + email) y base de ayuda | 👤 |

---

## Orden sugerido de sprints

| Sprint | Series | Resultado |
|---|---|---|
| 0 (hoy) | S0 + iniciar S4.2/S4.3 | Fuga contenida, verificación de Google en curso |
| 1 | S1 completa + S9.1/S9.2 | API segura con tests de autorización |
| 2 | S2 + S3.1/S3.2 + S9.3 | Cobro automático confiable |
| 3 | S3 restante + S5 + S6.3/S6.5 | Cumplimiento legal y panel del cliente |
| 4 | S6 + S8 + S9.4 | Producto pulido y monitoreado → **beta paga cerrada (5-10 clientes)** |
| 5 | S7 + S10 | Rebrand técnico completo y **lanzamiento público** |

## Criterios de "listo para vender"
- [ ] Nada del Sprint 0 pendiente; secretos rotados
- [ ] Tests de autorización verdes para todos los endpoints
- [ ] Los 6 escenarios de MP en sandbox pasan sin tocar nada a mano
- [ ] Factura electrónica automática funcionando
- [ ] Botones de arrepentimiento y de baja publicados
- [ ] Google OAuth verificado para los scopes que se venden (o el plan ajustado sin ellos)
- [ ] Monitoreo de errores y uptime activos
- [ ] Costo por mensaje medido y margen positivo en los 3 planes
