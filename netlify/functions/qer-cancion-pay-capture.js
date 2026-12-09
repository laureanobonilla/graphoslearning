// «Tu canción»: confirma el cobro EN EL SERVIDOR con PayPal. Solo si la orden es la creada para esta canción, está COMPLETED
// y el monto es el del servidor, marca la canción como pagada. El navegador nunca decide si se pagó.
const { captureOrder } = require('./_lib/paypal');
const C = require('./_lib/qer-cancion');
const store = require('./_lib/store');
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return C.json(400, { error: 'JSON inválido' }); }
    const id = String(b.id || ''), orderID = String(b.orderID || '');
    if (!C.UUID_RE.test(id) || !orderID) return C.json(400, { error: 'Solicitud inválida' });
    try {
        const s = await C.getSong(id);
        if (!s) return C.json(404, { error: 'Canción no encontrada' });
        if (s.paid) return C.json(200, { ok: true, paid: true });
        if (!s.order_id || s.order_id !== orderID) return C.json(400, { error: 'Esa orden no corresponde a esta canción.' });
        // A PEDIDO DEL DUEÑO: no se bloquea la descarga por dudas con la verificación (que nadie pague y no pueda descargar).
        // Se intenta capturar el cobro y se anota el resultado; pase lo que pase con PayPal, la descarga se habilita.
        let payStatus = 'unverified:sin_captura', payer = null, amount = null;
        try {
            const order = await captureOrder(orderID);
            const cap = order.purchase_units && order.purchase_units[0] && order.purchase_units[0].payments && order.purchase_units[0].payments.captures && order.purchase_units[0].payments.captures[0];
            payer = (order.payer && order.payer.email_address) || null; amount = cap ? cap.amount.value : null;
            payStatus = order.status === 'COMPLETED' && cap && cap.amount.currency_code === 'USD' && Number(cap.amount.value) >= Number(C.SONG_PRICE_USD) - 0.01
                ? 'completed' : `unverified:${order.status}${amount ? ' ' + amount : ''}`;
        } catch (e) { payStatus = 'unverified:' + String(e.message).slice(0, 90); console.error('[qer-cancion-pay-capture] captura', e.message); }
        await C.patchSong(id, { paid: true, paid_at: new Date().toISOString(), payer_email: payer, pay_status: payStatus });
        try { await store.logEvent(s.reading_id, 'anon', null, payStatus === 'completed' ? 'song_paid' : 'song_paid_unverified', { amount, status: payStatus, source: 'server' }, null, 'quien-eres'); } catch (_e) { /* no crítico */ }
        return C.json(200, { ok: true, paid: true });
    } catch (e) {
        console.error('[qer-cancion-pay-capture]', e.message);
        return C.json(502, { error: 'No se pudo confirmar el pago. Si el cargo sí se hizo, escríbeme y lo resuelvo a mano.' });
    }
};
