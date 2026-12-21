/* ChatWith · Landing
   El contenido es visible sin JS. Si GSAP no carga o el usuario prefiere
   movimiento reducido, la página queda estática y completa. */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var yearEl = $('#year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Nav: fondo al scrollear, se esconde al bajar ---------- */
  var nav = $('#nav');
  var lastY = 0;
  function onScroll() {
    var y = window.scrollY;
    nav.classList.toggle('is-scrolled', y > 24);
    var menuOpen = $('#navLinks').classList.contains('is-open');
    nav.classList.toggle('is-hidden', !menuOpen && y > 600 && y > lastY);
    lastY = y;
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  var toggle = $('#navToggle');
  var links = $('#navLinks');
  toggle.addEventListener('click', function () {
    var open = links.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
  });
  $$('a', links).forEach(function (a) {
    a.addEventListener('click', function () {
      links.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    });
  });

  /* ---------- Brillo que sigue al cursor en las tarjetas ---------- */
  $$('.glow-card').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  /* ---------- Moneda (USD predeterminada / ARS) ---------- */
  var Pricing = window.ChatWithPricing;
  var billingNow = 'monthly';
  // Vuelca los montos de la moneda elegida en los data-* que usa el toggle mensual/anual.
  function applyCurrency(cur) {
    if (!Pricing) return;
    $$('.plan__price[data-plan]').forEach(function (box) {
      var id = box.dataset.plan;
      var m = Pricing.text(id, 'monthly', cur);
      var a = Pricing.text(id, 'annual', cur);
      if (!m) return;
      var b = $('b', box);
      b.dataset.monthly = m.amount;
      b.dataset.annual = a.amount;
      b.textContent = billingNow === 'annual' ? a.amount : m.amount;
      $('.cur', box).textContent = m.symbol;
      $('.per', box).textContent = m.per;
      var card = box.closest('.plan');
      var note = $('.plan__note', card);
      if (note) {
        note.dataset.annualNote = m.annualNote;
        note.textContent = billingNow === 'annual' ? m.annualNote : ' ';
      }
      var unit = $('.plan__unit', card);
      if (unit) unit.textContent = m.unit + (unit.classList.contains('plan__unit--best') ? ' · el más conveniente' : '');
    });
    $$('[data-nudge]').forEach(function (el) { el.textContent = Pricing.nudge(cur) + ' más'; });
    var foot = $('#currencyFoot');
    if (foot) foot.textContent = Pricing.footNote(cur);
  }
  if (Pricing) {
    Pricing.onChange(applyCurrency);
    Pricing.bindSwitch($('#currencySwitch'));
    applyCurrency(Pricing.currency());
    Pricing.refresh();
  }

  /* ---------- Toggle mensual / anual ---------- */
  var billingBtns = $$('.billing__opt');
  var pill = $('.billing__pill');
  function placePill(btn) {
    pill.style.width = btn.offsetWidth + 'px';
    pill.style.transform = 'translateX(' + (btn.offsetLeft - 5) + 'px)';
  }
  function setBilling(type) {
    billingNow = type;
    billingBtns.forEach(function (b) {
      var on = b.dataset.billing === type;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
      if (on) placePill(b);
    });
    $$('.plan__price b[data-monthly]').forEach(function (el) {
      var next = type === 'annual' ? el.dataset.annual : el.dataset.monthly;
      if (hasGSAP && !reduceMotion) {
        gsap.fromTo(el, { yPercent: 0, opacity: 1 }, {
          yPercent: -30, opacity: 0, duration: 0.18, ease: 'power2.in',
          onComplete: function () {
            el.textContent = next;
            gsap.fromTo(el, { yPercent: 30, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.35, ease: 'power3.out' });
          }
        });
      } else {
        el.textContent = next;
      }
    });
    $$('.plan__note[data-annual-note]').forEach(function (el) {
      el.textContent = type === 'annual' ? el.dataset.annualNote : ' ';
    });
    try { localStorage.setItem('billingType', type); } catch (e) { /* storage bloqueado */ }
  }
  billingBtns.forEach(function (b) { b.addEventListener('click', function () { setBilling(b.dataset.billing); }); });
  window.addEventListener('load', function () { placePill($('.billing__opt.is-active')); });
  window.addEventListener('resize', function () { placePill($('.billing__opt.is-active')); });
  placePill($('.billing__opt.is-active'));

  /* ---------- Conversación de ejemplo en el hero ---------- */
  var box = $('#heroMessages');
  var script = [
    { who: 'user', text: '¡Hola! ¿Tienen mesa para 4 el sábado a la noche?' },
    { who: 'ai', html: '¡Hola! El sábado tengo lugar a las <b>21:00</b> o a las <b>22:30</b>. ¿Cuál te queda mejor?' },
    { who: 'user', text: 'A las 21 está perfecto. A nombre de Sofía.' },
    { who: 'ai', html: 'Listo, Sofía. Reservé una mesa para 4 el <b>sábado a las 21:00</b> y te mandé la confirmación por mail.<br><span class="msg__chip">Ver reserva →</span>', event: true }
  ];
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function addMsg(item) {
    var el = document.createElement('div');
    el.className = 'msg msg--' + item.who;
    if (item.html) el.innerHTML = item.html; else el.textContent = item.text;
    box.appendChild(el);
    return el;
  }
  function addTyping() {
    var el = document.createElement('div');
    el.className = 'msg msg--ai typing';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i></i><i></i><i></i>';
    box.appendChild(el);
    return el;
  }
  function popCard(sel) {
    var c = $(sel);
    if (!c || !hasGSAP || reduceMotion) return;
    gsap.fromTo(c, { y: 16, opacity: 0, scale: 0.94 }, { y: 0, opacity: 1, scale: 1, duration: 0.7, ease: 'back.out(1.6)' });
  }
  async function playChat() {
    if (reduceMotion) { script.forEach(addMsg); return; }
    /* eslint-disable no-await-in-loop */
    while (true) {
      box.innerHTML = '';
      await wait(700);
      for (var i = 0; i < script.length; i++) {
        var item = script[i];
        if (item.who === 'ai') {
          var t = addTyping();
          await wait(1100);
          t.remove();
        }
        addMsg(item);
        if (item.event) { popCard('.float-card--a'); await wait(500); popCard('.float-card--b'); }
        await wait(item.who === 'user' ? 900 : 1700);
      }
      await wait(3500);
    }
  }
  if (box) playChat();

  /* ---------- Contadores ---------- */
  function formatNum(n, fmt) { return fmt === 'es' ? n.toLocaleString('es-AR') : String(n); }
  var counters = $$('[data-count]');
  if ('IntersectionObserver' in window && !reduceMotion) {
    counters.forEach(function (el) { el.textContent = '0' + (el.dataset.suffix || ''); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target, end = +el.dataset.count, start = performance.now(), dur = 1600;
        (function tick(now) {
          var p = Math.min(1, (now - start) / dur), eased = 1 - Math.pow(1 - p, 4);
          el.textContent = formatNum(Math.round(end * eased), el.dataset.format) + (el.dataset.suffix || '');
          if (p < 1) requestAnimationFrame(tick);
        })(start);
        io.unobserve(el);
      });
    }, { threshold: 0.6 });
    counters.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Pasos: cambio de panel ---------- */
  var steps = $$('.step');
  var panels = $$('.panel');
  var bar = $('#stepsBar');
  var currentStep = 0;
  function setStep(i) {
    if (i === currentStep) return;
    currentStep = i;
    steps.forEach(function (s, k) { s.classList.toggle('is-active', k === i); });
    panels.forEach(function (p, k) { p.classList.toggle('is-active', k === i); });
    if (bar) bar.style.width = ((i + 1) / steps.length * 100) + '%';
  }

  /* Sin GSAP o con movimiento reducido: avance automático + click */
  if (!hasGSAP || reduceMotion) {
    steps.forEach(function (s, k) { s.addEventListener('click', function () { setStep(k); }); });
    if (!reduceMotion) setInterval(function () { setStep((currentStep + 1) % steps.length); }, 3500);
    return;
  }

  /* =====================================================================
     A partir de acá: efectos con GSAP + ScrollTrigger
     ===================================================================== */
  gsap.registerPlugin(ScrollTrigger);

  /* Scroll suave con Lenis (si cargó) */
  if (typeof window.Lenis !== 'undefined') {
    var lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
    gsap.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href');
        if (id.length < 2) return;
        var target = $(id);
        if (!target) return;
        e.preventDefault();
        lenis.scrollTo(target, { offset: -70 });
      });
    });
  }

  /* Título del hero: palabras que suben desde una máscara */
  var title = $('[data-split]');
  if (title) {
    var html = title.innerHTML;
    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    var out = '';
    tmp.childNodes.forEach(function (node) {
      var isEm = node.nodeName === 'EM';
      var text = node.textContent;
      text.split(/(\s+)/).forEach(function (part) {
        if (!part.trim()) { out += part; return; }
        var word = '<span class="split-word">' + part + '</span>';
        out += '<span class="split-line">' + (isEm ? '<em>' + word + '</em>' : word) + '</span>';
      });
    });
    title.innerHTML = out;
    title.setAttribute('aria-label', tmp.textContent);
  }

  var intro = gsap.timeline({ defaults: { ease: 'power4.out' } });
  intro
    .from('.split-word', { yPercent: 110, rotate: 4, duration: 1.1, stagger: 0.08 })
    .from('[data-reveal]', { y: 24, opacity: 0, duration: 0.9, stagger: 0.1 }, '-=0.8')
    .from('#heroDevice', { y: 80, opacity: 0, rotateX: 24, duration: 1.4 }, '-=1.1')
    .from('.nav__inner', { y: -20, opacity: 0, duration: 0.8 }, '-=1.2');
  gsap.set('.float-card', { opacity: 0 });

  var mm = gsap.matchMedia();

  mm.add('(min-width: 901px)', function () {
    /* Dispositivo del hero: se inclina, flota y se acerca con el scroll */
    gsap.set('#heroDevice', { transformPerspective: 1400 });
    gsap.fromTo('#heroDevice', { rotateX: 14, rotateY: -12 }, {
      rotateX: 0, rotateY: 0, scale: 1.04, y: -40, ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1 }
    });
    gsap.to('.float-card--a', { y: -120, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1 } });
    gsap.to('.float-card--b', { y: 80, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1 } });
    gsap.to('.hero__copy', { y: -80, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'center center', end: 'bottom top', scrub: 1 } });
    gsap.to('.orb--a', { yPercent: 40, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

    /* Cómo funciona: sección fijada, cada tramo de scroll es un paso */
    ScrollTrigger.create({
      trigger: '.steps',
      start: 'top top',
      end: '+=' + (steps.length * 70) + '%',
      pin: '.steps__pin',
      scrub: true,
      onUpdate: function (self) {
        var i = Math.min(steps.length - 1, Math.floor(self.progress * steps.length));
        setStep(i);
        if (bar) bar.style.width = (Math.max(self.progress, 1 / steps.length) * 100) + '%';
      }
    });

    /* Capacidades: scroll vertical que mueve las tarjetas en horizontal */
    var track = $('#capsTrack');
    var viewport = $('.caps__viewport');
    var distance = function () { return Math.max(0, track.scrollWidth - viewport.clientWidth); };
    gsap.to(track, {
      x: function () { return -distance(); },
      ease: 'none',
      scrollTrigger: {
        trigger: '.caps', start: 'top top',
        end: function () { return '+=' + distance(); },
        pin: true, scrub: 1, invalidateOnRefresh: true
      }
    });
    gsap.from('.cap', {
      y: 60, opacity: 0, rotate: 2, stagger: 0.08, duration: 1, ease: 'power3.out',
      scrollTrigger: { trigger: '.caps', start: 'top 70%' }
    });

    /* Botones magnéticos */
    $$('.magnetic').forEach(function (btn) {
      var xTo = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'power3' });
      var yTo = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'power3' });
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        xTo((e.clientX - r.left - r.width / 2) * 0.25);
        yTo((e.clientY - r.top - r.height / 2) * 0.35);
      });
      btn.addEventListener('pointerleave', function () { xTo(0); yTo(0); });
    });
  });

  mm.add('(max-width: 900px)', function () {
    steps.forEach(function (s, k) { s.addEventListener('click', function () { setStep(k); }); });
    var timer = setInterval(function () { setStep((currentStep + 1) % steps.length); }, 3500);
    return function () { clearInterval(timer); };
  });

  /* Manifiesto: cada palabra se enciende al ritmo del scroll */
  var manifesto = $('[data-words]');
  if (manifesto) {
    var highlight = ['competencia.', 'segundos,', 'tono,', 'datos', 'cualquier', 'hora,'];
    var words = manifesto.textContent.trim().split(/\s+/);
    manifesto.innerHTML = words.map(function (w) {
      return '<span class="w' + (highlight.indexOf(w) > -1 ? ' hl' : '') + '">' + w + '</span>';
    }).join(' ');
    manifesto.classList.add('is-armed');
    var spans = $$('.w', manifesto);
    ScrollTrigger.create({
      trigger: manifesto, start: 'top 80%', end: 'bottom 40%', scrub: true,
      onUpdate: function (self) {
        var lit = Math.round(self.progress * spans.length);
        spans.forEach(function (s, k) { s.classList.toggle('on', k < lit); });
      }
    });
  }

  /* Entradas genéricas */
  gsap.utils.toArray('.caps__head, .pricing__head, .faq__head').forEach(function (el) {
    gsap.from(el.children, { y: 40, opacity: 0, duration: 1, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 82%' } });
  });
  gsap.from('.plan', { y: 70, opacity: 0, duration: 1.1, stagger: 0.12, ease: 'power3.out', scrollTrigger: { trigger: '.plans', start: 'top 82%' } });
  gsap.from('.stat', { y: 40, opacity: 0, duration: 1, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: '.stats', start: 'top 85%' } });
  gsap.from('.faq details', { y: 24, opacity: 0, duration: 0.8, stagger: 0.06, ease: 'power3.out', scrollTrigger: { trigger: '.faq__list', start: 'top 85%' } });

  /* CTA final: la tarjeta se abre desde el centro y el título crece */
  gsap.fromTo('#finalReveal',
    { clipPath: 'inset(18% 22% 18% 22% round 40px)', scale: 0.92 },
    { clipPath: 'inset(0% 0% 0% 0% round 40px)', scale: 1, ease: 'none',
      scrollTrigger: { trigger: '.final', start: 'top 90%', end: 'top 25%', scrub: 1 } });
  gsap.from('.final__title', { yPercent: 40, scale: 0.85, ease: 'none', scrollTrigger: { trigger: '.final', start: 'top 85%', end: 'top 20%', scrub: 1 } });

  window.addEventListener('load', function () { ScrollTrigger.refresh(); });
})();
