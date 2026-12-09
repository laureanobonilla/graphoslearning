// ¿Quién eres? (canción de pago, lectura gratis): entrega la lectura completa SIN cobrar. Lo único que se cobra es la descarga
// de la canción (qer-cancion-*). El readingId (UUID) actúa como único control de acceso, igual que en qer-get-reading.
const { getReading } = require('./_lib/qer-readings-store');
const { fullView } = require('./_lib/qer-reading-view');

const json = (statusCode, obj) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(obj) });
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'JSON inválido' }); }
    const readingId = String(b.readingId || '');
    if (b.app !== 'quien-eres' || !UUID_RE.test(readingId)) return json(400, { error: 'Solicitud inválida' });
    try {
        const reading = await getReading(readingId);
        if (!reading) return json(404, { error: 'Esa lectura ya no está disponible.' });
        if (!reading.map || !Array.isArray(reading.map.nodes) || !reading.map.nodes.length) return json(409, { error: 'La lectura todavía no está lista.' });
        return json(200, fullView(reading));
    } catch (err) {
        console.error('[open-reading]', err.message);
        return json(502, { error: 'No se pudo abrir tu lectura en este momento.' });
    }
};
