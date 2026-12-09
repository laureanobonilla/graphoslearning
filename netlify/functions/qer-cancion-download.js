// «Tu canción»: la ÚNICA puerta de descarga. Sin pago verificado no entrega nada; con pago, redirige a un enlace firmado de 5 minutos.
const C = require('./_lib/qer-cancion');
exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    const q = event.queryStringParameters || {};
    const id = String(q.id || ''), v = parseInt(q.v || '1', 10);
    if (!C.UUID_RE.test(id) || !(v >= 1 && v <= 2)) return C.json(400, { error: 'Solicitud inválida' });
    try {
        const s = await C.getSong(id);
        if (!s || s.status !== 'ready' || v > (s.versions || 1)) return C.json(404, { error: 'Canción no encontrada' });
        if (!s.paid) return C.json(402, { error: 'Para descargarla primero hay que completar el pago.' });
        const url = await C.signedUrl(`${id}/v${v}.mp3`, 300, `${C.slug(s.title)}${(s.versions || 1) > 1 ? '-v' + v : ''}.mp3`);
        return { statusCode: 302, headers: { Location: url, 'Cache-Control': 'no-store' }, body: '' };
    } catch (e) {
        console.error('[qer-cancion-download]', e.message);
        return C.json(502, { error: 'No pudimos preparar la descarga. Reintenta.' });
    }
};
