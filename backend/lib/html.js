// Helpers para insertar datos del usuario en HTML sin abrir XSS.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

function escapeHtml(value) {
  if (value === null || value === undefined) return value;
  return String(value).replace(/[&<>"'`]/g, (c) => ESCAPES[c]);
}

// Solo http(s); cualquier otra cosa (javascript:, data:, etc.) se descarta.
function safeUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' || url.protocol === 'http:' ? escapeHtml(url.href) : '';
  } catch {
    return '';
  }
}

// Colores CSS: hex, rgb/rgba/hsl/hsla o nombre simple. Otra cosa → fallback.
const COLOR_RE = /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\([\d\s.,%]+\)|[a-z]{3,20})$/i;
function safeColor(value, fallback = '#00ff8c') {
  if (!value) return fallback;
  const v = String(value).trim();
  return COLOR_RE.test(v) ? v : fallback;
}

// Valores CSS simples (tamaños, fuentes): sin caracteres que cierren reglas o tags.
function safeCss(value) {
  if (value === null || value === undefined) return value;
  return String(value).replace(/[<>{};"'`\\]/g, '');
}

const COLOR_FIELDS = ['background_color', 'background_gradient', 'glow_color', 'chat_box_color', 'header_color', 'message_bubble_color', 'user_bubble_color'];
const URL_FIELDS = ['logo_url', 'background_image', 'bot_avatar'];
const CSS_FIELDS = ['font_family', 'title_font', 'header_title_size', 'border_radius'];

// Devuelve una copia de la config de página lista para interpolar en el template.
function sanitizePageConfig(config) {
  const safe = {};
  for (const [key, value] of Object.entries(config || {})) {
    if (typeof value === 'string') safe[key] = escapeHtml(value);
    else safe[key] = value;
  }
  COLOR_FIELDS.forEach((k) => { if (config && config[k]) safe[k] = safeColor(config[k], k === 'header_color' ? 'rgba(0,0,0,0.3)' : '#00ff8c'); });
  URL_FIELDS.forEach((k) => { if (config && config[k]) safe[k] = safeUrl(config[k]); });
  CSS_FIELDS.forEach((k) => { if (config && config[k]) safe[k] = safeCss(config[k]); });

  const links = (config && config.social_links) || {};
  safe.social_links = {};
  Object.entries(links).forEach(([network, url]) => {
    const clean = safeUrl(url);
    if (clean) safe.social_links[escapeHtml(network)] = clean;
  });
  return safe;
}

module.exports = { escapeHtml, safeUrl, safeColor, safeCss, sanitizePageConfig };
