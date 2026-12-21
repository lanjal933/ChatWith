// Política de emails: rechaza direcciones temporales (mailinator, 10minutemail, yopmail…)
// y dominios que no pueden recibir correo. Se usa en el registro, en los códigos de ingreso
// y en los emails de resúmenes.
const dns = require('dns').promises;
const { isDisposableEmailDomain } = require('disposable-email-domains-js');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Servicios temporales conocidos que no siempre figuran en la lista pública.
const EXTRA_BLOCKED = new Set([
  'tempmail.com', 'temp-mail.io', 'tempmail.dev', 'tmpmail.org', 'tmpmail.net', 'emailondeck.com',
  'mohmal.com', 'dropmail.me', 'internxt.com', 'tempr.email', 'minuteinbox.com', 'mail.tm',
  'burnermail.io', 'inboxkitten.com', 'getnada.com', 'nada.email', 'tempmailo.com', 'tempail.com',
]);

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// sub.mailinator.com → revisa sub.mailinator.com y mailinator.com
function isDisposableDomain(domain) {
  const parts = String(domain || '').toLowerCase().split('.').filter(Boolean);
  for (let i = 0; i < parts.length - 1; i++) {
    const d = parts.slice(i).join('.');
    if (EXTRA_BLOCKED.has(d) || isDisposableEmailDomain(d)) return true;
  }
  return false;
}

const mxCache = new Map(); // dominio → { ok, at }
async function domainReceivesMail(domain) {
  const hit = mxCache.get(domain);
  if (hit && Date.now() - hit.at < 6 * 3600e3) return hit.ok;
  const withTimeout = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), 4000))]);
  let ok;
  try {
    const mx = await withTimeout(dns.resolveMx(domain));
    ok = Array.isArray(mx) && mx.some((r) => r && r.exchange && r.exchange !== '.');
  } catch (e) {
    if (e.code === 'ENOTFOUND' || e.code === 'ENODATA') {
      // Sin MX: vale si el dominio tiene dirección (RFC 5321, MX implícito).
      try { ok = (await withTimeout(dns.resolve4(domain))).length > 0; } catch (e2) { ok = !(e2.code === 'ENOTFOUND' || e2.code === 'ENODATA'); }
    } else {
      ok = true; // DNS caído o lento: no castigamos al usuario
    }
  }
  mxCache.set(domain, { ok, at: Date.now() });
  return ok;
}

// Devuelve { ok, email, code?, message? }
async function checkEmail(raw, { checkDns = process.env.NODE_ENV !== 'test' } = {}) {
  const email = normalizeEmail(raw);
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return { ok: false, email, code: 'INVALID_EMAIL', message: 'Ingresá un email válido.' };
  }
  const domain = email.split('@')[1];
  if (isDisposableDomain(domain)) {
    return { ok: false, email, code: 'DISPOSABLE_EMAIL', message: 'No aceptamos emails temporales. Usá tu email de siempre (Gmail, Outlook, el de tu negocio…).' };
  }
  if (checkDns && !(await domainReceivesMail(domain))) {
    return { ok: false, email, code: 'EMAIL_DOMAIN_INVALID', message: 'Ese email no puede recibir correos. Revisá que esté bien escrito.' };
  }
  return { ok: true, email };
}

module.exports = { checkEmail, normalizeEmail, isDisposableDomain, EMAIL_RE };
