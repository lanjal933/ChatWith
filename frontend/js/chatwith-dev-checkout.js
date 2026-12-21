/* ChatWith · "Prueba desarrollo" en Planes (TEMPORAL)
   Solo aparece si el backend habilita la cuenta (coworkers / DEV_CHECKOUT_EMAILS).
   Crea la suscripción como prueba (sin cobro), la registra en el historial y sigue al Diseño. */
(function () {
  'use strict';
  var A = window.ChatWithAuth;
  if (!A || !A.isLoggedIn()) return;

  function billing() {
    var t = document.getElementById('billingToggle');
    return t && t.classList.contains('active') ? 'annual' : 'monthly';
  }

  A.request('/api/myia/dev-checkout/status').then(function (b) {
    if (!b.enabled) return;
    document.querySelectorAll('.plan-card[data-plan]').forEach(function (card) {
      var plan = card.getAttribute('data-plan');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cw-devbtn';
      btn.textContent = 'Prueba desarrollo (sin pago)';
      btn.title = 'Solo visible para cuentas de prueba. Crea el asistente sin cobrar.';
      btn.addEventListener('click', function (e) {
        e.stopPropagation(); // que no seleccione la tarjeta
        btn.disabled = true;
        btn.textContent = 'Creando…';
        var type = billing();
        A.request('/api/myia/dev-checkout', { method: 'POST', body: JSON.stringify({ plan: plan, billingType: type }) })
          .then(function (r) {
            try {
              localStorage.setItem('selectedPlan', plan);
              localStorage.setItem('billingType', type);
              localStorage.setItem('pendingPageId', r.pageId);
            } catch (err) { /* noop */ }
            location.href = 'myia-builder.html';
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = 'Prueba desarrollo (sin pago)';
            alert(err.message || 'No se pudo crear la prueba.');
          });
      });
      card.appendChild(btn);
    });
  }).catch(function () { /* sin prueba: se muestra solo el flujo normal */ });
})();
