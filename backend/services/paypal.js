// Cliente mínimo de PayPal (suscripciones en USD, botones dentro de la app).
// Queda apagado hasta que estén las variables de entorno: sin ellas, isConfigured() da false y las
// rutas responden 503 PAYPAL_NOT_CONFIGURED. Docs: https://developer.paypal.com/docs/subscriptions/
//
// Variables (Render):
//   PAYPAL_ENV               'sandbox' (pruebas) o 'live' (cobros reales). Por defecto sandbox.
//   PAYPAL_CLIENT_ID         Client ID de la app REST (es público: va al navegador)
//   PAYPAL_CLIENT_SECRET     Secret de la app REST (SECRETO: solo en Render)
//   PAYPAL_WEBHOOK_ID        ID del webhook creado en el panel de PayPal
//   PAYPAL_PLAN_<PLAN>_<MONTHLY|ANNUAL>   ID del plan de PayPal (P-XXXX), p. ej. PAYPAL_PLAN_RESPONDE_MONTHLY.
//     Los crea `node scripts/paypal-setup.js`.
const crypto = require('crypto');
const axios = require('axios');

// Prefijo para distinguir en myia_page_config.subscription_id las suscripciones de PayPal de las de MP.
const SUB_PREFIX = 'pp_';
const TIMEOUT = 15000;

const baseUrl = () => (process.env.PAYPAL_ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com');
const sdkEnv = () => (process.env.PAYPAL_ENV === 'live' ? 'live' : 'sandbox');

let tokenCache = { token: null, expiresAt: 0 };

async function accessToken() {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt - 60000) return tokenCache.token;
  const basic = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const { data } = await axios.post(`${baseUrl()}/v1/oauth2/token`, 'grant_type=client_credentials', {
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: TIMEOUT,
  });
  tokenCache = { token: data.access_token, expiresAt: Date.now() + (Number(data.expires_in) || 300) * 1000 };
  return tokenCache.token;
}

async function call(method, path, body) {
  const token = await accessToken();
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const url = `${baseUrl()}${path}`;
  if (method === 'get') return (await axios.get(url, { headers, timeout: TIMEOUT })).data;
  headers['PayPal-Request-Id'] = crypto.randomUUID(); // idempotencia: reintentar no duplica
  headers.Prefer = 'return=representation';
  return (await axios.post(url, body, { headers, timeout: TIMEOUT })).data;
}

function planVar(planId, billingType) {
  return `PAYPAL_PLAN_${String(planId).toUpperCase()}_${billingType === 'annual' ? 'ANNUAL' : 'MONTHLY'}`;
}

// ID del plan de PayPal para un plan de ChatWith + facturación.
function paypalPlanFor(planId, billingType) {
  const v = String(process.env[planVar(planId, billingType)] || '').trim();
  return /^P-[A-Z0-9]+$/i.test(v) ? v : null;
}

// Plan y facturación de ChatWith que corresponden a un plan de PayPal (para validar lo que llega).
function planForPaypalPlan(paypalPlanId, planIds) {
  const id = String(paypalPlanId || '');
  for (const planId of planIds) {
    for (const billingType of ['monthly', 'annual']) {
      if (paypalPlanFor(planId, billingType) === id) return { planId, billingType };
    }
  }
  return null;
}

function isConfigured(planIds = []) {
  if (!process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_CLIENT_SECRET || !process.env.PAYPAL_WEBHOOK_ID) return false;
  return planIds.every((p) => paypalPlanFor(p, 'monthly') && paypalPlanFor(p, 'annual'));
}

// --- suscripciones ---
const getSubscription = (id) => call('get', `/v1/billing/subscriptions/${encodeURIComponent(stripPrefix(id))}`);
const cancelSubscription = (id, reason = 'Cancelada desde ChatWith') =>
  call('post', `/v1/billing/subscriptions/${encodeURIComponent(stripPrefix(id))}/cancel`, { reason: String(reason).slice(0, 128) });

// --- alta de producto y planes (lo usa scripts/paypal-setup.js) ---
const createProduct = (name, description) => call('post', '/v1/catalogs/products', { name, description, type: 'SERVICE', category: 'SOFTWARE' });
function createPlan({ productId, name, description, amount, billingType }) {
  return call('post', '/v1/billing/plans', {
    product_id: productId,
    name: String(name).slice(0, 127),
    description: String(description || name).slice(0, 127),
    status: 'ACTIVE',
    billing_cycles: [{
      frequency: { interval_unit: billingType === 'annual' ? 'YEAR' : 'MONTH', interval_count: 1 },
      tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
      pricing_scheme: { fixed_price: { value: Number(amount).toFixed(2), currency_code: 'USD' } },
    }],
    payment_preferences: { auto_bill_outstanding: true, setup_fee_failure_action: 'CANCEL', payment_failure_threshold: 3 },
  });
}

// Verificación del webhook por la propia API de PayPal. true = firma válida.
async function verifyWebhook(headers, event) {
  const h = (k) => headers[k];
  if (!process.env.PAYPAL_WEBHOOK_ID || !h('paypal-transmission-sig') || !event) return false;
  try {
    const data = await call('post', '/v1/notifications/verify-webhook-signature', {
      auth_algo: h('paypal-auth-algo'),
      cert_url: h('paypal-cert-url'),
      transmission_id: h('paypal-transmission-id'),
      transmission_sig: h('paypal-transmission-sig'),
      transmission_time: h('paypal-transmission-time'),
      webhook_id: process.env.PAYPAL_WEBHOOK_ID,
      webhook_event: event,
    });
    return data && data.verification_status === 'SUCCESS';
  } catch (e) {
    console.error('[paypal] verifyWebhook:', e.response ? e.response.status : e.message);
    return false;
  }
}

// Estado de la suscripción de PayPal → estado de la página.
// PayPal corta el acceso al cancelar: CANCELLED/EXPIRED dejan la página inactiva.
function pageStateFromSubscription(status) {
  switch (status) {
    case 'ACTIVE':
      return { payment_status: 'paid', is_active: true };
    case 'SUSPENDED': // se suspende sola tras 3 cobros fallidos
      return { payment_status: 'unpaid', is_active: false };
    case 'CANCELLED':
    case 'EXPIRED':
      return { payment_status: 'cancelled', is_active: false };
    default: // APPROVAL_PENDING, APPROVED (activa en segundos, avisa el webhook)
      return { payment_status: 'pending', is_active: false };
  }
}

const withPrefix = (id) => SUB_PREFIX + String(id);
function stripPrefix(id) { const s = String(id); return s.startsWith(SUB_PREFIX) ? s.slice(SUB_PREFIX.length) : s; }
const isPaypalSubscription = (id) => typeof id === 'string' && id.startsWith(SUB_PREFIX);

module.exports = {
  SUB_PREFIX, sdkEnv, planVar, paypalPlanFor, planForPaypalPlan, isConfigured, getSubscription, cancelSubscription,
  createProduct, createPlan, verifyWebhook, pageStateFromSubscription, withPrefix, stripPrefix, isPaypalSubscription,
};
