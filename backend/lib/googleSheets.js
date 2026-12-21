// Planillas de Google del cliente: crear la plantilla de ChatWith, validar una planilla elegida
// y leer los permisos reales que dio. Con el permiso "drive.file" ChatWith solo ve las planillas
// que crea o que la persona elige con el selector de Google; el resto de su Drive queda fuera.
const axios = require('axios');

const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const TOKENINFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
const SCOPE_DRIVE_FILE = 'https://www.googleapis.com/auth/drive.file';
const SCOPE_SHEETS = 'https://www.googleapis.com/auth/spreadsheets'; // conexiones anteriores
const SHEET_ID_RE = /^[A-Za-z0-9_-]{20,100}$/;

// Una planilla, tres pestañas: la primera es la base que el asistente lee y completa;
// las otras dos quedan para los "sheets extra" del plan (solo lectura).
const TABS = [
  { title: 'Base de datos', headers: ['Fecha', 'Nombre', 'Contacto', 'Consulta o pedido', 'Estado'] },
  { title: 'Servicios y precios', headers: ['Servicio o producto', 'Precio', 'Descripción'] },
  { title: 'Preguntas frecuentes', headers: ['Pregunta', 'Respuesta'] },
];

function googleError(status, code, message) {
  const e = new Error(message);
  e.status = status;
  e.googleCode = code;
  return e;
}

// Traduce un error de Google a algo que la persona entienda (sin filtrar tokens ni detalles internos).
function mapGoogleError(err) {
  const status = err && err.response && err.response.status;
  const reason = err && err.response && err.response.data && err.response.data.error;
  if (err && err.googleCode) return err;
  if (status === 401) return googleError(409, 'GOOGLE_REVOKED', 'Google cerró la conexión. Volvé a conectarlo.');
  if (status === 403 || status === 404) return googleError(404, 'SHEET_NOT_ACCESSIBLE', 'ChatWith no puede abrir esa planilla.');
  if (status === 429) return googleError(429, 'GOOGLE_BUSY', 'Google está con mucha demanda. Probá en un minuto.');
  console.error('[google] error', status || '', (reason && (reason.status || reason.message)) || (err && err.message) || '');
  return googleError(502, 'GOOGLE_ERROR', 'Google no respondió. Probá de nuevo en un momento.');
}

// Devuelve un access token vigente del usuario (lo renueva si le queda poco).
async function getAccessToken(supabase, userId) {
  const { data: row, error } = await supabase.from('user_google_tokens')
    .select('access_token, refresh_token, expires_at').eq('user_id', userId)
    .order('updated_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!row || (!row.access_token && !row.refresh_token)) throw googleError(409, 'GOOGLE_NOT_CONNECTED', 'Todavía no conectaste Google.');
  const fresh = row.access_token && row.expires_at && new Date(row.expires_at) - Date.now() > 5 * 60 * 1000;
  if (fresh) return row.access_token;
  if (!row.refresh_token) throw googleError(409, 'GOOGLE_NOT_CONNECTED', 'Volvé a conectar Google.');
  try {
    const { data } = await axios.post(TOKEN_URL, {
      client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: row.refresh_token, grant_type: 'refresh_token',
    }, { timeout: 10000 });
    await supabase.from('user_google_tokens').update({
      access_token: data.access_token,
      expires_at: new Date(Date.now() + (data.expires_in || 3600) * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('user_id', userId);
    return data.access_token;
  } catch (e) {
    const reason = e.response && e.response.data && e.response.data.error;
    if (reason === 'invalid_grant') throw googleError(409, 'GOOGLE_REVOKED', 'Google cerró la conexión. Volvé a conectarlo.');
    throw mapGoogleError(e);
  }
}

// Permisos que la persona realmente aceptó (puede haber destildado alguno en la pantalla de Google).
async function grantedScopes(accessToken) {
  try {
    const { data } = await axios.get(TOKENINFO_URL, { params: { access_token: accessToken }, timeout: 8000 });
    return String((data && data.scope) || '').split(/\s+/).filter(Boolean);
  } catch (e) {
    return [];
  }
}

const hasSheetsScope = (scopes) => scopes.includes(SCOPE_DRIVE_FILE) || scopes.includes(SCOPE_SHEETS);
const hasDriveFileScope = (scopes) => scopes.includes(SCOPE_DRIVE_FILE);
const hasCalendarScope = (scopes) => scopes.some((s) => s.startsWith('https://www.googleapis.com/auth/calendar'));
const pickerConfig = () => {
  const apiKey = (process.env.GOOGLE_PICKER_API_KEY || '').trim();
  const appId = (process.env.GOOGLE_PROJECT_NUMBER || '').trim();
  return apiKey && appId ? { apiKey, appId } : null;
};

// URLs que usa n8n para leer y agregar filas en una pestaña.
function urlsFor(id, tab) {
  const base = `${SHEETS_API}/${id}/values/${encodeURIComponent(tab)}`;
  return {
    urlGet: `${base}?valueRenderOption=FORMATTED_VALUE`,
    urlPost: `${base}:append?valueInputOption=USER_ENTERED`,
  };
}

const headerRow = (headers) => ({
  values: headers.map((h) => ({ userEnteredValue: { stringValue: h }, userEnteredFormat: { textFormat: { bold: true } } })),
});

// Crea la planilla en el Drive de la persona. `extra` = cuántas pestañas de lectura entran en su plan (0 a 2).
async function createTemplate(accessToken, { title, extra }) {
  const body = {
    properties: { title, timeZone: 'America/Argentina/Buenos_Aires' },
    sheets: TABS.map((t, i) => ({
      properties: { title: t.title, index: i, gridProperties: { frozenRowCount: 1 } },
      data: [{ startRow: 0, startColumn: 0, rowData: [headerRow(t.headers)] }],
    })),
  };
  try {
    const { data } = await axios.post(SHEETS_API, body, { headers: { Authorization: `Bearer ${accessToken}` }, timeout: 15000 });
    const id = data.spreadsheetId;
    if (!SHEET_ID_RE.test(String(id))) throw googleError(502, 'GOOGLE_ERROR', 'Google no devolvió la planilla.');
    return describe(id, data.spreadsheetUrl, title, Math.min(2, Math.max(0, extra | 0)));
  } catch (e) {
    throw mapGoogleError(e);
  }
}

function describe(id, url, title, extra) {
  return {
    id,
    title,
    url: url || `https://docs.google.com/spreadsheets/d/${id}/edit`,
    database: { tab: TABS[0].title, ...urlsFor(id, TABS[0].title) },
    extras: TABS.slice(1, 1 + extra).map((t) => ({ title: t.title, tab: t.title, id, ...urlsFor(id, t.title) })),
  };
}

// Comprueba que ChatWith puede abrir una planilla (elegida con el selector o pegada) y devuelve su primera pestaña.
async function getSheetInfo(accessToken, id) {
  if (!SHEET_ID_RE.test(String(id))) throw googleError(400, 'INVALID_SHEET_ID', 'Ese ID de planilla no es válido.');
  try {
    const { data } = await axios.get(`${SHEETS_API}/${id}`, {
      params: { fields: 'properties.title,spreadsheetUrl,sheets.properties.title' },
      headers: { Authorization: `Bearer ${accessToken}` }, timeout: 15000,
    });
    const tabs = ((data && data.sheets) || []).map((s) => s.properties && s.properties.title).filter(Boolean);
    if (!tabs.length) throw googleError(404, 'SHEET_NOT_ACCESSIBLE', 'Esa planilla no tiene pestañas.');
    const out = describe(id, data.spreadsheetUrl, (data.properties && data.properties.title) || 'Planilla', 0);
    out.database = { tab: tabs[0], ...urlsFor(id, tabs[0]) };
    out.tabs = tabs;
    return out;
  } catch (e) {
    throw mapGoogleError(e);
  }
}

module.exports = {
  SHEET_ID_RE, TABS, urlsFor, getAccessToken, grantedScopes, hasSheetsScope, hasDriveFileScope, hasCalendarScope,
  pickerConfig, createTemplate, getSheetInfo, mapGoogleError,
};
