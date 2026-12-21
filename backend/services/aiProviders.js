// Proveedores de IA con la clave propia de cada cliente: Google (Gemini), OpenAI y Anthropic.
// Dos operaciones por proveedor:
//   listModels(key)  → valida la clave SIN gastar tokens (lista los modelos de la cuenta)
//   chat(key, model, { system, messages }) → una respuesta de texto
// Los errores salen normalizados con err.kind: 'auth' | 'quota' | 'model' | 'refusal' | 'upstream',
// para que la ruta decida qué mostrar y si marca la clave como inválida.
const axios = require('axios');
const AnthropicSdk = require('@anthropic-ai/sdk');

const Anthropic = AnthropicSdk.default || AnthropicSdk;
const TIMEOUT = 30000;
const PROVIDERS = ['google', 'openai', 'anthropic'];
const PROVIDER_NAMES = { google: 'Google Gemini', openai: 'OpenAI', anthropic: 'Anthropic Claude' };

function fail(kind, message, status) {
  const err = new Error(message);
  err.kind = kind;
  if (status) err.status = status;
  return err;
}

// Error HTTP (axios) → error normalizado. Nunca incluye la clave en el mensaje.
function fromHttp(err, provider) {
  const status = err.response && err.response.status;
  const body = err.response && err.response.data;
  const detail = JSON.stringify(body || {}).toLowerCase();
  if (status === 401 || status === 403 || /api_key_invalid|invalid api key|incorrect api key/.test(detail)) return fail('auth', `${PROVIDER_NAMES[provider]} rechazó la clave`, status);
  if (status === 429 || /insufficient_quota|quota|billing/.test(detail)) return fail('quota', `${PROVIDER_NAMES[provider]} no tiene saldo o cupo disponible`, status);
  if (status === 404) return fail('model', 'El modelo elegido no existe o la clave no tiene acceso a él', status);
  if (status === 400 && /model/.test(detail)) return fail('model', 'El modelo elegido no acepta este tipo de pedido', status);
  return fail('upstream', `${PROVIDER_NAMES[provider]} no respondió (${status || err.code || 'error de red'})`, status);
}

function fromAnthropic(err) {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) return fail('auth', 'Anthropic rechazó la clave', err.status);
  if (err instanceof Anthropic.NotFoundError) return fail('model', 'El modelo elegido no existe o la clave no tiene acceso a él', err.status);
  if (err instanceof Anthropic.RateLimitError) return fail('quota', 'Anthropic no tiene cupo disponible en este momento', err.status);
  if (err instanceof Anthropic.BadRequestError && /credit balance|billing/i.test(err.message || '')) return fail('quota', 'La cuenta de Anthropic no tiene saldo', err.status);
  if (err instanceof Anthropic.APIError) return fail('upstream', `Anthropic no respondió (${err.status || 'error'})`, err.status);
  return fail('upstream', 'Anthropic no respondió (error de red)');
}

// Ordena con el recomendado primero y saca duplicados.
function withRecommended(ids, prefer) {
  const list = [...new Set(ids)];
  let recommended = null;
  for (const p of prefer) {
    recommended = list.find((id) => (p instanceof RegExp ? p.test(id) : id === p));
    if (recommended) break;
  }
  recommended = recommended || list[0] || null;
  return { models: recommended ? [recommended, ...list.filter((m) => m !== recommended)] : list, recommended };
}

const DATED = /-\d{4}-\d{2}-\d{2}$|-\d{8}$/; // instantáneas con fecha: se ocultan para no llenar la lista

// ------------------------------------------------------------------ Google (Gemini)
const GOOGLE_API = 'https://generativelanguage.googleapis.com/v1beta';

const google = {
  async listModels(key) {
    try {
      const { data } = await axios.get(`${GOOGLE_API}/models`, { params: { pageSize: 1000 }, headers: { 'x-goog-api-key': key }, timeout: TIMEOUT });
      const ids = (data.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => String(m.name || '').replace(/^models\//, ''))
        .filter((id) => /^gemini-/.test(id) && !/embedding|tts|image|audio|live|native|vision/.test(id))
        .sort().reverse();
      return withRecommended(ids, [/^gemini-[\d.]+-flash$/, /flash(?!.*lite)/, /flash/]);
    } catch (err) { throw fromHttp(err, 'google'); }
  },
  async chat(key, model, { system, messages }) {
    try {
      const { data } = await axios.post(`${GOOGLE_API}/models/${encodeURIComponent(model)}:generateContent`, {
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens: 4096 },
      }, { headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, timeout: TIMEOUT });
      const cand = data.candidates && data.candidates[0];
      if (!cand && data.promptFeedback && data.promptFeedback.blockReason) throw fail('refusal', 'El modelo no quiso responder');
      return ((cand && cand.content && cand.content.parts) || []).map((p) => p.text || '').join('').trim();
    } catch (err) { throw err.kind ? err : fromHttp(err, 'google'); }
  },
};

// ------------------------------------------------------------------ OpenAI
const OPENAI_API = 'https://api.openai.com/v1';

const openai = {
  async listModels(key) {
    try {
      const { data } = await axios.get(`${OPENAI_API}/models`, { headers: { Authorization: `Bearer ${key}` }, timeout: TIMEOUT });
      const ids = (data.data || []).map((m) => String(m.id || ''))
        .filter((id) => /^(gpt-|o\d|chatgpt-)/.test(id) && !DATED.test(id))
        .filter((id) => !/audio|realtime|tts|transcribe|image|search|embedding|instruct|codex|whisper|dall-e|moderation/.test(id))
        .sort().reverse();
      return withRecommended(ids, [/^gpt-[\d.]+-mini$/, /^gpt-.*mini/, /^gpt-/]);
    } catch (err) { throw fromHttp(err, 'openai'); }
  },
  async chat(key, model, { system, messages }) {
    try {
      const { data } = await axios.post(`${OPENAI_API}/chat/completions`, {
        model,
        messages: [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))],
        max_completion_tokens: 4096,
      }, { headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, timeout: TIMEOUT });
      const choice = data.choices && data.choices[0];
      if (choice && choice.message && choice.message.refusal) throw fail('refusal', 'El modelo no quiso responder');
      return String((choice && choice.message && choice.message.content) || '').trim();
    } catch (err) { throw err.kind ? err : fromHttp(err, 'openai'); }
  },
};

// ------------------------------------------------------------------ Anthropic (SDK oficial)
const anthropic = {
  client(key) { return new Anthropic({ apiKey: key, timeout: TIMEOUT, maxRetries: 1 }); },
  async listModels(key) {
    try {
      const ids = [];
      for await (const m of this.client(key).models.list()) ids.push(m.id);
      return withRecommended(ids, ['claude-opus-5-5', /^claude-opus-/, /^claude-sonnet-/]);
    } catch (err) { throw fromAnthropic(err); }
  },
  async chat(key, model, { system, messages }) {
    let res;
    try {
      res = await this.client(key).messages.create({
        model,
        max_tokens: 16000,
        system,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
      });
    } catch (err) { throw fromAnthropic(err); }
    if (res.stop_reason === 'refusal') throw fail('refusal', 'El modelo no quiso responder');
    return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  },
};

const IMPL = { google, openai, anthropic };

function get(provider) {
  if (!PROVIDERS.includes(provider)) throw fail('model', 'Proveedor de IA inválido');
  return IMPL[provider];
}

// Formato esperado de cada clave (chequeo barato antes de llamar al proveedor).
function looksLikeKey(provider, key) {
  const k = String(key || '').trim();
  if (k.length < 20 || k.length > 300 || /\s/.test(k)) return false;
  if (provider === 'anthropic') return /^sk-ant-/.test(k);
  if (provider === 'openai') return /^sk-/.test(k);
  // Google tiene más de un formato (AIza… y las "auth keys" nuevas): no se exige prefijo, solo que
  // no sea de otro proveedor. Quien decide si sirve es la llamada de prueba a Google.
  if (provider === 'google') return !/^sk-/.test(k) && /^[A-Za-z0-9._-]+$/.test(k);
  return false;
}

const listModels = (provider, key) => get(provider).listModels(key);
const chat = (provider, key, model, input) => get(provider).chat(key, model, input);

module.exports = { PROVIDERS, PROVIDER_NAMES, listModels, chat, looksLikeKey, _impl: IMPL };
