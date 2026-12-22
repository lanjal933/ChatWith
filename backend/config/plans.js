// Única fuente de verdad de los planes de Hablaris.
// Precios en dos monedas: USD (predeterminada, se cobra con PayPal) y ARS (Mercado Pago).
// `monthly` y `annualTotal` son los montos en ARS; `usd` tiene los mismos campos en dólares.
// El frontend los obtiene con GET /api/myia/plans. No duplicar estos valores en otro lado.
//
// Estrategia de precios: Automatiza funciona como señuelo. Cuesta casi lo mismo que Intelligence
// pero da la mitad de mensajes y no tiene resúmenes automáticos, así que Intelligence se ve como la
// mejor compra (por $14.000 más: doble de mensajes, resúmenes por email y soporte prioritario).
// - Anual = UN cobro por año de `annualTotal` (10 meses: 2 meses gratis).
// - Más de 10.000 mensajes: a medida por WhatsApp.

const PLANS = {
  responde: {
    id: 'responde',
    number: '01',
    name: 'Responde',
    monthly: 49000,
    annualTotal: 490000,
    usd: { monthly: 39, annualTotal: 390 },
    messagesLimit: 1000,
    minimumMonths: 3,
    features: ['sheets'],
    purchasable: true,
  },
  asiste: {
    id: 'asiste',
    number: '02',
    name: 'Asiste',
    monthly: 79000,
    annualTotal: 790000,
    usd: { monthly: 59, annualTotal: 590 },
    messagesLimit: 2500,
    minimumMonths: 3,
    features: ['sheets', 'drive', 'texto_bonito'],
    purchasable: true,
  },
  automatiza: {
    id: 'automatiza',
    number: '03',
    name: 'Automatiza',
    monthly: 145000,
    annualTotal: 1450000,
    usd: { monthly: 109, annualTotal: 1090 },
    messagesLimit: 5000,
    minimumMonths: 6,
    features: ['sheets', 'drive', 'calendar', 'texto_bonito', 'graficos_pro'],
    purchasable: true,
  },
  intelligence: {
    id: 'intelligence',
    number: '04',
    name: 'Intelligence',
    monthly: 159000,
    annualTotal: 1590000,
    usd: { monthly: 119, annualTotal: 1190 },
    messagesLimit: 10000,
    minimumMonths: 6,
    features: ['sheets', 'drive', 'calendar', 'resumenes_email', 'texto_bonito', 'graficos_pro', 'soporte_prioritario'],
    purchasable: true,
    featured: true,
  },
};

const BILLING_TYPES = ['monthly', 'annual'];
const CURRENCIES = ['USD', 'ARS'];
const DEFAULT_CURRENCY = 'USD';

// Packs de mensajes extra (pago único con Mercado Pago). Se suman al asistente y no vencen:
// se usan solo cuando se termina el cupo del mes. Más grande = más barato por mensaje,
// pero siempre más caro que subir de plan (así el upgrade sigue conviniendo).
const MESSAGE_PACKS = {
  pack_500: { id: 'pack_500', name: '500 mensajes', messages: 500, price: 19900 },
  pack_2000: { id: 'pack_2000', name: '2.000 mensajes', messages: 2000, price: 59900, highlight: true },
  pack_5000: { id: 'pack_5000', name: '5.000 mensajes', messages: 5000, price: 119900 },
};

function getPack(id) {
  return Object.prototype.hasOwnProperty.call(MESSAGE_PACKS, id) ? MESSAGE_PACKS[id] : null;
}

function publicPacks() {
  return Object.values(MESSAGE_PACKS).map((p) => ({ ...p, perMessage: Math.round(p.price / p.messages) }));
}

function getPlan(id) {
  return Object.prototype.hasOwnProperty.call(PLANS, id) ? PLANS[id] : null;
}

// Montos del plan en una moneda: { monthly, annualTotal }.
function priceIn(plan, currency) {
  return currency === 'USD' ? plan.usd : { monthly: plan.monthly, annualTotal: plan.annualTotal };
}

// Cómo se cobra cada plan. ARS = Mercado Pago (preapproval.auto_recurring); USD = PayPal.
function getCharge(planId, billingType, currency = 'ARS') {
  const plan = getPlan(planId);
  if (!plan || !plan.purchasable || !BILLING_TYPES.includes(billingType) || !CURRENCIES.includes(currency)) return null;
  const price = priceIn(plan, currency);
  if (billingType === 'annual') {
    return { amount: price.annualTotal, currency, frequency: 12, frequencyType: 'months', label: 'Anual' };
  }
  return { amount: price.monthly, currency, frequency: 1, frequencyType: 'months', label: 'Mensual' };
}

// Equivalente mensual del plan anual (solo para mostrar).
function annualMonthlyEquivalent(plan) {
  return plan.annualTotal ? Math.round(plan.annualTotal / 12) : null;
}

function publicPlans() {
  return Object.values(PLANS).map((p) => ({
    id: p.id,
    number: p.number,
    name: p.name,
    monthly: p.monthly,
    annualTotal: p.annualTotal,
    annualMonthly: annualMonthlyEquivalent(p),
    messagesLimit: p.messagesLimit,
    minimumMonths: p.minimumMonths,
    features: p.features,
    purchasable: p.purchasable,
    featured: !!p.featured,
    perMessage: p.monthly ? Math.round(p.monthly / p.messagesLimit) : null,
    prices: Object.fromEntries(CURRENCIES.map((c) => {
      const pr = priceIn(p, c);
      return [c, { monthly: pr.monthly, annualTotal: pr.annualTotal, annualMonthly: Math.round((pr.annualTotal / 12) * 100) / 100 }];
    })),
  }));
}

module.exports = { PLANS, BILLING_TYPES, CURRENCIES, DEFAULT_CURRENCY, MESSAGE_PACKS, getPlan, getCharge, publicPlans, getPack, publicPacks };
