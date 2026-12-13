// HitMaker: estado para el navegador. Lista → enlaces de escucha firmados (adelanto de 45 s si no se pagó).
const H = require('./_lib/hm');
exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    const id = String((event.queryStringParameters || {}).id || '');
    if (!H.UUID_RE.test(id)) return H.json(400, { error: 'Solicitud inválida' });
    try {
        const s = await H.getSong(id);
        if (!s) return H.json(404, { error: 'Canción no encontrada' });
        const out = { id, status: s.status, name: s.name || '', genre: s.genre, theme: s.theme, paid: !!s.paid, priceUsd: H.PRICE_USD };
        if (s.status === 'failed') out.message = s.message || 'No pudimos grabar tu canción.';
        if (s.title) { out.title = s.title; out.lyrics = s.lyrics; }
        if (s.status === 'ready') {
            out.versions = s.versions || 1; out.previews = [];
            for (let i = 1; i <= out.versions; i++) out.previews.push(await H.signedUrl(H.audioPath(id, `${s.paid ? 'v' : 'p'}${i}.mp3`), 2 * 3600));
            out.previewSecs = s.paid ? 0 : H.PREVIEW_SECS;
        }
        return H.json(200, out);
    } catch (e) {
        console.error('[hm-status]', e.message);
        return H.json(502, { error: 'No pudimos leer el estado. Reintenta.' });
    }
};
