require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const path = require('path');
const config = require('./config/config');
const { generalLimiter } = require('./middleware/rateLimiter');

const app = express();

// Trust proxy específico para Render (1 nivel de proxy)
app.set('trust proxy', 1);

// Chequeo de configuración al arrancar (solo si falta algo; nunca se imprimen valores).
const REQUIRED_ENV = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'JWT_SECRET', 'MP_ACCESS_TOKEN', 'APP_URL', 'N8N_WEBHOOK_SECRET', 'AI_KEYS_ENCRYPTION_KEY'];
const missingEnv = REQUIRED_ENV.filter((k) => !process.env[k]);
if (missingEnv.length) console.warn('⚠️  Variables de entorno faltantes:', missingEnv.join(', '));

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://cdn.jsdelivr.net"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "http://localhost:3000", "https://chatwith-api-vxfu.onrender.com", "https://crysantem-backend.onrender.com", "https://accounts.google.com", "https://oauth2.googleapis.com", "https://www.googleapis.com", "https://api.crysantem.tech"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      mediaSrc: ["'self'"],
    },
  },
}));

app.use(cors({
  origin: config.cors.allowedOrigins,
  credentials: true,
}));

// Cuerpos chicos en toda la API (frena abusos). Solo guardar el diseño admite imágenes subidas.
const BIG_BODY = /^\/api\/myia\/(config|edit-page\/[^/]+)$/;
const jsonSmall = express.json({ limit: '1mb' });
const jsonBig = express.json({ limit: '10mb' });
app.use((req, res, next) => (BIG_BODY.test(req.path) ? jsonBig : jsonSmall)(req, res, next));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(cookieParser());

// CRÍTICO: Rutas API primero (antes de servir frontend estático)
// Aplicar rate limiter solo a rutas API
// Los webhooks de pago quedan afuera del límite general (reintentan y mandan ráfagas).
const PAYMENT_WEBHOOKS = ['/myia/mercadopago-webhook', '/myia/paypal-webhook'];
app.use('/api', (req, res, next) => (PAYMENT_WEBHOOKS.includes(req.path) ? next() : generalLimiter(req, res, next)));

app.get('/healthz', (req, res) => res.json({ ok: true, missingEnv }));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/legal', require('./routes/legal'));
// /api/ai y /api/config se quitaron: eran de la versión vieja, sin login, y Hablaris no los usa.
app.use('/api/myia', require('./routes/myia'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/track', require('./routes/admin').track);

// Endpoint dedicado para n8n fuera de /api para evitar conflictos con SPA catch-all
// Ruta: /internal/n8n/get-google-tokens
// No está bajo /api, así que el SPA catch-all no lo intercepta
const myiaRouter = require('./routes/myia');
const getGoogleTokensHandler = myiaRouter.stack.find(layer => layer.route?.path === '/get-google-tokens' && layer.route?.methods.post);
if (getGoogleTokensHandler) {
  app.post('/internal/n8n/get-google-tokens', generalLimiter, getGoogleTokensHandler.handle);
  console.log('✅ Endpoint dedicado para n8n registrado: /internal/n8n/get-google-tokens');
}

// Servir archivos estáticos en ruta específica /frontend en lugar de catch-all global
// Esto evita que el catch-all intercepte rutas API
if (config.serveFrontend) {
  // Servir archivos estáticos bajo /frontend
  app.use('/frontend', express.static(path.join(__dirname, '../frontend')));

  // SPA catch-all solo para /frontend (no intercepta /api ni /internal)
  app.get('/frontend/*', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
  });

  // Redirigir raíz a /frontend
  app.get('/', (req, res) => {
    res.redirect('/frontend/');
  });
}

app.use((err, req, res, next) => {
  // Errores del cliente (cuerpo muy grande o JSON roto): no son fallas del servidor.
  if (err && err.type === 'entity.too.large') return res.status(413).json({ success: false, error: 'El envío es demasiado grande.', code: 'PAYLOAD_TOO_LARGE' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ success: false, error: 'El formato del envío no es válido.', code: 'INVALID_JSON' });
  console.error('Error:', err && err.message ? err.message : err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

if (require.main !== module) {
  module.exports = app; // tests
  return;
}

const PORT = config.port;

// Resúmenes automáticos por email del plan Intelligence (cada 15 minutos, de 9 a 21 h de Argentina).
require('./lib/autoSummary').start(require('./config/supabase'), { appUrl: (process.env.APP_URL || config.appUrl).replace(/\/$/, '') });
app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
  console.log(`Ambiente: ${config.nodeEnv}`);
  if (config.serveFrontend) {
    console.log(`Frontend servido desde: ${path.join(__dirname, '../frontend')}`);
  }
});
