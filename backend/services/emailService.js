const axios = require('axios');
const config = require('../config/config');

// Envío con Brevo. Sin API key (desarrollo local) no se manda nada.
async function send({ to, subject, html }) {
  if (!config.email.apiKey) return { success: false, skipped: true };
  try {
    await axios.post(
      'https://api.brevo.com/v3/smtp/email',
      { sender: { name: config.email.fromName, email: config.email.from }, to: [{ email: to }], subject, htmlContent: html },
      { headers: { 'api-key': config.email.apiKey, 'Content-Type': 'application/json' }, timeout: 15000 }
    );
    return { success: true };
  } catch (error) {
    console.error('[email] Brevo:', error.response ? error.response.status : error.message);
    return { success: false };
  }
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function sendVerificationCode(email, code) {
  // El código da acceso a la cuenta: solo se muestra en consola en desarrollo (sin Brevo configurado).
  if (!config.email.apiKey) {
    if (process.env.NODE_ENV !== 'production') console.log(`[email] (dev) código para ${email}: ${code}`);
    else console.warn('[email] Falta BREVO_API_KEY: no se pudo enviar el código de verificación');
    return { success: true };
  }
  await send({
    to: email,
    subject: 'Tu código para entrar a Hablaris',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #1aa86a;">Tu código de acceso</h2>
        <p>Usá este código para entrar a Hablaris:</p>
        <div style="background: #f5f5f5; padding: 20px; text-align: center; border-radius: 8px; margin: 20px 0;">
          <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #333;">${esc(code)}</span>
        </div>
        <p>Vence en 10 minutos.</p>
        <p style="color: #666; font-size: 14px;">Si no lo pediste, ignorá este email.</p>
      </div>`,
  });
  // Igual devolvemos success: el usuario puede pedir otro código.
  return { success: true };
}

// Aviso al dueño cuando su asistente llega al 80 % o al 100 % del cupo del mes.
async function sendQuotaAlert({ to, businessName, level, used, limit, extra, panelUrl, resetsOn }) {
  const full = level >= 100;
  const subject = full
    ? `${businessName}: tu asistente se quedó sin mensajes este mes`
    : `${businessName}: usaste el ${level}% de los mensajes del mes`;
  const body = full
    ? (extra > 0
      ? `Se terminó el cupo del plan. Tu asistente sigue respondiendo con tus <b>${extra}</b> mensajes extra.`
      : 'Se terminó el cupo del plan y <b>tu asistente dejó de responder</b> a tus clientes. Sumá un pack de mensajes y vuelve a funcionar al instante.')
    : `Llevás <b>${used}</b> de <b>${limit}</b> mensajes. Si se terminan, tu asistente deja de responder hasta el ${esc(resetsOn)}.`;
  return send({
    to,
    subject,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #222;">
        <h2 style="margin: 0 0 12px;">${esc(businessName)}</h2>
        <p style="font-size: 16px; line-height: 1.5;">${body}</p>
        <p style="margin: 24px 0;">
          <a href="${esc(panelUrl)}" style="background: #3cf29b; color: #04140c; padding: 12px 20px; border-radius: 999px; text-decoration: none; font-weight: bold;">${full ? 'Sumar mensajes' : 'Ver mi panel'}</a>
        </p>
        <p style="color: #666; font-size: 13px;">El cupo del plan se renueva el ${esc(resetsOn)}. Los mensajes extra no vencen.</p>
      </div>`,
  });
}

// Aviso al dueño de Hablaris: entró una venta.
async function sendSaleNotice({ to, kind, provider, saleId, business, plan, billingType, amount, currency, buyer, buyerName, depositText, depositAccount, depositUrl, panelUrl }) {
  const money = amount == null || amount === '' ? 'importe a confirmar'
    : `${currency === 'USD' ? 'US$' : 'ARS '}${Number(amount).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
  const pack = kind === 'pack';
  const title = pack ? 'Compraron un pack de mensajes' : 'Tenés un cliente pago nuevo';
  const row = (k, v) => `<tr><td style="padding:6px 12px 6px 0;color:#666;">${k}</td><td style="padding:6px 0;"><b>${esc(v)}</b></td></tr>`;
  return send({
    to,
    subject: `${title}: ${money} por ${provider}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #222;">
        <h2 style="margin: 0 0 12px;">${title}</h2>
        <table style="border-collapse: collapse; font-size: 15px;">
          ${row('Cliente', [buyerName, buyer].filter(Boolean).join(' · ') || 'sin datos')}
          ${row('Negocio', business)}
          ${row(pack ? 'Pack' : 'Plan', plan + (billingType ? (billingType === 'annual' ? ' (anual)' : ' (mensual)') : ''))}
          ${row(pack ? 'Importe' : 'Importe de la suscripción', money)}
          ${row('Método de pago', provider)}
          ${row('Operación', saleId)}
        </table>
        <h3 style="margin: 20px 0 6px;">Dónde queda la plata</h3>
        <p style="line-height: 1.5; margin: 0 0 6px;">${esc(depositText)}</p>
        ${depositAccount ? `<p style="margin: 0 0 6px;">Cuenta: <b>${esc(depositAccount)}</b></p>` : ''}
        <p style="margin: 0 0 16px;"><a href="${esc(depositUrl)}">Ver el movimiento en ${esc(provider)}</a></p>
        <p><a href="${esc(panelUrl)}" style="background: #3cf29b; color: #04140c; padding: 12px 20px; border-radius: 999px; text-decoration: none; font-weight: bold;">Abrir mi panel</a></p>
        <p style="color: #666; font-size: 13px;">Confirmá la acreditación en ${esc(provider)}: las comisiones y los plazos los define el proveedor.</p>
      </div>`,
  });
}

// Resumen automático del asistente (plan Intelligence). Lo manda Hablaris, no el Gmail del usuario.
async function sendAssistantSummary({ to, businessName, period, data, panelUrl, editUrl, chatUrl }) {
  const d = data || {};
  const nf = (n) => Number(n || 0).toLocaleString('es-AR');
  const li = (items) => items.map((t) => `<li style="margin:0 0 6px;">${t}</li>`).join('');
  const box = (title, inner) => `
    <div style="margin:0 0 18px;padding:16px 18px;border:1px solid #e6e8ec;border-radius:12px;">
      <h3 style="margin:0 0 10px;font-size:15px;color:#111;">${title}</h3>${inner}
    </div>`;
  const kpi = (value, label) => `
    <td style="padding:12px;border:1px solid #e6e8ec;border-radius:10px;text-align:center;width:33%;">
      <div style="font-size:24px;font-weight:bold;color:#111;">${value}</div>
      <div style="font-size:12px;color:#666;">${label}</div>
    </td>`;

  let body;
  if (!d.questions) {
    body = box('Todavía nadie le escribió en este período',
      `<p style="margin:0 0 10px;font-size:14px;line-height:1.5;color:#333;">Compartí el link de tu asistente en Instagram, WhatsApp o Google Maps para que tus clientes lo encuentren.</p>
       <p style="margin:0;font-size:14px;"><a href="${esc(chatUrl)}" style="color:#1aa86a;">${esc(chatUrl.replace(/^https?:\/\//, ''))}</a></p>`);
  } else {
    body = `
      <table role="presentation" cellspacing="8" style="width:100%;margin:0 0 10px;border-collapse:separate;"><tr>
        ${kpi(nf(d.questions), 'preguntas')}${kpi(nf(d.people), 'personas')}${kpi(d.busiestHour == null ? '—' : `${d.busiestHour} h`, 'hora pico')}
      </tr></table>`;
    if (d.top && d.top.length) {
      body += box('Lo que más preguntaron', `<ol style="margin:0;padding-left:20px;font-size:14px;color:#333;">${li(d.top.map((t) => `${esc(t.text)} <span style="color:#888;">(${t.count})</span>`))}</ol>`);
    }
    if (d.unanswered && d.unanswered.length) {
      body += box(`No pudo responder ${d.unanswered.length === 1 ? 'esta pregunta' : 'estas preguntas'}`,
        `<ul style="margin:0 0 10px;padding-left:20px;font-size:14px;color:#333;">${li(d.unanswered.map(esc))}</ul>
         <p style="margin:0;font-size:13px;color:#555;">Sumá esa información a las instrucciones y la próxima vez va a saber qué contestar. <a href="${esc(editUrl)}" style="color:#1aa86a;">Mejorar instrucciones</a></p>`);
    }
    if (d.recent && d.recent.length) {
      body += box('Últimas conversaciones', d.recent.map((r) => `
        <p style="margin:0 0 4px;font-size:14px;color:#111;"><b>${esc(r.question)}</b></p>
        <p style="margin:0 0 12px;font-size:13px;color:${r.answer ? '#555' : '#c0392b'};">${r.answer ? esc(r.answer) : 'Sin respuesta'}</p>`).join(''));
    }
  }
  if (d.quota && d.quota.limit) {
    const pct = Math.min(100, Math.round((d.quota.used / d.quota.limit) * 100));
    body += `<p style="margin:0 0 18px;font-size:13px;color:#555;">Mensajes del mes: <b>${nf(d.quota.used)} de ${nf(d.quota.limit)}</b> (${pct}%)${d.quota.extra ? ` · ${nf(d.quota.extra)} extra disponibles` : ''}.</p>`;
  }

  return send({
    to,
    subject: d.questions
      ? `${businessName}: ${nf(d.questions)} ${d.questions === 1 ? 'pregunta' : 'preguntas'} en ${period}`
      : `${businessName}: resumen de ${period}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#222;">
        <p style="margin:0 0 4px;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#1aa86a;">Resumen de tu asistente</p>
        <h2 style="margin:0 0 6px;">${esc(businessName)}</h2>
        <p style="margin:0 0 18px;font-size:14px;color:#666;">Lo que pasó en ${esc(period)}.</p>
        ${body}
        <p style="margin:22px 0;">
          <a href="${esc(panelUrl)}" style="background:#3cf29b;color:#04140c;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold;">Ver el panel completo</a>
        </p>
        <p style="color:#888;font-size:12px;line-height:1.5;">Te llega porque tu asistente tiene activados los resúmenes automáticos de Hablaris. Podés cambiar la frecuencia o apagarlos desde el panel.</p>
      </div>`,
  });
}

// Código para confirmar que un email (distinto al de la cuenta) puede recibir los resúmenes.
async function sendSummaryEmailCode({ to, code, businessName, ownerEmail }) {
  if (!config.email.apiKey && process.env.NODE_ENV !== 'production') console.log(`[email] (dev) código de resúmenes para ${to}: ${code}`);
  return send({
    to,
    subject: `Tu código para recibir los resúmenes de ${businessName}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color:#222;">
        <h2 style="margin:0 0 10px;">Confirmá este email</h2>
        <p style="font-size:15px;line-height:1.5;">La cuenta <b>${esc(ownerEmail)}</b> quiere que los resúmenes de <b>${esc(businessName)}</b> lleguen a esta dirección. Para aceptar, ingresá este código en Hablaris:</p>
        <div style="background:#f5f5f5;padding:20px;text-align:center;border-radius:8px;margin:20px 0;">
          <span style="font-size:32px;font-weight:bold;letter-spacing:5px;color:#333;">${esc(code)}</span>
        </div>
        <p style="font-size:14px;">Vence en 15 minutos.</p>
        <p style="color:#666;font-size:13px;">Si no conocés esta cuenta, ignorá este email: sin el código no te va a llegar nada.</p>
      </div>`,
  });
}

// Botón de arrepentimiento: comprobante para la persona y aviso para Crysantem.
async function sendWithdrawalReceipt({ to, code, name, detail, contractedOn, at }) {
  return send({
    to,
    subject: `Recibimos tu pedido de arrepentimiento · ${code}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#222;">
        <h2 style="margin:0 0 10px;">Recibimos tu pedido</h2>
        <p style="font-size:15px;line-height:1.5;">Hola ${esc(name)}, registramos tu pedido de arrepentimiento de la contratación de Hablaris.</p>
        <div style="background:#f5f5f5;padding:16px;border-radius:8px;margin:16px 0;">
          <p style="margin:0;font-size:13px;color:#666;">Código de trámite</p>
          <p style="margin:4px 0 0;font-size:24px;font-weight:bold;letter-spacing:2px;">${esc(code)}</p>
        </div>
        <p style="font-size:14px;line-height:1.5;">Vamos a cancelar la suscripción y gestionar el reintegro total por el mismo medio de pago. Si contrataste hace más de 10 días corridos, igual vamos a cancelar las próximas renovaciones.</p>
        <p style="font-size:13px;color:#555;">Fecha del pedido: ${esc(new Date(at).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }))}${contractedOn ? ` · Fecha de contratación indicada: ${esc(contractedOn)}` : ''}${detail ? `<br>Detalle: ${esc(detail)}` : ''}</p>
        <p style="color:#666;font-size:13px;">Si no hiciste este pedido, respondé este email o escribinos a consultas@crysantem.tech.</p>
      </div>`,
  });
}

async function sendWithdrawalNotice({ to, code, name, email, detail, contractedOn, at }) {
  return send({
    to,
    subject: `[Arrepentimiento] ${code} · ${name}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#222;">
        <h2 style="margin:0 0 10px;">Nuevo pedido de arrepentimiento</h2>
        <p><b>Código:</b> ${esc(code)}<br><b>Nombre:</b> ${esc(name)}<br><b>Email:</b> ${esc(email)}<br>
        <b>Fecha:</b> ${esc(at)}<br><b>Contratación indicada:</b> ${esc(contractedOn || '—')}</p>
        <p><b>Detalle:</b> ${esc(detail || '—')}</p>
        <p style="color:#c0392b;">Plazo: cancelar la suscripción en Mercado Pago y gestionar el reintegro.</p>
      </div>`,
  });
}

module.exports = { sendSaleNotice, sendVerificationCode, sendQuotaAlert,sendAssistantSummary, sendSummaryEmailCode, sendWithdrawalReceipt, sendWithdrawalNotice };
