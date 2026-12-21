/* ChatWith · En "Mi cuenta", el acceso al panel aparece solo si el servidor reconoce la cuenta. */
(function () {
  'use strict';
  var A = window.ChatWithAuth;
  if (!A || !A.isLoggedIn()) return;
  function show() {
    var actions = document.querySelector('.cw-account__actions');
    if (!actions || actions.querySelector('.cw-admin-link')) return;
    var a = document.createElement('a');
    a.className = 'btn-secondary cw-admin-link';
    a.href = 'admin.html';
    a.textContent = 'Panel de admin';
    actions.insertBefore(a, actions.firstChild);
  }
  A.request('/api/admin/me').then(show).catch(function (e) { if (e.code === 'NEEDS_VERIFIED_LOGIN') show(); });
})();
