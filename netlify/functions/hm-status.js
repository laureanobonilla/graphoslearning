// HitMaker: estado para el navegador. Solo entrega enlaces del ADELANTO (1:30 o la mitad); la canción completa sale únicamente por hm-download, tras el pago verificado.
const H = require('./_lib/hm');
exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    const id = String((event.queryStringParameters || {}).id || '');
    if (!H.UUID_RE.test(id)) return H.json(400, { error: 'Solicitud inválida' });
    try {
        const s = await H.getSong(id);
        if (!s) return H.json(404, { error: 'Canción no encontrada' });
        const out = { id, status: s.status, name: s.name || '', genre: s.genre, theme: s.theme, paid: !!s.paid, priceCrc: H.PRICE_CRC };
        if (s.status === 'failed') out.message = s.message || 'No pudimos grabar tu canción.';
        if (s.title) { out.title = s.title; out.lyrics = s.lyrics; }
        out.created = s.created_at;
        if (s.paid) out.paid = true;
        if (s.status === 'ready') {
            out.versions = s.versions || 1; out.previews = [];
            if (!s.previews_ok) await H.ensurePreviews(s);
            for (let i = 1; i <= out.versions; i++) out.previews.push(await H.signedUrl(H.audioPath(id, `p${i}.mp3`), 2 * 3600));
        }
        if (s.paid && s.status === 'ready') { out.full = []; for (let i = 1; i <= out.versions; i++) out.full.push(await H.signedUrl(H.audioPath(id, `v${i}.mp3`), 2 * 3600)); }
        return H.json(200, out);
    } catch (e) {
        console.error('[hm-status]', e.message);
        return H.json(502, { error: 'No pudimos leer el estado. Reintenta.' });
    }
};
