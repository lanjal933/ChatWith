/* Hablaris · Barra de secciones de un panel: resalta dónde estás y oculta enlaces a secciones ocultas.
   <nav class="cw-subnav" data-subnav> con enlaces a #id; cada destino lleva data-subnav-target. */
(function () {
  'use strict';
  var nav = document.querySelector('[data-subnav]');
  if (!nav) return;
  var links = [].slice.call(nav.querySelectorAll('a[href^="#"]'));
  var items = links.map(function (a) {
    var t = document.getElementById(a.getAttribute('href').slice(1));
    if (t) t.setAttribute('data-subnav-target', '');
    return { a: a, t: t };
  }).filter(function (x) { return x.t; });

  function visible(t) { return !t.hidden && t.getClientRects().length > 0; }
  function sync() {
    items.forEach(function (x) { x.a.hidden = !!x.t.hidden; });
  }
  function active() {
    var best = null, y = 120;
    items.forEach(function (x) {
      if (x.a.hidden || !visible(x.t)) return;
      if (x.t.getBoundingClientRect().top <= y) best = x;
    });
    if (!best) best = items.filter(function (x) { return !x.a.hidden; })[0];
    items.forEach(function (x) {
      var on = x === best;
      x.a.classList.toggle('is-active', on);
      if (on) x.a.setAttribute('aria-current', 'true'); else x.a.removeAttribute('aria-current');
    });
    if (best && nav.scrollWidth > nav.clientWidth) {
      var l = best.a.offsetLeft - 16;
      if (Math.abs(nav.scrollLeft - l) > 40) nav.scrollTo({ left: l, behavior: 'smooth' });
    }
  }
  var tick = false;
  function onScroll() { if (tick) return; tick = true; setTimeout(function () { tick = false; active(); }, 60); }

  items.forEach(function (x) {
    new MutationObserver(function () { sync(); active(); }).observe(x.t, { attributes: true, attributeFilter: ['hidden'] });
  });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  nav.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var t = document.getElementById(a.getAttribute('href').slice(1));
    if (!t) return;
    e.preventDefault();
    t.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (history.replaceState) history.replaceState(null, '', a.getAttribute('href'));
    if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
    t.focus({ preventScroll: true });
  });
  sync(); active();
  setTimeout(function () { sync(); active(); }, 800);
})();
