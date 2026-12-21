const rateLimit = require('express-rate-limit');

// En los tests de la API los límites por minuto se apagan (todos los pedidos salen de la misma IP).
const skipInTests = () => process.env.NODE_ENV === 'test';

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Demasiadas solicitudes, intenta más tarde' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100, // Aumentado para desarrollo
  message: { error: 'Demasiados intentos de autenticación, intenta más tarde' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
});

const aiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 10,
  message: { error: 'Demasiadas consultas a la IA, espera un momento' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
});

const emailCodeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Demasiados intentos de envío de código, intenta más tarde' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
});

// Chat de páginas públicas: por IP + página, para que un bot no agote el cupo de un cliente.
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req) => `${req.ip}:${(req.body && req.body.pageId) || '-'}`,
  message: { success: false, error: 'Estás enviando mensajes muy rápido. Esperá un momento.', code: 'RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
});

// Clave de acceso anticipado: pocos intentos para que no se pueda adivinar por fuerza bruta.
const earlyAccessLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  message: { success: false, error: 'Demasiados intentos. Probá de nuevo en 15 minutos.', code: 'RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
});

// Probar o guardar la clave de IA: cada intento llama al proveedor, así que va con tope propio.
const aiKeyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, error: 'Demasiados intentos con la clave de IA. Probá de nuevo en 15 minutos.', code: 'RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
});

module.exports = { generalLimiter, authLimiter, aiLimiter, emailCodeLimiter, chatLimiter, earlyAccessLimiter, aiKeyLimiter };
