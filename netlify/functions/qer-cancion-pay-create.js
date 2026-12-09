// «Tu canción»: crea la orden de PayPal con el precio del SERVIDOR y la deja atada a esa canción.
const { createOrder } = require('./_lib/paypal');
const C = require('./_lib/qer-cancion');
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return C.json(400, { error: 'JSON inválido' }); }
    const id = String(b.id || '');
    if (!C.UUID_RE.test(id)) return C.json(400, { error: 'Solicitud inválida' });
    try {
        const s = await C.getSong(id);
        if (!s || s.status !== 'ready') return C.json(404, { error: 'Tu canción todavía no está lista.' });
        if (s.paid) return C.json(409, { error: 'Esta canción ya está pagada.' });
        const orderID = await createOrder(C.SONG_PRICE_USD, 'qer-song-' + id);
        await C.patchSong(id, { order_id: orderID }); // se ata ANTES de devolver el orderID
        return C.json(200, { orderID });
    } catch (e) {
        console.error('[qer-cancion-pay-create]', e.message);
        return C.json(502, { error: 'No se pudo iniciar el pago. Intenta de nuevo en un momento.' });
    }
};
