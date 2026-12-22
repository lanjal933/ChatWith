// Panel de administración de Hablaris (solo cuentas de ADMIN_EMAILS) y contador de visitas.
const express = require('express');
const rateLimit = require('express-rate-limit');
const supabase = require('../config/supabase');
const { requireUser } = require('../middleware/auth');
const { isAdminEmail } = require('../lib/admins');
const { getPlan } = require('../config/plans');

const router = express.Router();
const hidden = (res) => res.status(404).json({ success: false, error: 'No encontrado', code: 'NOT_FOUND' });

// Doble control: el email de la cuenta (leído de la base) está en la lista y la sesión demostró
// que ese email es suyo (Google o código por email). Una contraseña sola no alcanza: el registro
// con contraseña no verifica el correo.
async function requireAdmin(req, res, next) {
  try {
    const { data: user } = await supabase.from('users').select('email').eq('id', req.user.id).maybeSingle();
    if (!user || !isAdminEmail(user.email)) return hidden(res);
    if (!req.user.verified) {
      return res.status(403).json({ success: false, error: 'Para abrir el panel, volvé a entrar con Google o con un código por email.', code: 'NEEDS_VERIFIED_LOGIN' });
    }
    next();
  } catch (error) {
    console.error('[admin] acceso:', error.message);
    res.status(500).json({ success: false, error: 'No pudimos comprobar el acceso' });
  }
}

const PAGE = 1000; // tope de filas por consulta en Supabase
async function readAll(table, columns, since) {
  const rows = [];
  for (let from = 0; from < 100 * PAGE; from += PAGE) {
    let q = supabase.from(table).select(columns);
    if (since) q = q.gte(since.column, since.value);
    const { data, error } = await q.order(since ? since.column : 'created_at', { ascending: false }).range(from, from + PAGE - 1);
    if (error) return { rows, error };
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return { rows, error: null };
}

// Fechas en hora de Argentina (UTC-3).
const dayAR = (t) => new Date(new Date(t).getTime() - 3 * 3600e3).toISOString().slice(0, 10);
const lastDays = (n) => Array.from({ length: n }, (_, i) => dayAR(Date.now() - (n - 1 - i) * 86400e3));

const PAID = ['approved', 'completed'];
const RETURNED = ['refunded', 'reversed', 'charged_back'];

// Cobros reales. Mercado Pago puede avisar el mismo cobro dos veces (como cobro autorizado y como pago).
function realCharges(payments) {
  const nested = new Set(payments.filter((p) => p.kind === 'charge' && p.raw && p.raw.payment && p.raw.payment.id)
    .map((p) => `${p.raw.payment.id}|${p.status}`));
  return payments.filter((p) => p.provider !== 'dev' && (p.kind === 'charge' || p.kind === 'credit_pack')
    && (PAID.includes(p.status) || RETURNED.includes(p.status))
    && !(p.kind === 'charge' && nested.has(`${p.provider_id}|${p.status}`)));
}

const isTestSale = (page) => ['Prueba desarrollo', 'Coworker Free'].includes(page.payment_method) || page.subscription_status === 'dev';
const methodOf = (page) => page.payment_method || (/^I-|^pp/i.test(String(page.subscription_id || '')) ? 'PayPal' : 'Mercado Pago');
const top = (map, n = 10) => Object.entries(map).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, n);

router.get('/me', requireUser, requireAdmin, (req, res) => res.json({ success: true }));

router.get('/stats', requireUser, requireAdmin, async (req, res) => {
  try {
    const days = [7, 28, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 28;
    const range = lastDays(days);
    const first = range[0];
    const [visits, payments, pages, users] = await Promise.all([
      readAll('web_visits', 'day, path, source, device, views, visits', { column: 'day', value: first }),
      readAll('account_payments', 'user_email, page_label, provider, kind, provider_id, plan, billing_type, amount, currency, status, occurred_at, raw'),
      readAll('myia_page_config', 'id, user_id, slug, business_name, page_name, payment_plan, billing_type, payment_status, payment_method, payment_date, subscription_id, subscription_status, is_active, created_at'),
      readAll('users', 'id, email, created_at'),
    ]);
    if (payments.error) console.error('[admin] pagos:', payments.error.message);
    if (pages.error || users.error) throw pages.error || users.error;

    // Visitas
    const daily = Object.fromEntries(range.map((d) => [d, { day: d, visits: 0, views: 0 }]));
    const paths = {}; const sources = {}; const devices = {};
    for (const v of visits.rows) {
      const slot = daily[String(v.day).slice(0, 10)];
      if (!slot) continue;
      slot.visits += v.visits; slot.views += v.views;
      paths[v.path] = (paths[v.path] || 0) + v.views;
      if (v.visits) {
        const s = v.source || 'Entrada directa';
        sources[s] = (sources[s] || 0) + v.visits;
        devices[v.device] = (devices[v.device] || 0) + v.visits;
      }
    }

    // Dinero (cada moneda por separado: no se suman pesos con dólares)
    const money = {}; const methods = {};
    for (const p of realCharges(payments.rows)) {
      const cur = p.currency || 'ARS';
      const m = money[cur] || (money[cur] = { currency: cur, total: 0, period: 0, refunds: 0, charges: 0, daily: Object.fromEntries(range.map((d) => [d, 0])) });
      const value = Math.abs(Number(p.amount) || 0);
      const back = RETURNED.includes(p.status);
      const signed = back ? -value : value;
      m.total += signed;
      const d = dayAR(p.occurred_at);
      if (d >= first) {
        m.period += signed;
        if (back) m.refunds += value; else m.charges += 1;
        if (d in m.daily) m.daily[d] += signed;
        const key = `${p.provider}|${cur}`;
        const row = methods[key] || (methods[key] = { method: p.provider === 'paypal' ? 'PayPal' : 'Mercado Pago', currency: cur, amount: 0, count: 0 });
        row.amount += signed; if (!back) row.count += 1;
      }
    }

    // Compradores
    const emails = Object.fromEntries(users.rows.map((u) => [u.id, u.email]));
    const sold = pages.rows.filter((p) => !isTestSale(p) && (p.payment_status === 'paid' || p.payment_date));
    const customers = sold.map((p) => ({
      email: emails[p.user_id] || '', business: p.business_name || p.page_name || p.slug,
      plan: (getPlan(p.payment_plan) || {}).name || p.payment_plan, billing: p.billing_type, method: methodOf(p),
      since: p.payment_date, active: p.payment_status === 'paid' && p.is_active !== false,
    })).sort((a, b) => String(b.since).localeCompare(String(a.since)));

    res.set('Cache-Control', 'no-store').json({
      success: true,
      data: {
        days,
        visits: {
          ready: !visits.error,
          total: Object.values(daily).reduce((a, d) => a + d.visits, 0),
          views: Object.values(daily).reduce((a, d) => a + d.views, 0),
          daily: Object.values(daily), pages: top(paths), sources: top(sources), devices: top(devices),
        },
        users: { total: users.rows.length, new: users.rows.filter((u) => u.created_at && dayAR(u.created_at) >= first).length },
        sales: {
          active: customers.filter((c) => c.active).length,
          new: customers.filter((c) => c.since && dayAR(c.since) >= first).length,
          unpaid: pages.rows.filter((p) => !isTestSale(p) && p.payment_status === 'pending' && !p.payment_date).length,
        },
        money: Object.values(money).map((m) => ({ ...m, daily: range.map((d) => ({ day: d, amount: m.daily[d] })) })),
        methods: Object.values(methods).sort((a, b) => b.count - a.count),
        customers: customers.slice(0, 200),
        payments: realCharges(payments.rows).slice(0, 50).map((p) => ({
          date: p.occurred_at, email: p.user_email, assistant: p.page_label, method: p.provider === 'paypal' ? 'PayPal' : 'Mercado Pago',
          kind: p.kind, amount: p.amount, currency: p.currency, status: p.status,
        })),
        paymentsReady: !payments.error,
      },
    });
  } catch (error) {
    console.error('[admin] stats:', error.message);
    res.status(500).json({ success: false, error: 'No pudimos armar las estadísticas' });
  }
});

// ---------------------------------------------------------------- contador de visitas (público)
const track = express.Router();
const trackLimiter = rateLimit({ windowMs: 60e3, max: 40, standardHeaders: true, legacyHeaders: false });
const PATH_RE = /^\/(?:[a-z0-9-]{1,40}\.html)?$/;
const HOST_RE = /^[a-z0-9.-]{3,80}$/;

track.post('/', trackLimiter, async (req, res) => {
  res.status(204).end(); // el visitante no espera nada
  try {
    const { path, source, device, first } = req.body || {};
    if (typeof path !== 'string' || !PATH_RE.test(path) || path === '/admin.html') return;
    const isNew = first === true;
    const host = isNew && typeof source === 'string' && HOST_RE.test(source) ? source : '';
    const { error } = await supabase.rpc('track_visit', {
      p_day: dayAR(Date.now()), p_path: path, p_source: host, p_device: device === 'celular' ? 'celular' : 'computadora', p_new: isNew ? 1 : 0,
    });
    if (error && error.code !== 'PGRST202') console.error('[visitas]', error.message);
  } catch (e) { console.error('[visitas]', e.message); }
});

module.exports = router;
module.exports.track = track;
