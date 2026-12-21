# ChatWith · Revisión de soporte y preparación para el mercado

Fecha: 2026-12-03. Basada en el código local (103 tests con servicios simulados). **El sitio publicado no se revisó** (el navegador no pudo abrirlo) y no se hizo ningún pago ni llamada real a IA.

## 1. Línea de preparación

```
0%        10        20        30        40        50        60        70        80        90       100%
█████████████████████████▓░░░░░░░░░░░░░░░░░░░░░░░░
                        HOY 50%            falta 50%
```

| Tramo | Qué falta | Sube a |
|---|---|---|
| 50 → 62 | **Publicar**: push de los commits locales, migración `008_ai_keys.sql`, variables en Render (`AI_KEYS_ENCRYPTION_KEY`, `PAYPAL_*`), subir el frontend (`deploy/vps/deploy.sh`), y decidir cuándo quitar el acceso anticipado de la página de planes | 62% |
| 62 → 69 | **Cobros reales**: compra completa en sandbox y una real en Mercado Pago y PayPal, con webhook, cancelación y reintegro | 69% |
| 69 → 75 | **Textos coherentes**: avisar antes de pagar que hace falta API key propia; resolver "mensajes por mes" donde ya no hay cupo; FAQ con PayPal | 75% |
| 75 → 79 | **Seguridad**: confirmar rotación de los secretos filtrados en el historial de GitHub; Supabase en plan que no se pause | 79% |
| 79 → 86 | **Soporte**: botón de ayuda en todo el flujo, video, guía de API key, horario y tiempo de respuesta | 86% |
| 86 → 91 | **Producto**: pasar Asiste/Automatiza/Intelligence al motor propio o confirmar que n8n funciona; escritura en planillas si se promete | 91% |
| 91 → 100 | **Validación**: 12 agentes + 5 negocios reales usando el producto una semana | 100% |

Porcentajes estimados a criterio, no medidos. Hito sugerido: beta cerrada desde 79%; venta abierta desde 86%.

## 2. Revisión de soporte

**Hay**
- WhatsApp (+1 323 709-3568) y `consultas@crysantem.tech`.
- FAQ de 6 preguntas en la landing.
- Ayudas de texto paso a paso en el flujo (`chatwith-assist.js`).
- Asistente de ayuda "Paula" en inicio, cuenta, panel, edición y pago exitoso.
- Legales, cookies y botón de arrepentimiento.
- Ingreso con Google, contraseña o código por email.
- Enlaces para sacar la API key de Google, OpenAI y Anthropic.
- Video de ayuda en español (supuesto: todavía no está en el código).

**Falta**
| Prioridad | Problema |
|---|---|
| Alta | La landing y los planes no avisan que el cliente necesita su propia API key. |
| Alta | Constructor, prompt, resumen, pago y pago fallido no cargan el asistente de ayuda (Paula) ni tienen contacto directo. La página de pago fallido dice "contacta a soporte" sin enlace. |
| Alta | La FAQ y los planes hablan de cupos de mensajes y solo de Mercado Pago. |
| Media | Sin horario ni tiempo de respuesta prometido. "Soporte prioritario" no está definido. |
| Media | Sin centro de ayuda ni guía "primeros 10 minutos". |
| Media | Número de WhatsApp de EE. UU. para público argentino: puede generar desconfianza. |
| Baja | Sin testimonios ni casos reales. |

El video debe ir en: landing (junto a "Crear mi asistente"), primer paso del constructor, sección "Tu clave de IA" y página de pago fallido. Corto (2–3 min), con subtítulos y capítulos.

## 3. Plan de 12 agentes

### Reglas para todos
- Corren contra la copia local con backend simulado. No crean cuentas, no pagan y no escriben en producción.
- Parten de que existe el video de ayuda en español y pueden "consultarlo" una vez.
- Cada uno entrega: pasos hechos, dónde se trabó, capturas, nota y 3 cambios.

### Puntuación (0–10 por criterio)
Entiendo qué es (C) · Puedo completar mi objetivo (O) · Confianza (T) · Precio claro (P) · Ayuda disponible (S) · Experiencia visual y celular (X).
Nota del agente = promedio ponderado según su arquetipo (los criterios en negrita valen doble).

| # | Arquetipo | Misión | Pesan doble | Nota previa* | Cómo debería ser la web para esa persona |
|---|---|---|---|---|---|
| 1 | Sin conocimientos técnicos (nivel 0), tiene una peluquería | Crear el asistente desde cero | **O, S** | 4 | Un paso por pantalla, video al lado, la API key explicada con capturas o un servicio "te la configuramos" |
| 2 | Competencia | Comparar precio y funciones, buscar puntos débiles | **P, T** | 5 | Tabla comparativa, costo total (plan + IA) y diferencial claro |
| 3 | Comerciante apurado, solo celular | Publicar en 10 minutos | **O, X** | 5 | Plantillas por rubro, guardado automático, link y QR al final |
| 4 | Tienda online con catálogo en Sheets | Conectar la planilla y probar preguntas | **O, C** | 5 | Planilla de ejemplo, vista previa de lo que leyó, errores claros |
| 5 | Consultorio con turnos | Agendar con Google Calendar | **O, T** | 4 | Prueba de turno guiada, permisos de Google explicados |
| 6 | Agencia o revendedor | Manejar varios clientes | **O, P** | 3 | Panel multicliente, precio por volumen |
| 7 | Desarrollador escéptico | Revisar manejo de claves y datos | **T** | 7 | Página de seguridad: cifrado, borrado, permisos |
| 8 | Cliente del exterior | Pagar en USD con PayPal | **P, T** | 4 | Web en inglés o neutra, PayPal visible desde la landing |
| 9 | Consumidor desconfiado | Encontrar cómo cancelar y pedir reintegro | **T, S** | 7 | Cancelar desde "Mi cuenta", permanencia mínima bien visible |
| 10 | Persona mayor o con baja visión | Entender y contratar | **X, S** | 5 | Letra grande, contraste, teclado, soporte humano |
| 11 | Visitante final del negocio | Preguntar precio y turno en el chat | **O, X** | 7 | Respuestas rápidas, botón a una persona |
| 12 | Cliente que pagó y tiene un problema | La página no se activó | **S** | 3 | Estado del pago visible, botón de ayuda con datos precargados |

\* **Nota previa = hipótesis a partir del código, ningún agente corrió todavía.** Promedio: 4,9/10.

### Ejecución
1. Tanda A (mayor riesgo): 1, 8, 12, 3.
2. Corregir lo que salga.
3. Tanda B: 4, 5, 9, 11.
4. Tanda C: 2, 6, 7, 10.
5. Criterio de salida: promedio ≥ 7,5 y ningún arquetipo objetivo (1, 3, 4, 5, 12) por debajo de 7.

## 4. Resultados de la tanda A (2026-12-03)

Copia local con backend real, base en memoria y Mercado Pago, PayPal e IA simulados. Son agentes de IA actuando un papel, no usuarios reales.

| Arquetipo | C | O | T | P | S | X | Nota | Previa |
|---|---|---|---|---|---|---|---|---|
| 1 · Sin conocimientos técnicos | 8 | 6 | 4 | 4 | 4 | 6 | **5,3** | 4 |
| 8 · Cliente del exterior | 7 | 5 | 3 | 4 | 4 | 7 | **4,6** | 4 |
| 12 · Pagó y tiene un problema | 7 | 3 | 2 | 6 | 3 | 6 | **4,3** | 3 |
| 3 · Apurado desde el celular | 7 | 6 | 5 | 5 | 5 | 5 | **5,5** | 5 |

Promedio: **4,9/10** (meta 7,5). Preparación estimada ajustada: **47%** (antes 50%).

### Errores confirmados en el código
1. `myia-payment-success.html`: solo reconoce `authorized` (Mercado Pago). Con PayPal (`ACTIVE`) nunca confirma y habla de Mercado Pago.
2. `myia-payment-pending.html`: "Verificar Estado" no verifica, manda a pagar de nuevo; "Ir al Dashboard" apunta a `dashboard.html`, que no existe.
3. `myia-home.html`: "Marcar como Pagado" llama a `/api/myia/mark-as-paid`, que no existe en el backend.
4. `myia-home.html`: una página sin pagar y sin nombre de negocio no se lista y "Mis Apps" queda en blanco.
5. No hay botón "Cancelar suscripción": solo "Eliminar" la página o escribir por WhatsApp.
6. La barra de pasos y la página de éxito dicen "Mercado Pago" aunque se pague en USD.

**Estado (2026-12-03): los 6 quedaron corregidos en el código local**, con 104 tests y prueba en el simulador. Falta publicarlos. La baja desde "Mis asistentes" corta los cobros y despublica en el momento; no controla la permanencia mínima.

**Actualización (2026-12-03): IA incluida en Responde.** El asistente responde con la clave de Crysantem y descuenta del cupo del plan; la clave propia es opcional y no tiene cupo. Para publicarlo hace falta `PLATFORM_AI_API_KEY` (de nivel pago) en Render **antes** de subir el frontend. Con 109 tests; sin llamadas reales a la IA. Asiste, Automatiza e Intelligence siguen por n8n.

**Actualización (2026-12-03): panel de administración y estado de los servicios.** Panel en `admin.html` (solo `ADMIN_EMAILS`, entrando con Google o código), contador propio de visitas y aviso por email de cada venta. Necesita la migración `009_admin_panel.sql`, que además permite guardar los pagos de PayPal (la 002 los rechazaba). Ese día el backend en Render estaba suspendido por falta de pago, el VPS de Hostinger tenía la renovación rechazada y el plan de email había vencido el 13/11.

### Vistos por los agentes
- La clave de IA propia aparece recién en "Revisar" (los 3 que recorrieron el alta).
- El modal de acceso anticipado bloquea los planes (1, 3, 8).
- Jerga: "Slug", "System Prompt (n8n)", "Supabase", "API key" (1, 3, 8).
- La dirección mostrada en "Revisar" no coincide con la publicada (1, 3).
- Avisos flotantes y Paula tapan botones (3, 8, 12).
- Antes de pagar no se ve el compromiso total por la permanencia mínima (1, 8).
- Estados de pago contradictorios y sin monto, fecha ni número de operación (12).

### Sin confirmar o artefactos del simulador
- "El guardado de claves no está habilitado", 404 en "Ver Página" y filas repetidas en el historial: artefactos (la base real tiene índice único).
- "Plan inválido", pago en "Cargando..." y `undefined-` en la dirección (agente 1, en el reintento): probablemente por el salto entre páginas; conviene reproducirlo.
- El primer bloqueo del agente 1 ("Página no encontrada") lo causó el simulador y no se contó.

### Cómo debería ser la web
- **Sin conocimientos técnicos:** elegir rubro, cargar horarios y servicios, probar el chat y pagar; la clave explicada antes o incluida en el precio.
- **Exterior:** todo en USD y PayPal, español neutro, costo total y baja en una sola pantalla.
- **Con problema de pago:** estado único con monto y fecha, "no pagues de nuevo" y un botón de soporte.
- **Celular:** modo corto (nombre, horarios, qué vendo, pagar, QR), sin avisos que tapen y con "Continuar" fijo.

### Orden de arreglo sugerido
Errores 1 a 4, botón de cancelar, textos según moneda, aviso de la API key antes de elegir plan, quitar jerga.
