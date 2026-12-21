// Tests de precios en USD y del pago con PayPal (preparado, apagado sin variables).
// Sin red ni base real: Supabase en memoria y axios simulado. Ejecutar: cd backend && npm test

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.N8N_WEBHOOK_SECRET = 'test-n8n-secret';
process.env.MP_ACCESS_TOKEN = 'TEST-mp';
process.env.APP_URL = 'https://app.test';
process.env.SUPABASE_URL = 'http://fake';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake';
process.env.ALLOWED_ORIGINS = 'https://app.test';

const { createFakeSupabase } = require('./helpers/fakeSupabase');
let fake = createFakeSupabase();
const supabaseProxy = new Proxy({}, { get: (_, k) => (typeof fake[k] === 'function' ? fake[k].bind(fake) : fake[k]) });
const supaPath = require.resolve('@supabase/supabase-js', { paths: [path.join(__dirname, '..')] });
require.cache[supaPath] = { id: supaPath, filename: supaPath, loaded: true, exports: { createClient: () => supabaseProxy } };

const axios = require('axios');
const jwt = require('jsonwebtoken');
const app = require('../server');

const USER = { id: '33333333-3333-4333-8333-333333333333', email: 'c@test.com' };
const OTHER = { id: '55555555-5555-4555-8555-555555555555', email: 'o@test.com' };
const PAGE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SUB_ID = 'I-BW452GLLEP1G';
const PAYPAL_ENV = {
  PAYPAL_ENV: 'sandbox', PAYPAL_CLIENT_ID: 'client-id-test', PAYPAL_CLIENT_SECRET: 'secret-test', PAYPAL_WEBHOOK_ID: 'WH-TEST',
  PAYPAL_PLAN_RESPONDE_MONTHLY: 'P-RESPONDEM', PAYPAL_PLAN_RESPONDE_ANNUAL: 'P-RESPONDEA',
  PAYPAL_PLAN_ASISTE_MONTHLY: 'P-ASISTEM', PAYPAL_PLAN_ASISTE_ANNUAL: 'P-ASISTEA',
  PAYPAL_PLAN_AUTOMATIZA_MONTHLY: 'P-AUTOM', PAYPAL_PLAN_AUTOMATIZA_ANNUAL: 'P-AUTOA',
  PAYPAL_PLAN_INTELLIGENCE_MONTHLY: 'P-INTELM', PAYPAL_PLAN_INTELLIGENCE_ANNUAL: 'P-INTELA',
};
const tokenOf = (u) => jwt.sign({ id: u.id, email: u.email }, process.env.JWT_SECRET, { expiresIn: '1h' });

let server, base, calls, sub, verifyOk;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

beforeEach(() => {
  for (const k of Object.keys(PAYPAL_ENV)) delete process.env[k];
  fake = createFakeSupabase({
    users: [{ id: USER.id, email: USER.email }, { id: OTHER.id, email: OTHER.email }],
    myia_users: [{ id: USER.id, email: USER.email }, { id: OTHER.id, email: OTHER.email }],
    myia_coworkers: [],
    myia_page_config: [{ id: PAGE, user_id: USER.id, slug: 'borrador-cccccccc', payment_plan: 'asiste', plan: 'asiste', payment_status: 'pending', is_active: false }],
  });
  calls = [];
  verifyOk = true;
  sub = { id: SUB_ID, status: 'ACTIVE', plan_id: 'P-ASISTEM', custom_id: PAGE, status_update_time: '2026-12-01T10:00:00Z', billing_info: { next_billing_time: '2027-01-01T10:00:00Z' } };
  axios.post = async (url, body, opts) => {
    calls.push({ method: 'post', url, body, opts });
    if (url.endsWith('/v1/oauth2/token')) return { data: { access_token: 'tok', expires_in: 3600 } };
    if (url.endsWith('/verify-webhook-signature')) return { data: { verification_status: verifyOk ? 'SUCCESS' : 'FAILURE' } };
    if (url.endsWith('/cancel')) return { data: {} };
    return { data: {} };
  };
  axios.get = async (url) => {
    calls.push({ method: 'get', url });
    if (url.includes('/v1/billing/subscriptions/')) return { data: sub };
    return { data: {} };
  };
});

const enablePaypal = () => Object.assign(process.env, PAYPAL_ENV);

async function api(method, url, { auth, body, headers = {} } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* sin cuerpo */ }
  return { status: res.status, body: json };
}

const WH_HEADERS = {
  'paypal-transmission-id': 'tid', 'paypal-transmission-time': '2026-12-01T10:00:00Z', 'paypal-cert-url': 'https://api.sandbox.paypal.com/cert',
  'paypal-auth-algo': 'SHA256withRSA', 'paypal-transmission-sig': 'sig',
};
const webhook = (event, headers = WH_HEADERS) => api('POST', '/api/myia/paypal-webhook', { body: event, headers });

test('GET /plans: USD es la moneda predeterminada y también trae ARS', async () => {
  const r = await api('GET', '/api/myia/plans');
  assert.equal(r.body.defaultCurrency, 'USD');
  const responde = r.body.data.find((p) => p.id === 'responde');
  assert.equal(responde.prices.USD.monthly, 39);
  assert.equal(responde.prices.USD.annualTotal, 390);
  assert.equal(responde.prices.ARS.monthly, 49000);
  assert.equal(responde.monthly, 49000, 'los campos viejos siguen en ARS para Mercado Pago');
  const auto = r.body.data.find((p) => p.id === 'automatiza');
  const intel = r.body.data.find((p) => p.id === 'intelligence');
  assert.ok(intel.prices.USD.monthly - auto.prices.USD.monthly <= 15, 'el señuelo se mantiene en USD');
});

test('PayPal apagado: status false (sin exponer nada) y prepare 503 sin tocar la API', async () => {
  const st = await api('GET', '/api/myia/paypal/status');
  assert.equal(st.body.enabled, false);
  assert.equal(st.body.clientId, undefined);
  const r = await api('POST', '/api/myia/paypal/prepare', { auth: tokenOf(USER), body: { plan: 'asiste' } });
  assert.equal(r.status, 503);
  assert.equal(r.body.code, 'PAYPAL_NOT_CONFIGURED');
  assert.equal(calls.length, 0);
});

test('PayPal: las rutas privadas exigen sesión', async () => {
  enablePaypal();
  assert.equal((await api('POST', '/api/myia/paypal/prepare', { body: { plan: 'asiste' } })).status, 401);
  assert.equal((await api('POST', '/api/myia/paypal/confirm', { body: {} })).status, 401);
});

test('PayPal activo: status da el Client ID público (nunca el secret)', async () => {
  enablePaypal();
  const st = await api('GET', '/api/myia/paypal/status');
  assert.equal(st.body.enabled, true);
  assert.equal(st.body.clientId, 'client-id-test');
  assert.equal(st.body.env, 'sandbox');
  assert.ok(!JSON.stringify(st.body).includes('secret-test'));
});

test('PayPal prepare: crea el borrador y devuelve el plan de PayPal del plan y la facturación', async () => {
  enablePaypal();
  const r = await api('POST', '/api/myia/paypal/prepare', { auth: tokenOf(USER), body: { plan: 'intelligence', billingType: 'annual' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.paypalPlanId, 'P-INTELA');
  assert.equal(r.body.amount, 1190);
  assert.equal(r.body.currency, 'USD');
  const draft = fake.db.myia_page_config.find((p) => p.id === r.body.pageId);
  assert.equal(draft.user_id, USER.id);
  assert.equal(draft.is_active, false);
  assert.equal(draft.billing_type, 'annual');
});

test('PayPal confirm: relee la suscripción en PayPal y activa la página', async () => {
  enablePaypal();
  const r = await api('POST', '/api/myia/paypal/confirm', { auth: tokenOf(USER), body: { pageId: PAGE, subscriptionId: SUB_ID } });
  assert.equal(r.status, 200);
  const page = fake.db.myia_page_config.find((p) => p.id === PAGE);
  assert.equal(page.is_active, true);
  assert.equal(page.payment_status, 'paid');
  assert.equal(page.subscription_id, 'pp_' + SUB_ID);
  assert.equal(page.payment_method, 'PayPal');
  assert.ok(calls.some((c) => c.method === 'get' && c.url.endsWith('/v1/billing/subscriptions/' + SUB_ID)));
});

test('PayPal confirm: no activa páginas ajenas ni suscripciones de otra página', async () => {
  enablePaypal();
  assert.equal((await api('POST', '/api/myia/paypal/confirm', { auth: tokenOf(OTHER), body: { pageId: PAGE, subscriptionId: SUB_ID } })).status, 404);
  sub.custom_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const r = await api('POST', '/api/myia/paypal/confirm', { auth: tokenOf(USER), body: { pageId: PAGE, subscriptionId: SUB_ID } });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'SUBSCRIPTION_MISMATCH');
  assert.equal(fake.db.myia_page_config.find((p) => p.id === PAGE).is_active, false);
});

test('PayPal confirm: un plan de PayPal distinto al de la página no la activa', async () => {
  enablePaypal();
  sub.plan_id = 'P-RESPONDEM'; // pagó Responde, la página es Asiste
  const r = await api('POST', '/api/myia/paypal/confirm', { auth: tokenOf(USER), body: { pageId: PAGE, subscriptionId: SUB_ID } });
  assert.equal(r.body.data.ignored, true);
  assert.equal(fake.db.myia_page_config.find((p) => p.id === PAGE).is_active, false);
});

test('PayPal confirm: rechaza ids de suscripción mal formados', async () => {
  enablePaypal();
  const r = await api('POST', '/api/myia/paypal/confirm', { auth: tokenOf(USER), body: { pageId: PAGE, subscriptionId: '../../x' } });
  assert.equal(r.status, 400);
  assert.equal(calls.filter((c) => c.method === 'get').length, 0);
});

test('PayPal webhook: firma inválida se rechaza y no cambia nada', async () => {
  enablePaypal();
  verifyOk = false;
  const r = await webhook({ event_type: 'BILLING.SUBSCRIPTION.ACTIVATED', resource: { id: SUB_ID } });
  assert.equal(r.status, 401);
  const noHeaders = await webhook({ event_type: 'BILLING.SUBSCRIPTION.ACTIVATED', resource: { id: SUB_ID } }, {});
  assert.equal(noHeaders.status, 401);
  assert.equal(fake.db.myia_page_config.find((p) => p.id === PAGE).is_active, false);
});

test('PayPal webhook: activa con el estado de PayPal (no con el del cuerpo) y suspende cuando PayPal suspende', async () => {
  enablePaypal();
  // El cuerpo miente (dice SUSPENDED) pero PayPal dice ACTIVE: manda PayPal.
  let r = await webhook({ event_type: 'BILLING.SUBSCRIPTION.ACTIVATED', resource: { id: SUB_ID, status: 'SUSPENDED' } });
  assert.equal(r.status, 200);
  assert.equal(fake.db.myia_page_config.find((p) => p.id === PAGE).is_active, true);

  sub.status = 'SUSPENDED';
  await webhook({ event_type: 'BILLING.SUBSCRIPTION.SUSPENDED', resource: { id: SUB_ID } });
  const page = fake.db.myia_page_config.find((p) => p.id === PAGE);
  assert.equal(page.is_active, false);
  assert.equal(page.payment_status, 'unpaid');

  sub.status = 'CANCELLED';
  await webhook({ event_type: 'BILLING.SUBSCRIPTION.CANCELLED', resource: { id: SUB_ID } });
  assert.equal(fake.db.myia_page_config.find((p) => p.id === PAGE).payment_status, 'cancelled');
});

test('PayPal webhook: registra cada cobro en el historial de pagos', async () => {
  enablePaypal();
  fake.db.account_payments = [];
  const r = await webhook({
    event_type: 'PAYMENT.SALE.COMPLETED', create_time: '2026-12-01T10:00:00Z',
    resource: { id: 'SALE-1', state: 'completed', amount: { total: '59.00', currency: 'USD' }, billing_agreement_id: SUB_ID },
  });
  assert.equal(r.status, 200);
  const row = fake.db.account_payments.find((p) => p.kind === 'charge');
  assert.equal(row.provider, 'paypal');
  assert.equal(row.amount, 59);
  assert.equal(row.currency, 'USD');
  assert.equal(row.status, 'completed');
});

test('PayPal webhook: eventos que no maneja se ignoran sin error', async () => {
  enablePaypal();
  const r = await webhook({ event_type: 'CUSTOMER.DISPUTE.CREATED', resource: { id: 'X' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.ignored, true);
});

test('borrar una página con suscripción de PayPal la cancela en PayPal', async () => {
  enablePaypal();
  Object.assign(fake.db.myia_page_config[0], { subscription_id: 'pp_' + SUB_ID, subscription_status: 'ACTIVE' });
  const r = await api('DELETE', `/api/myia/delete/${PAGE}`, { auth: tokenOf(USER) });
  assert.equal(r.status, 200);
  assert.ok(calls.some((c) => c.method === 'post' && c.url.endsWith(`/v1/billing/subscriptions/${SUB_ID}/cancel`)));
  assert.equal(fake.db.myia_page_config.length, 0);
});

test('cancelar suscripción de PayPal: corta el cobro y conserva la página', async () => {
  enablePaypal();
  Object.assign(fake.db.myia_page_config[0], { subscription_id: 'pp_' + SUB_ID, subscription_status: 'ACTIVE', payment_status: 'paid', is_active: true });
  assert.equal((await api('POST', `/api/myia/cancel-subscription/${PAGE}`, { auth: tokenOf(OTHER) })).status, 404);
  const r = await api('POST', `/api/myia/cancel-subscription/${PAGE}`, { auth: tokenOf(USER) });
  assert.equal(r.status, 200);
  assert.ok(calls.some((c) => c.method === 'post' && c.url.endsWith(`/v1/billing/subscriptions/${SUB_ID}/cancel`)));
  assert.equal(fake.db.myia_page_config.length, 1);
  assert.equal(fake.db.myia_page_config[0].payment_status, 'cancelled');
  assert.equal(fake.db.myia_page_config[0].is_active, false);
  const again = await api('POST', `/api/myia/cancel-subscription/${PAGE}`, { auth: tokenOf(USER) });
  assert.equal(again.status, 409);
  assert.equal(again.body.code, 'NO_ACTIVE_SUBSCRIPTION');
});
