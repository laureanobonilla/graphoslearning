// «Crea tus canciones»: panel del dueño. Lista cuentas, cambia el cupo y muestra la clave de descarga de cada una.
const C = require('./_lib/cc-core');
exports.handler = async (event) => {
    if (!C.isAdmin(event)) return C.json(403, { error: 'No autorizado' });
    try {
        if (event.httpMethod === 'GET') {
            const users = await C.sel('cc_users', {}, '&order=created_at.desc&limit=300');
            const songs = await C.sel('cc_songs', {}, '&select=user_id,status&limit=5000');
            const used = {}; songs.forEach(s => { if (s.status !== 'failed') used[s.user_id] = (used[s.user_id] || 0) + 1; });
            return C.json(200, { users: users.map(u => ({ id: u.id, email: u.email, created_at: u.created_at, quota: u.quota, used: used[u.id] || 0, unlocked: !!u.unlocked, code: C.unlockCode(u.id) })) });
        }
        if (event.httpMethod === 'POST') {
            const b = JSON.parse(event.body || '{}');
            if (b.action === 'create') {
                const name = C.normUser(b.username); if (!name) return C.json(400, { error: 'Nombre inválido (2 a 40 letras, números o . _ - @).' });
                if ((await C.sel('cc_users', { email: name })).length) return C.json(409, { error: 'Ese nombre ya existe.' });
                const n = b.quota === undefined || b.quota === '' ? C.DEFAULT_QUOTA() : parseInt(b.quota, 10); if (!(n >= 0 && n <= 200)) return C.json(400, { error: 'Cupo inválido' });
                const id = require('crypto').randomUUID(); await C.ins('cc_users', { id, email: name, salt: '-', pass_hash: '-', quota: n }); return C.json(200, { ok: true, id });
            }
            if (b.action === 'quota') { const n = parseInt(b.quota, 10); if (!(n >= 0 && n <= 200)) return C.json(400, { error: 'Cupo inválido' }); await C.upd('cc_users', { id: String(b.id) }, { quota: n }); return C.json(200, { ok: true }); }
            if (b.action === 'lock') { await C.upd('cc_users', { id: String(b.id) }, { unlocked: false }); return C.json(200, { ok: true }); }
        }
        return C.json(400, { error: 'Acción inválida' });
    } catch (e) { console.error('[cc-admin]', e.message); return C.json(502, { error: 'Error: ' + e.message }); }
};
