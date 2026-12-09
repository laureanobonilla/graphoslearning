// «Tu canción»: estado para el navegador. Cuando está lista devuelve enlaces de ESCUCHA (firmados, de poca duración);
// la descarga solo existe en qer-cancion-download y exige pago verificado.
const C = require('./_lib/qer-cancion');

exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    const id = String((event.queryStringParameters || {}).id || '');
    if (!C.UUID_RE.test(id)) return C.json(400, { error: 'Solicitud inválida' });
    try {
        const s = await C.getSong(id);
        if (!s) return C.json(404, { error: 'Canción no encontrada' });
        const out = { id, status: s.status, name: s.name || '', style: s.style, paid: !!s.paid, priceUsd: C.SONG_PRICE_USD };
        if (s.status === 'failed') out.message = s.message || 'No pudimos crear tu canción.';
        if (s.title) { out.title = s.title; out.lyrics = s.lyrics; }
        if (s.status === 'ready') {
            out.versions = s.versions || 1;
            out.previews = [];
            for (let i = 1; i <= out.versions; i++) out.previews.push(await C.signedUrl(`${id}/${s.paid ? 'v' : 'p'}${i}.mp3`, 2 * 3600));
            out.previewSecs = s.paid ? 0 : C.PREVIEW_SECS;
        }
        return C.json(200, out);
    } catch (e) {
        console.error('[qer-cancion-status]', e.message);
        return C.json(502, { error: 'No pudimos leer el estado. Reintenta.' });
    }
};
