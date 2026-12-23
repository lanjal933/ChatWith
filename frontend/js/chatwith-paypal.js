/* Hablaris · Pago en USD con PayPal, dentro de la app (botones de PayPal, sin salir de Hablaris).
   Lo usa myia-payment.html (js/myia-payment-simple.js): si la moneda elegida es USD
   (ChatWithPricing.currency()) y el backend responde enabled en /paypal/status, dibuja los botones en
   #paypalButtons en lugar del botón de Mercado Pago. Requiere las variables PAYPAL_* en Render
   (ver backend/services/paypal.js).
   Flujo: el backend arma el borrador (/paypal/prepare) → el comprador aprueba en PayPal → el backend
   confirma releyendo la suscripción en PayPal (/paypal/confirm) y activa la página. */
(function () {
  'use strict';

  var loading = null;
  var status = null;

  function apiBase() {
    return ((window.API_CONFIG && window.API_CONFIG.backendUrl) || window.BACKEND_API_URL || 'https://crysantem-backend.onrender.com').replace(/\/$/, '');
  }

  // config.js agrega el token de sesión a los fetch hacia la API de Hablaris.
  function post(path, body) {
    return fetch(apiBase() + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res || !res.success) {
          var err = new Error((res && res.error) || 'No pudimos iniciar el pago.');
          err.code = res && res.code;
          throw err;
        }
        return res;
      });
  }

  // ¿El backend tiene PayPal configurado? Devuelve { enabled, clientId, env }.
  function getStatus() {
    if (status) return status;
    status = fetch(apiBase() + '/api/myia/paypal/status')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && j.enabled ? j : { enabled: false }; })
      .catch(function () { return { enabled: false }; });
    return status;
  }
  function isEnabled() { return getStatus().then(function (s) { return !!s.enabled; }); }

  function loadSdk(clientId) {
    if (window.paypal && window.paypal.Buttons) return Promise.resolve(window.paypal);
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'https://www.paypal.com/sdk/js?client-id=' + encodeURIComponent(clientId) + '&vault=true&intent=subscription&currency=USD';
      s.onload = function () { window.paypal && window.paypal.Buttons ? resolve(window.paypal) : reject(new Error('PayPal no inicializó')); };
      s.onerror = function () { loading = null; reject(new Error('No se pudo cargar PayPal')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  // Dibuja los botones en `target` (selector o elemento).
  // opts: { plan, billingType, pageId?, clickId?, onError?(err), onCancel?(), successUrl? (false = no redirigir) }
  function render(target, opts) {
    var box = typeof target === 'string' ? document.querySelector(target) : target;
    if (!box) return Promise.reject(new Error('No hay dónde dibujar los botones de PayPal'));
    var prepared = null;
    return getStatus().then(function (s) {
      if (!s.enabled) { var e = new Error('El pago en dólares todavía no está habilitado.'); e.code = 'PAYPAL_NOT_CONFIGURED'; throw e; }
      return loadSdk(s.clientId);
    }).then(function (paypal) {
      return paypal.Buttons({
        style: { layout: 'vertical', shape: 'pill', label: 'subscribe' },
        // 1. El servidor deja listo el borrador y dice qué plan de PayPal contratar.
        createSubscription: function (data, actions) {
          return post('/api/myia/paypal/prepare', { plan: opts.plan, billingType: opts.billingType || 'monthly', pageId: opts.pageId || null, clickId: opts.clickId || null })
            .then(function (res) {
              prepared = res;
              try { localStorage.setItem('pendingPageId', res.pageId); } catch (e) { /* storage bloqueado */ }
              // custom_id = id de la página: así el servidor sabe a qué página corresponde cada cobro.
              return actions.subscription.create({
                plan_id: res.paypalPlanId,
                custom_id: res.pageId,
                application_context: { shipping_preference: 'NO_SHIPPING', user_action: 'SUBSCRIBE_NOW' }
              });
            });
        },
        // 2. El comprador aprobó: el servidor confirma con PayPal y activa la página.
        onApprove: function (data) {
          return post('/api/myia/paypal/confirm', { pageId: prepared.pageId, subscriptionId: data.subscriptionID })
            .then(function () {
              if (opts.successUrl !== false) {
                window.location.href = 'myia-payment-success.html?pageId=' + encodeURIComponent(prepared.pageId) + '&provider=paypal';
              }
            })
            .catch(function (err) { if (opts.onError) opts.onError(err); });
        },
        onCancel: function () { if (opts.onCancel) opts.onCancel(); },
        onError: function (err) { if (opts.onError) opts.onError(err); }
      }).render(box);
    });
  }

  window.ChatWithPayPal = { isEnabled: isEnabled, render: render };
})();
