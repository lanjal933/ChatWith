# ChatWith — Plan de mejoras del flujo

Objetivo: que un dueño de negocio sin conocimientos técnicos tenga su asistente funcionando y compartido en menos de 10 minutos, sin trabarse en ningún paso.

Leyenda: ✅ aplicado en esta versión · 🔜 próximo · 💡 idea a evaluar

---

## 1. Flujo general

| Antes | Ahora |
|---|---|
| Plan → **Pago** → Diseño → Instrucciones → Integraciones → Resumen | Plan → Diseño → Instrucciones → Integraciones (opcional) → Revisar → **Activar (pago)** |

- ✅ El pago pasa al final: primero el usuario ve y arma su asistente, después paga. Baja la fricción de "pagar por algo que todavía no vi".
- ✅ El asistente se guarda antes de pagar ("Guardar y continuar"). Si no paga, queda en *Mis asistentes* y no pierde nada.
- ✅ Indicador de pasos actualizado con el orden real y una ayuda corta en cada paso.
- 🔜 Guardado automático del borrador en el servidor (hoy queda en el navegador hasta "Guardar").

## 2. Plan

- ✅ Login obligatorio antes de pagar; vuelve solo al paso donde estaba.
- ✅ "Prueba desarrollo" por plan (solo cuentas habilitadas).
- 🔜 Comparador "¿Qué plan me conviene?" con 2 preguntas (cuántas consultas por día, si necesita turnos/planillas).
- 💡 Prueba gratis de 7 días con límite de mensajes.

## 3. Diseño

- ✅ Etiquetas en lenguaje simple ("Dirección de tu página" en vez de "slug").
- ✅ La dirección se arma sola desde el nombre del negocio y se muestra completa: `crysantem.tech/asiste-mi-negocio`.
- ✅ Botones "Subir imagen" para logo y fondo (ya no hace falta pegar una URL).
- ✅ Paletas de color listas en un clic.
- 🔜 Sacar colores del logo automáticamente.
- 🔜 Vista previa en celular y en computadora lado a lado.

## 4. Instrucciones (la parte más técnica)

- ✅ Panel "Empezá en 1 minuto": rubro + tono + 5 datos (nombre, horarios, qué ofrece, contacto, qué evitar) y el botón **Completar las instrucciones por mí** escribe la bienvenida, el contexto y las reglas.
- ✅ Plantillas por rubro con reglas útiles (ej. gastronomía pide día, hora y personas para reservar; nunca inventa precios).
- 🔜 "Probá tu asistente" dentro del editor, antes de pagar (con un cupo chico de mensajes de prueba).
- 🔜 Cargar la información desde la web o el Instagram del negocio.
- 💡 Preguntas frecuentes en formato pregunta/respuesta en vez de texto libre.

## 5. Integraciones

- ✅ Aviso claro de que el paso es opcional + botón "Saltear por ahora".
- ✅ Se puede pegar el link completo de Google Sheets o Calendar: el ID se saca solo.
- 🔜 Conectar Google con un solo botón (OAuth) para todas las integraciones juntas.
- 🔜 Video corto de 30 s por integración.

## 6. Revisar

- ✅ Nota "¿Qué sigue?" que explica que se guarda y después se activa.
- 🔜 Checklist de calidad (¿tiene horarios? ¿tiene contacto?) con atajo para completar lo que falta.

## 7. Activar (pago)

- ✅ Email de Mercado Pago precargado con el de la cuenta.
- ✅ Lista de confianza: quién procesa el pago, cuándo se activa, dónde queda el registro y la permanencia mínima.
- ✅ "Pagar más tarde" lleva a *Mis asistentes* en vez de volver atrás.
- ✅ Cada pago queda registrado para siempre en *Mi cuenta*.
- 🔜 Cancelar o cambiar de plan desde *Mi cuenta*.
- 🔜 Aviso por email cuando un pago falla o la suscripción vence.

## 8. Después del pago: compartir e instalar

- ✅ Botón **Compartir e instalar** en cada asistente con:
  - link para copiar y compartir por WhatsApp,
  - código QR para imprimir en el local,
  - código de una línea para pegar en cualquier web (WordPress, Tiendanube, Wix).
- ✅ `widget.js`: botón flotante de chat para webs de terceros (`data-chat`, `data-color`, `data-position`, `data-label`).
- ✅ La pantalla de pago aprobado lleva a *Mis asistentes*, donde está lo de compartir.
- 🔜 Guías paso a paso con capturas para WordPress / Tiendanube / Wix / Instagram bio.

## 9. Chat público (lo que ven los clientes del negocio)

- ✅ Los clientes del negocio chatean **sin crear cuenta** (antes se les pedía login: se perdían casi todas las conversaciones).
- ✅ Cada visitante tiene su propia conversación (el asistente recuerda lo que se habló).
- ✅ Reparado un error que impedía mostrar respuestas; ahora avisa si se corta internet.
- 🔜 Botones de respuesta rápida configurables ("Horarios", "Reservar", "Ubicación").
- 🔜 Derivar a WhatsApp humano cuando el asistente no sabe.

## 10. Mi cuenta y panel

- ✅ Perfil, asistentes con estado y historial de pagos.
- 🔜 Estadísticas simples: conversaciones por día, preguntas más frecuentes, mensajes restantes del mes.
- 🔜 Aviso al llegar al 80 % del cupo de mensajes.
- 💡 Bandeja con las conversaciones para que el dueño vea qué preguntan.

## 11. Comunicación

- 🔜 Emails: bienvenida, "te falta activar tu asistente" (24 h después de guardar sin pagar), pago confirmado, resumen semanal.
- 💡 Centro de ayuda con preguntas frecuentes.
