// Aviso por email al dueño de ChatWith cuando entra una venta, con la cuenta donde queda la plata.
const supabase = require('../config/supabase');
const { noticeEmails } = require('./admins');
const { sendSaleNotice } = require('../services/emailService');
const { getPlan } = require('../config/plans');

const DEPOSITS = {
  mercadopago: {
    name: 'Mercado Pago', label: 'PAYOUT_MP_LABEL', url: 'https://www.mercadopago.com.ar/activities',
    text: 'La cobra Mercado Pago y queda en tu cuenta de Mercado Pago, disponible según el plazo de acreditación que tengas configurado.',
  },
  paypal: {
    name: 'PayPal', label: 'PAYOUT_PAYPAL_LABEL', url: 'https://www.paypal.com/activities',
    text: 'La cobra PayPal y queda en el saldo de tu cuenta de PayPal. Para pasarla a tu banco hay que retirarla desde PayPal.',
  },
};

// Marca la venta como avisada. false = ya se había avisado. Sin la tabla (migración 009) se avisa igual.
async function claim(key) {
  const { error } = await supabase.from('owner_notices').insert({ key });
  if (!error) return true;
  return error.code !== '23505';
}

// Nunca rompe el flujo del pago: cualquier falla queda en el log.
async function notifySale({ provider, saleId, kind, userId, planId, billingType, amount, currency, business }) {
  try {
    const to = noticeEmails();
    const deposit = DEPOSITS[provider];
    if (!to.length || !deposit) return { skipped: true };
    const key = `${provider}:${kind}:${saleId}`;
    if (!(await claim(key))) return { skipped: true };
    const { data: user } = userId
      ? await supabase.from('users').select('email, name').eq('id', userId).maybeSingle()
      : { data: null };
    const plan = planId ? getPlan(planId) : null;
    const sale = {
      kind, provider: deposit.name, saleId: String(saleId), business: business || 'Sin nombre todavía',
      plan: plan ? plan.name : planId || '', billingType, amount, currency,
      buyer: user ? user.email : '', buyerName: user ? user.name : '',
      depositText: deposit.text, depositAccount: String(process.env[deposit.label] || '').trim(), depositUrl: deposit.url,
      panelUrl: `${String(process.env.APP_URL || '').replace(/\/$/, '')}/admin.html`,
    };
    const results = await Promise.all(to.map((email) => sendSaleNotice({ to: email, ...sale })));
    // Si no salió ningún correo, se libera la marca para que el reintento del proveedor vuelva a avisar.
    if (!results.some((r) => r && r.success)) await supabase.from('owner_notices').delete().eq('key', key);
    return { sent: results.filter((r) => r && r.success).length };
  } catch (e) {
    console.error('[aviso de venta]', e.message);
    return { error: true };
  }
}

module.exports = { notifySale };
