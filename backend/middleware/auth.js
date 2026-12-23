const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/config');

function readBearer(req) {
  const header = req.headers['authorization'] || '';
  const [scheme, token] = header.split(' ');
  return scheme && scheme.toLowerCase() === 'bearer' && token ? token : null;
}

function verify(token) {
  if (!config.security.jwtSecret) throw new Error('JWT_SECRET no configurado');
  return jwt.verify(token, config.security.jwtSecret);
}

// Legacy (rutas de /api/auth): 401 sin token, 403 con token inválido.
const authenticateToken = (req, res, next) => {
  const token = readBearer(req);
  if (!token) return res.status(401).json({ error: 'Token requerido' });
  try {
    req.user = verify(token);
    next();
  } catch {
    return res.status(403).json({ error: 'Token inválido' });
  }
};

// Rutas privadas de Hablaris: exige sesión válida. El userId SIEMPRE sale de acá, nunca del body.
const requireUser = (req, res, next) => {
  const token = readBearer(req);
  if (!token) return res.status(401).json({ success: false, error: 'Iniciá sesión para continuar', code: 'AUTH_REQUIRED' });
  try {
    const payload = verify(token);
    if (!payload || !payload.id) throw new Error('payload sin id');
    req.user = { id: String(payload.id), email: payload.email || null, name: payload.name || null, verified: payload.ev === true };
    next();
  } catch {
    return res.status(401).json({ success: false, error: 'Tu sesión expiró. Volvé a iniciar sesión.', code: 'AUTH_EXPIRED' });
  }
};

// Rutas públicas que aprovechan la sesión si existe (ej. el chat de una página).
const optionalUser = (req, res, next) => {
  const token = readBearer(req);
  if (token) {
    try {
      const payload = verify(token);
      if (payload && payload.id) req.user = { id: String(payload.id), email: payload.email || null };
    } catch { /* sesión inválida: se sigue como anónimo */ }
  }
  next();
};

// Llamadas de n8n al backend: header X-Internal-Secret = N8N_WEBHOOK_SECRET.
const requireInternalSecret = (req, res, next) => {
  const expected = config.security.n8nWebhookSecret;
  if (!expected) {
    return res.status(503).json({ success: false, error: 'N8N_WEBHOOK_SECRET no configurado', code: 'INTERNAL_SECRET_MISSING' });
  }
  // Tolerante a espacios, saltos de línea y comillas que se cuelan al copiar/pegar el secreto.
  const clean = (s) => String(s || '').trim().replace(/^["']|["']$/g, '').trim();
  const given = clean(req.headers['x-internal-secret']);
  const a = Buffer.from(given);
  const b = Buffer.from(clean(expected));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ success: false, error: 'No autorizado', code: 'UNAUTHORIZED' });
  }
  next();
};

// verified: la persona demostró en este ingreso que el email es suyo (Google o código por email).
const generateToken = (user, { verified = false } = {}) => {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, ...(verified ? { ev: true } : {}) },
    config.security.jwtSecret,
    { expiresIn: '12h' }
  );
};

module.exports = { authenticateToken, requireUser, optionalUser, requireInternalSecret, generateToken };
