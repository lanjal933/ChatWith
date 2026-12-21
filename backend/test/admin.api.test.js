// Panel de administración, contador de visitas y aviso de venta. Sin red ni base real.
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

Object.assign(process.env, {
  NODE_ENV: 'test', JWT_SECRET: 'test-jwt-secret', N8N_WEBHOOK_SECRET: 'x', MP_ACCESS_TOKEN: 'TEST-mp',
  APP_URL: 'https://app.test', SUPABASE_URL: 'http://fake', SUPABASE_SERVICE_ROLE_KEY: 'fake',
  ADMIN_EMAILS: 'dueno@test.com', BREVO_API_KEY: 'brevo-test', PAYOUT_MP_LABEL: 'alias.de.prueba',
});

const { createFakeSupabase } = require('./helpers/fakeSupabase');
let fake = createFakeSupabase();
const proxy = new Proxy({}, { get: (_, k) => (typeof fake[k] === 'function' ? fake[k].bind(fake) : fake[k]) });
const supaPath = require.resolve('@supabase/supabase-js', { paths: [path.join(__dirname, '..')] });
require.cache[supaPath] = { id: supaPath, filename: supaPath, loaded: true, exports: { createClient: () => proxy } };

const axios = require('axios');
const jwt = require('jsonwebtoken');
const app = require('../server');
const { notifySale } = require('../lib/ownerNotice');
const { generateToken } = require('../middleware/auth');

const ADMIN = { id: '11111111-1111-4111-8111-111111111111', email: 'dueno@test.com' };
const BUYER = { id: '22222222-2222-4222-8222-222222222222', email: 'cliente@test.com', name: 'Cliente' };
const now = new Date().toISOString();

let server, base, mails, mailFails;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

beforeEach(() => {
  mails = []; mailFails = false;
  axios.post = async (url, body) => {
    if (url.includes('brevo')) { if (mailFails) throw new Error('caído'); mails.push(body); }
    return { data: {} };
  };
  const pay = (o) => ({ provider: 'mercadopago', kind: 'charge', currency: 'ARS', status: 'approved', occurred_at: now, user_email: BUYER.email, ...o });
  fake = createFakeSupabase({
    users: [{ ...ADMIN, created_at: now }, { ...BUYER, created_at: now }],
    myia_page_config: [
      { id: 'a', user_id: BUYER.id, slug: 'ferreteria', payment_plan: 'responde', payment_status: 'paid', payment_date: now, payment_method: 'PayPal', is_active: true },
      { id: 'b', user_id: ADMIN.id, slug: 'prueba', payment_plan: 'responde', payment_status: 'paid', payment_date: now, payment_method: 'Prueba desarrollo', is_active: true },
      { id: 'c', user_id: BUYER.id, slug: 'borrador', payment_plan: 'asiste', payment_status: 'pending', is_active: false },
    ],
    account_payments: [
      pay({ provider_id: 'ap-1', amount: 1000, raw: { payment: { id: 'mp-9' } } }),
      pay({ provider_id: 'mp-9', amount: 1000 }), // el mismo cobro avisado dos veces
      pay({ provider_id: 'pp-1', provider: 'paypal', currency: 'USD', status: 'completed', amount: 39 }),
      pay({ provider_id: 'pp-2', provider: 'paypal', currency: 'USD', status: 'refunded', amount: 9 }),
      pay({ provider_id: 'sub', kind: 'subscription_status', status: 'authorized', amount: 999999 }),
      pay({ provider_id: 'dev', provider: 'dev', kind: 'dev_checkout', amount: 0 }),
    ],
    web_visits: [{ day: new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), path: '/', source: 'google.com', device: 'celular', views: 5, visits: 3 }],
  });
});

const get = async (url, token) => {
  const res = await fetch(base + url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  return { status: res.status, body: await res.json() };
};

test('el panel exige sesión, cuenta de la lista y un ingreso que verificó el email', async () => {
  assert.equal((await get('/api/admin/stats')).status, 401);
  assert.equal((await get('/api/admin/stats', generateToken(BUYER, { verified: true }))).status, 404);
  const weak = await get('/api/admin/stats', generateToken(ADMIN));
  assert.equal(weak.status, 403);
  assert.equal(weak.body.code, 'NEEDS_VERIFIED_LOGIN');
  // Un token que miente el email no sirve: manda el de la base.
  const lie = jwt.sign({ id: BUYER.id, email: ADMIN.email, ev: true }, process.env.JWT_SECRET);
  assert.equal((await get('/api/admin/stats', lie)).status, 404);
  assert.equal((await get('/api/admin/me', generateToken(ADMIN, { verified: true }))).status, 200);
});

test('sin ADMIN_EMAILS nadie entra', async () => {
  delete process.env.ADMIN_EMAILS;
  try { assert.equal((await get('/api/admin/me', generateToken(ADMIN, { verified: true }))).status, 404); }
  finally { process.env.ADMIN_EMAILS = ADMIN.email; }
});

test('estadísticas: cobros sin duplicar, monedas separadas y sin ventas de prueba', async () => {
  const { status, body } = await get('/api/admin/stats?days=7', generateToken(ADMIN, { verified: true }));
  assert.equal(status, 200);
  const d = body.data;
  const by = Object.fromEntries(d.money.map((m) => [m.currency, m]));
  assert.equal(by.ARS.period, 1000);
  assert.equal(by.USD.period, 30);
  assert.equal(by.USD.refunds, 9);
  assert.equal(d.sales.active, 1);
  assert.equal(d.sales.unpaid, 1);
  assert.deepEqual(d.customers.map((c) => c.email), [BUYER.email]);
  assert.equal(d.visits.total, 3);
  assert.equal(d.visits.views, 5);
  assert.deepEqual(d.visits.sources, [{ name: 'google.com', count: 3 }]);
  assert.equal(d.visits.daily.length, 7);
});

test('visitas: guarda solo datos agregados y descarta rutas raras', async () => {
  const seen = [];
  fake.onRpc('track_visit', (args) => { seen.push(args); return { error: null }; });
  const send = (body) => fetch(base + '/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await send({ path: '/myia-plans.html', source: 'google.com', device: 'celular', first: true })).status, 204);
  await send({ path: '/admin.html', first: true });
  await send({ path: '/x?email=a@b.com', first: true });
  await send({ path: '/', source: 'google.com', first: false });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(seen.length, 2);
  assert.equal(seen[0].p_new, 1);
  assert.equal(seen[1].p_source, '', 'el origen solo se anota al empezar la visita');
});

const SALE = { provider: 'mercadopago', kind: 'subscription', saleId: 'pre-1', userId: BUYER.id, planId: 'responde', billingType: 'monthly', amount: 49000, currency: 'ARS', business: 'ferreteria' };

test('aviso de venta: un solo correo al dueño, con la cuenta donde queda la plata', async () => {
  await notifySale(SALE);
  await notifySale(SALE);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to[0].email, ADMIN.email);
  for (const text of ['cliente@test.com', 'Mercado Pago', 'alias.de.prueba', 'pre-1']) assert.ok(mails[0].htmlContent.includes(text), text);
});

test('aviso de venta: si el correo falla, el reintento vuelve a avisar', async () => {
  mailFails = true;
  await notifySale(SALE);
  mailFails = false;
  await notifySale(SALE);
  assert.equal(mails.length, 1);
});
