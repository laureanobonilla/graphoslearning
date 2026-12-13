// HitMaker: ÚNICA puerta de descarga. Sin pago verificado no entrega nada; con pago, enlace firmado de 5 minutos.
const H = require('./_lib/hm');
exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    const q = event.queryStringParameters || {};
    const id = String(q.id || ''), v = parseInt(q.v || '1', 10);
    if (!H.UUID_RE.test(id) || !(v >= 1 && v <= 2)) return H.json(400, { error: 'Solicitud inválida' });
    try {
        const s = await H.getSong(id);
        if (!s || s.status !== 'ready' || v > (s.versions || 1)) return H.json(404, { error: 'Canción no encontrada' });
        if (!s.paid) return H.json(402, { error: 'Para descargarla primero hay que completar el pago.' });
        const url = await H.signedUrl(H.audioPath(id, `v${v}.mp3`), 300, `${H.slug(s.title)}${(s.versions || 1) > 1 ? '-v' + v : ''}.mp3`);
        return { statusCode: 302, headers: { Location: url, 'Cache-Control': 'no-store' }, body: '' };
    } catch (e) {
        console.error('[hm-download]', e.message);
        return H.json(502, { error: 'No pudimos preparar la descarga. Reintenta.' });
    }
};
