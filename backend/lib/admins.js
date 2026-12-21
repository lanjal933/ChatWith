// Cuentas con acceso al panel de administración y destino de los avisos de venta (solo por entorno).
const list = (v) => String(v || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);

const adminEmails = () => list(process.env.ADMIN_EMAILS);
const isAdminEmail = (email) => adminEmails().includes(String(email || '').toLowerCase());
const noticeEmails = () => {
  const own = list(process.env.OWNER_NOTIFY_EMAIL);
  return own.length ? own : adminEmails();
};

module.exports = { adminEmails, isAdminEmail, noticeEmails };
