// Tests de la API de ChatWith: autorización, cobros y chat.
// Sin red ni base real: Supabase en memoria y axios simulado.
// Ejecutar: cd backend && npm test

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.N8N_WEBHOOK_SECRET = 'test-n8n-secret';
process.env.MP_ACCESS_TOKEN = 'TEST-mp';
process.env.MP_WEBHOOK_SECRET = 'test-mp-webhook';
process.env.APP_URL = 'https://app.test';
process.env.SUPABASE_URL = 'http://fake';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake';
process.env.WEBHOOK_RESPONDE = 'https://n8n.test/responde';
process.env.WEBHOOK_ASISTE = 'https://n8n.test/asiste';
process.env.WEBHOOK_AUTOMATIZA = 'https://n8n.test/automatiza';
process.env.ALLOWED_ORIGINS = 'https://app.test';

const { createFakeSupabase } = require('./helpers/fakeSupabase');
let fake = createFakeSupabase();
const supabaseProxy = new Proxy({}, { get: (_, k) => (typeof fake[k] === 'function' ? fake[k].bind(fake) : fake[k]) });
const supaPath = require.resolve('@supabase/supabase-js', { paths: [path.join(__dirname, '..')] });
require.cache[supaPath] = { id: supaPath, filename: supaPath, loaded: true, exports: { createClient: () => supabaseProxy } };

const axios = require('axios');
const jwt = require('jsonwebtoken');
const app = require('../server');

const USER_A = { id: '11111111-1111-4111-8111-111111111111', email: 'a@test.com' };
const USER_B = { id: '22222222-2222-4222-8222-222222222222', email: 'b@test.com' };
const PAGE_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const tokenFor = (u) => jwt.sign({ id: u.id, email: u.email }, process.env.JWT_SECRET, { expiresIn: '1h' });

let server, base, calls;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

beforeEach(() => {
  require('../lib/aiGuard')._reset();
  const now = new Date();
  fake = createFakeSupabase({
    users: [{ id: USER_A.id, email: USER_A.email }, { id: USER_B.id, email: USER_B.email }],
    myia_users: [{ id: USER_A.id, email: USER_A.email }, { id: USER_B.id, email: USER_B.email }],
    myia_coworkers: [],
    myia_page_config: [{
      id: PAGE_A, user_id: USER_A.id, slug: 'responde-cafe', business_name: 'Café', system_prompt: 'SECRETO',
      payment_plan: 'asiste', plan: 'asiste', payment_status: 'paid', is_active: true,
      messages_limit: 1000, messages_used_this_month: 5, current_month: now.getMonth() + 1, current_year: now.getFullYear(),
      subscription_id: 'pre-1', subscription_status: 'authorized', sheets_database_url_post: 'https://script.google.com/x',
    }],
    user_google_tokens: [{ user_id: USER_A.id, access_token: 'ya29.fake', refresh_token: '1//fake', email: 'a@test.com', expires_at: new Date(Date.now() + 3600e3).toISOString(), updated_at: now.toISOString() }],
  });
  calls = [];
  axios.post = async (url, body, opts) => {
    calls.push({ method: 'post', url, body, opts });
    if (url.includes('api.mercadopago.com/preapproval')) return { data: { id: 'pre-new', status: 'pending', init_point: 'https://mp.test/checkout' } };
    if (url.startsWith('https://n8n.test/')) return { data: { response: 'hola!' } };
    return { data: {} };
  };
  axios.get = async (url) => {
    calls.push({ method: 'get', url });
    if (url.includes('/preapproval/')) return { data: { id: url.split('/').pop(), status: 'authorized', external_reference: global.__nextExternalRef || PAGE_A, auto_recurring: { transaction_amount: 49000 } } };
    return { data: {} };
  };
  axios.put = async (url, body) => { calls.push({ method: 'put', url, body }); return { data: { status: 'cancelled' } }; };
});

async function api(method, url, { token, body, headers = {} } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* html */ }
  return { status: res.status, body: json };
}

test('acceso anticipado: valida la clave del servidor y no la expone', async () => {
  delete process.env.EARLY_ACCESS_CODE;
  assert.equal((await api('POST', '/api/myia/early-access', { body: { code: 'x' } })).status, 401);
  assert.equal((await api('POST', '/api/myia/early-access', { body: { code: 'chatwith-ce28ee-87ee' } })).status, 200, 'clave por defecto');
  process.env.EARLY_ACCESS_CODE = 'Lanzamiento2026';
  assert.equal((await api('POST', '/api/myia/early-access', { body: { code: 'otra' } })).status, 401);
  assert.equal((await api('POST', '/api/myia/early-access', { body: {} })).status, 401);
  const ok = await api('POST', '/api/myia/early-access', { body: { code: ' lanzamiento2026 ' } });
  assert.equal(ok.status, 200);
  assert.ok(!JSON.stringify(ok.body).includes('Lanzamiento2026'));
  delete process.env.EARLY_ACCESS_CODE;
});

// ------------------------------------------------------------ imágenes del asistente

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const pngUrl = `data:image/png;base64,${PNG_1PX}`;

test('imágenes: subir exige sesión y solo acepta imágenes reales', async () => {
  assert.equal((await api('POST', '/api/myia/images', { body: { dataUrl: pngUrl, name: 'logo' } })).status, 401);
  const t = tokenFor(USER_A);
  assert.equal((await api('POST', '/api/myia/images', { token: t, body: { dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', name: 'logo' } })).body.code, 'INVALID_IMAGE');
  const fake = 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64');
  assert.equal((await api('POST', '/api/myia/images', { token: t, body: { dataUrl: fake, name: 'logo' } })).body.code, 'INVALID_IMAGE', 'se mira el contenido, no lo que dice el navegador');
  assert.equal((await api('POST', '/api/myia/images', { token: t, body: { dataUrl: pngUrl, name: '!!!' } })).body.code, 'INVALID_NAME');
});

test('imágenes: se suben varias, se sirven públicas y solo el dueño las borra', async () => {
  const t = tokenFor(USER_A);
  const a = await api('POST', '/api/myia/images', { token: t, body: { dataUrl: pngUrl, name: 'Logo Empresa', description: 'Logo oficial' } });
  assert.equal(a.status, 201);
  assert.equal(a.body.data.name, 'logo_empresa');
  const b = await api('POST', '/api/myia/images', { token: t, body: { dataUrl: pngUrl, name: 'menu' } });
  assert.equal(b.status, 201, 'después de subir una se puede subir otra');
  const img = await fetch(`${base}/api/myia/images/${a.body.data.id}`);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await fetch(`${base}/api/myia/images/no-es-un-uuid`)).status, 404);
  await api('DELETE', `/api/myia/images/${a.body.data.id}`, { token: tokenFor(USER_B) });
  assert.equal((await fetch(`${base}/api/myia/images/${a.body.data.id}`)).status, 200, 'otro usuario no puede borrarla');
  await api('DELETE', `/api/myia/images/${a.body.data.id}`, { token: t });
  assert.equal((await fetch(`${base}/api/myia/images/${a.body.data.id}`)).status, 404);
});

test('imágenes: el asistente recibe solo las que entran en su plan', async () => {
  const { imagesPrompt, imageLimit } = require('../lib/images');
  const list = Array.from({ length: 12 }, (_, i) => ({ id: crypto.randomUUID(), name: `img${i}`, description: 'x' }));
  assert.equal(imageLimit('intelligence'), 15);
  assert.equal(imageLimit('automatiza'), 10);
  assert.equal(imagesPrompt(list, 'responde'), '');
  const count = (txt) => txt.split('\n').filter((l) => l.startsWith('- ')).length;
  assert.equal(count(imagesPrompt(list, 'automatiza')), 10);
  assert.equal(count(imagesPrompt(list, 'intelligence')), 12);
  assert.ok(imagesPrompt(list, 'automatiza').includes('![img0](https://crysantem-backend.onrender.com/api/myia/images/'));
});

// ------------------------------------------------------------ Google: planilla del cliente

const SID = '1AbCdeFGhIJkLmNopQRsTuvWXyz1234567890';
function fakeGoogle({ scope = 'openid https://www.googleapis.com/auth/drive.file', sheetsStatus = 200 } = {}) {
  axios.get = async (url, opts) => {
    calls.push({ method: 'get', url, opts });
    if (url.startsWith('https://oauth2.googleapis.com/tokeninfo')) return { data: { scope } };
    if (url.startsWith('https://sheets.googleapis.com/v4/spreadsheets/')) {
      if (sheetsStatus !== 200) { const e = new Error('x'); e.response = { status: sheetsStatus, data: {} }; throw e; }
      return { data: { properties: { title: 'Mi planilla' }, spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${SID}/edit`, sheets: [{ properties: { title: 'Clientes' } }, { properties: { title: 'Otra' } }] } };
    }
    return { data: {} };
  };
  const prev = axios.post;
  axios.post = async (url, body, opts) => {
    if (url === 'https://sheets.googleapis.com/v4/spreadsheets') { calls.push({ method: 'post', url, body, opts }); return { data: { spreadsheetId: SID, spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${SID}/edit` } }; }
    return prev(url, body, opts);
  };
}

test('Google: las rutas de planilla exigen sesión', async () => {
  for (const [m, u] of [['GET', '/api/myia/google/status'], ['POST', '/api/myia/google/sheets/create'], ['GET', `/api/myia/google/sheets/${SID}/info`], ['GET', '/api/myia/google/picker']]) {
    assert.equal((await api(m, u, { body: m === 'POST' ? {} : undefined })).status, 401, `${m} ${u}`);
  }
});

test('Google: el estado refleja los permisos reales y quien no conectó figura sin conectar', async () => {
  fakeGoogle();
  const a = await api('GET', '/api/myia/google/status', { token: tokenFor(USER_A) });
  assert.equal(a.status, 200);
  assert.deepEqual({ c: a.body.data.connected, s: a.body.data.sheets, d: a.body.data.drive, cal: a.body.data.calendar }, { c: true, s: true, d: true, cal: false });
  const b = await api('GET', '/api/myia/google/status', { token: tokenFor(USER_B) });
  assert.equal(b.body.data.connected, false);
  fakeGoogle({ scope: 'openid email' }); // destildó Drive en la pantalla de Google
  assert.equal((await api('GET', '/api/myia/google/status', { token: tokenFor(USER_A) })).body.data.sheets, false);
});

test('Google: crear la planilla arma las pestañas y las URLs que usa n8n', async () => {
  fakeGoogle();
  const r = await api('POST', '/api/myia/google/sheets/create', { token: tokenFor(USER_A), body: { title: 'Café Luna', extra: 1 } });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.id, SID);
  assert.equal(r.body.data.database.tab, 'Base de datos');
  assert.ok(r.body.data.database.urlGet.includes(`/${SID}/values/Base%20de%20datos?valueRenderOption=FORMATTED_VALUE`));
  assert.ok(r.body.data.database.urlPost.includes(':append?valueInputOption=USER_ENTERED'));
  assert.equal(r.body.data.extras.length, 1);
  assert.equal(r.body.data.extras[0].tab, 'Servicios y precios');
  const sent = calls.find((c) => c.url === 'https://sheets.googleapis.com/v4/spreadsheets');
  assert.equal(sent.body.properties.title, 'Café Luna');
  assert.equal(sent.body.sheets.length, 3);
  assert.equal(sent.opts.headers.Authorization, 'Bearer ya29.fake');
  fakeGoogle({ scope: 'openid email' });
  assert.equal((await api('POST', '/api/myia/google/sheets/create', { token: tokenFor(USER_A), body: {} })).body.code, 'MISSING_SCOPE');
  assert.equal((await api('POST', '/api/myia/google/sheets/create', { token: tokenFor(USER_B), body: {} })).body.code, 'GOOGLE_NOT_CONNECTED');
});

test('Google: validar una planilla devuelve su primera pestaña y rechaza las que no puede abrir', async () => {
  fakeGoogle();
  const ok = await api('GET', `/api/myia/google/sheets/${SID}/info`, { token: tokenFor(USER_A) });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.database.tab, 'Clientes');
  assert.deepEqual(ok.body.data.tabs, ['Clientes', 'Otra']);
  assert.equal((await api('GET', '/api/myia/google/sheets/../../x/info', { token: tokenFor(USER_A) })).status, 404);
  assert.equal((await api('GET', '/api/myia/google/sheets/corto/info', { token: tokenFor(USER_A) })).body.code, 'INVALID_SHEET_ID');
  fakeGoogle({ sheetsStatus: 404 });
  const no = await api('GET', `/api/myia/google/sheets/${SID}/info`, { token: tokenFor(USER_A) });
  assert.equal(no.status, 404);
  assert.equal(no.body.code, 'SHEET_NOT_ACCESSIBLE');
});

test('Google: el selector solo se habilita con las claves en el servidor', async () => {
  fakeGoogle();
  delete process.env.GOOGLE_PICKER_API_KEY; delete process.env.GOOGLE_PROJECT_NUMBER;
  assert.equal((await api('GET', '/api/myia/google/picker', { token: tokenFor(USER_A) })).body.code, 'PICKER_NOT_CONFIGURED');
  process.env.GOOGLE_PICKER_API_KEY = 'AIza-test'; process.env.GOOGLE_PROJECT_NUMBER = '123456';
  const r = await api('GET', '/api/myia/google/picker', { token: tokenFor(USER_A) });
  assert.equal(r.status, 200);
  assert.deepEqual({ k: r.body.data.apiKey, a: r.body.data.appId, t: r.body.data.accessToken }, { k: 'AIza-test', a: '123456', t: 'ya29.fake' });
  delete process.env.GOOGLE_PICKER_API_KEY; delete process.env.GOOGLE_PROJECT_NUMBER;
});

// ------------------------------------------------------------ autorización (S1)

test('las rutas privadas exigen sesión', async () => {
  for (const [m, u] of [['GET', `/api/myia/user-apps/${USER_A.id}`], ['GET', `/api/myia/config-by-id/${PAGE_A}`], ['DELETE', `/api/myia/delete/${PAGE_A}`], ['POST', `/api/myia/edit-page/${PAGE_A}`], ['POST', '/api/myia/config'], ['POST', '/api/myia/create-subscription']]) {
    const r = await api(m, u, { body: m === 'GET' || m === 'DELETE' ? undefined : {} });
    assert.equal(r.status, 401, `${m} ${u}`);
  }
});

test('un usuario no puede ver, editar ni borrar la página de otro', async () => {
  const tB = tokenFor(USER_B);
  assert.equal((await api('GET', `/api/myia/config-by-id/${PAGE_A}`, { token: tB })).status, 404);
  assert.equal((await api('POST', `/api/myia/edit-page/${PAGE_A}`, { token: tB, body: { business_name: 'hack' } })).status, 404);
  assert.equal((await api('DELETE', `/api/myia/delete/${PAGE_A}`, { token: tB })).status, 404);
  assert.equal((await api('POST', `/api/myia/subscription-sync/${PAGE_A}`, { token: tB })).status, 404);
  const apps = await api('GET', `/api/myia/user-apps/${USER_A.id}`, { token: tB });
  assert.equal(apps.status, 200);
  assert.equal(apps.body.data.length, 0, 'user-apps ignora el userId de la URL');
  assert.equal(fake.db.myia_page_config[0].business_name, 'Café');
});

test('edit-page ignora campos protegidos (límites, pago, dueño)', async () => {
  const r = await api('POST', `/api/myia/edit-page/${PAGE_A}`, {
    token: tokenFor(USER_A),
    body: { business_name: 'Café Alma', messages_limit: 999999, is_active: true, user_id: USER_B.id, payment_status: 'paid', payment_plan: 'automatiza' },
  });
  assert.equal(r.status, 200);
  const p = fake.db.myia_page_config[0];
  assert.equal(p.business_name, 'Café Alma');
  assert.equal(p.messages_limit, 1000);
  assert.equal(p.user_id, USER_A.id);
  assert.equal(p.payment_plan, 'asiste');
});

test('/config crea la página inactiva y pendiente aunque el cliente mande "pagado"', async () => {
  const r = await api('POST', '/api/myia/config', {
    token: tokenFor(USER_B),
    body: { config: { slug: 'asiste-tienda', business_name: 'Tienda', payment_plan: 'asiste', payment_status: 'paid', is_active: true, messages_limit: 999999 } },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.is_active, false);
  assert.equal(r.body.data.payment_status, 'pending');
  assert.equal(r.body.data.messages_limit, 2500);
  assert.equal(r.body.data.user_id, USER_B.id);
});

test('/config rechaza slugs inválidos o tomados', async () => {
  const t = tokenFor(USER_B);
  assert.equal((await api('POST', '/api/myia/config', { token: t, body: { config: { slug: 'Hola Mundo!' } } })).status, 400);
  assert.equal((await api('POST', '/api/myia/config', { token: t, body: { config: { slug: 'responde-cafe' } } })).status, 409);
});

test('coworker verificado en el servidor queda activo gratis en Responde', async () => {
  fake.db.myia_coworkers.push({ email: USER_B.email, is_active: true });
  const r = await api('POST', '/api/myia/config', { token: tokenFor(USER_B), body: { config: { slug: 'responde-demo', payment_plan: 'automatiza' } } });
  assert.equal(r.body.data.is_active, true);
  assert.equal(r.body.data.payment_plan, 'responde');
  assert.equal(r.body.data.payment_method, 'Coworker Free');
});

test('las rutas peligrosas viejas ya no existen', async () => {
  assert.equal((await api('POST', `/api/myia/mark-as-paid/${PAGE_A}`, { body: {} })).status, 404);
  assert.equal((await api('GET', '/api/myia/debug-logs')).status, 404);
});

test('get-google-tokens exige el secreto interno de n8n', async () => {
  assert.equal((await api('POST', '/api/myia/get-google-tokens', { body: { userId: USER_A.id } })).status, 401);
  assert.equal((await api('POST', '/internal/n8n/get-google-tokens', { body: { userId: USER_A.id } })).status, 401);
  const ok = await api('POST', '/api/myia/get-google-tokens', { body: { userId: USER_A.id }, headers: { 'X-Internal-Secret': 'test-n8n-secret' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.access_token, 'ya29.fake');
  assert.equal(ok.body.data.refresh_token, undefined, 'nunca se devuelve el refresh token');
});

test('config-by-slug no expone datos privados', async () => {
  const r = await api('GET', '/api/myia/config-by-slug/responde-cafe');
  assert.equal(r.status, 200);
  for (const k of ['user_id', 'system_prompt', 'sheets_database_url_post', 'subscription_id']) assert.equal(r.body.data[k], undefined, k);
});

test('render escapa el HTML de la configuración y no incrusta el dueño', async () => {
  fake.db.myia_page_config[0].business_name = '<img src=x onerror=alert(1)>';
  const res = await fetch(`${base}/api/myia/render/responde-cafe`);
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.ok(!html.includes('<img src=x onerror'), 'el nombre se escapa');
  assert.ok(html.includes('&lt;img src=x onerror'));
  assert.ok(!html.includes(USER_A.id), 'no incluye el user_id del dueño');
  assert.ok(!html.includes('SECRETO'), 'no incluye el system prompt');
});

// ------------------------------------------------------------ chat (S1.8 / S3.1)

test('chat usa el plan de la base, firma el body y manda el dueño como userId', async () => {
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola', plan: 'automatiza', userId: USER_B.id } });
  assert.equal(r.status, 200);
  assert.equal(r.body.response, 'hola!');
  const call = calls.find((c) => c.url.startsWith('https://n8n.test/'));
  assert.equal(call.url, 'https://n8n.test/asiste');
  const sent = JSON.parse(call.body);
  assert.equal(sent.userId, USER_A.id);
  const expected = crypto.createHmac('sha256', 'test-n8n-secret').update(call.opts.headers['X-Webhook-Timestamp'] + call.body).digest('hex');
  assert.equal(call.opts.headers['X-Webhook-Signature'], expected);
  assert.equal(fake.db.myia_page_config[0].messages_used_this_month, 6);
});

test('chat bloquea páginas inactivas y cupos agotados', async () => {
  fake.db.myia_page_config[0].is_active = false;
  assert.equal((await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } })).body.code, 'BOT_SUSPENDED');
  fake.db.myia_page_config[0].is_active = true;
  fake.db.myia_page_config[0].messages_used_this_month = 1000;
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
  assert.equal(r.status, 429);
  assert.equal(r.body.code, 'MESSAGE_LIMIT_REACHED');
});

test('si n8n falla, el mensaje no se descuenta del cupo', async () => {
  axios.post = async () => { const e = new Error('down'); e.code = 'ECONNREFUSED'; throw e; };
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
  assert.equal(r.status, 502);
  assert.equal(fake.db.myia_page_config[0].messages_used_this_month, 5);
});

test('chat usa la función SQL atómica cuando existe', async () => {
  fake.onRpc('consume_page_message', async () => ({ data: [{ allowed: true, used: 42, msg_limit: 1000 }], error: null }));
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
  assert.equal(r.body.messages_used, 42);
});

// ------------------------------------------------------------ cobros (S2)

test('create-subscription crea un borrador del usuario y cobra el anual en un pago', async () => {
  const r = await api('POST', '/api/myia/create-subscription', { token: tokenFor(USER_B), body: { plan: 'responde', billingType: 'annual', payerEmail: 'b@test.com' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.initPoint, 'https://mp.test/checkout');
  const draft = fake.db.myia_page_config.find((p) => p.id === r.body.pageId);
  assert.equal(draft.user_id, USER_B.id);
  assert.equal(draft.is_active, false);
  assert.equal(draft.subscription_id, 'pre-new');
  const mpCall = calls.find((c) => c.url.endsWith('/preapproval'));
  assert.equal(mpCall.body.external_reference, r.body.pageId);
  assert.equal(mpCall.body.auto_recurring.frequency, 12);
  assert.equal(mpCall.body.auto_recurring.transaction_amount, 490000);
});

test('Intelligence se compra por checkout con el precio del servidor', async () => {
  const r = await api('POST', '/api/myia/create-subscription', { token: tokenFor(USER_B), body: { plan: 'intelligence', payerEmail: 'b@test.com' } });
  assert.equal(r.status, 200);
  const mpCall = calls.find((c) => c.url.includes('/preapproval'));
  assert.equal(mpCall.body.auto_recurring.transaction_amount, 159000);
});

test('un plan inexistente no se puede comprar', async () => {
  const r = await api('POST', '/api/myia/create-subscription', { token: tokenFor(USER_B), body: { plan: 'enterprise', payerEmail: 'b@test.com' } });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'INVALID_PLAN');
});

function signMp(id, ts = '1700000000', requestId = 'req-1') {
  const v1 = crypto.createHmac('sha256', 'test-mp-webhook').update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex');
  return { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId };
}

test('webhook (formato v2) activa la página desde la API de MP, no desde el body', async () => {
  const create = await api('POST', '/api/myia/create-subscription', { token: tokenFor(USER_B), body: { plan: 'asiste', billingType: 'monthly', payerEmail: 'b@test.com' } });
  global.__nextExternalRef = create.body.pageId;
  const r = await api('POST', '/api/myia/mercadopago-webhook', { body: { type: 'subscription_preapproval', data: { id: 'pre-new' } }, headers: signMp('pre-new') });
  global.__nextExternalRef = undefined;
  assert.equal(r.status, 200);
  const page = fake.db.myia_page_config.find((p) => p.id === create.body.pageId);
  assert.equal(page.is_active, true);
  assert.equal(page.payment_status, 'paid');
  assert.equal(page.messages_limit, 2500);
});

test('webhook con firma inválida se rechaza', async () => {
  const r = await api('POST', '/api/myia/mercadopago-webhook', { body: { type: 'subscription_preapproval', data: { id: 'pre-1' } }, headers: { 'x-signature': 'ts=1,v1=deadbeef', 'x-request-id': 'r' } });
  assert.equal(r.status, 401);
});

test('webhook IPN viejo (topic/resource) también se procesa', async () => {
  fake.db.myia_page_config[0].is_active = false;
  fake.db.myia_page_config[0].payment_status = 'unpaid';
  const r = await api('POST', '/api/myia/mercadopago-webhook', { body: { topic: 'preapproval', resource: 'https://api.mercadopago.com/preapproval/pre-1' } });
  assert.equal(r.status, 200);
  assert.equal(fake.db.myia_page_config[0].is_active, true);
});

test('borrar una página cancela su suscripción en MP', async () => {
  const r = await api('DELETE', `/api/myia/delete/${PAGE_A}`, { token: tokenFor(USER_A) });
  assert.equal(r.status, 200);
  assert.ok(calls.some((c) => c.method === 'put' && c.url.endsWith('/preapproval/pre-1') && c.body.status === 'cancelled'));
  assert.equal(fake.db.myia_page_config.length, 0);
});

test('GET /plans expone los planes desde una única fuente', async () => {
  const r = await api('GET', '/api/myia/plans');
  const asiste = r.body.data.find((p) => p.id === 'asiste');
  assert.equal(asiste.monthly, 79000);
  assert.equal(asiste.annualTotal, 790000);
  const intel = r.body.data.find((p) => p.id === 'intelligence');
  const auto = r.body.data.find((p) => p.id === 'automatiza');
  assert.equal(intel.purchasable, true);
  assert.equal(intel.featured, true);
  // Señuelo: Automatiza cuesta casi lo mismo pero sale mucho más caro por mensaje.
  assert.ok(intel.monthly - auto.monthly <= 20000);
  assert.ok(intel.perMessage < auto.perMessage / 1.5);
});

test('Paula: devuelve el texto aunque n8n lo mande como { output }', async () => {
  process.env.WEBHOOK_PAULA = 'https://n8n.test/paula';
  try {
    axios.post = async () => ({ data: { output: "String('Hola, soy Paula')" } });
    const r = await api('POST', '/api/myia/paula-chat', { body: { message: 'hola' } });
    assert.equal(r.body.response, "String('Hola, soy Paula')");
    axios.post = async () => ({ data: '' });
    assert.equal((await api('POST', '/api/myia/paula-chat', { body: { message: 'hola' } })).status, 502);
  } finally { delete process.env.WEBHOOK_PAULA; }
});

test('edit-page descarta campos que no son columnas en lugar de fallar', async () => {
  fake.setColumns('myia_page_config', [...Object.keys(fake.db.myia_page_config[0]), 'updated_at']);
  const r = await api('POST', `/api/myia/edit-page/${PAGE_A}`, { token: tokenFor(USER_A), body: { business_name: 'Café Nuevo', calendar_id: 'x', folder_id: 'y' } });
  assert.equal(r.status, 200);
  assert.equal(fake.db.myia_page_config[0].business_name, 'Café Nuevo');
  assert.equal(fake.db.myia_page_config[0].calendar_id, undefined);
});

test('si n8n responde vacío, el chat da error claro y no descuenta el mensaje', async () => {
  axios.post = async (url) => (url.startsWith('https://n8n.test/') ? { data: '' } : { data: {} });
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
  assert.equal(r.status, 502);
  assert.equal(r.body.code, 'EMPTY_REPLY');
  assert.equal(fake.db.myia_page_config[0].messages_used_this_month, 5);
});

test('acepta la respuesta de n8n como { output } (Respond to Webhook)', async () => {
  axios.post = async (url) => (url.startsWith('https://n8n.test/') ? { data: { output: 'Hola, soy el asistente' } } : { data: {} });
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
  assert.equal(r.body.response, 'Hola, soy el asistente');
});

test('cada visitante tiene su propia conversación en n8n', async () => {
  const sessions = [];
  axios.post = async (url, body) => { if (url.startsWith('https://n8n.test/')) sessions.push(JSON.parse(body).sessionId); return { data: { output: 'ok' } }; };
  await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' }, headers: { 'User-Agent': 'navegador-1' } });
  await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' }, headers: { 'User-Agent': 'navegador-2' } });
  await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola', sessionId: 'sesion-propia-123' } });
  assert.notEqual(sessions[0], sessions[1]);
  assert.equal(sessions[2], 'sesion-propia-123');
});

test('el secreto interno tolera espacios y saltos de línea al copiarlo', async () => {
  const r = await api('POST', '/api/myia/get-google-tokens', { body: { userId: USER_A.id }, headers: { 'X-Internal-Secret': '  test-n8n-secret  ' } });
  assert.equal(r.status, 200);
  const bad = await api('POST', '/api/myia/get-google-tokens', { body: { userId: USER_A.id }, headers: { 'X-Internal-Secret': 'otro' } });
  assert.equal(bad.status, 401);
});

// ------------------------------------------------------------ historial de pagos y prueba de desarrollo

test('crear suscripción y su activación quedan en el historial de la cuenta', async () => {
  const create = await api('POST', '/api/myia/create-subscription', { token: tokenFor(USER_B), body: { plan: 'asiste', billingType: 'monthly', payerEmail: 'b@test.com' } });
  global.__nextExternalRef = create.body.pageId;
  await api('POST', '/api/myia/mercadopago-webhook', { body: { type: 'subscription_preapproval', data: { id: 'pre-new' } }, headers: signMp('pre-new') });
  global.__nextExternalRef = undefined;
  const r = await api('GET', '/api/myia/payments', { token: tokenFor(USER_B) });
  assert.equal(r.status, 200);
  const kinds = r.body.data.map((p) => `${p.kind}:${p.status}`).sort();
  assert.deepEqual(kinds, ['subscription_created:pending', 'subscription_status:authorized']);
  assert.ok(r.body.data.every((p) => p.raw === undefined), 'no se expone el raw de MP');
  const other = await api('GET', '/api/myia/payments', { token: tokenFor(USER_A) });
  assert.equal(other.body.data.length, 0, 'cada usuario ve solo sus pagos');
});

test('el historial sobrevive al borrado de la página', async () => {
  fake.db.account_payments = [{ id: 'x1', user_id: USER_A.id, page_id: PAGE_A, kind: 'charge', status: 'approved', provider: 'mercadopago', occurred_at: new Date().toISOString() }];
  await api('DELETE', `/api/myia/delete/${PAGE_A}`, { token: tokenFor(USER_A) });
  const r = await api('GET', '/api/myia/payments', { token: tokenFor(USER_A) });
  assert.equal(r.body.data.length, 1);
});

test('prueba de desarrollo: solo cuentas habilitadas, activa la página y queda registrada', async () => {
  const denied = await api('POST', '/api/myia/dev-checkout', { token: tokenFor(USER_B), body: { plan: 'asiste' } });
  assert.equal(denied.status, 403);
  assert.equal((await api('GET', '/api/myia/dev-checkout/status', { token: tokenFor(USER_B) })).body.enabled, false);

  fake.db.myia_coworkers.push({ email: USER_B.email, is_active: true });
  assert.equal((await api('GET', '/api/myia/dev-checkout/status', { token: tokenFor(USER_B) })).body.enabled, true);
  const ok = await api('POST', '/api/myia/dev-checkout', { token: tokenFor(USER_B), body: { plan: 'automatiza', billingType: 'annual' } });
  assert.equal(ok.status, 200);
  const page = fake.db.myia_page_config.find((p) => p.id === ok.body.pageId);
  assert.equal(page.user_id, USER_B.id);
  assert.equal(page.is_active, true);
  assert.equal(page.payment_method, 'Prueba desarrollo');
  assert.equal(page.messages_limit, 5000);
  const hist = await api('GET', '/api/myia/payments', { token: tokenFor(USER_B) });
  assert.equal(hist.body.data[0].provider, 'dev');
  assert.equal(Number(hist.body.data[0].amount), 0);

  process.env.DEV_CHECKOUT_ENABLED = 'false';
  assert.equal((await api('POST', '/api/myia/dev-checkout', { token: tokenFor(USER_B), body: { plan: 'asiste' } })).status, 403);
  delete process.env.DEV_CHECKOUT_ENABLED;
});

test('el login con Google solo vuelve a orígenes propios', () => {
  const { isAllowedRedirect } = require('../controllers/authController');
  assert.equal(isAllowedRedirect('https://app.test/ingresar.html?next=x'), true);
  assert.equal(isAllowedRedirect('https://evil.example/robar'), false);
  assert.equal(isAllowedRedirect('javascript:alert(1)'), false);
  assert.equal(isAllowedRedirect('asiste'), false);
});

// ------------------------------------------------------------ respaldo y panel del asistente

test('si el workflow del plan responde vacío, usa el de respaldo y no falla', async () => {
  process.env.WEBHOOK_FALLBACK = 'https://n8n.test/fallback';
  try {
    const urls = [];
    axios.post = async (url) => { urls.push(url); return url.endsWith('/asiste') ? { data: '' } : { data: { output: 'respuesta de respaldo' } }; };
    const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.response, 'respuesta de respaldo');
    assert.deepEqual(urls, ['https://n8n.test/asiste', 'https://n8n.test/fallback']);
  } finally { delete process.env.WEBHOOK_FALLBACK; }
});

test('el chat guarda pregunta y respuesta para el panel', async () => {
  await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: '¿Qué horarios tienen?', sessionId: 'visitante-1' } });
  await new Promise((r) => setTimeout(r, 20));
  const logs = fake.db.myia_message_logs || [];
  assert.equal(logs.length, 2);
  assert.deepEqual(logs.map((l) => l.message_type), ['user', 'ai']);
  assert.equal(logs[0].message_text, '¿Qué horarios tienen?');
  assert.equal(logs[1].message_text, 'hola!');
  assert.equal(logs[0].user_id, 'visitante-1');
});

test('el panel resume la actividad y solo lo ve el dueño', async () => {
  const at = new Date().toISOString();
  const at2 = new Date(Date.now() - 60000).toISOString();
  fake.db.myia_message_logs = [
    { page_id: PAGE_A, user_id: 's1', message_type: 'user', message_text: '¿Horarios?', created_at: at },
    { page_id: PAGE_A, user_id: 's1', message_type: 'ai', message_text: 'De 9 a 18', response_time_ms: 1200, created_at: at },
    { page_id: PAGE_A, user_id: 's2', message_type: 'user', message_text: 'horarios', created_at: at2 },
    { page_id: PAGE_A, user_id: 's2', message_type: 'ai', message_text: null, response_time_ms: 30000, created_at: at2 },
  ];
  const r = await api('GET', `/api/myia/insights/${PAGE_A}`, { token: tokenFor(USER_A) });
  assert.equal(r.status, 200);
  const d = r.body.data;
  assert.equal(d.totals.questions_30d, 2);
  assert.equal(d.totals.conversations_30d, 2);
  assert.equal(d.totals.unanswered_30d, 1);
  assert.equal(d.totals.avg_response_ms, 1200);
  assert.equal(d.top_questions[0].count, 2, 'agrupa "¿Horarios?" y "horarios"');
  assert.equal(d.page.quota.used, 5);
  assert.equal(d.daily.length, 30);
  assert.ok(!('system_prompt' in d.page));
  const other = await api('GET', `/api/myia/insights/${PAGE_A}`, { token: tokenFor(USER_B) });
  assert.notEqual(other.status, 200);
});

// ------------------------------------------------------------ IA compartida blindada + packs (migración 003)

// Simula las funciones SQL de la migración 003 sobre la base en memoria.
function installCreditRpcs({ cap = 0 } = {}) {
  let globalUsed = 0;
  fake.onRpc('consume_chat_message', async ({ p_page_id }, db) => {
    const p = db.myia_page_config.find((x) => x.id === p_page_id);
    if (cap && globalUsed >= cap) return { data: [{ allowed: false, used: p.messages_used_this_month, msg_limit: p.messages_limit, extra_left: p.extra_messages || 0, source: 'none', reason: 'global_cap' }], error: null };
    if (p.messages_used_this_month < p.messages_limit) { p.messages_used_this_month++; globalUsed++; return { data: [{ allowed: true, used: p.messages_used_this_month, msg_limit: p.messages_limit, extra_left: p.extra_messages || 0, source: 'plan', reason: 'ok' }], error: null }; }
    if ((p.extra_messages || 0) > 0) { p.extra_messages--; globalUsed++; return { data: [{ allowed: true, used: p.messages_used_this_month, msg_limit: p.messages_limit, extra_left: p.extra_messages, source: 'extra', reason: 'ok' }], error: null }; }
    return { data: [{ allowed: false, used: p.messages_used_this_month, msg_limit: p.messages_limit, extra_left: 0, source: 'none', reason: 'page_limit' }], error: null };
  });
  fake.onRpc('refund_chat_message', async ({ p_page_id, p_source }, db) => {
    const p = db.myia_page_config.find((x) => x.id === p_page_id);
    if (p_source === 'extra') p.extra_messages++; else if (p_source === 'plan') p.messages_used_this_month--;
    return { data: null, error: null };
  });
  fake.onRpc('credit_message_pack', async ({ p_purchase_id, p_payment_id }, db) => {
    const c = db.message_credit_purchases.find((x) => x.id === p_purchase_id);
    if (c.credited_at) return { data: [{ credited: false, page_id: c.page_id, messages: c.messages }], error: null };
    Object.assign(c, { credited_at: new Date().toISOString(), status: 'approved', mp_payment_id: p_payment_id });
    const p = db.myia_page_config.find((x) => x.id === c.page_id);
    p.extra_messages = (p.extra_messages || 0) + c.messages;
    return { data: [{ credited: true, page_id: c.page_id, messages: c.messages, extra_after: p.extra_messages }], error: null };
  });
}

test('cuando se termina el cupo del plan, responde con los mensajes extra', async () => {
  installCreditRpcs();
  Object.assign(fake.db.myia_page_config[0], { messages_used_this_month: 1000, extra_messages: 3 });
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
  assert.equal(r.status, 200);
  assert.equal(fake.db.myia_page_config[0].extra_messages, 2);
});

test('si la IA falla, el mensaje vuelve al saldo extra del que salió', async () => {
  installCreditRpcs();
  Object.assign(fake.db.myia_page_config[0], { messages_used_this_month: 1000, extra_messages: 3 });
  axios.post = async () => { const e = new Error('down'); e.code = 'ECONNRESET'; throw e; };
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
  assert.equal(r.status, 502);
  assert.equal(fake.db.myia_page_config[0].extra_messages, 3);
  assert.equal(fake.db.myia_page_config[0].messages_used_this_month, 1000);
});

test('sin cupo ni extra: el visitante ve un aviso sin datos internos', async () => {
  installCreditRpcs();
  Object.assign(fake.db.myia_page_config[0], { messages_used_this_month: 1000, extra_messages: 0 });
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
  assert.equal(r.status, 429);
  assert.equal(r.body.code, 'MESSAGE_LIMIT_REACHED');
  assert.ok(!/1000|mensual/.test(r.body.error));
});

test('el tope global diario corta con un aviso de demanda', async () => {
  installCreditRpcs({ cap: 1 });
  process.env.AI_GLOBAL_DAILY_CAP = '1';
  try {
    assert.equal((await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } })).status, 200);
    const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
    assert.equal(r.status, 503);
    assert.equal(r.body.code, 'AI_BUSY');
  } finally { delete process.env.AI_GLOBAL_DAILY_CAP; }
});

test('un visitante no puede agotar el cupo del negocio', async () => {
  process.env.VISITOR_DAILY_LIMIT = '2';
  try {
    for (let i = 0; i < 2; i++) assert.equal((await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola', sessionId: 'abusador-1' } })).status, 200);
    const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola', sessionId: 'abusador-1' } });
    assert.equal(r.status, 429);
    assert.equal(r.body.code, 'VISITOR_DAILY_LIMIT');
    assert.equal(fake.db.myia_page_config[0].messages_used_this_month, 7, 'el rechazo no consume cupo');
    const other = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola', sessionId: 'cliente-normal' } });
    assert.equal(other.status, 200);
  } finally { delete process.env.VISITOR_DAILY_LIMIT; }
});

test('un workflow que falla seguido se saltea y se va directo al respaldo', async () => {
  process.env.WEBHOOK_FALLBACK = 'https://n8n.test/fallback';
  try {
    const urls = [];
    axios.post = async (url) => { urls.push(url); return url.endsWith('/asiste') ? { data: '' } : { data: { output: 'ok' } }; };
    for (let i = 0; i < 3; i++) await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
    // 2 fallas abren el circuito: el 3er mensaje va primero al respaldo.
    assert.deepEqual(urls, ['https://n8n.test/asiste', 'https://n8n.test/fallback', 'https://n8n.test/asiste', 'https://n8n.test/fallback', 'https://n8n.test/fallback']);
  } finally { delete process.env.WEBHOOK_FALLBACK; }
});

test('avisa al dueño una sola vez al llegar al 80% del cupo', async () => {
  fake.db.myia_page_config[0].messages_used_this_month = 799;
  await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
  await new Promise((r) => setTimeout(r, 20));
  assert.match(fake.db.myia_page_config[0].quota_alert_sent, /^\d{4}-\d{2}:80$/);
});

test('comprar un pack: crea la compra y el link de pago de MP', async () => {
  let pref;
  axios.post = async (url, body) => { if (url.includes('/checkout/preferences')) { pref = body; return { data: { id: 'pref-1', init_point: 'https://mp.test/pack' } }; } return { data: {} }; };
  const r = await api('POST', '/api/myia/credits/checkout', { token: tokenFor(USER_A), body: { pageId: PAGE_A, packId: 'pack_2000' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.initPoint, 'https://mp.test/pack');
  const c = fake.db.message_credit_purchases[0];
  assert.equal(c.messages, 2000);
  assert.equal(c.amount, 59900);
  assert.equal(pref.external_reference, `pack:${c.id}`);
  assert.equal(pref.items[0].unit_price, 59900, 'el precio sale del servidor, no del cliente');
});

test('no se puede comprar un pack para un asistente ajeno ni uno sin plan', async () => {
  const other = await api('POST', '/api/myia/credits/checkout', { token: tokenFor(USER_B), body: { pageId: PAGE_A, packId: 'pack_500' } });
  assert.notEqual(other.status, 200);
  fake.db.myia_page_config[0].payment_status = 'pending';
  const unpaid = await api('POST', '/api/myia/credits/checkout', { token: tokenFor(USER_A), body: { pageId: PAGE_A, packId: 'pack_500' } });
  assert.equal(unpaid.body.code, 'NOT_PAID');
  const badPack = await api('POST', '/api/myia/credits/checkout', { token: tokenFor(USER_A), body: { pageId: PAGE_A, packId: 'gratis' } });
  assert.equal(badPack.body.code, 'INVALID_PACK');
});

test('el webhook acredita el pack una sola vez y lo deja en el historial', async () => {
  installCreditRpcs();
  const PURCHASE = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  fake.db.message_credit_purchases = [{ id: PURCHASE, user_id: USER_A.id, page_id: PAGE_A, pack_id: 'pack_500', messages: 500, amount: 19900, status: 'pending', credited_at: null }];
  axios.get = async (url) => (url.includes('/v1/payments/') ? { data: { id: 987, status: 'approved', external_reference: `pack:${PURCHASE}`, transaction_amount: 19900, currency_id: 'ARS' } } : { data: {} });
  for (let i = 0; i < 2; i++) {
    const r = await api('POST', '/api/myia/mercadopago-webhook', { body: { type: 'payment', data: { id: '987' } } });
    assert.equal(r.status, 200);
  }
  assert.equal(fake.db.myia_page_config[0].extra_messages, 500);
  assert.ok((fake.db.account_payments || []).some((p) => p.kind === 'credit_pack' && p.status === 'approved'));
});

test('un pago menor al precio del pack no acredita mensajes', async () => {
  installCreditRpcs();
  const PURCHASE = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  fake.db.message_credit_purchases = [{ id: PURCHASE, user_id: USER_A.id, page_id: PAGE_A, pack_id: 'pack_5000', messages: 5000, amount: 119900, status: 'pending', credited_at: null }];
  axios.get = async () => ({ data: { id: 1, status: 'approved', external_reference: `pack:${PURCHASE}`, transaction_amount: 10 } });
  await api('POST', '/api/myia/mercadopago-webhook', { body: { type: 'payment', data: { id: '1' } } });
  assert.ok(!fake.db.myia_page_config[0].extra_messages);
});

test('al volver de MP se sincroniza la compra sin esperar al webhook', async () => {
  installCreditRpcs();
  const PURCHASE = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  fake.db.message_credit_purchases = [{ id: PURCHASE, user_id: USER_A.id, page_id: PAGE_A, pack_id: 'pack_500', messages: 500, amount: 19900, status: 'pending', credited_at: null }];
  axios.get = async (url) => (url.includes('/payments/search') ? { data: { results: [{ id: 5, status: 'approved', external_reference: `pack:${PURCHASE}`, transaction_amount: 19900 }] } } : { data: {} });
  const r = await api('POST', `/api/myia/credits/sync/${PURCHASE}`, { token: tokenFor(USER_A) });
  assert.equal(r.body.data.credited, true);
  assert.equal(fake.db.myia_page_config[0].extra_messages, 500);
  const stranger = await api('POST', `/api/myia/credits/sync/${PURCHASE}`, { token: tokenFor(USER_B) });
  assert.equal(stranger.status, 404);
});

// ------------------------------------------------------------ vuelta de Google OAuth

async function callback(qs) {
  const res = await fetch(`${base}/api/auth/google/callback?${qs}`, { redirect: 'manual' });
  return { status: res.status, location: res.headers.get('location') };
}

test('Google: si el usuario cancela, vuelve a la pantalla de origen con un aviso', async () => {
  const r = await callback(`error=access_denied&state=${encodeURIComponent(encodeURIComponent('https://app.test/myia-oauth.html'))}`);
  assert.equal(r.status, 302);
  assert.equal(r.location, 'https://app.test/myia-oauth.html?error=access_denied');
});

test('Google: un state ajeno nunca se usa como destino', async () => {
  const r = await callback(`error=access_denied&state=${encodeURIComponent('https://evil.example/robar')}`);
  assert.equal(r.status, 302);
  assert.ok(r.location.startsWith('https://app.test/'), r.location);
});

test('Google: si falla el canje del código, vuelve a la pantalla de origen', async () => {
  axios.post = async () => { throw new Error('invalid_grant'); };
  const r = await callback(`code=abc&state=${encodeURIComponent(encodeURIComponent('https://app.test/myia-oauth.html'))}`);
  assert.equal(r.status, 302);
  assert.equal(r.location, 'https://app.test/myia-oauth.html?error=auth_failed');
});

// ------------------------------------------------------------ resúmenes automáticos (Auto Gmails)

const autoSummary = require('../lib/autoSummary');
const emailService = require('../services/emailService');

function withSentEmails(fn) {
  const sent = [];
  const orig = emailService.sendAssistantSummary;
  emailService.sendAssistantSummary = async (m) => { sent.push(m); return { success: true }; };
  return Promise.resolve(fn(sent)).finally(() => { emailService.sendAssistantSummary = orig; });
}

test('resumen: arma preguntas, personas, lo más consultado y lo que no supo responder', async () => {
  const t1 = new Date(Date.now() - 3600e3).toISOString();
  const t2 = new Date(Date.now() - 7200e3).toISOString();
  fake.db.myia_message_logs = [
    { page_id: PAGE_A, user_id: 's1', message_type: 'user', message_text: '¿Horarios?', created_at: t1 },
    { page_id: PAGE_A, user_id: 's1', message_type: 'ai', message_text: 'De 9 a 18', created_at: t1 },
    { page_id: PAGE_A, user_id: 's2', message_type: 'user', message_text: 'horarios', created_at: t2 },
    { page_id: PAGE_A, user_id: 's2', message_type: 'ai', message_text: null, created_at: t2 },
  ];
  const d = await autoSummary.buildSummary(fake, { id: PAGE_A }, new Date(Date.now() - 864e5).toISOString());
  assert.equal(d.questions, 2);
  assert.equal(d.people, 2);
  assert.equal(d.top[0].count, 2);
  assert.deepEqual(d.unanswered, ['horarios']);
  assert.equal(d.quota.used, 5);
});

test('programador: manda solo a los asistentes que le toca y nunca de madrugada', async () => {
  fake.onRpc('claim_due_summaries', async () => ({ data: [{ id: PAGE_A, user_id: USER_A.id, business_name: 'Café', slug: 'responde-cafe', summary_frequency: 'daily', summary_email: null, previous_sent_at: null }], error: null }));
  await withSentEmails(async (sent) => {
    const night = await autoSummary.runDue(fake, { appUrl: 'https://app.test', now: new Date('2026-11-10T06:00:00Z') }); // 3 AM AR
    assert.equal(night.skipped, 'fuera de horario');
    const r = await autoSummary.runDue(fake, { appUrl: 'https://app.test', now: new Date('2026-11-10T13:00:00Z') }); // 10 AM AR
    assert.equal(r.results[0].sent, true);
    assert.equal(sent[0].to, USER_A.email, 'sin email propio va al dueño');
    assert.equal(sent[0].period, 'las últimas 24 horas');
    assert.ok(sent[0].panelUrl.includes(PAGE_A));
  });
});

test('configurar resúmenes: solo Intelligence y no se puede poner un email sin verificar', async () => {
  const r = await api('PUT', `/api/myia/pages/${PAGE_A}/summary-settings`, { token: tokenFor(USER_A), body: { frequency: 'daily' } });
  assert.equal(r.body.code, 'PLAN_REQUIRED');
  const off = await api('PUT', `/api/myia/pages/${PAGE_A}/summary-settings`, { token: tokenFor(USER_A), body: { frequency: 'off' } });
  assert.equal(off.status, 200, 'apagar siempre se puede');
  fake.db.myia_page_config[0].payment_plan = 'intelligence';
  const other = await api('PUT', `/api/myia/pages/${PAGE_A}/summary-settings`, { token: tokenFor(USER_A), body: { frequency: 'weekly', email: 'cualquiera@otro.com' } });
  assert.equal(other.body.code, 'EMAIL_NOT_VERIFIED');
  assert.ok(!fake.db.myia_page_config[0].summary_email);
  const own = await api('PUT', `/api/myia/pages/${PAGE_A}/summary-settings`, { token: tokenFor(USER_A), body: { frequency: 'weekly', email: 'A@test.com' } });
  assert.equal(own.status, 200, 'el email de la cuenta no necesita código');
  const stranger = await api('PUT', `/api/myia/pages/${PAGE_A}/summary-settings`, { token: tokenFor(USER_B), body: { frequency: 'off' } });
  assert.notEqual(stranger.status, 200);
});

test('otro email para resúmenes: solo con el código que llega a ese email', async () => {
  fake.db.myia_page_config[0].payment_plan = 'intelligence';
  const codes = [];
  const orig = emailService.sendSummaryEmailCode;
  emailService.sendSummaryEmailCode = async (m) => { codes.push(m); return { success: true }; };
  try {
    const temp = await api('POST', `/api/myia/pages/${PAGE_A}/summary-email/start`, { token: tokenFor(USER_A), body: { email: 'x@mailinator.com' } });
    assert.equal(temp.body.code, 'DISPOSABLE_EMAIL');
    const start = await api('POST', `/api/myia/pages/${PAGE_A}/summary-email/start`, { token: tokenFor(USER_A), body: { email: 'Socio@Negocio.com' } });
    assert.equal(start.status, 200);
    assert.equal(codes[0].to, 'socio@negocio.com');
    assert.ok(!JSON.stringify(fake.db.summary_email_verifications).includes(codes[0].code), 'el código no se guarda en texto plano');
    const wrong = await api('POST', `/api/myia/pages/${PAGE_A}/summary-email/confirm`, { token: tokenFor(USER_A), body: { email: 'socio@negocio.com', code: '000000' } });
    assert.equal(wrong.body.code, 'WRONG_CODE');
    const thief = await api('POST', `/api/myia/pages/${PAGE_A}/summary-email/confirm`, { token: tokenFor(USER_B), body: { email: 'socio@negocio.com', code: codes[0].code } });
    assert.notEqual(thief.status, 200, 'otra cuenta no puede confirmar');
    const ok = await api('POST', `/api/myia/pages/${PAGE_A}/summary-email/confirm`, { token: tokenFor(USER_A), body: { email: 'socio@negocio.com', code: codes[0].code } });
    assert.equal(ok.status, 200);
    assert.equal(fake.db.myia_page_config[0].summary_email, 'socio@negocio.com');
    const reuse = await api('POST', `/api/myia/pages/${PAGE_A}/summary-email/confirm`, { token: tokenFor(USER_A), body: { email: 'socio@negocio.com', code: codes[0].code } });
    assert.equal(reuse.body.code, 'CODE_EXPIRED', 'un código no sirve dos veces');
  } finally { emailService.sendSummaryEmailCode = orig; }
});

test('el código de otro email se bloquea tras 5 intentos fallidos', async () => {
  fake.db.myia_page_config[0].payment_plan = 'intelligence';
  const orig = emailService.sendSummaryEmailCode;
  let code;
  emailService.sendSummaryEmailCode = async (m) => { code = m.code; return { success: true }; };
  try {
    await api('POST', `/api/myia/pages/${PAGE_A}/summary-email/start`, { token: tokenFor(USER_A), body: { email: 'socio@negocio.com' } });
    for (let i = 0; i < 5; i++) await api('POST', `/api/myia/pages/${PAGE_A}/summary-email/confirm`, { token: tokenFor(USER_A), body: { email: 'socio@negocio.com', code: '111111' } });
    const r = await api('POST', `/api/myia/pages/${PAGE_A}/summary-email/confirm`, { token: tokenFor(USER_A), body: { email: 'socio@negocio.com', code } });
    assert.equal(r.body.code, 'TOO_MANY_ATTEMPTS');
  } finally { emailService.sendSummaryEmailCode = orig; }
});

test('registro: rechaza emails temporales y contraseñas cortas', async () => {
  const temp = await api('POST', '/api/auth/register', { body: { name: 'Ana', email: 'ana@yopmail.com', password: 'muy-segura-123' } });
  assert.equal(temp.body.code, 'DISPOSABLE_EMAIL');
  const weak = await api('POST', '/api/auth/register', { body: { name: 'Ana', email: 'ana@gmail.com', password: '123' } });
  assert.equal(weak.body.code, 'WEAK_PASSWORD');
  const code = await api('POST', '/api/auth/email/request-code', { body: { email: 'ana@10minutemail.com' } });
  assert.equal(code.body.code, 'DISPOSABLE_EMAIL');
});

test('resumen de prueba: se manda al email configurado y no se puede repetir enseguida', async () => {
  Object.assign(fake.db.myia_page_config[0], { payment_plan: 'intelligence', summary_frequency: 'weekly', summary_email: 'dueno@cafe.com' });
  await withSentEmails(async (sent) => {
    const r = await api('POST', `/api/myia/pages/${PAGE_A}/summary-test`, { token: tokenFor(USER_A) });
    assert.equal(r.status, 200);
    assert.equal(sent[0].to, 'dueno@cafe.com');
    const again = await api('POST', `/api/myia/pages/${PAGE_A}/summary-test`, { token: tokenFor(USER_A) });
    assert.equal(again.body.code, 'TOO_SOON');
  });
});

// ------------------------------------------------------------ auditoría de seguridad

test('guardar la configuración no puede tocar cupos, saldo extra ni el email de resúmenes', async () => {
  const r = await api('POST', `/api/myia/edit-page/${PAGE_A}`, { token: tokenFor(USER_A), body: {
    business_name: 'Café', extra_messages: 999999, messages_limit: 999999, summary_email: 'atacante@evil.com',
    summary_last_sent_at: '2000-01-01', quota_alert_sent: 'x', is_active: true, payment_status: 'paid',
  } });
  assert.equal(r.status, 200);
  const p = fake.db.myia_page_config[0];
  assert.ok(!p.extra_messages, 'saldo extra intacto');
  assert.equal(p.messages_limit, 1000);
  assert.ok(!p.summary_email);
  assert.ok(!p.quota_alert_sent);
});

test('imágenes del asistente: solo https o subidas; nada de javascript: ni comillas', async () => {
  await api('POST', `/api/myia/edit-page/${PAGE_A}`, { token: tokenFor(USER_A), body: {
    bot_avatar: 'javascript:alert(1)', background_image: 'https://x.com/a.png" onerror="alert(1)', logo_url: 'https://cdn.test/logo.png',
  } });
  const p = fake.db.myia_page_config[0];
  assert.equal(p.bot_avatar, null);
  assert.equal(p.background_image, null);
  assert.equal(p.logo_url, 'https://cdn.test/logo.png');
});

test('las rutas viejas sin login ya no existen', async () => {
  assert.equal((await api('POST', '/api/ai/message', { body: { message: 'hola' } })).status, 404);
  assert.equal((await api('GET', '/api/config')).status, 404);
});

test('la API rechaza cuerpos grandes salvo al guardar el diseño', async () => {
  const big = 'x'.repeat(2 * 1024 * 1024);
  const chat = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: big } });
  assert.equal(chat.status, 413);
  const save = await api('POST', `/api/myia/edit-page/${PAGE_A}`, { token: tokenFor(USER_A), body: { header_subtitle: big } });
  assert.equal(save.status, 200, 'guardar diseño acepta hasta 10 MB');
});

test('el servidor manda la clave de n8n en cada mensaje (si está configurada)', async () => {
  process.env.N8N_WEBHOOK_KEY = 'clave-de-prueba';
  try {
    let hdr;
    axios.post = async (url, body, opts) => { hdr = opts && opts.headers; return { data: { output: 'ok' } }; };
    await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE_A, message: 'hola' } });
    assert.equal(hdr['x-chatwith-key'], 'clave-de-prueba');
  } finally { delete process.env.N8N_WEBHOOK_KEY; }
});

test('Paula tiene tope por visitante', async () => {
  process.env.WEBHOOK_PAULA = 'https://n8n.test/paula';
  process.env.VISITOR_DAILY_LIMIT = '2';
  try {
    axios.post = async () => ({ data: { output: 'hola' } });
    for (let i = 0; i < 2; i++) assert.equal((await api('POST', '/api/myia/paula-chat', { body: { message: 'hola', sessionId: 'visita-123' } })).status, 200);
    const r = await api('POST', '/api/myia/paula-chat', { body: { message: 'hola', sessionId: 'visita-123' } });
    assert.equal(r.body.code, 'VISITOR_DAILY_LIMIT');
  } finally { delete process.env.WEBHOOK_PAULA; delete process.env.VISITOR_DAILY_LIMIT; }
});

test('códigos de ingreso: se guardan cifrados, uno solo vivo y 5 intentos', async () => {
  fake.db.email_verification_codes = [];
  const r1 = await api('POST', '/api/auth/email/request-code', { body: { email: 'Ana@Gmail.com' } });
  assert.equal(r1.status, 200);
  await api('POST', '/api/auth/email/request-code', { body: { email: 'ana@gmail.com' } });
  const rows = fake.db.email_verification_codes;
  assert.equal(rows.length, 2);
  assert.equal(rows.filter((c) => !c.used).length, 1, 'el código anterior se anuló');
  assert.ok(rows.every((c) => /^[a-f0-9]{64}$/.test(c.code)), 'guardados cifrados');
  for (let i = 0; i < 4; i++) {
    const bad = await api('POST', '/api/auth/email/verify-code', { body: { email: 'ana@gmail.com', code: '000000' } });
    assert.equal(bad.status, 400);
  }
  const last = await api('POST', '/api/auth/email/verify-code', { body: { email: 'ana@gmail.com', code: '000000' } });
  assert.equal(last.body.code, 'TOO_MANY_ATTEMPTS');
});

test('ingreso con contraseña: mismo mensaje si la cuenta no existe o no tiene contraseña', async () => {
  const none = await api('POST', '/api/auth/login', { body: { email: 'nadie@gmail.com', password: 'algo-largo' } });
  const google = await api('POST', '/api/auth/login', { body: { email: USER_A.email, password: 'algo-largo' } });
  assert.equal(none.status, 401);
  assert.equal(google.status, 401);
  assert.equal(none.body.error, google.body.error);
  const empty = await api('POST', '/api/auth/login', { body: { email: 'a@b.com' } });
  assert.equal(empty.status, 400, 'sin contraseña no da error 500');
});

// ------------------------------------------------------------ botón de arrepentimiento

test('arrepentimiento: da un código de trámite y avisa a la persona y a Crysantem', async () => {
  const sent = [];
  const a = emailService.sendWithdrawalReceipt, b = emailService.sendWithdrawalNotice;
  emailService.sendWithdrawalReceipt = async (m) => { sent.push(['user', m]); return { success: true }; };
  emailService.sendWithdrawalNotice = async (m) => { sent.push(['team', m]); return { success: true }; };
  try {
    const r = await api('POST', '/api/legal/arrepentimiento', { body: { name: 'Ana Pérez', email: 'Ana@Gmail.com', detail: 'Contraté por error' } });
    assert.equal(r.status, 200);
    assert.match(r.body.tracking, /^ARR-\d{8}-[0-9A-F]{6}$/);
    assert.equal(sent.find((s) => s[0] === 'user')[1].to, 'ana@gmail.com');
    assert.equal(sent.find((s) => s[0] === 'team')[1].code, r.body.tracking);
    const temp = await api('POST', '/api/legal/arrepentimiento', { body: { name: 'X', email: 'x@yopmail.com' } });
    assert.notEqual(temp.status, 200);
  } finally { emailService.sendWithdrawalReceipt = a; emailService.sendWithdrawalNotice = b; }
});
