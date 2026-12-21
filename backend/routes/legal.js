// Botón de arrepentimiento (Ley 24.240 art. 34 y Resolución 424/2020).
// La persona deja sus datos, recibe un código de trámite por email y el pedido llega a Crysantem.
const express = require('express');
const crypto = require('crypto');
const { generalLimiter } = require('../middleware/rateLimiter');
const { checkEmail } = require('../lib/emailPolicy');
const emailService = require('../services/emailService');

const router = express.Router();
const recent = new Map(); // ip → [timestamps]

function tooMany(ip) {
  const now = Date.now();
  const list = (recent.get(ip) || []).filter((t) => now - t < 3600e3);
  if (list.length >= 3) return true;
  list.push(now);
  recent.set(ip, list);
  return false;
}

const clean = (v, max) => String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

router.post('/arrepentimiento', generalLimiter, async (req, res) => {
  try {
    const name = clean(req.body && req.body.name, 120);
    const detail = clean(req.body && req.body.detail, 1000);
    const contractedOn = clean(req.body && req.body.contractedOn, 20);
    if (name.length < 2) return res.status(400).json({ success: false, error: 'Ingresá tu nombre.', code: 'INVALID_NAME' });
    const check = await checkEmail(req.body && req.body.email);
    if (!check.ok) return res.status(400).json({ success: false, error: check.message, code: check.code });
    if (process.env.NODE_ENV !== 'test' && tooMany(req.ip)) {
      return res.status(429).json({ success: false, error: 'Ya recibimos varios pedidos desde esta conexión. Escribinos a consultas@crysantem.tech.', code: 'TOO_MANY' });
    }

    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const code = `ARR-${day}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const inbox = process.env.LEGAL_INBOX || 'consultas@crysantem.tech';
    const data = { code, name, email: check.email, detail, contractedOn, at: new Date().toISOString() };

    const toUser = await emailService.sendWithdrawalReceipt({ to: check.email, ...data });
    await emailService.sendWithdrawalNotice({ to: inbox, ...data });
    console.log('[legal] pedido de arrepentimiento', code);
    if (!toUser.success && !toUser.skipped) {
      return res.status(502).json({ success: false, error: 'No pudimos enviarte el comprobante. Escribinos a consultas@crysantem.tech con este código: ' + code, code: 'EMAIL_FAILED', tracking: code });
    }
    res.json({ success: true, tracking: code });
  } catch (error) {
    console.error('[legal] arrepentimiento:', error.message);
    res.status(500).json({ success: false, error: 'No pudimos registrar el pedido. Escribinos a consultas@crysantem.tech.' });
  }
});

module.exports = router;
