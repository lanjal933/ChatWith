#!/usr/bin/env node
// Crea en PayPal el producto "ChatWith" y los 8 planes de suscripción (4 planes × mensual/anual,
// con los precios en USD de config/plans.js) e imprime las variables PAYPAL_PLAN_* para pegar en Render.
//
// Uso (PowerShell), con las credenciales de la app REST de PayPal en el entorno de esa sesión:
//   $env:PAYPAL_ENV = 'sandbox'          # o 'live'
//   $env:PAYPAL_CLIENT_ID = '...'
//   $env:PAYPAL_CLIENT_SECRET = '...'
//   cd backend; node scripts/paypal-setup.js
//
// Corre UNA vez por entorno (sandbox y live son cuentas distintas, cada una con sus propios planes).
// Si se corre dos veces crea planes duplicados: usa los IDs de la última corrida o borra los viejos en PayPal.
const paypal = require('../services/paypal');
const { PLANS } = require('../config/plans');

async function main() {
  for (const k of ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET']) {
    if (!process.env[k]) { console.error(`Falta ${k} en el entorno.`); process.exit(1); }
  }
  const env = process.env.PAYPAL_ENV === 'live' ? 'live' : 'sandbox';
  console.error(`Entorno: ${env}. Creando producto y planes en PayPal…`);

  const product = await paypal.createProduct('ChatWith', 'Asistente de IA para tu página web');
  console.error(`Producto creado: ${product.id}`);

  const lines = [`PAYPAL_ENV=${env}`];
  for (const plan of Object.values(PLANS).filter((p) => p.purchasable)) {
    for (const billingType of ['monthly', 'annual']) {
      const amount = billingType === 'annual' ? plan.usd.annualTotal : plan.usd.monthly;
      const created = await paypal.createPlan({
        productId: product.id,
        name: `ChatWith ${plan.name} ${billingType === 'annual' ? 'anual' : 'mensual'}`,
        description: `ChatWith ${plan.name} - facturación ${billingType === 'annual' ? 'anual' : 'mensual'}`,
        amount, billingType,
      });
      console.error(`  ${plan.name} ${billingType}: US$ ${amount} → ${created.id}`);
      lines.push(`${paypal.planVar(plan.id, billingType)}=${created.id}`);
    }
  }
  console.error('\nListo. Pegá estas variables en Render (Environment) del backend:\n');
  console.log(lines.join('\n'));
}

main().catch((err) => {
  const detail = err.response ? JSON.stringify(err.response.data) : err.message;
  console.error('Error:', detail);
  process.exit(1);
});
