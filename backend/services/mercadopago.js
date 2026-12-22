// Cliente mínimo de Mercado Pago (Preapprovals = suscripciones).
const crypto = require('crypto');
const axios = require('axios');

const API = 'https://api.mercadopago.com';

function token() {
  const t = process.env.MP_ACCESS_TOKEN;
  if (!t) throw new Error('MP_ACCESS_TOKEN no configurado');
  return t;
}

async function createPreapproval({ reason, externalReference, payerEmail, charge, backUrl, notificationUrl }) {
  const body = {
    reason: reason.slice(0, 60),
    external_reference: externalReference,
    payer_email: payerEmail,
    auto_recurring: {
      frequency: charge.frequency,
      frequency_type: charge.frequencyType,
      transaction_amount: charge.amount,
      currency_id: 'ARS',
    },
    back_url: backUrl,
    status: 'pending',
  };
  if (notificationUrl) body.notification_url = notificationUrl;
  const { data } = await axios.post(`${API}/preapproval`, body, {
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    timeout: 15000,
  });
  return data;
}

async function getPreapproval(id) {
  const { data } = await axios.get(`${API}/preapproval/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token()}` },
    timeout: 15000,
  });
  return data;
}

async function cancelPreapproval(id) {
  const { data } = await axios.put(`${API}/preapproval/${encodeURIComponent(id)}`, { status: 'cancelled' }, {
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    timeout: 15000,
  });
  return data;
}

async function getAuthorizedPayment(id) {
  const { data } = await axios.get(`${API}/authorized_payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token()}` },
    timeout: 15000,
  });
  return data;
}

async function getPayment(id) {
  const { data } = await axios.get(`${API}/v1/payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${token()}` },
    timeout: 15000,
  });
  return data;
}

// Pago único (Checkout Pro), para los packs de mensajes.
async function createPreference({ title, quantity = 1, unitPrice, externalReference, payerEmail, backUrls, notificationUrl, metadata }) {
  const body = {
    items: [{ title: title.slice(0, 120), quantity, unit_price: unitPrice, currency_id: 'ARS' }],
    external_reference: externalReference,
    back_urls: backUrls,
    auto_return: 'approved',
    binary_mode: true, // aprobado o rechazado, sin estados intermedios largos
    statement_descriptor: 'HABLARIS',
    metadata: metadata || {},
  };
  if (payerEmail) body.payer = { email: payerEmail };
  if (notificationUrl) body.notification_url = notificationUrl;
  const { data } = await axios.post(`${API}/checkout/preferences`, body, {
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    timeout: 15000,
  });
  return data;
}

// Pagos de una referencia externa (para sincronizar cuando el usuario vuelve, sin esperar al webhook).
async function searchPaymentsByReference(externalReference) {
  const { data } = await axios.get(`${API}/v1/payments/search`, {
    headers: { Authorization: `Bearer ${token()}` },
    params: { external_reference: externalReference, sort: 'date_created', criteria: 'desc' },
    timeout: 15000,
  });
  return (data && data.results) || [];
}

// Normaliza las dos formas de notificación de MP:
//  - Webhooks v2: body { type, action, data: { id } }  (+ query ?type=&data.id=)
//  - IPN viejo:   body/query { topic, resource | id }
function parseNotification(req) {
  const b = req.body || {};
  const q = req.query || {};
  const type = b.type || q.type || b.topic || q.topic || null;
  let id = (b.data && b.data.id) || q['data.id'] || b.id || q.id || null;
  if (!id && b.resource) id = String(b.resource).split('/').pop();
  return { type, id: id ? String(id) : null, action: b.action || null };
}

// Valida el header x-signature (https://www.mercadopago.com.ar/developers/es/docs/your-integrations/notifications/webhooks).
// Devuelve: true (válida), false (inválida) o null (no se puede validar: falta secreto o header).
function verifySignature(req, dataId) {
  const secret = process.env.MP_WEBHOOK_SECRET;
  const header = req.headers['x-signature'];
  if (!secret || !header) return null;
  const parts = Object.fromEntries(String(header).split(',').map((p) => p.trim().split('=')));
  if (!parts.ts || !parts.v1) return false;
  const requestId = req.headers['x-request-id'] || '';
  const id = dataId ? String(dataId).toLowerCase() : '';
  let manifest = '';
  if (id) manifest += `id:${id};`;
  if (requestId) manifest += `request-id:${requestId};`;
  manifest += `ts:${parts.ts};`;
  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(parts.v1));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Estado de preapproval → estado de la página.
function pageStateFromPreapproval(status) {
  switch (status) {
    case 'authorized':
      return { payment_status: 'paid', is_active: true };
    case 'paused':
      return { payment_status: 'unpaid', is_active: false };
    case 'cancelled':
      return { payment_status: 'cancelled', is_active: false };
    case 'pending':
    default:
      return { payment_status: 'pending', is_active: false };
  }
}

module.exports = { createPreapproval, getPreapproval, cancelPreapproval, getAuthorizedPayment, getPayment, createPreference, searchPaymentsByReference, parseNotification, verifySignature, pageStateFromPreapproval };
