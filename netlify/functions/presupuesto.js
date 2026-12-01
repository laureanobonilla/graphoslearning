// Presupuesto privado del dueño. Se entra con Netlify Identity (el mismo inicio de sesión del resto del sitio, incluido «Continúa con Google»).
// Netlify valida el JWT antes de llamar la función y deja el usuario en context; aquí solo se compara el correo.
//   GET     → { data, rev }          (solo el dueño)
//   POST    → { accion: 'guardar', data, rev }   (rechaza si otra pestaña guardó antes)
const { json, sb } = require('./_lib/rot-core');
const { getUser } = require('./_lib/auth');
const DUENO = 'bonillapretiz@gmail.com';   // único correo con acceso
const CLAVE = 'dueno', MAX = 600 * 1024;
async function fila() { const r = await sb('/rest/v1/presupuesto_privado?email=eq.' + CLAVE + '&select=data,rev'); return r && r[0] ? r[0] : null; }
exports.handler = async (event, context) => {
    try {
        const u = getUser(context);
        if (!u) return json(401, { error: 'Inicia sesión para entrar.' });
        if (String(u.email || '').toLowerCase() !== DUENO) return json(403, { error: 'Esta cuenta no tiene acceso a datos privados.' });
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
