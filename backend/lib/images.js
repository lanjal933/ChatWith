// Imágenes que el asistente puede mostrar en sus respuestas (plan Automatiza e Intelligence).
const MAX_BYTES = 500 * 1024;          // por imagen, ya comprimida en el navegador
const MAX_PER_USER = 60;               // tope duro por cuenta (varios asistentes)
const LIMITS = { responde: 0, asiste: 0, automatiza: 10, intelligence: 15 };
const API_BASE = () => (process.env.PUBLIC_API_URL || 'https://chatwith-api-vxfu.onrender.com').replace(/\/+$/, '');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const imageLimit = (planId) => LIMITS[planId] || 0;
const imageUrl = (id) => `${API_BASE()}/api/myia/images/${id}`;

// Detecta el tipo real por los primeros bytes (no se confía en lo que dice el navegador). SVG queda afuera a propósito.
function sniffMime(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  return null;
}

// "data:image/webp;base64,...." -> { mime, buffer, b64 } o un error legible.
function parseDataUrl(dataUrl) {
  const m = /^data:image\/(?:png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) return { error: 'La imagen no es válida. Usá PNG, JPG, WebP o GIF.' };
  const buffer = Buffer.from(m[1], 'base64');
  if (buffer.length > MAX_BYTES) return { error: 'La imagen pesa demasiado. Probá con una más chica.' };
  const mime = sniffMime(buffer);
  if (!mime) return { error: 'La imagen no es válida. Usá PNG, JPG, WebP o GIF.' };
  return { mime, buffer, b64: m[1] };
}

// Nombre de referencia: minúsculas, números y guion bajo (así la IA lo cita sin ambigüedad).
const cleanName = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
const cleanDescription = (s) => String(s || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200);

// Lista segura de lo guardado en integrations_config.images.uploaded.
function sanitizeUploaded(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((i) => i && UUID_RE.test(String(i.id))).slice(0, 15).map((i) => ({
    id: String(i.id), name: cleanName(i.name) || 'imagen', description: cleanDescription(i.description),
  }));
}

// Texto que se suma a las instrucciones para que el asistente sepa qué imágenes tiene y cómo mostrarlas.
function imagesPrompt(uploaded, planId) {
  const list = sanitizeUploaded(uploaded).slice(0, imageLimit(planId));
  if (!list.length) return '';
  return '\n\nIMÁGENES QUE PODÉS MOSTRAR (solo cuando ayuden a la persona):\n' +
    list.map((i) => `- ${i.name}: ${i.description || 'sin descripción'} -> ![${i.name}](${imageUrl(i.id)})`).join('\n') +
    '\nPara mostrar una, copiá exactamente su Markdown. No inventes imágenes ni links.';
}

module.exports = { MAX_BYTES, MAX_PER_USER, LIMITS, UUID_RE, imageLimit, imageUrl, parseDataUrl, cleanName, cleanDescription, sanitizeUploaded, imagesPrompt };
