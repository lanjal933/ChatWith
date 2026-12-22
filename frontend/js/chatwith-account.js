/* Hablaris · Mi cuenta (cuenta.html) */
(function () {
  'use strict';
  var A = window.ChatWithAuth;
  if (!A || !A.isLoggedIn()) return; // chatwith-auth.js ya redirige a ingresar.html
  var $ = function (id) { return document.getElementById(id); };

  var PLAN_NAMES = { responde: 'Responde', asiste: 'Asiste', automatiza: 'Automatiza', intelligence: 'Intelligence',
    pack_500: '+500 mensajes', pack_2000: '+2.000 mensajes', pack_5000: '+5.000 mensajes' };
  var KIND = {
    subscription_created: 'Suscripción iniciada',
    subscription_status: 'Cambio de suscripción',
    charge: 'Cobro',
    dev_checkout: 'Prueba de desarrollo',
    credit_pack: 'Pack de mensajes',
  };
  var STATUS = {
    approved: ['Aprobado', 'ok'], authorized: ['Activa', 'ok'], pending: ['Pendiente', 'warn'],
    in_process: ['En proceso', 'warn'], paused: ['Pausada', 'warn'], cancelled: ['Cancelada', 'off'],
    rejected: ['Rechazado', 'bad'], refunded: ['Reintegrado', 'off'], charged_back: ['Contracargo', 'bad'],
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function date(v) { return v ? new Date(v).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; }
  function money(v, cur) {
    if (v == null) return '—';
    return Number(v).toLocaleString('es-AR', { style: 'currency', currency: cur || 'ARS', maximumFractionDigits: 0 });
  }
  function pill(label, tone) { return '<span class="cw-pill cw-pill--' + tone + '">' + esc(label) + '</span>'; }

  $('logoutBtn').addEventListener('click', function () { A.logout('index.html'); });

  // El panel de una página lee el ID desde localStorage.viewingPageId
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-panel-id]');
    if (a) { try { localStorage.setItem('viewingPageId', a.getAttribute('data-panel-id')); } catch (err) { /* noop */ } }
  });

  // Perfil
  A.profile().then(function (u) {
    var first = (u.name || '').split(' ')[0];
    $('helloName').textContent = first ? ', ' + first : '';
    $('helloEmail').textContent = u.email;
    $('pfName').textContent = u.name || '—';
    $('pfEmail').textContent = u.email;
    $('pfProvider').textContent = u.auth_provider === 'google' ? 'Google' : u.auth_provider === 'email' ? 'Código por email' : 'Email y contraseña';
    $('pfCreated').textContent = date(u.created_at);
  }).catch(function (e) {
    if (e.status === 401 || e.status === 403) return A.require();
    $('helloEmail').textContent = localStorage.getItem('userEmail') || '';
  });

  // Asistentes / suscripciones
  A.request('/api/myia/user-apps/me').then(function (b) {
    var apps = b.data || [];
    if (!apps.length) {
      $('subsList').innerHTML = '<li class="cw-empty">Todavía no creaste ningún asistente. <a class="cw-link" href="myia-plans.html">Crear el primero</a></li>';
      return;
    }
    $('subsList').innerHTML = apps.slice(0, 6).map(function (p) {
      var plan = PLAN_NAMES[p.payment_plan || p.plan] || '—';
      var tone, label;
      if (p.payment_method === 'Prueba desarrollo') { tone = 'dev'; label = 'Prueba'; }
      else if (p.is_active && p.payment_status === 'paid') { tone = 'ok'; label = 'Activa'; }
      else if (p.payment_status === 'cancelled') { tone = 'off'; label = 'Cancelada'; }
      else if (p.payment_status === 'unpaid') { tone = 'warn'; label = 'Pago pendiente'; }
      else { tone = 'warn'; label = 'Sin pagar'; }
      var draft = /^borrador-/.test(p.slug || '');
      var name = p.business_name || p.page_name || (draft ? 'Asistente en configuración' : p.slug);
      return '<li class="cw-sub">' +
        '<div class="cw-sub__main"><strong>' + esc(name) + '</strong>' +
        '<span>' + esc(plan) + (p.billing_type === 'annual' ? ' · anual' : ' · mensual') + (draft ? '' : ' · ' + esc(p.slug)) + '</span></div>' +
        pill(label, tone) +
        '<div class="cw-sub__links">' +
        (draft ? '<a class="cw-link" href="myia-builder.html">Terminar configuración</a>'
               : '<a class="cw-link" href="' + esc(p.slug) + '" target="_blank" rel="noopener">Ver</a>' +
                 '<a class="cw-link" href="myia-dashboard-page.html" data-panel-id="' + esc(p.id) + '">Panel</a>') +
        '</div></li>';
    }).join('');
  }).catch(function () {
    $('subsList').innerHTML = '<li class="cw-empty">No pudimos cargar tus asistentes. Recargá la página.</li>';
  });

  // Historial de pagos
  A.request('/api/myia/payments').then(function (b) {
    var rows = b.data || [];
    if (!rows.length) {
      $('payRows').innerHTML = '<tr><td colspan="6" class="cw-table__empty">Todavía no hay movimientos. Cuando pagues una suscripción, cada cobro va a aparecer acá.</td></tr>';
      return;
    }
    $('payRows').innerHTML = rows.map(function (r) {
      var st = STATUS[r.status] || [r.status, 'off'];
      if (r.provider === 'dev') st = ['Sin cobro', 'dev'];
      return '<tr>' +
        '<td data-label="Fecha">' + date(r.occurred_at) + '</td>' +
        '<td data-label="Movimiento">' + esc(KIND[r.kind] || r.kind) + '</td>' +
        '<td data-label="Asistente">' + esc(/^borrador-/.test(r.page_label || '') ? 'En configuración' : (r.page_label || '—')) + '</td>' +
        '<td data-label="Plan">' + esc(PLAN_NAMES[r.plan] || r.plan || '—') + (r.billing_type === 'annual' ? ' (anual)' : '') + '</td>' +
        '<td data-label="Monto" class="num">' + money(r.amount, r.currency) + '</td>' +
        '<td data-label="Estado">' + pill(st[0], st[1]) + '</td>' +
        '</tr>';
    }).join('');
  }).catch(function () {
    $('payRows').innerHTML = '<tr><td colspan="6" class="cw-table__empty">No pudimos cargar el historial. Recargá la página.</td></tr>';
  });
})();
