// «Lector»: página privada de una sola persona. Se entra con Netlify Identity y solo se aceptan los correos de la variable LECTOR_EMAILS
// (o, si no existe, ADMIN_EMAILS). Ningún correo se escribe en el código porque el repositorio es público.
const { getUser } = require('./auth');
function acceso(context) {
    const u = getUser(context);
    if (!u || !u.email) return { status: 401, error: 'Inicia sesión para entrar.' };
    const lista = (process.env.LECTOR_EMAILS || process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    if (!lista.length) return { status: 503, error: 'Falta la variable LECTOR_EMAILS en Netlify (tu correo, o varios separados por comas).' };
    if (!lista.includes(String(u.email).toLowerCase())) return { status: 403, error: 'Esta cuenta no tiene acceso a esta página.' };
    return { user: u };
}
module.exports = { acceso };
