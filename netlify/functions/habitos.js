// «Mi sistema · 7 hábitos»: página privada de una sola persona (el dueño). Se entra con Netlify Identity (Google) y solo se acepta su correo.
// Los datos viven en Supabase (tabla habitos_privado); la plantilla inicial (con su contenido personal) se carga una vez por SQL y NO está en el repositorio, que es público.
//   GET   → { data, rev }                 (si aún no hay fila, data es null)
//   POST  → { accion:'guardar', data, rev }  (rechaza con 409 si otra pestaña guardó antes)
const { json, sb } = require('./_lib/rot-core');
const { getUser } = require('./_lib/auth');
const DUENO = 'bonillapretiz@gmail.com';
const MAX = 900 * 1024;
exports.handler = async (event, context) => {
    try {
        const u = getUser(context);
        if (!u) return json(401, { error: 'Inicia sesión para entrar.' });
        if (String(u.email || '').toLowerCase() !== DUENO) return json(403, { error: 'Esta cuenta no tiene acceso a esta página.' });
        const fila = async () => { const r = await sb('/rest/v1/habitos_privado?clave=eq.dueno&select=data,rev'); return r && r[0] ? r[0] : null; };
        if (event.httpMethod === 'GET') { const f = await fila(); return json(200, f ? { data: f.data, rev: f.rev } : { data: null, rev: 0 }); }
        if (event.httpMethod !== 'POST') return json(405, { error: 'Método no permitido' });
        let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Solicitud inválida' }); }
        if (b.accion !== 'guardar') return json(400, { error: 'Acción desconocida' });
        const txt = JSON.stringify(b.data || null);
        if (!b.data || b.data.v !== 1 || !Array.isArray(b.data.C) || !b.data.L || txt.length > MAX) return json(400, { error: 'Datos inválidos' });
        const f = await fila(), actual = f ? f.rev : 0;
        if (Number(b.rev) !== actual) return json(409, { error: 'Otra pestaña guardó cambios más recientes. Recarga la página.', rev: actual });
        if (f) { const r = await sb('/rest/v1/habitos_privado?clave=eq.dueno&rev=eq.' + actual, { method: 'PATCH', body: JSON.stringify({ data: b.data, rev: actual + 1, actualizado: new Date().toISOString() }) }); if (!r || !r.length) return json(409, { error: 'Otra pestaña guardó antes. Recarga la página.' }); }
        else await sb('/rest/v1/habitos_privado', { method: 'POST', body: JSON.stringify({ clave: 'dueno', data: b.data, rev: 1 }) });
        return json(200, { ok: true, rev: actual + 1 });
    } catch (e) { console.error('[habitos]', e.message); return json(500, { error: 'Error del servidor' }); }
};
