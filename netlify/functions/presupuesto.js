// Presupuesto privado del dueño. Se entra con Netlify Identity (el mismo inicio de sesión del resto del sitio, incluido «Continúa con Google»).
// Netlify valida el JWT antes de llamar la función y deja el usuario en context; aquí solo se compara el correo.
//   GET     → { data, rev }          (solo el dueño)
//   POST    → { accion: 'guardar', data, rev }   (rechaza si otra pestaña guardó antes)
const { json, sb } = require('./_lib/rot-core');
const { getUser } = require('./_lib/auth');
const crypto = require('crypto');
const DUENO = 'bonillapretiz@gmail.com';   // dueño: sus datos van en la fila 'dueno'
const PAPA = /^carbonix[a-z0-9._-]*@gmail\.com$/;   // segunda persona con acceso: su correo (Gmail) empieza con «carbonix»
const MAX = 600 * 1024;
// Cada persona ve solo su propia fila. La fila de las demás se identifica con un hash del correo (no se guarda el correo).
function claveDe(email) {
    email = String(email || '').toLowerCase();
    if (email === DUENO) return 'dueno';
    if (PAPA.test(email)) return 'u-' + crypto.createHash('sha256').update('presupuesto|' + email).digest('hex').slice(0, 24);
    return null;
}
exports.handler = async (event, context) => {
    try {
        const u = getUser(context);
        if (!u) return json(401, { error: 'Inicia sesión para entrar.' });
        const CLAVE = claveDe(u.email);
        if (!CLAVE) return json(403, { error: 'Esta cuenta no tiene acceso a esta página.' });
        const fila = async () => { const r = await sb('/rest/v1/presupuesto_privado?email=eq.' + CLAVE + '&select=data,rev'); return r && r[0] ? r[0] : null; };
        if (event.httpMethod === 'GET') { const f = await fila(); return json(200, { email: u.email, data: f ? f.data : null, rev: f ? f.rev : 0 }); }
        if (event.httpMethod !== 'POST') return json(405, { error: 'Método no permitido' });
        let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Solicitud inválida' }); }
        if (b.accion !== 'guardar') return json(400, { error: 'Acción desconocida' });
        const txt = JSON.stringify(b.data || null); if (!b.data || b.data.v !== 1 || txt.length > MAX) return json(400, { error: 'Datos inválidos' });
        const f = await fila(), actual = f ? f.rev : 0;
        if (Number(b.rev) !== actual) return json(409, { error: 'Otra pestaña guardó cambios más recientes. Recarga la página.', rev: actual });
        if (f) { const r = await sb('/rest/v1/presupuesto_privado?email=eq.' + CLAVE + '&rev=eq.' + actual, { method: 'PATCH', body: JSON.stringify({ data: b.data, rev: actual + 1, actualizado: new Date().toISOString() }) }); if (!r || !r.length) return json(409, { error: 'Otra pestaña guardó antes. Recarga la página.' }); }
        else await sb('/rest/v1/presupuesto_privado', { method: 'POST', body: JSON.stringify({ email: CLAVE, data: b.data, rev: 1 }) });
        return json(200, { ok: true, rev: actual + 1 });
    } catch (e) { return json(500, { error: 'Error del servidor' }); }
};
