// Presupuesto privado del dueño: inicio de sesión con Google (solo el correo del dueño) y datos guardados en Supabase.
//   GET            → { supabaseUrl }
//   POST login     → verifica el token de Google; si es el dueño devuelve sesión + datos
//   GET  (Bearer)  → { data, rev }
//   POST guardar   → guarda { data, rev } (rechaza si otra pestaña guardó antes)
// Variables de Netlify: PRESUPUESTO_EMAIL (correo del dueño), SUPABASE_URL, SUPABASE_SERVICE_KEY.
// Requiere el proveedor Google activado en Supabase → Authentication (igual que Superlivechat).
const crypto = require('crypto');
const { json, sb } = require('./_lib/rot-core');
const DUENO = String(process.env.PRESUPUESTO_EMAIL || '').trim().toLowerCase();   // el correo del dueño va en la variable de Netlify PRESUPUESTO_EMAIL
const CLAVE = 'dueno';
const DIAS = 30, MAX = 600 * 1024;
const secreto = () => crypto.createHash('sha256').update('presupuesto|' + (process.env.SUPABASE_SERVICE_KEY || '')).digest();
const b64 = (b) => Buffer.from(b).toString('base64url');
function firmar(email) { const p = b64(JSON.stringify({ e: email, x: Date.now() + DIAS * 864e5 })); return p + '.' + b64(crypto.createHmac('sha256', secreto()).update(p).digest()); }
function leer(ev) {
    const m = /^Bearer (.+)$/.exec((ev.headers && (ev.headers.authorization || ev.headers.Authorization)) || ''); if (!m) return null;
    const [p, s] = m[1].split('.'); if (!p || !s) return null;
    const esperado = crypto.createHmac('sha256', secreto()).update(p).digest(), dado = Buffer.from(s, 'base64url');
    if (dado.length !== esperado.length || !crypto.timingSafeEqual(dado, esperado)) return null;
    try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return o.x > Date.now() && DUENO && o.e === DUENO ? o.e : null; } catch { return null; }
}
async function verificarGoogle(accessToken) {   // la sesión de Google la maneja Supabase Auth (el mismo Google que ya usa Superlivechat)
    const base = (process.env.SUPABASE_URL || '').replace(/\/$/, ''); if (!base || !accessToken) return null;
    const r = await fetch(base + '/auth/v1/user', { headers: { apikey: process.env.SUPABASE_SERVICE_KEY, Authorization: 'Bearer ' + accessToken } }); if (!r.ok) return null;
    const u = await r.json(), prov = (u.app_metadata && u.app_metadata.provider) || '';
    if (prov !== 'google' || !u.email || !u.email_confirmed_at && !u.confirmed_at) return null;
    return String(u.email).toLowerCase();
}
async function fila() { const r = await sb('/rest/v1/presupuesto_privado?email=eq.' + CLAVE + '&select=data,rev'); return r && r[0] ? r[0] : null; }
exports.handler = async (event) => {
    try {
        if (event.httpMethod === 'GET') {
            const e = leer(event);
            if (!e) return json(200, { supabaseUrl: (process.env.SUPABASE_URL || '').replace(/\/$/, '') });
            const f = await fila(); return json(200, { email: e, data: f ? f.data : null, rev: f ? f.rev : 0 });
        }
        if (event.httpMethod !== 'POST') return json(405, { error: 'Método no permitido' });
        let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Solicitud inválida' }); }
        if (b.accion === 'login') {
            const email = await verificarGoogle(String(b.access_token || ''));
            if (!email) return json(401, { error: 'No se pudo verificar tu cuenta de Google.' });
            if (!DUENO || email !== DUENO) return json(403, { error: 'Esta cuenta no tiene acceso a datos privados.', email });
            const f = await fila(); return json(200, { token: firmar(email), email, data: f ? f.data : null, rev: f ? f.rev : 0 });
        }
        if (b.accion === 'guardar') {
            if (!leer(event)) return json(401, { error: 'Sesión vencida. Vuelve a entrar con Google.' });
            const txt = JSON.stringify(b.data || null); if (!b.data || b.data.v !== 1 || txt.length > MAX) return json(400, { error: 'Datos inválidos' });
            const f = await fila(), actual = f ? f.rev : 0;
            if (Number(b.rev) !== actual) return json(409, { error: 'Otra pestaña guardó cambios más recientes. Recarga la página.', rev: actual });
            if (f) { const r = await sb('/rest/v1/presupuesto_privado?email=eq.' + CLAVE + '&rev=eq.' + actual, { method: 'PATCH', body: JSON.stringify({ data: b.data, rev: actual + 1, actualizado: new Date().toISOString() }) }); if (!r || !r.length) return json(409, { error: 'Otra pestaña guardó antes. Recarga la página.' }); }
            else await sb('/rest/v1/presupuesto_privado', { method: 'POST', body: JSON.stringify({ email: CLAVE, data: b.data, rev: 1 }) });
            return json(200, { ok: true, rev: actual + 1 });
        }
        return json(400, { error: 'Acción desconocida' });
    } catch (e) { return json(500, { error: 'Error del servidor' }); }
};
