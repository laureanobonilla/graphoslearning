// «Crea tus canciones»: registro e ingreso con correo y contraseña. Devuelve un token de sesión (30 días).
const C = require('./_lib/cc-core');
const crypto = require('crypto');
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return C.json(400, { error: 'JSON inválido' }); }
    const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
    if (!C.EMAIL_RE.test(email)) return C.json(400, { error: 'Revisa tu correo.' });
    try {
        if (b.action === 'register') {
            if (pw.length < 8 || pw.length > 100) return C.json(400, { error: 'La contraseña debe tener al menos 8 caracteres.' });
            if ((await C.sel('cc_users', { email })).length) return C.json(409, { error: 'Ese correo ya tiene cuenta. Ingresa con tu contraseña.' });
            const salt = crypto.randomBytes(16).toString('hex'), id = crypto.randomUUID();
            await C.ins('cc_users', { id, email, salt, pass_hash: C.hashPw(pw, salt), quota: C.DEFAULT_QUOTA() });
            return C.json(200, { token: await C.newSession(id) });
        }
        if (b.action === 'login') {
            const u = (await C.sel('cc_users', { email }))[0];
            if (u && u.locked_until && new Date(u.locked_until) > new Date()) return C.json(429, { error: 'Demasiados intentos. Espera unos minutos.' });
            if (!u || !C.safeEq(C.hashPw(pw, u.salt), u.pass_hash)) {
                if (u) { const f = (u.fails || 0) + 1; await C.upd('cc_users', { id: u.id }, f >= 8 ? { fails: 0, locked_until: new Date(Date.now() + 15 * 60000).toISOString() } : { fails: f }); }
                return C.json(401, { error: 'Correo o contraseña incorrectos.' });
            }
            if (u.fails) await C.upd('cc_users', { id: u.id }, { fails: 0 });
            return C.json(200, { token: await C.newSession(u.id) });
        }
        return C.json(400, { error: 'Acción inválida' });
    } catch (e) {
        console.error('[cc-auth]', e.message);
        return C.json(502, { error: 'No pudimos procesarlo. Inténtalo de nuevo.' });
    }
};
