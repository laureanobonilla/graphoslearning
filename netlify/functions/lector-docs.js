// Textos del Lector (uno por fila en lector_docs).
//   GET            → { docs: [{ id, titulo, actualizado }] }
//   GET ?id=X      → { id, titulo, data, rev }
//   POST { accion:'guardar', id, titulo, data, rev }  → crea (rev 0) o actualiza; 409 si otra pestaña guardó antes
//   POST { accion:'borrar', id }
const { json, sb } = require('./_lib/rot-core');
const { acceso } = require('./_lib/lector-core');
const MAX = 4 * 1024 * 1024;
const okId = (s) => typeof s === 'string' && /^[a-z0-9]{6,40}$/.test(s);
exports.handler = async (event, context) => {
    try {
        const a = acceso(context);
        if (a.error) return json(a.status, { error: a.error });
        if (event.httpMethod === 'GET') {
            const id = (event.queryStringParameters || {}).id;
            if (id) {
                if (!okId(id)) return json(400, { error: 'Identificador inválido' });
                const r = await sb('/rest/v1/lector_docs?id=eq.' + id + '&select=id,titulo,data,rev');
                return r && r[0] ? json(200, r[0]) : json(404, { error: 'No existe ese texto.' });
            }
            const r = await sb('/rest/v1/lector_docs?select=id,titulo,actualizado&order=actualizado.desc&limit=200');
            return json(200, { docs: r || [] });
        }
        if (event.httpMethod !== 'POST') return json(405, { error: 'Método no permitido' });
        let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Solicitud inválida' }); }
        if (!okId(b.id)) return json(400, { error: 'Identificador inválido' });
        if (b.accion === 'borrar') { await sb('/rest/v1/lector_docs?id=eq.' + b.id, { method: 'DELETE' }); return json(200, { ok: true }); }
        if (b.accion !== 'guardar') return json(400, { error: 'Acción desconocida' });
        const txt = JSON.stringify(b.data || null);
        if (!b.data || typeof b.data.texto !== 'string' || !Array.isArray(b.data.notas) || txt.length > MAX) return json(400, { error: 'Datos inválidos o demasiado grandes' });
        const titulo = String(b.titulo || '').slice(0, 200);
        const f = await sb('/rest/v1/lector_docs?id=eq.' + b.id + '&select=rev'), actual = f && f[0] ? f[0].rev : 0;
        if (Number(b.rev) !== actual) return json(409, { error: 'Otra pestaña guardó cambios más recientes. Recarga la página.', rev: actual });
        if (f && f[0]) {
            const r = await sb('/rest/v1/lector_docs?id=eq.' + b.id + '&rev=eq.' + actual, { method: 'PATCH', body: JSON.stringify({ titulo, data: b.data, rev: actual + 1, actualizado: new Date().toISOString() }) });
            if (!r || !r.length) return json(409, { error: 'Otra pestaña guardó cambios más recientes. Recarga la página.' });
        } else await sb('/rest/v1/lector_docs', { method: 'POST', body: JSON.stringify({ id: b.id, titulo, data: b.data, rev: 1 }) });
        return json(200, { ok: true, rev: actual + 1 });
    } catch (e) { console.error('[lector-docs]', e.message); return json(500, { error: 'Error del servidor' }); }
};
