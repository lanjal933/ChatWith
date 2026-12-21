// Cifrado de secretos de clientes (claves de IA): AES-256-GCM.
// La clave maestra vive solo en el entorno: AI_KEYS_ENCRYPTION_KEY = 32 bytes en base64.
// Generarla una vez con: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
const crypto = require('crypto');

function masterKey() {
  const key = Buffer.from(String(process.env.AI_KEYS_ENCRYPTION_KEY || ''), 'base64');
  if (key.length !== 32) {
    const err = new Error('AI_KEYS_ENCRYPTION_KEY falta o no es de 32 bytes en base64');
    err.code = 'NO_ENCRYPTION_KEY';
    throw err;
  }
  return key;
}

const isConfigured = () => { try { masterKey(); return true; } catch { return false; } };

function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', masterKey(), iv);
  const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return 'v1.' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}

function decrypt(packed) {
  if (!packed || !String(packed).startsWith('v1.')) throw new Error('formato de cifrado desconocido');
  const raw = Buffer.from(String(packed).slice(3), 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', masterKey(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
}

module.exports = { encrypt, decrypt, isConfigured };
