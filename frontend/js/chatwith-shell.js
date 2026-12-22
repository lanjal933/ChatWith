/* Hablaris · Shell de la app
   - Agrega una barra superior con la marca en las páginas que no traen navbar.
   - Muestra en qué paso del onboarding está el usuario.
   Solo agrega elementos nuevos: no toca IDs ni clases que usa el resto del JS. */
(function () {
  'use strict';

  var LOGO = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 7.5h14A4.5 4.5 0 0 1 27.5 12v6a4.5 4.5 0 0 1-4.5 4.5h-6L11 27v-4.5H9A4.5 4.5 0 0 1 4.5 18v-6A4.5 4.5 0 0 1 9 7.5Z"/><circle cx="11.5" cy="15" r="1.6"/><circle cx="16" cy="15" r="1.6"/><circle cx="20.5" cy="15" r="1.6"/></svg>';
  var BRAND = '<a href="index.html" class="cw-brand" aria-label="Hablaris, inicio">' + LOGO + '<b class="cw-brand__name">Habla<span>ris</span></b></a>';

  // Orden del flujo: primero se arma el asistente y se paga al final, cuando ya sabés qué comprás.
  var STEPS = [
    { files: ['myia-plans.html'], label: 'Plan', hint: 'Mensajes por mes' },
    { files: ['myia-builder.html'], label: 'Diseño', hint: 'Colores y estilo' },
    { files: ['myia-prompt.html'], label: 'Instrucciones', hint: 'Qué sabe y cómo habla' },
    { files: ['myia-integrations.html', 'myia-oauth.html'], label: 'Integraciones', hint: 'Opcional' },
    { files: ['myia-summary.html'], label: 'Revisar', hint: 'Todo en un vistazo' },
    { files: ['myia-payment.html', 'myia-payment-success.html', 'myia-payment-pending.html', 'myia-payment-failure.html'], label: 'Activar', hint: 'Pago seguro' }
  ];

  var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  var stepIndex = -1;
  for (var i = 0; i < STEPS.length; i++) if (STEPS[i].files.indexOf(page) > -1) stepIndex = i;

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    // Barra superior en páginas sin navbar
    var logged = !!(window.ChatWithAuth && window.ChatWithAuth.isLoggedIn());
    if (!document.querySelector('.navbar') && !document.querySelector('.cw-topbar')) {
      var bar = document.createElement('header');
      bar.className = 'cw-topbar';
      var links = stepIndex > -1
        ? '<a class="cw-topbar__exit" href="myia-home.html">Guardar y salir</a>'
        : '<a class="cw-topbar__exit" href="myia-home.html">Mis asistentes</a>';
      if (logged) links += '<a class="cw-topbar__exit cw-topbar__account" href="cuenta.html">Mi cuenta</a>';
      bar.innerHTML = '<div class="cw-topbar__inner">' + BRAND + '<nav class="cw-topbar__nav">' + links + '</nav></div>';
      document.body.insertBefore(bar, document.body.firstChild);
    }

    // Navbar vieja: "Mi cuenta" en el menú del usuario y acceso por la página nueva
    var dropdown = document.getElementById('authDropdown');
    if (dropdown && !dropdown.querySelector('.cw-account-link')) {
      var link = document.createElement('a');
      link.className = 'navbar-dropdown-item cw-account-link';
      link.href = 'cuenta.html';
      link.textContent = 'Mi cuenta';
      var logout = dropdown.querySelector('.navbar-dropdown-logout');
      dropdown.insertBefore(link, logout || null);
    }
    var authBtn = document.getElementById('authBtn');
    if (authBtn && !logged) {
      authBtn.textContent = 'Ingresar';
      authBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        location.href = window.ChatWithAuth ? window.ChatWithAuth.loginUrl() : 'ingresar.html';
      }, true);
    }

    // Indicador de pasos del onboarding
    if (stepIndex === -1) return;
    var container = document.querySelector(
      '.plans-container > .container, .builder-container, .prompt-container, .integrations-container, .payment-container, .summary-container, .oauth-container'
    );
    if (!container || container.querySelector('.cw-steps')) return;
    var list = document.createElement('ol');
    list.className = 'cw-steps';
    list.setAttribute('aria-label', 'Pasos para crear tu asistente');
    STEPS.forEach(function (s, k) {
      var li = document.createElement('li');
      li.className = 'cw-step' + (k < stepIndex ? ' is-done' : k === stepIndex ? ' is-current' : '');
      if (k === stepIndex) li.setAttribute('aria-current', 'step');
      li.innerHTML = '<span>' + (k + 1) + '. ' + s.label + '<small>' + s.hint + '</small></span>';
      list.appendChild(li);
    });
    container.insertBefore(list, container.firstChild);
  });
})();
