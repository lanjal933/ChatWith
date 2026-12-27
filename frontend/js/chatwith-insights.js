/* Hablaris · Panel de un asistente: actividad, cupo y qué preguntan los clientes. */
(function () {
  'use strict';
  var A = window.ChatWithAuth;
  var $ = function (id) { return document.getElementById(id); };
  var PLANS = { responde: 'Responde', asiste: 'Asiste', automatiza: 'Automatiza', intelligence: 'Intelligence' };
  var DAYS = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
  var nf = new Intl.NumberFormat('es-AR');

  var params = new URLSearchParams(location.search);
  var id = params.get('id') || localStorage.getItem('viewingAppId');
  if (!id) { location.replace('myia-home.html'); return; }

  function text(el, v) { if (el) el.textContent = v; }
  function fmtDate(iso, opts) {
    var d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + 'T12:00:00' : iso);
    return isNaN(d) ? '—' : d.toLocaleDateString('es-AR', opts || { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function ago(iso) {
    var s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'recién';
    if (s < 3600) return 'hace ' + Math.floor(s / 60) + ' min';
    if (s < 86400) return 'hace ' + Math.floor(s / 3600) + ' h';
    if (s < 172800) return 'ayer';
    return fmtDate(iso, { day: 'numeric', month: 'short' });
  }
  function li(cls, children) {
    var el = document.createElement('li');
    if (cls) el.className = cls;
    (children || []).forEach(function (c) { el.appendChild(c); });
    return el;
  }
  function node(tag, cls, value) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (value != null) el.textContent = value;
    return el;
  }
  function empty(listEl, msg) { listEl.innerHTML = ''; listEl.appendChild(li('cw-empty', [document.createTextNode(msg)])); }

  // Vuelta de Mercado Pago tras comprar un pack (?pack=<compra>) o link del email de cupo (?packs=1).
  var flash = null;
  var packReturn = params.get('pack');
  var autoOpenPacks = params.get('packs') === '1';
  if (packReturn || autoOpenPacks) history.replaceState(null, '', location.pathname + '?id=' + encodeURIComponent(id));
  var before = packReturn
    ? A.request('/api/myia/credits/sync/' + encodeURIComponent(packReturn), { method: 'POST' }).then(function (b) {
      var r = b.data || {};
      if (r.status === 'approved' && (r.credited || r.already)) flash = { tone: '', msg: 'Listo: se sumaron ' + nf.format(r.messages) + ' mensajes extra a tu asistente. No vencen.' };
      else if (r.status === 'rejected' || r.status === 'cancelled') flash = { tone: 'warn', msg: 'El pago no se aprobó y no se te cobró nada. Podés intentar de nuevo con otro medio de pago.' };
      else flash = { tone: 'warn', msg: 'Mercado Pago todavía está procesando el pago. Los mensajes se suman solos apenas se apruebe.' };
    }).catch(function () {
      flash = { tone: 'warn', msg: 'Todavía no pudimos confirmar el pago. Si se aprobó, los mensajes se suman solos en unos minutos.' };
    })
    : Promise.resolve();

  before.then(function () { return A.request('/api/myia/insights/' + encodeURIComponent(id)); }).then(render).catch(function (err) {
    $('insights').setAttribute('aria-busy', 'false');
    text($('insName'), 'No pudimos cargar el panel');
    var alert = $('insAlert');
    alert.hidden = false;
    alert.textContent = err.status === 404 || err.status === 403
      ? 'Este asistente no existe o no es de tu cuenta.'
      : 'Hubo un problema al traer los datos. Probá recargar en unos segundos.';
    ['insRecent', 'insTop'].forEach(function (k) { $(k).innerHTML = ''; });
  });

  function render(body) {
    var d = body.data, p = d.page, t = d.totals;
    var url = location.origin + '/' + p.slug;
    $('insights').setAttribute('aria-busy', 'false');
    document.title = (p.business_name || 'Asistente') + ' · Panel | Hablaris';

    // Encabezado
    text($('insName'), p.business_name || p.slug);
    var av = $('insAvatar');
    if (p.avatar && /^https?:\/\//.test(p.avatar)) {
      var img = new Image(); img.alt = ''; img.src = p.avatar;
      img.onerror = function () { av.textContent = (p.business_name || '?').charAt(0).toUpperCase(); };
      av.appendChild(img);
    } else av.textContent = (p.business_name || '?').charAt(0).toUpperCase();
    if (p.color && /^#[0-9a-f]{6}$/i.test(p.color)) av.style.background = p.color;
    var pill = node('span', 'cw-pill ' + (p.is_active ? 'cw-pill--ok' : 'cw-pill--warn'), p.is_active ? 'Activo' : 'Sin activar');
    $('insStatus').appendChild(pill);
    var link = $('insUrl'); link.href = url; link.textContent = url.replace(/^https?:\/\//, '');
    $('insOpen').href = url;
    var editUrl = 'myia-edit-flow.html?pageId=' + encodeURIComponent(p.id);
    $('insEdit').href = editUrl; $('insEditTip').href = editUrl;
    $('insShare').addEventListener('click', function () {
      if (window.ChatWithShare) window.ChatWithShare(p.slug, p.business_name || '');
    });
    // Instalar en una web: el generador de código vive en esta misma página.
    var embedBox = $('insEmbed');
    if (embedBox) {
      if (/^borrador-/.test(p.slug) || !p.is_active) {
        embedBox.innerHTML = '<p class="cw-panel__note">Cuando tu asistente esté publicado vas a poder copiar acá el código para tu web.</p>';
      } else {
        var tryRender = function (n) {
          if (window.HablarisEmbed) window.HablarisEmbed.render(embedBox, p.slug);
          else if (n < 40) setTimeout(function () { tryRender(n + 1); }, 150);
        };
        tryRender(0);
      }
    }

    // Aviso principal: lo más importante que el dueño tiene que hacer ahora.
    var alert = $('insAlert'), q = p.quota, pct = q.limit ? q.used / q.limit : 0;
    var canBuy = p.is_active && p.payment_status === 'paid';
    var buy = function () { openPacks(p); };
    if (flash) {
      showAlert(alert, flash.tone, flash.msg);
    } else if (!p.is_active) {
      showAlert(alert, 'warn', 'Tu asistente todavía no está activo: los clientes no pueden escribirle.', 'Activar ahora', 'myia-payment.html', function () {
        localStorage.setItem('pendingPageId', p.id); localStorage.setItem('selectedPlan', p.plan || 'responde');
      });
    } else if (q.limit && pct >= 1 && !q.extra) {
      showAlert(alert, 'warn', 'Tu asistente se quedó sin mensajes este mes y no está respondiendo. Sumá un pack y vuelve a funcionar al instante.', canBuy ? 'Sumar mensajes' : null, null, buy);
    } else if (q.limit && pct >= 0.8 && q.extra < q.limit * 0.2) {
      showAlert(alert, 'warn', 'Usaste el ' + Math.min(100, Math.round(pct * 100)) + '% de los mensajes del mes. Si se terminan, el asistente deja de responder hasta el ' + fmtDate(q.resets_on, { day: 'numeric', month: 'long' }) + '.', canBuy ? 'Sumar mensajes' : null, null, buy);
    } else if (!t.questions_30d) {
      showAlert(alert, '', 'Todavía nadie le escribió en los últimos 30 días. Compartí el link o el QR para que tus clientes lo encuentren.', 'Compartir', null, function () { $('insShare').click(); });
    }

    // Indicadores
    text($('kQuestions'), nf.format(t.questions_30d));
    text($('kPeople'), nf.format(t.conversations_30d));
    text($('kUnanswered'), nf.format(t.unanswered_30d));
    if (t.unanswered_30d) text($('kUnansweredHint'), 'no se descontaron del cupo');
    text($('kSpeed'), t.avg_response_ms == null ? '—' : (t.avg_response_ms / 1000).toFixed(1).replace('.', ',') + ' s');
    var trend = $('kTrend');
    if (t.questions_7d || t.questions_prev_7d) {
      var diff = t.questions_7d - t.questions_prev_7d;
      trend.textContent = (diff > 0 ? '▲ ' : diff < 0 ? '▼ ' : '') + nf.format(t.questions_7d) + ' esta semana' + (t.questions_prev_7d ? ' (antes ' + nf.format(t.questions_prev_7d) + ')' : '');
      trend.className = 'cw-kpi__hint ' + (diff > 0 ? 'is-up' : diff < 0 ? 'is-down' : '');
    }

    // Barras por día
    var bars = $('insBars'), max = Math.max.apply(null, d.daily.map(function (x) { return x.messages; }).concat(1));
    d.daily.forEach(function (day) {
      var b = node('span', day.messages ? '' : 'is-zero');
      b.style.height = day.messages ? Math.max(4, (day.messages / max) * 100) + '%' : '3px';
      b.title = fmtDate(day.date, { weekday: 'short', day: 'numeric', month: 'short' }) + ': ' + day.messages + ' preguntas, ' + day.conversations + ' personas';
      bars.appendChild(b);
    });
    text($('axisFrom'), fmtDate(d.daily[0].date, { day: 'numeric', month: 'short' }));

    // Horas
    var hours = $('insHours'), hmax = Math.max.apply(null, d.hours.concat(1));
    d.hours.forEach(function (n, h) {
      var c = node('span');
      c.style.opacity = n ? (0.2 + 0.8 * n / hmax).toFixed(2) : '0.08';
      c.title = h + ' a ' + (h + 1) + ' h: ' + n + ' preguntas';
      hours.appendChild(c);
    });
    text($('insPeak'), t.busiest_hour == null
      ? 'Cuando empiecen a escribirte vas a ver acá tus horarios más movidos.'
      : 'Te escriben más entre las ' + t.busiest_hour + ' y las ' + (t.busiest_hour + 1) + ' h, sobre todo los ' + DAYS[t.busiest_weekday] + '. Tu asistente responde las 24 h.');

    // Cupo
    text($('qUsed'), nf.format(q.used));
    text($('qLimit'), q.limit ? '/ ' + nf.format(q.limit) : 'sin límite');
    var bar = $('qFill').parentNode;
    requestAnimationFrame(function () { $('qFill').style.width = Math.min(100, pct * 100) + '%'; });
    if (pct >= 1) bar.classList.add('is-full'); else if (pct >= 0.8) bar.classList.add('is-warn');
    text($('qNote'), q.limit && !q.remaining && q.extra
      ? 'Usaste el cupo del plan: ahora responde con tus mensajes extra. El cupo se renueva el ' + fmtDate(q.resets_on, { day: 'numeric', month: 'long' }) + '.'
      : q.limit
      ? 'Te quedan ' + nf.format(q.remaining) + '. Se renuevan el ' + fmtDate(q.resets_on, { day: 'numeric', month: 'long' }) + '.'
      : '');
    if (q.extra) {
      var ex = $('qExtra');
      ex.hidden = false;
      ex.innerHTML = '';
      ex.appendChild(document.createTextNode('+ '));
      ex.appendChild(node('b', '', nf.format(q.extra)));
      ex.appendChild(document.createTextNode(' mensajes extra. Se usan cuando se termina el cupo del mes y no vencen.'));
    }
    if (canBuy) { $('qBuy').hidden = false; $('qBuy').addEventListener('click', buy); }
    var bought = (d.purchases || []).filter(function (x) { return x.status !== 'cancelled'; }).slice(0, 4);
    if (bought.length) {
      var pl = $('qPurchases'); pl.hidden = false;
      bought.forEach(function (x) {
        var st = x.credited_at ? 'sumados' : x.status === 'pending' ? 'pendiente' : x.status === 'rejected' ? 'rechazado' : x.status;
        pl.appendChild(li('', [node('span', '', '+' + nf.format(x.messages) + ' · ' + fmtDate(x.credited_at || x.created_at, { day: 'numeric', month: 'short' })), node('span', '', st)]));
      });
    }
    if (autoOpenPacks && canBuy) setTimeout(buy, 300);

    text($('iPlan'), PLANS[p.plan] || p.plan || '—');
    text($('iSub'), ({ authorized: 'Al día', pending: 'Pendiente de pago', paused: 'Pausada', cancelled: 'Cancelada' })[p.subscription_status] || (p.payment_status === 'paid' ? 'Activa' : 'Sin suscripción'));
    text($('iCreated'), p.created_at ? fmtDate(p.created_at) : '—');
    renderSummary(p);

    // Últimas preguntas
    var recent = $('insRecent');
    recent.innerHTML = '';
    if (!d.recent.length) empty(recent, 'Acá vas a ver lo que te preguntan tus clientes, con la respuesta que les dio el asistente.');
    d.recent.forEach(function (r) {
      var head = node('div', 'cw-conv__q');
      head.appendChild(node('span', '', r.question));
      var time = node('time', '', ago(r.at)); time.dateTime = r.at; time.title = new Date(r.at).toLocaleString('es-AR');
      head.appendChild(time);
      var ans = node('p', 'cw-conv__a' + (r.answered ? '' : ' is-missing'), r.answered ? r.answer.replace(/:::[\s\S]*?:::/g, ' ').replace(/[*_#>`]/g, '').replace(/\s+/g, ' ').trim() : 'No se pudo responder. El cliente vio un aviso para que pruebe de nuevo.');
      recent.appendChild(li('cw-conv', [head, ans]));
    });

    // Más preguntadas
    var top = $('insTop');
    top.innerHTML = '';
    if (!d.top_questions.length) empty(top, 'Todavía no hay preguntas para comparar.');
    d.top_questions.forEach(function (x) {
      top.appendChild(li('', [node('span', 'cw-top__text', x.text), node('span', 'cw-top__count', x.count === 1 ? '1 vez' : x.count + ' veces')]));
    });
  }

  // Resúmenes por email (Intelligence). Los envía Hablaris; no se usa el Gmail del usuario.
  function renderSummary(p) {
    var panel = $('sumPanel');
    if (!panel) return;
    panel.hidden = false;
    if (p.plan !== 'intelligence') { $('sumLocked').hidden = false; return; }
    if (!p.summary) { panel.hidden = true; return; } // el servidor todavía no tiene la función
    var form = $('sumForm'), msg = $('sumMsg');
    form.hidden = false;
    var radio = form.querySelector('input[value="' + (p.summary.frequency || 'weekly') + '"]');
    if (radio) radio.checked = true;
    $('sumEmail').value = p.summary.email || '';
    var say = function (t, kind) { msg.textContent = t; msg.className = 'cw-panel__note' + (kind ? ' is-' + kind : ''); };
    var describe = function (f) {
      return f === 'off' ? 'Apagados: no vas a recibir resúmenes.'
        : 'Te llega ' + (f === 'daily' ? 'cada día' : 'cada semana') + ' por la mañana' +
          (p.summary.last_sent_at ? '. Último: ' + fmtDate(p.summary.last_sent_at, { day: 'numeric', month: 'short' }) + '.' : '.');
    };
    say(describe(p.summary.frequency));

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var freq = (form.querySelector('input[name="sumFreq"]:checked') || {}).value || 'weekly';
      var email = $('sumEmail').value.trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say('Ese email no parece válido.', 'error'); $('sumEmail').focus(); return; }
      $('sumSave').disabled = true;
      var base = '/api/myia/pages/' + encodeURIComponent(p.id);
      var changed = email.toLowerCase() !== String(p.summary.email || '').toLowerCase();
      // Email vacío = el de la cuenta. Uno nuevo se confirma con un código que llega a ese email.
      var body = { frequency: freq };
      if (changed && !email) body.email = '';
      A.request(base + '/summary-settings', { method: 'PUT', body: JSON.stringify(body) })
        .then(function (b) {
          p.summary = b.data || p.summary;
          if (!changed || !email) { $('sumCodeRow').hidden = true; say('Listo. ' + describe(freq), 'ok'); return; }
          return A.request(base + '/summary-email/start', { method: 'POST', body: JSON.stringify({ email: email }) }).then(function (r) {
            if (r.verified) { p.summary = r.data || p.summary; $('sumEmail').value = p.summary.email || ''; say('Listo. Es el email de tu cuenta: no hace falta código.', 'ok'); return; }
            pendingEmail = r.email || email;
            $('sumCodeTo').textContent = pendingEmail;
            $('sumCodeRow').hidden = false;
            $('sumCode').value = '';
            $('sumCode').focus();
            say('Te mandamos un código a ' + pendingEmail + '. Ingresalo para empezar a recibir ahí los resúmenes.', 'ok');
          });
        })
        .catch(function (err) { say(err.message || 'No pudimos guardar. Probá de nuevo.', 'error'); })
        .then(function () { $('sumSave').disabled = false; });
    });
    var pendingEmail = '';
    $('sumCodeOk').addEventListener('click', function () {
      var code = $('sumCode').value.replace(/\D/g, '');
      if (code.length !== 6) { say('El código tiene 6 números.', 'error'); $('sumCode').focus(); return; }
      var btn = this;
      btn.disabled = true;
      A.request('/api/myia/pages/' + encodeURIComponent(p.id) + '/summary-email/confirm', { method: 'POST', body: JSON.stringify({ email: pendingEmail, code: code }) })
        .then(function (r) {
          p.summary = r.data || p.summary;
          $('sumCodeRow').hidden = true;
          say('Email confirmado: los resúmenes van a llegar a ' + pendingEmail + '.', 'ok');
        })
        .catch(function (err) { say(err.message || 'No pudimos confirmar el código.', 'error'); })
        .then(function () { btn.disabled = false; });
    });
    $('sumTest').addEventListener('click', function () {
      var btn = this;
      btn.disabled = true;
      say('Enviando…');
      A.request('/api/myia/pages/' + encodeURIComponent(p.id) + '/summary-test', { method: 'POST' })
        .then(function (b) { say('Te lo mandamos a ' + (b.to || 'tu email') + '. Revisá también la carpeta de spam.', 'ok'); })
        .catch(function (err) { say(err.message || 'No pudimos mandarlo. Probá de nuevo.', 'error'); })
        .then(function () { setTimeout(function () { btn.disabled = false; }, 60000); });
    });
  }

  // Diálogo de packs: elegir uno lleva al pago de Mercado Pago. El precio lo fija el servidor.
  var packsCache = null;
  function openPacks(p) {
    var dlg = document.createElement('dialog');
    dlg.className = 'cw-dialog';
    dlg.innerHTML = '<form method="dialog" class="cw-dialog__close"><button aria-label="Cerrar">×</button></form>' +
      '<h2>Sumar mensajes</h2>' +
      '<p class="cw-packs__note">Se suman a <b></b> y se usan solo cuando se termina el cupo del mes. No vencen. Pago único con Mercado Pago, sin suscripción.</p>' +
      '<div class="cw-packs" id="cwPacks"><div class="cw-skeleton"></div><div class="cw-skeleton"></div><div class="cw-skeleton"></div></div>' +
      '<p class="cw-packs__err" id="cwPacksErr" hidden></p>' +
      '<p class="cw-packs__note">¿Te pasa todos los meses? Subir de plan sale más barato por mensaje. <a class="cw-link" href="myia-plans.html">Ver planes</a></p>';
    dlg.querySelector('.cw-packs__note b').textContent = p.business_name || p.slug;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.showModal();

    var box = dlg.querySelector('#cwPacks'), err = dlg.querySelector('#cwPacksErr');
    var fail = function (m) { err.hidden = false; err.textContent = m; };
    (packsCache ? Promise.resolve(packsCache) : A.request('/api/myia/credit-packs').then(function (b) { return (packsCache = b.data || []); }))
      .then(function (packs) {
        box.innerHTML = '';
        packs.forEach(function (pk) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'cw-pack' + (pk.highlight ? ' is-best' : '');
          if (pk.highlight) b.appendChild(node('span', 'cw-pack__tag', 'Más elegido'));
          b.appendChild(node('span', 'cw-pack__qty', '+' + nf.format(pk.messages)));
          b.appendChild(node('span', 'cw-pack__price', '$ ' + nf.format(pk.price)));
          b.appendChild(node('span', 'cw-pack__unit', '$ ' + nf.format(pk.perMessage) + ' por mensaje'));
          b.addEventListener('click', function () {
            box.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
            b.querySelector('.cw-pack__unit').textContent = 'Abriendo Mercado Pago…';
            A.request('/api/myia/credits/checkout', { method: 'POST', body: JSON.stringify({ pageId: p.id, packId: pk.id }) })
              .then(function (r) { location.href = r.initPoint; })
              .catch(function (e) {
                box.querySelectorAll('button').forEach(function (x) { x.disabled = false; });
                b.querySelector('.cw-pack__unit').textContent = '$ ' + nf.format(pk.perMessage) + ' por mensaje';
                fail(e.message || 'No pudimos iniciar el pago. Probá de nuevo.');
              });
          });
          box.appendChild(b);
        });
      })
      .catch(function () { box.innerHTML = ''; fail('No pudimos cargar los packs. Probá de nuevo en unos segundos.'); });
  }

  function showAlert(el, tone, msg, label, href, onClick) {
    el.hidden = false;
    el.className = 'cw-ins__alert' + (tone ? ' cw-ins__alert--' + tone : '');
    el.textContent = msg;
    if (!label) return;
    var a = document.createElement(href ? 'a' : 'button');
    a.className = 'btn-primary';
    a.textContent = label;
    if (href) a.href = href; else a.type = 'button';
    if (onClick) a.addEventListener('click', onClick);
    el.appendChild(a);
  }
})();
