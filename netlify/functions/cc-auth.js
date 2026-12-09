// «Crea tus canciones»: ingreso solo con el nombre de usuario que da el dueño (se crea en el panel). Devuelve un token de sesión (30 días).
const C = require('./_lib/cc-core');
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return C.json(400, { error: 'JSON inválido' }); }
    const name = C.normUser(b.username);
    if (!name) return C.json(400, { error: 'Escribe tu nombre de usuario.' });
    try {
        const u = (await C.sel('cc_users', { email: name }))[0];
        if (u && u.locked_until && new Date(u.locked_until) > new Date()) return C.json(429, { error: 'Demasiados intentos. Espera unos minutos.' });
        if (!u) return C.json(401, { error: 'Ese nombre de usuario no existe. Revisa que esté igual a como te lo di.' });
        return C.json(200, { token: await C.newSession(u.id) });
    } catch (e) {
        console.error('[cc-auth]', e.message);
        return C.json(502, { error: 'No pudimos procesarlo. Inténtalo de nuevo.' });
    }
};
