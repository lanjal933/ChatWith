/* Hablaris · Panel de administración. Los datos solo salen del servidor para las cuentas habilitadas. */
(function () {
  'use strict';
  var A = window.ChatWithAuth;
  if (!A || !A.isLoggedIn()) return;
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var num = function (v) { return Number(v || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 }); };
  var cash = function (v, cur) { return (cur === 'USD' ? 'US$ ' : 'ARS ') + num(v); };
  var date = function (v) { return v ? new Date(v).toLocaleDateString('es-AR') : '—'; };
  var shortDay = function (d) { return d.slice(8, 10) + '/' + d.slice(5, 7); };
  var STATUS = { approved: 'Cobrado', completed: 'Cobrado', refunded: 'Reintegrado', reversed: 'Revertido', charged_back: 'Contracargo' };

  function chart(host, points, label, format) {
    host.textContent = '';
    var box = el('div', 'adm-chart');
    var max = points.reduce(function (m, p) { return Math.max(m, p.value); }, 0);
    var readout = el('div', 'adm-chart__readout', max ? 'Máximo en un día: ' + format(max) : 'Todavía no hay datos en este período.');
    var rest = readout.textContent;
    var plot = el('div', 'adm-chart__plot');
    points.forEach(function (p) {
      var col = el('button', 'adm-chart__col');
      col.type = 'button';
      var text = shortDay(p.day) + ': ' + format(p.value);
      col.setAttribute('aria-label', label + ' ' + text);
      var bar = el('i');
      bar.style.height = max && p.value > 0 ? Math.max(2, (p.value / max) * 100) + '%' : '0';
      col.appendChild(bar);
      ['mouseenter', 'focus'].forEach(function (ev) { col.addEventListener(ev, function () { readout.textContent = text; }); });
      ['mouseleave', 'blur'].forEach(function (ev) { col.addEventListener(ev, function () { readout.textContent = rest; }); });
      plot.appendChild(col);
    });
    var axis = el('div', 'adm-chart__axis');
    axis.appendChild(el('span', null, shortDay(points[0].day)));
    axis.appendChild(el('span', null, shortDay(points[points.length - 1].day)));
    var details = el('details');
    details.appendChild(el('summary', null, 'Ver como tabla'));
    var table = el('table', 'cw-table');
    points.filter(function (p) { return p.value; }).forEach(function (p) {
      var tr = el('tr');
      tr.appendChild(el('td', null, shortDay(p.day)));
      tr.appendChild(el('td', 'num', format(p.value)));
      table.appendChild(tr);
    });
    details.appendChild(table);
    [readout, plot, axis, details].forEach(function (n) { box.appendChild(n); });
    host.appendChild(box);
  }

  function ranking(host, items) {
    host.textContent = '';
    if (!items.length) { host.appendChild(el('p', 'adm__muted', 'Sin datos todavía.')); return; }
    var list = el('ul', 'adm-list');
    items.forEach(function (it) {
      var li = el('li');
      var bar = el('i');
      bar.style.width = (it.count / items[0].count) * 100 + '%';
      li.appendChild(bar);
      li.appendChild(el('span', null, it.name));
      li.appendChild(el('span', null, num(it.count)));
      list.appendChild(li);
    });
    host.appendChild(list);
  }

  function rows(id, data, cells, empty) {
    var body = $(id);
    body.textContent = '';
    if (!data.length) {
      var tr = el('tr'); var td = el('td', 'cw-table__empty', empty); td.colSpan = cells.length; tr.appendChild(td); body.appendChild(tr);
      return;
    }
    data.forEach(function (item) {
      var row = el('tr');
      cells.forEach(function (c) { row.appendChild(el('td', c.num ? 'num' : null, c.get(item) || '—')); });
      body.appendChild(row);
    });
  }

  function render(d) {
    var tiles = [
      ['Visitas', num(d.visits.total)], ['Páginas vistas', num(d.visits.views)],
      ['Cuentas nuevas', num(d.users.new) + ' (' + num(d.users.total) + ' en total)'],
      ['Ventas nuevas', num(d.sales.new)], ['Clientes activos', num(d.sales.active)], ['Sin terminar de pagar', num(d.sales.unpaid)]
    ];
    d.money.forEach(function (m) { tiles.push(['Ingresos ' + m.currency + ' del período', cash(m.period, m.currency)]); });
    $('admTiles').textContent = '';
    tiles.forEach(function (t) {
      var box = el('div', 'adm__tile');
      box.appendChild(el('span', null, t[0]));
      box.appendChild(el('b', null, t[1]));
      $('admTiles').appendChild(box);
    });

    $('visitsNote').textContent = d.visits.ready ? 'Conteo propio, sin cookies ni direcciones IP.' : 'Falta correr la migración 009 en Supabase para empezar a contar visitas.';
    chart($('visitsChart'), d.visits.daily.map(function (x) { return { day: x.day, value: x.visits }; }), 'Visitas', num);
    ranking($('topPages'), d.visits.pages);
    ranking($('topSources'), d.visits.sources);
    ranking($('topDevices'), d.visits.devices);

    var money = $('money');
    money.textContent = '';
    if (!d.money.length) money.appendChild(el('p', 'adm__muted', d.paymentsReady ? 'Todavía no hay cobros confirmados.' : 'No se pudo leer el historial de pagos.'));
    d.money.forEach(function (m) {
      money.appendChild(el('h3', null, m.currency + ' · ' + cash(m.period, m.currency) + ' en el período · ' + cash(m.total, m.currency) + ' histórico' + (m.refunds ? ' · reintegros ' + cash(m.refunds, m.currency) : '')));
      var host = el('div');
      money.appendChild(host);
      chart(host, m.daily.map(function (x) { return { day: x.day, value: x.amount }; }), 'Ingresos', function (v) { return cash(v, m.currency); });
    });

    rows('methods', d.methods, [
      { get: function (x) { return x.method; } }, { get: function (x) { return x.currency; } },
      { num: true, get: function (x) { return num(x.count); } }, { num: true, get: function (x) { return cash(x.amount, x.currency); } }
    ], 'Sin cobros en el período.');
    rows('customers', d.customers, [
      { get: function (c) { return c.email; } }, { get: function (c) { return c.business; } },
      { get: function (c) { return c.plan + (c.billing === 'annual' ? ' (anual)' : ''); } }, { get: function (c) { return c.method; } },
      { get: function (c) { return date(c.since); } }, { get: function (c) { return c.active ? 'Activo' : 'Inactivo'; } }
    ], 'Todavía no hay compradores.');
    rows('payments', d.payments, [
      { get: function (p) { return date(p.date); } }, { get: function (p) { return p.email; } },
      { get: function (p) { return p.assistant; } }, { get: function (p) { return p.method + (p.kind === 'credit_pack' ? ' · pack' : ''); } },
      { num: true, get: function (p) { return cash(p.amount, p.currency); } }, { get: function (p) { return STATUS[p.status] || p.status; } }
    ], 'Todavía no hay cobros.');
  }

  function gate(title, text, action) {
    $('admBody').hidden = true;
    var box = $('admGate');
    box.textContent = '';
    box.className = 'adm__gate';
    box.hidden = false;
    box.appendChild(el('h2', null, title));
    box.appendChild(el('p', 'adm__muted', text));
    if (action) box.appendChild(action);
  }

  var asked = 0;
  function load(days) {
    var turn = ++asked;
    $('admStatus').textContent = 'Cargando…';
    A.request('/api/admin/stats?days=' + days).then(function (b) {
      if (turn !== asked) return;
      $('admGate').hidden = true;
      $('admBody').hidden = false;
      render(b.data);
      $('admStatus').textContent = 'Actualizado a las ' + new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
    }).catch(function (e) {
      if (turn !== asked) return;
      $('admStatus').textContent = '';
      if (e.code === 'NEEDS_VERIFIED_LOGIN') {
        var again = el('button', 'btn-primary', 'Volver a entrar');
        again.type = 'button';
        again.addEventListener('click', function () { A.clearSession(); location.href = A.loginUrl('admin.html'); });
        gate('Falta un paso', e.message, again);
      } else if (e.status === 404) gate('Página no encontrada', 'Esta dirección no está disponible para tu cuenta.');
      else gate('No pudimos cargar el panel', 'Probá de nuevo en unos minutos.');
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('.adm__range button'), function (btn) {
    btn.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.adm__range button'), function (x) { x.classList.toggle('is-active', x === btn); });
      load(btn.getAttribute('data-days'));
    });
  });
  load(28);
})();
