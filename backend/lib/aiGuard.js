// Protecciones de la IA compartida que no necesitan base de datos (en memoria del proceso).
//  - Tope diario por visitante y asistente: una sola persona no puede agotar el cupo de un negocio.
//  - Circuito por workflow de n8n: si uno falla seguido, se saltea un rato y se va directo al respaldo
//    (así los clientes no esperan a que falle cada vez).
// Render corre una sola instancia; si se escala a varias, cada una lleva su cuenta (sigue protegiendo).

const DAY_MS = 24 * 3600e3;

function envInt(name, def) {
  const n = parseInt(process.env[name], 10);
  return Number.isFinite(n) && n >= 0 ? n : def;
}

// ---------------------------------------------------------------- visitantes
const visitors = new Map(); // clave → { day, count }

function today() {
  return new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // día de Argentina
}

// Devuelve { allowed, limit }. Cuenta por sesión del chat y por IP (lo que llegue primero al tope).
function takeVisitorMessage(pageId, sessionId, ip) {
  const limit = envInt('VISITOR_DAILY_LIMIT', 60);
  if (!limit) return { allowed: true, limit: 0 };
  const day = today();
  const keys = [`s|${pageId}|${sessionId || '-'}`, `i|${pageId}|${ip || '-'}`];
  // La IP se comparte (oficinas, datos móviles): le damos más margen que a una sesión.
  const limits = [limit, limit * 3];
  for (let i = 0; i < keys.length; i++) {
    const e = visitors.get(keys[i]);
    if (e && e.day === day && e.count >= limits[i]) return { allowed: false, limit };
  }
  for (const k of keys) {
    const e = visitors.get(k);
    if (e && e.day === day) e.count++;
    else visitors.set(k, { day, count: 1 });
  }
  return { allowed: true, limit };
}

function giveBackVisitorMessage(pageId, sessionId, ip) {
  const day = today();
  for (const k of [`s|${pageId}|${sessionId || '-'}`, `i|${pageId}|${ip || '-'}`]) {
    const e = visitors.get(k);
    if (e && e.day === day && e.count > 0) e.count--;
  }
}

// ---------------------------------------------------------------- circuito por workflow
const circuits = new Map(); // url → { failures, openUntil }

function isOpen(url) {
  const c = circuits.get(url);
  return !!(c && c.openUntil > Date.now());
}

function recordResult(url, ok) {
  const threshold = envInt('AI_CIRCUIT_FAILURES', 2);
  const coolMs = envInt('AI_CIRCUIT_COOLDOWN_SEC', 300) * 1000;
  const c = circuits.get(url) || { failures: 0, openUntil: 0 };
  if (ok) { c.failures = 0; c.openUntil = 0; }
  else {
    c.failures++;
    if (threshold && c.failures >= threshold) c.openUntil = Date.now() + coolMs;
  }
  circuits.set(url, c);
}

// Orden de prueba: los workflows sanos primero; si todos están "abiertos", se prueban igual.
function orderCandidates(urls) {
  const healthy = urls.filter((u) => !isOpen(u));
  return healthy.length ? healthy.concat(urls.filter((u) => isOpen(u))) : urls;
}

// Limpieza para que el mapa no crezca sin fin.
setInterval(() => {
  const day = today();
  for (const [k, e] of visitors) if (e.day !== day) visitors.delete(k);
}, DAY_MS / 24).unref();

function _reset() { visitors.clear(); circuits.clear(); }

module.exports = { takeVisitorMessage, giveBackVisitorMessage, isOpen, recordResult, orderCandidates, envInt, _reset };
