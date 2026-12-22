/* Hablaris · Precios en dos monedas (USD predeterminada, ARS opcional).
   Los montos vienen de GET /api/myia/plans (backend/config/plans.js). La tabla de abajo es solo
   el respaldo para que la página muestre precios aunque la API no responda.
   API: ChatWithPricing.currency() / setCurrency(c) / plan(id) / text(id, billing, currency) / onChange(fn) */
(function () {
  'use strict';

  var KEY = 'cw_currency';
  var CURRENCIES = ['USD', 'ARS'];
  var DEFAULT = 'USD';

  var PLANS = {
    responde: { messages: 1000, USD: { monthly: 39, annualTotal: 390 }, ARS: { monthly: 49000, annualTotal: 490000 } },
    asiste: { messages: 2500, USD: { monthly: 59, annualTotal: 590 }, ARS: { monthly: 79000, annualTotal: 790000 } },
    automatiza: { messages: 5000, USD: { monthly: 109, annualTotal: 1090 }, ARS: { monthly: 145000, annualTotal: 1450000 } },
    intelligence: { messages: 10000, USD: { monthly: 119, annualTotal: 1190 }, ARS: { monthly: 159000, annualTotal: 1590000 } }
  };

  var listeners = [];

  function currency() {
    try {
      var v = localStorage.getItem(KEY);
      return CURRENCIES.indexOf(v) >= 0 ? v : DEFAULT;
    } catch (e) { return DEFAULT; }
  }

  function setCurrency(c) {
    if (CURRENCIES.indexOf(c) < 0) return;
    try { localStorage.setItem(KEY, c); } catch (e) { /* storage bloqueado */ }
    listeners.forEach(function (fn) { fn(c); });
  }

  function onChange(fn) { listeners.push(fn); }

  // Número sin símbolo: USD con centavos solo si hacen falta; ARS sin decimales.
  function num(n, cur) {
    if (cur === 'USD') {
      var whole = Math.abs(n - Math.round(n)) < 0.005;
      return n.toLocaleString('es-AR', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
    }
    return Math.round(n).toLocaleString('es-AR');
  }
  function symbol(cur) { return cur === 'USD' ? 'US$' : '$'; }
  function money(n, cur) { return symbol(cur) + (cur === 'USD' ? ' ' : '') + num(n, cur); }

  function plan(id) { return PLANS[id] || null; }

  // Todos los textos de una tarjeta de precio, listos para pintar.
  function text(id, billing, cur) {
    var p = PLANS[id];
    if (!p) return null;
    var pr = p[cur];
    var perMonth = billing === 'annual' ? pr.annualTotal / 12 : pr.monthly;
    var unit = cur === 'USD'
      ? money(pr.monthly / p.messages * 1000, cur) + ' cada 1.000 mensajes'
      : money(pr.monthly / p.messages, cur) + ' por mensaje';
    return {
      symbol: '$', // en la landing el sufijo ya dice la moneda ("USD/mes" o "ARS/mes")
      amount: num(perMonth, cur),
      price: money(perMonth, cur),
      per: cur + '/mes',
      annualTotal: money(pr.annualTotal, cur),
      annualNote: 'Facturado anual: ' + money(pr.annualTotal, cur),
      unit: unit
    };
  }

  // Diferencia Intelligence − Automatiza (texto del señuelo).
  function nudge(cur) {
    return money(PLANS.intelligence[cur].monthly - PLANS.automatiza[cur].monthly, cur);
  }

  function footNote(cur) {
    return cur === 'USD'
      ? 'Precios en dólares estadounidenses (USD).'
      : 'Precios en pesos argentinos. Cobro recurrente con Mercado Pago.';
  }

  // Conecta los botones [data-currency] de un grupo y los mantiene sincronizados.
  function bindSwitch(root) {
    if (!root) return;
    var btns = Array.prototype.slice.call(root.querySelectorAll('[data-currency]'));
    function paint(c) {
      btns.forEach(function (b) {
        var on = b.dataset.currency === c;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }
    btns.forEach(function (b) { b.addEventListener('click', function () { setCurrency(b.dataset.currency); }); });
    onChange(paint);
    paint(currency());
  }

  // Actualiza los montos con los del servidor (si responde). Si no, quedan los de respaldo.
  function refresh() {
    var base = (window.API_CONFIG && window.API_CONFIG.backendUrl) || window.BACKEND_API_URL || 'https://chatwith-api-vxfu.onrender.com';
    if (typeof fetch !== 'function') return;
    fetch(base.replace(/\/$/, '') + '/api/myia/plans')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !j.success || !Array.isArray(j.data)) return;
        var changed = false;
        j.data.forEach(function (p) {
          if (!PLANS[p.id] || !p.prices || !p.prices.USD || !p.prices.ARS) return;
          PLANS[p.id] = {
            messages: p.messagesLimit || PLANS[p.id].messages,
            USD: { monthly: p.prices.USD.monthly, annualTotal: p.prices.USD.annualTotal },
            ARS: { monthly: p.prices.ARS.monthly, annualTotal: p.prices.ARS.annualTotal }
          };
          changed = true;
        });
        if (changed) listeners.forEach(function (fn) { fn(currency()); });
      })
      .catch(function () { /* sin red: quedan los precios de respaldo */ });
  }

  window.ChatWithPricing = {
    currency: currency, setCurrency: setCurrency, onChange: onChange, plan: plan,
    text: text, nudge: nudge, footNote: footNote, money: money, bindSwitch: bindSwitch, refresh: refresh
  };
})();
