/* Hablaris · Integraciones: imágenes que el asistente puede mostrar.
   - Se suben una por una, ya comprimidas, y se pueden subir más hasta agotar el cupo del plan.
   - Guarda las referencias en localStorage.integrationsConfig.images.uploaded (lo que lee el resumen). */
(function () {
  'use strict';
  var host = document.querySelector('.markdown-images-config');
  if (!host) return;

  var LIMITS = { responde: 0, asiste: 0, automatiza: 10, intelligence: 15 };
  var MAX_SIDE = 1280;
  var MAX_BYTES = 450 * 1024; // el servidor acepta hasta 500 KB

  var plan = '';
  try { plan = localStorage.getItem('selectedPlan') || ''; } catch (e) { /* sin storage */ }
  var limit = LIMITS[plan] || 0;

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function api() { return (window.ChatWithAuth && window.ChatWithAuth.api && window.ChatWithAuth.api()) || (window.API_CONFIG && window.API_CONFIG.backendUrl) || 'https://chatwith-api-vxfu.onrender.com'; }
  function token() { try { return (window.ChatWithAuth && window.ChatWithAuth.getToken()) || localStorage.getItem('authToken') || ''; } catch (e) { return ''; } }
  function call(path, method, body) {
    return fetch(api() + '/api/myia' + path, {
      method: method || 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() },
      body: body ? JSON.stringify(body) : undefined,
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, json: j }; }); });
  }

  function readCfg() { try { return JSON.parse(localStorage.getItem('integrationsConfig') || '{}') || {}; } catch (e) { return {}; } }
  function load() { var c = readCfg(); return (c.images && Array.isArray(c.images.uploaded)) ? c.images.uploaded : []; }
  function save(list) {
    var c = readCfg();
    c.images = { uploaded: list };
    try { localStorage.setItem('integrationsConfig', JSON.stringify(c)); } catch (e) { /* sin storage */ }
  }

  var items = load();

  /* ------------------------------------------------------------ estilos */
  var st = el('style');
  st.textContent = '' +
    '.cw-img__count{margin:0 0 12px;font-size:.9rem;color:var(--muted,#a3abb8)}.cw-img__count b{color:var(--accent,#3cf29b)}' +
    '.cw-img__list{list-style:none;margin:0 0 14px;padding:0;display:grid;gap:8px}' +
    '.cw-img__item{display:flex;align-items:center;gap:10px;padding:8px;border-radius:12px;border:1px solid var(--line-2,rgba(255,255,255,.12))}' +
    '.cw-img__item img{width:48px;height:48px;border-radius:8px;object-fit:cover;flex:none;background:#0d1016}' +
    '.cw-img__meta{min-width:0;flex:1}.cw-img__meta b{display:block;font-size:.9rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.cw-img__meta span{display:block;font-size:.8rem;color:var(--muted,#a3abb8);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.cw-img__del{border:0;background:none;color:var(--muted,#a3abb8);cursor:pointer;font-size:1.2rem;line-height:1;padding:6px 8px;border-radius:8px}' +
    '.cw-img__del:hover{color:#ff8a8a}' +
    '.cw-img__msg{min-height:1.2em;margin:10px 0 0;font-size:.85rem;color:var(--muted,#a3abb8)}.cw-img__msg.is-error{color:#ff8a8a}' +
    '.cw-img__full{margin:0;padding:12px;border-radius:12px;border:1px dashed var(--accent-line,rgba(60,242,155,.4));font-size:.9rem;color:var(--muted,#a3abb8)}' +
    '.cw-img__btn[disabled]{opacity:.6;cursor:wait}';
  document.head.appendChild(st);

  /* ------------------------------------------------------------ imagen -> JPG/WebP chico */
  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var i = new Image();
      i.onload = function () { resolve(i); };
      i.onerror = function () { reject(new Error('No pudimos leer esa imagen.')); };
      i.src = src;
    });
  }
  function toBlob(canvas, type, q) { return new Promise(function (res) { canvas.toBlob(res, type, q); }); }

  // Achica y comprime hasta que entre en el tope del servidor. Los GIF se suben tal cual si ya son livianos.
  function prepare(file) {
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) return Promise.reject(new Error('Usá una imagen PNG, JPG, WebP o GIF.'));
    return readFile(file).then(function (dataUrl) {
      if (file.type === 'image/gif' && file.size <= MAX_BYTES) return dataUrl;
      return loadImage(dataUrl).then(function (img) {
        var side = MAX_SIDE;
        function attempt(quality) {
          var scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return toBlob(canvas, 'image/webp', quality).then(function (blob) {
            if (!blob || blob.type !== 'image/webp') {
              // Navegador sin WebP: JPG con fondo blanco.
              var flat = document.createElement('canvas');
              flat.width = canvas.width; flat.height = canvas.height;
              var fctx = flat.getContext('2d');
              fctx.fillStyle = '#fff'; fctx.fillRect(0, 0, flat.width, flat.height); fctx.drawImage(canvas, 0, 0);
              return toBlob(flat, 'image/jpeg', quality);
            }
            return blob;
          }).then(function (blob) {
            if (blob && blob.size <= MAX_BYTES) return readFile(blob);
            if (quality > 0.5) return attempt(quality - 0.15);
            if (side > 480) { side = Math.round(side * 0.75); return attempt(0.8); }
            throw new Error('Esa imagen pesa demasiado. Probá con otra más chica.');
          });
        }
        return attempt(0.85);
      });
    });
  }

  /* ------------------------------------------------------------ pantalla */
  host.innerHTML = '';
  var count = el('p', 'cw-img__count');
  var list = el('ul', 'cw-img__list');
  var form = el('div');
  var msg = el('p', 'cw-img__msg');
  msg.setAttribute('role', 'status');
  msg.setAttribute('aria-live', 'polite');
  host.appendChild(count);
  host.appendChild(list);
  host.appendChild(form);
  host.appendChild(msg);

  function say(text, isError) { msg.textContent = text || ''; msg.className = 'cw-img__msg' + (isError ? ' is-error' : ''); }

  function renderList() {
    list.innerHTML = '';
    items.forEach(function (it, idx) {
      var li = el('li', 'cw-img__item');
      var img = el('img');
      img.alt = ''; img.loading = 'lazy'; img.src = it.url || '';
      var meta = el('div', 'cw-img__meta');
      meta.appendChild(el('b', null, it.name));
      meta.appendChild(el('span', null, it.description || 'Sin descripción'));
      var del = el('button', 'cw-img__del', '×');
      del.type = 'button';
      del.setAttribute('aria-label', 'Quitar la imagen ' + it.name);
      del.addEventListener('click', function () { remove(idx, del); });
      li.appendChild(img); li.appendChild(meta); li.appendChild(del);
      list.appendChild(li);
    });
    var left = Math.max(0, limit - items.length);
    count.innerHTML = '';
    if (!limit) { count.textContent = 'Tu plan no incluye imágenes. Están en Automatiza e Intelligence.'; }
    else {
      count.appendChild(document.createTextNode('Imágenes: '));
      count.appendChild(el('b', null, items.length + ' de ' + limit));
      count.appendChild(document.createTextNode(left ? ' · te quedan ' + left : ' · llegaste al máximo de tu plan'));
    }
    renderForm(left > 0 && limit > 0);
  }

  var nameIn, descIn, fileIn, drop, dropText, addBtn;
  function renderForm(open) {
    form.innerHTML = '';
    if (!limit) return;
    if (!open) { form.appendChild(el('p', 'cw-img__full', 'Para sumar otra, quitá una de la lista o pasate a un plan con más imágenes.')); return; }

    var g1 = el('div', 'form-group');
    g1.appendChild(el('label', 'form-label', 'Nombre de referencia'));
    nameIn = el('input', 'form-input'); nameIn.type = 'text'; nameIn.maxLength = 40; nameIn.placeholder = 'Ej: logo_empresa'; nameIn.id = 'cwImgName';
    g1.appendChild(nameIn);
    var g2 = el('div', 'form-group');
    g2.appendChild(el('label', 'form-label', 'Descripción para la IA'));
    descIn = el('input', 'form-input'); descIn.type = 'text'; descIn.maxLength = 200; descIn.placeholder = 'Ej: Logo oficial de la empresa'; descIn.id = 'cwImgDesc';
    g2.appendChild(descIn);
    var g3 = el('div', 'form-group');
    g3.appendChild(el('label', 'form-label', 'Imagen'));
    drop = el('div', 'file-upload');
    fileIn = el('input'); fileIn.type = 'file'; fileIn.accept = 'image/png,image/jpeg,image/webp,image/gif'; fileIn.id = 'cwImgFile';
    var inner = el('div', 'file-upload-content');
    dropText = el('p', 'file-upload-text', 'Arrastrá una imagen o hacé clic');
    inner.appendChild(dropText);
    drop.appendChild(fileIn); drop.appendChild(inner);
    g3.appendChild(drop);
    addBtn = el('button', 'suggested-card-action cw-img__btn', 'Subir imagen');
    addBtn.type = 'button';
    form.appendChild(g1); form.appendChild(g2); form.appendChild(g3); form.appendChild(addBtn);

    fileIn.addEventListener('change', function () {
      var f = fileIn.files && fileIn.files[0];
      dropText.textContent = f ? f.name : 'Arrastrá una imagen o hacé clic';
      if (f && !nameIn.value) nameIn.value = f.name.replace(/\.[^.]+$/, '').slice(0, 40);
    });
    addBtn.addEventListener('click', upload);
  }

  function upload() {
    var f = fileIn.files && fileIn.files[0];
    if (items.length >= limit) { say('Llegaste al máximo de imágenes de tu plan.', true); return; }
    if (!nameIn.value.trim()) { say('Escribí un nombre de referencia.', true); nameIn.focus(); return; }
    if (!f) { say('Elegí una imagen.', true); return; }
    if (!token()) { say('Iniciá sesión para subir imágenes.', true); return; }
    say('');
    addBtn.disabled = true; addBtn.firstChild.textContent = 'Subiendo…';
    prepare(f).then(function (dataUrl) {
      return call('/images', 'POST', { name: nameIn.value, description: descIn.value, dataUrl: dataUrl });
    }).then(function (r) {
      if (!r.ok) throw new Error((r.json && r.json.error) || 'No pudimos subir la imagen.');
      var d = r.json.data;
      items.push({ id: d.id, name: d.name, description: d.description, url: d.url });
      save(items);
      renderList(); // vacía el formulario para poder subir otra
      say('Imagen subida. ' + (limit - items.length > 0 ? 'Podés subir otra.' : 'Usaste todas las de tu plan.'));
    }).catch(function (e) {
      addBtn.disabled = false; addBtn.firstChild.textContent = 'Subir imagen';
      say(e && e.message ? e.message : 'No pudimos subir la imagen.', true);
    });
  }

  function remove(idx, btn) {
    var it = items[idx];
    if (!it) return;
    btn.disabled = true;
    call('/images/' + encodeURIComponent(it.id), 'DELETE').finally(function () {
      items.splice(idx, 1);
      save(items);
      renderList();
      say('Imagen quitada.');
    });
  }

  renderList();
})();
