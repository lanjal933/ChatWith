// Genera frontend/legal.html a partir de docs/legal/LEGAL_CHATWITH.md (una sola fuente de verdad).
// Uso: node docs/legal/build-legal.js
// Los datos de identidad se completan acá abajo: mientras estén vacíos, la página no muestra esas filas.
const fs = require('fs');
const path = require('path');

const ENTITY = {
  RAZON_SOCIAL: '', // ej.: "Crysantem S.A.S." o "Nombre y Apellido (monotributista)"
  CUIT: '',         // ej.: "20-12345678-9"
  DOMICILIO: '',    // ej.: "Av. Siempreviva 742, CABA, Argentina"
};

const root = path.join(__dirname, '..', '..');
const md = fs.readFileSync(path.join(__dirname, 'LEGAL_CHATWITH.md'), 'utf8').replace(/\r\n/g, '\n');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^\d+(\.\d+)*\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function inline(text) {
  let t = esc(text);
  t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  t = t.replace(/(^|[\s(])(https:\/\/[^\s<)]+)/g, (m, pre, url) => `${pre}<a href="${url}" target="_blank" rel="noopener">${url.replace(/^https:\/\//, '')}</a>`);
  t = t.replace(/([a-z0-9._-]+@crysantem\.tech)/g, '<a href="mailto:$1">$1</a>');
  t = t.replace(/Botón de arrepentimiento/g, '<a href="#arrepentimiento">Botón de arrepentimiento</a>');
  t = t.replace(/Política de cookies/g, '<a href="politica-cookies.html">Política de cookies</a>');
  t = t.replace(/"Preferencias de cookies"/g, '"<a href="#" data-cookie-prefs>Preferencias de cookies</a>"');
  return t;
}

// Quitar el bloque de nota para el equipo (>) y completar/ocultar identidad.
const lines = md.split('\n').filter((l) => !l.startsWith('>'));
const out = [];
const toc = [];
let updated = '';
let i = 0;
let inList = false;
const closeList = () => { if (inList) { out.push('</ul>'); inList = false; } };

while (i < lines.length) {
  const line = lines[i];
  if (/^# /.test(line)) { i++; continue; }
  const up = line.match(/^Última actualización: (.+)$/);
  if (up) { updated = up[1]; i++; continue; }
  const h2 = line.match(/^## (.+)$/);
  if (h2) {
    closeList();
    if (out.length) out.push('</section>');
    const id = slug(h2[1]);
    toc.push({ id, title: h2[1].replace(/^\d+\.\s*/, '') });
    out.push(`<section class="lg-sec" id="${id}" aria-labelledby="h-${id}">`, `<h2 id="h-${id}">${inline(h2[1])}</h2>`);
    i++; continue;
  }
  const h3 = line.match(/^### (.+)$/);
  if (h3) { closeList(); out.push(`<h3 id="${slug(h3[1])}">${inline(h3[1])}</h3>`); i++; continue; }
  if (/^\|/.test(line)) {
    closeList();
    const rows = [];
    while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i]); i++; }
    const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    const head = cells(rows[0]);
    const body = rows.slice(2).map(cells);
    out.push('<div class="lg-table"><table><thead><tr>' + head.map((h) => `<th scope="col">${inline(h)}</th>`).join('') + '</tr></thead><tbody>' +
      body.map((r) => '<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table></div>');
    continue;
  }
  const li = line.match(/^- (.+)$/);
  if (li) {
    let item = li[1];
    const ph = item.match(/\{\{(\w+)\}\}/);
    if (ph) {
      const value = ENTITY[ph[1]];
      if (!value) { i++; continue; } // sin dato: la fila no se muestra
      item = item.replace(ph[0], value);
    }
    if (!inList) { out.push('<ul>'); inList = true; }
    out.push(`<li>${inline(item)}</li>`);
    i++; continue;
  }
  if (!line.trim()) { closeList(); i++; continue; }
  closeList();
  out.push(`<p>${inline(line)}</p>`);
  i++;
}
closeList();
if (out.length) out.push('</section>');

const missing = Object.entries(ENTITY).filter(([, v]) => !v).map(([k]) => k);
const tocHtml = toc.map((t) => `<li><a href="#${t.id}">${esc(t.title)}</a></li>`).join('') + '<li><a href="#arrepentimiento">Botón de arrepentimiento</a></li>';

const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <script src="js/chatwith-consent.js?v=20261109b"></script>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Legal | ChatWith</title>
  <meta name="description" content="Términos del servicio, privacidad, uso de datos de Google, cookies, defensa del consumidor y botón de arrepentimiento de ChatWith.">
  <meta name="theme-color" content="#06070a">
  <link rel="canonical" href="https://crysantem.tech/legal.html">
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%2306070a'/%3E%3Cpath d='M9 10.5h14a2.5 2.5 0 0 1 2.5 2.5v6a2.5 2.5 0 0 1-2.5 2.5h-6.2L12 25v-3.5H9A2.5 2.5 0 0 1 6.5 19v-6A2.5 2.5 0 0 1 9 10.5Z' fill='%233cf29b'/%3E%3C/svg%3E">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="css/chatwith-legal.css?v=20261109a">
  <script src="js/config.js?v=20261109b"></script>
  <script src="js/chatwith-legal.js?v=20261109a" defer></script>
</head>
<body>
  <a class="lg-skip" href="#contenido">Saltar al contenido</a>
  <header class="lg-top">
    <a href="index.html" class="lg-brand" aria-label="ChatWith, inicio">
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 7.5h14A4.5 4.5 0 0 1 27.5 12v6a4.5 4.5 0 0 1-4.5 4.5h-6L11 27v-4.5H9A4.5 4.5 0 0 1 4.5 18v-6A4.5 4.5 0 0 1 9 7.5Z"/></svg>
      <b>Chat<span>With</span></b>
    </a>
    <nav aria-label="Atajos"><a href="#arrepentimiento" class="lg-top__cta">Botón de arrepentimiento</a></nav>
  </header>

  <main class="lg" id="contenido">
    <div class="lg-hero">
      <p class="lg-eyebrow">Centro legal</p>
      <h1>Información legal de ChatWith</h1>
      <p class="lg-lead">Términos del servicio, privacidad, datos de Google, cookies y tus derechos como consumidor, en un solo lugar y en lenguaje claro.</p>
      <p class="lg-meta">Última actualización: ${esc(updated)} · <button type="button" class="lg-print" onclick="window.print()">Imprimir o guardar PDF</button></p>
    </div>

    <div class="lg-layout">
      <nav class="lg-toc" aria-label="Índice">
        <p class="lg-toc__title">En esta página</p>
        <ol>${tocHtml}</ol>
      </nav>

      <article class="lg-body">
${out.join('\n')}

<section class="lg-sec lg-withdraw" id="arrepentimiento" aria-labelledby="h-arrepentimiento">
  <h2 id="h-arrepentimiento">Botón de arrepentimiento</h2>
  <p>Si contrataste ChatWith hace <strong>10 días corridos o menos</strong>, podés revocar la contratación sin costo ni explicaciones. Completá el formulario: te enviamos un código de trámite por email y gestionamos la cancelación y el reintegro total por el mismo medio de pago.</p>
  <form class="lg-form" id="withdrawForm" novalidate>
    <div class="lg-field"><label for="wName">Nombre y apellido</label><input id="wName" name="name" autocomplete="name" required maxlength="120"></div>
    <div class="lg-field"><label for="wEmail">Email de la cuenta</label><input id="wEmail" name="email" type="email" autocomplete="email" required maxlength="254"></div>
    <div class="lg-field"><label for="wDate">Fecha en que contrataste (opcional)</label><input id="wDate" name="contractedOn" type="date"></div>
    <div class="lg-field lg-field--wide"><label for="wDetail">Detalle (opcional)</label><textarea id="wDetail" name="detail" rows="3" maxlength="1000" placeholder="Por ejemplo: el nombre de tu asistente o el plan que contrataste"></textarea></div>
    <button type="submit" class="lg-btn" id="wSubmit">Enviar pedido de arrepentimiento</button>
    <p class="lg-form__msg" id="wMsg" role="status" aria-live="polite"></p>
  </form>
</section>
      </article>
    </div>
  </main>

  <footer class="lg-foot">
    <nav aria-label="Legal">
      <a href="terminos-condiciones.html">Términos y condiciones</a>
      <a href="politica-cookies.html">Política de cookies</a>
      <a href="politicas-google.html">Políticas de Google</a>
      <a href="#" data-cookie-prefs>Preferencias de cookies</a>
      <a href="https://www.argentina.gob.ar/produccion/defensadelconsumidor/formulario" target="_blank" rel="noopener">Defensa de las y los Consumidores. Para reclamos ingrese aquí</a>
    </nav>
    <p>© <span id="lgYear">2026</span> Crysantem · <a href="mailto:consultas@crysantem.tech">consultas@crysantem.tech</a></p>
  </footer>
</body>
</html>
`;

fs.writeFileSync(path.join(root, 'frontend', 'legal.html'), html);
console.log('legal.html generado:', toc.length, 'secciones' + (missing.length ? ` · FALTAN datos de identidad: ${missing.join(', ')}` : ''));
