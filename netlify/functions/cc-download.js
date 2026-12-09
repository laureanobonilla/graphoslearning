// «Crea tus canciones»: única puerta de descarga; exige sesión (cabecera Authorization) y cuenta habilitada con la clave. Devuelve un enlace firmado de 5 minutos.
const C = require('./_lib/cc-core');
exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    const qs = event.queryStringParameters || {}, id = String(qs.id || ''), v = parseInt(qs.v || '1', 10);
    if (!C.UUID_RE.test(id) || !(v >= 1 && v <= 2)) return C.json(400, { error: 'Solicitud inválida' });
    try {
        const u = await C.userFrom(event);
        if (!u) return C.json(401, { error: 'Ingresa de nuevo.' });
        const s = (await C.sel('cc_songs', { id, user_id: u.id }))[0];
        if (!s || s.status !== 'ready' || v > (s.versions || 1)) return C.json(404, { error: 'Canción no encontrada' });
        if (!u.unlocked) return C.json(402, { error: 'Para descargar necesitas tu clave de descarga.' });
        return C.json(200, { url: await C.signedUrl(`cc/${id}/v${v}.mp3`, 300, `${C.slug(s.title || 'cancion')}${(s.versions || 1) > 1 ? '-v' + v : ''}.mp3`) });
    } catch (e) { console.error('[cc-download]', e.message); return C.json(502, { error: 'No pudimos preparar la descarga.' }); }
};
