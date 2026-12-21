// Tests de la clave de IA propia de cada cliente y del motor que responde con ella (plan Responde).
// Sin red ni base real: Supabase en memoria y axios simulado. Ejecutar: cd backend && npm test

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.N8N_WEBHOOK_SECRET = 'test-n8n-secret';
process.env.APP_URL = 'https://app.test';
process.env.SUPABASE_URL = 'http://fake';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake';
process.env.ALLOWED_ORIGINS = 'https://app.test';
process.env.WEBHOOK_RESPONDE = 'https://n8n.test/responde';
process.env.AI_KEYS_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');
delete process.env.PLATFORM_AI_API_KEY;

const { createFakeSupabase } = require('./helpers/fakeSupabase');
let fake = createFakeSupabase();
const supabaseProxy = new Proxy({}, { get: (_, k) => (typeof fake[k] === 'function' ? fake[k].bind(fake) : fake[k]) });
const supaPath = require.resolve('@supabase/supabase-js', { paths: [path.join(__dirname, '..')] });
require.cache[supaPath] = { id: supaPath, filename: supaPath, loaded: true, exports: { createClient: () => supabaseProxy } };

const axios = require('axios');
const jwt = require('jsonwebtoken');
const app = require('../server');
const aiProviders = require('../services/aiProviders');

const OWNER = { id: '44444444-4444-4444-8444-444444444444', email: 'd@test.com' };
const PAGE = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const GOOGLE_KEY = 'AIzaSyTEST-0123456789abcdefghijklmnop';
const PLATFORM_KEY = 'AIzaSyPLATFORM-0123456789abcdefghij';
const token = jwt.sign({ id: OWNER.id, email: OWNER.email }, process.env.JWT_SECRET, { expiresIn: '1h' });
const GEMINI_MODELS = { models: [
  { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] },
  { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] },
  { name: 'models/gemini-2.5-flash-lite', supportedGenerationMethods: ['generateContent'] },
  { name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] },
] };

let server, base, calls, keyRejected, chatFails;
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
    users: [{ id: OWNER.id, email: OWNER.email }],
    myia_users: [{ id: OWNER.id, email: OWNER.email }],
    myia_coworkers: [],
    myia_ai_keys: [],
    myia_message_logs: [],
    myia_page_config: [{
      id: PAGE, user_id: OWNER.id, slug: 'responde-pan', business_name: 'Panadería Sol', system_prompt: 'Sos amable.',
      payment_plan: 'responde', plan: 'responde', payment_status: 'paid', is_active: true,
      messages_limit: 1000, messages_used_this_month: 7, current_month: now.getMonth() + 1, current_year: now.getFullYear(),
      sheets_database_url_get: 'https://script.google.com/macros/s/abc/exec',
    }],
  });
  calls = [];
  keyRejected = false;
  chatFails = null;
  axios.get = async (url, opts) => {
    calls.push({ method: 'get', url, opts });
    if (url.startsWith('https://generativelanguage.googleapis.com/v1beta/models')) {
      if (keyRejected) { const e = new Error('400'); e.response = { status: 400, data: { error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } } }; throw e; }
      return { data: GEMINI_MODELS };
    }
    if (url.startsWith('https://script.google.com/')) return { data: [{ producto: 'Medialuna', precio: 900 }] };
    return { data: {} };
  };
  axios.post = async (url, body, opts) => {
    calls.push({ method: 'post', url, body, opts });
    if (url.includes(':generateContent')) {
      if (chatFails) throw chatFails;
      return { data: { candidates: [{ content: { parts: [{ text: 'La medialuna sale $900.' }] } }] } };
    }
    return { data: { response: 'respuesta de n8n' } };
  };
});

async function api(method, url, { auth, body } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* sin cuerpo */ }
  return { status: res.status, body: json };
}

const saveGoogleKey = () => api('PUT', '/api/myia/ai-key', { auth: token, body: { provider: 'google', apiKey: GOOGLE_KEY, model: 'gemini-2.5-flash' } });

test('clave de IA: las rutas exigen sesión', async () => {
  assert.equal((await api('GET', '/api/myia/ai-key')).status, 401);
  assert.equal((await api('POST', '/api/myia/ai-key/test', { body: { provider: 'google', apiKey: GOOGLE_KEY } })).status, 401);
  assert.equal((await api('PUT', '/api/myia/ai-key', { body: {} })).status, 401);
});

test('probar clave: rechaza formatos que no son del proveedor sin llamarlo', async () => {
  const r = await api('POST', '/api/myia/ai-key/test', { auth: token, body: { provider: 'google', apiKey: 'sk-ant-api03-no-es-de-google-1234567890' } });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'INVALID_KEY_FORMAT');
  assert.equal(calls.length, 0);
});

test('probar clave: lista los modelos de chat con el recomendado primero', async () => {
  const r = await api('POST', '/api/myia/ai-key/test', { auth: token, body: { provider: 'google', apiKey: GOOGLE_KEY } });
  assert.equal(r.status, 200);
  assert.equal(r.body.recommended, 'gemini-2.5-flash');
  assert.equal(r.body.models[0], 'gemini-2.5-flash');
  assert.ok(!r.body.models.includes('text-embedding-004'));
  assert.equal(calls[0].opts.headers['x-goog-api-key'], GOOGLE_KEY);
});

test('probar clave: si el proveedor la rechaza, avisa sin guardar nada', async () => {
  keyRejected = true;
  const r = await api('POST', '/api/myia/ai-key/test', { auth: token, body: { provider: 'google', apiKey: GOOGLE_KEY } });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'KEY_REJECTED');
  assert.equal(fake.db.myia_ai_keys.length, 0);
});

test('guardar clave: queda cifrada y nunca vuelve al navegador', async () => {
  const r = await saveGoogleKey();
  assert.equal(r.status, 200);
  const row = fake.db.myia_ai_keys[0];
  assert.equal(row.user_id, OWNER.id);
  assert.ok(row.key_enc.startsWith('v1.'));
  assert.ok(!row.key_enc.includes(GOOGLE_KEY));
  assert.equal(row.key_last4, GOOGLE_KEY.slice(-4));
  const g = await api('GET', '/api/myia/ai-key', { auth: token });
  assert.equal(g.body.data.configured, true);
  assert.equal(g.body.data.model, 'gemini-2.5-flash');
  assert.ok(!JSON.stringify(g.body).includes(GOOGLE_KEY));
  assert.ok(!JSON.stringify(g.body).includes('key_enc'));
});

test('guardar clave: no acepta un modelo al que la clave no tiene acceso', async () => {
  const r = await api('PUT', '/api/myia/ai-key', { auth: token, body: { provider: 'google', apiKey: GOOGLE_KEY, model: 'gemini-99-ultra' } });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, 'MODEL_NOT_AVAILABLE');
});

test('cambiar solo el modelo reutiliza la clave guardada', async () => {
  await saveGoogleKey();
  const r = await api('PUT', '/api/myia/ai-key', { auth: token, body: { provider: 'google', model: 'gemini-2.5-pro' } });
  assert.equal(r.status, 200);
  assert.equal(fake.db.myia_ai_keys[0].model, 'gemini-2.5-pro');
  const other = await api('PUT', '/api/myia/ai-key', { auth: token, body: { provider: 'openai', model: 'gpt-5-mini' } });
  assert.equal(other.body.code, 'KEY_REQUIRED', 'cambiar de proveedor exige pegar la clave nueva');
});

test('Responde sin clave de IA: el asistente no responde ni llama a n8n', async () => {
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE, message: 'hola' } });
  assert.equal(r.status, 503);
  assert.equal(r.body.code, 'NO_AI_KEY');
  assert.ok(!calls.some((c) => c.url.startsWith('https://n8n.test/')));
});

test('Responde con clave: responde con el proveedor del cliente, con la planilla y sin gastar cupo', async () => {
  await saveGoogleKey();
  calls = [];
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE, message: '¿Cuánto sale la medialuna?', sessionId: 'visitante-123' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.response, 'La medialuna sale $900.');
  assert.equal(r.body.unlimited, true);
  const call = calls.find((c) => c.url.includes(':generateContent'));
  assert.ok(call.url.includes('/models/gemini-2.5-flash:generateContent'));
  assert.equal(call.opts.headers['x-goog-api-key'], GOOGLE_KEY);
  const system = call.body.systemInstruction.parts[0].text;
  assert.match(system, /Panadería Sol/);
  assert.match(system, /<datos_del_negocio>[\s\S]*Medialuna/);
  assert.ok(!calls.some((c) => c.url.startsWith('https://n8n.test/')), 'no pasa por n8n');
  assert.equal(fake.db.myia_page_config[0].messages_used_this_month, 7, 'no descuenta del cupo');
  assert.equal(fake.db.myia_message_logs.filter((m) => m.message_type === 'ai')[0].message_text, 'La medialuna sale $900.');
});

test('Responde con clave: recuerda la conversación del mismo visitante', async () => {
  await saveGoogleKey();
  await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE, message: 'Hola, soy Ana', sessionId: 'visitante-ana' } });
  calls = [];
  await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE, message: '¿Cómo me llamo?', sessionId: 'visitante-ana' } });
  const contents = calls.find((c) => c.url.includes(':generateContent')).body.contents;
  assert.deepEqual(contents.map((c) => c.role), ['user', 'model', 'user']);
  assert.equal(contents[0].parts[0].text, 'Hola, soy Ana');
});

test('si el proveedor rechaza la clave en el chat, queda marcada y el asistente se pausa', async () => {
  await saveGoogleKey();
  chatFails = Object.assign(new Error('401'), { response: { status: 401, data: { error: { message: 'API key not valid' } } } });
  const r = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE, message: 'hola' } });
  assert.equal(r.status, 502);
  assert.equal(fake.db.myia_ai_keys[0].status, 'invalid');
  const again = await api('POST', '/api/myia/chat-message', { body: { pageId: PAGE, message: 'hola' } });
  assert.equal(again.body.code, 'AI_KEY_INVALID');
  assert.equal((await api('GET', '/api/myia/ai-key', { auth: token })).body.data.status, 'invalid');
});

const withIncludedAi = (fn) => async () => {
  process.env.PLATFORM_AI_API_KEY = PLATFORM_KEY;
  try { await fn(); } finally { delete process.env.PLATFORM_AI_API_KEY; }
};
const ask = () => api('POST', '/api/myia/chat-message', { body: { pageId: PAGE, message: 'hola' } });

test('IA incluida: sin clave propia responde con la de la plataforma y descuenta del cupo', withIncludedAi(async () => {
  const r = await ask();
  assert.equal(r.status, 200);
  assert.equal(r.body.messages_used, 8);
  assert.equal(r.body.messages_limit, 1000);
  assert.equal(fake.db.myia_page_config[0].messages_used_this_month, 8);
  const call = calls.find((c) => c.url.includes(':generateContent'));
  assert.ok(call.url.includes('/models/gemini-3.1-flash-lite:generateContent'));
  assert.equal(call.opts.headers['x-goog-api-key'], PLATFORM_KEY);
  const info = await api('GET', '/api/myia/ai-key', { auth: token });
  assert.equal(info.body.data.included, true);
  assert.ok(!JSON.stringify(info.body).includes(PLATFORM_KEY));
}));

test('IA incluida: con el cupo agotado no llama al proveedor', withIncludedAi(async () => {
  fake.db.myia_page_config[0].messages_used_this_month = 1000;
  const r = await ask();
  assert.equal(r.status, 429);
  assert.equal(r.body.code, 'MESSAGE_LIMIT_REACHED');
  assert.ok(!calls.some((c) => c.url.includes(':generateContent')));
}));

test('IA incluida: si el proveedor falla, devuelve el mensaje al cupo', withIncludedAi(async () => {
  chatFails = Object.assign(new Error('500'), { response: { status: 500, data: {} } });
  const r = await ask();
  assert.equal(r.status, 502);
  assert.equal(fake.db.myia_page_config[0].messages_used_this_month, 7);
}));

test('IA incluida: la clave propia sigue teniendo prioridad y no gasta cupo', withIncludedAi(async () => {
  await saveGoogleKey();
  calls = [];
  const r = await ask();
  assert.equal(r.body.unlimited, true);
  assert.equal(calls.find((c) => c.url.includes(':generateContent')).opts.headers['x-goog-api-key'], GOOGLE_KEY);
  assert.equal(fake.db.myia_page_config[0].messages_used_this_month, 7);
}));

test('IA incluida: reemplaza a una clave propia rechazada', withIncludedAi(async () => {
  await saveGoogleKey();
  fake.db.myia_ai_keys[0].status = 'invalid';
  calls = [];
  const r = await ask();
  assert.equal(r.status, 200);
  assert.equal(calls.find((c) => c.url.includes(':generateContent')).opts.headers['x-goog-api-key'], PLATFORM_KEY);
}));

test('borrar la clave la elimina de la cuenta', async () => {
  await saveGoogleKey();
  assert.equal((await api('DELETE', '/api/myia/ai-key', { auth: token })).status, 200);
  assert.equal(fake.db.myia_ai_keys.length, 0);
});

test('OpenAI: arma el pedido de chat con system + historial y lee la respuesta', async () => {
  axios.post = async (url, body, opts) => {
    calls.push({ url, body, opts });
    return { data: { choices: [{ message: { content: ' hola! ' } }] } };
  };
  const text = await aiProviders.chat('openai', 'sk-proj-TEST0123456789abcdef', 'gpt-5-mini', {
    system: 'Sos un asistente.', messages: [{ role: 'user', content: 'hola' }],
  });
  assert.equal(text, 'hola!');
  const call = calls.at(-1);
  assert.equal(call.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(call.opts.headers.Authorization, 'Bearer sk-proj-TEST0123456789abcdef');
  assert.deepEqual(call.body.messages.map((m) => m.role), ['system', 'user']);
});

test('formato de claves por proveedor', () => {
  assert.equal(aiProviders.looksLikeKey('anthropic', 'sk-ant-api03-abcdefghijklmnopqrstuvwxyz'), true);
  assert.equal(aiProviders.looksLikeKey('openai', 'sk-proj-abcdefghijklmnopqrstuvwxyz'), true);
  assert.equal(aiProviders.looksLikeKey('google', GOOGLE_KEY), true);
  assert.equal(aiProviders.looksLikeKey('google', 'AQ.Ab8TEST-0123456789_abcdefghij'), true);
  assert.equal(aiProviders.looksLikeKey('google', 'sk-proj-abcdefghijklmnopqrstuvwxyz'), false);
  assert.equal(aiProviders.looksLikeKey('google', 'https://aistudio.google.com/apikey'), false);
  assert.equal(aiProviders.looksLikeKey('openai', 'sk-con espacios-1234567890'), false);
});
