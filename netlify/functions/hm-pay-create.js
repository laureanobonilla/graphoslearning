// HitMaker: crea la orden de PayPal con el precio del SERVIDOR y la ata a esta canción.
const { createOrder } = require('./_lib/paypal');
const H = require('./_lib/hm');
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return H.json(400, { error: 'JSON inválido' }); }
    const id = String(b.id || '');
    if (!H.UUID_RE.test(id)) return H.json(400, { error: 'Solicitud inválida' });
    try {
        const s = await H.getSong(id);
        if (!s || s.status !== 'ready') return H.json(404, { error: 'Tu canción todavía no está lista.' });
        if (s.paid) return H.json(409, { error: 'Esta canción ya está pagada.' });
        const orderID = await createOrder(H.PRICE_USD, 'hm-song-' + id);
        await H.patchSong(id, { order_id: orderID });
        return H.json(200, { orderID });
    } catch (e) {
        console.error('[hm-pay-create]', e.message);
        return H.json(502, { error: 'No se pudo iniciar el pago. Intenta de nuevo en un momento.' });
    }
};
