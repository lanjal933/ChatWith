// Resúmenes automáticos por email (Auto Gmails) del plan Intelligence.
// Los manda ChatWith desde su propio remitente (Brevo): el usuario no conecta su Gmail.
// Cada resumen se arma con los datos de ESE asistente: preguntas, personas, lo más consultado,
// lo que no supo responder y el cupo del mes.

const emailService = require('../services/emailService');

const AR_OFFSET_MS = 3 * 3600e3; // Argentina (UTC-3)

function normalize(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Datos del período [since, ahora) para un asistente.
async function buildSummary(supabase, page, sinceIso) {
  const { data: logs, error } = await supabase.from('myia_message_logs')
    .select('message_type, message_text, user_id, created_at')
    .eq('page_id', page.id).gte('created_at', sinceIso)
    .order('created_at', { ascending: false }).limit(5000);
  if (error) throw error;

  const rows = logs || [];
  const answers = new Map();
  for (const l of rows) if (l.message_type === 'ai') answers.set(`${l.user_id}|${l.created_at}`, l.message_text);

  const people = new Set();
  const hours = new Array(24).fill(0);
  const top = new Map();
  const unanswered = [];
  const recent = [];
  let questions = 0;
  for (const l of rows) {
    if (l.message_type !== 'user') continue;
    questions++;
    if (l.user_id) people.add(l.user_id);
    hours[new Date(new Date(l.created_at).getTime() - AR_OFFSET_MS).getUTCHours()]++;
    const key = normalize(l.message_text);
    if (key.length >= 3) {
      const e = top.get(key) || { text: String(l.message_text).trim().slice(0, 140), count: 0 };
      e.count++;
      top.set(key, e);
    }
    const answer = answers.get(`${l.user_id}|${l.created_at}`);
    if (!answer && unanswered.length < 5) unanswered.push(String(l.message_text).slice(0, 160));
    if (recent.length < 5) recent.push({ question: String(l.message_text).slice(0, 160), answer: answer ? String(answer).replace(/:::[\s\S]*?:::/g, ' ').replace(/[*_#>`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 220) : null });
  }

  const { data: quota } = await supabase.from('myia_page_config')
    .select('messages_used_this_month, messages_limit, current_month, current_year, extra_messages').eq('id', page.id).maybeSingle();
  const now = new Date();
  const sameMonth = quota && quota.current_month === now.getMonth() + 1 && quota.current_year === now.getFullYear();

  return {
    questions,
    people: people.size,
    unansweredCount: rows.filter((l) => l.message_type === 'ai' && !l.message_text).length,
    unanswered,
    top: [...top.values()].sort((a, b) => b.count - a.count).slice(0, 5),
    busiestHour: hours.some((h) => h > 0) ? hours.indexOf(Math.max(...hours)) : null,
    recent,
    quota: quota ? { used: sameMonth ? quota.messages_used_this_month || 0 : 0, limit: quota.messages_limit || 0, extra: quota.extra_messages || 0 } : null,
  };
}

async function ownerEmail(supabase, userId) {
  const { data } = await supabase.from('users').select('email').eq('id', userId).maybeSingle();
  return data && data.email ? data.email : null;
}

function periodLabel(frequency) {
  return frequency === 'daily' ? 'las últimas 24 horas' : 'los últimos 7 días';
}

// Arma y manda el resumen de un asistente. Devuelve { sent, to }.
async function sendSummaryFor(supabase, page, { sinceIso, frequency, appUrl }) {
  const to = page.summary_email || (await ownerEmail(supabase, page.user_id));
  if (!to) return { sent: false, reason: 'sin destinatario' };
  const data = await buildSummary(supabase, page, sinceIso);
  const r = await emailService.sendAssistantSummary({
    to,
    businessName: page.business_name || page.slug,
    period: periodLabel(frequency),
    data,
    panelUrl: `${appUrl}/myia-dashboard-page.html?id=${page.id}`,
    editUrl: `${appUrl}/myia-edit-flow.html?pageId=${page.id}`,
    chatUrl: `${appUrl}/${page.slug}`,
  });
  return { sent: !!r.success, skipped: !!r.skipped, to };
}

// Una pasada del programador: toma los asistentes a los que les toca y les manda el resumen.
async function runDue(supabase, { appUrl, now = new Date(), limit = 20 } = {}) {
  const hourAR = new Date(now.getTime() - AR_OFFSET_MS).getUTCHours();
  if (hourAR < 9 || hourAR >= 21) return { skipped: 'fuera de horario' }; // no mandar de madrugada
  const { data, error } = await supabase.rpc('claim_due_summaries', { p_limit: limit });
  if (error) {
    if (error.code === 'PGRST202' || /claim_due_summaries/.test(error.message || '')) return { skipped: 'falta migración 004' };
    throw error;
  }
  const results = [];
  for (const page of data || []) {
    const fallback = new Date(now.getTime() - (page.summary_frequency === 'daily' ? 1 : 7) * 864e5).toISOString();
    try {
      results.push({ id: page.id, ...(await sendSummaryFor(supabase, page, { sinceIso: page.previous_sent_at || fallback, frequency: page.summary_frequency, appUrl })) });
    } catch (e) {
      console.error('[resumenes] error en', page.id, e.message);
      results.push({ id: page.id, sent: false });
    }
  }
  if (results.length) console.log('[resumenes] enviados:', results.filter((r) => r.sent).length, 'de', results.length);
  return { results };
}

// Corre cada 15 minutos dentro del servidor (Render tiene una sola instancia; el reclamo es atómico igual).
function start(supabase, { appUrl, everyMs = 15 * 60e3 } = {}) {
  const tick = () => runDue(supabase, { appUrl }).catch((e) => console.error('[resumenes]', e.message));
  setTimeout(tick, 60e3).unref();
  setInterval(tick, everyMs).unref();
}

module.exports = { buildSummary, sendSummaryFor, runDue, start };
