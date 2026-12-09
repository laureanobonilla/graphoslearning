// «Crea tus canciones»: la persona escribe la clave que le dio el dueño y se habilita la descarga de su cuenta.
const C = require('./_lib/cc-core');
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return C.json(400, { error: 'JSON inválido' }); }
    try {
        const u = await C.userFrom(event);
        if (!u) return C.json(401, { error: 'Ingresa de nuevo.' });
        if (u.unlocked) return C.json(200, { ok: true });
        if (u.key_locked_until && new Date(u.key_locked_until) > new Date()) return C.json(429, { error: 'Demasiados intentos. Espera unos minutos.' });
        if (!C.safeEq(C.normCode(b.code), C.unlockCode(u.id))) {
            const f = (u.key_fails || 0) + 1;
            await C.upd('cc_users', { id: u.id }, f >= 6 ? { key_fails: 0, key_locked_until: new Date(Date.now() + 15 * 60000).toISOString() } : { key_fails: f });
            return C.json(403, { error: 'Esa clave no es correcta. Revísala e inténtalo otra vez.' });
        }
        await C.upd('cc_users', { id: u.id }, { unlocked: true, key_fails: 0 });
        return C.json(200, { ok: true });
    } catch (e) { console.error('[cc-unlock]', e.message); return C.json(502, { error: 'No pudimos comprobar la clave.' }); }
};
