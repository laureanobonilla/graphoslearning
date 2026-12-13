// HitMaker: confirma el cobro EN EL SERVIDOR. Solo marca la canción como pagada si PayPal responde COMPLETED
// por el monto del servidor y la orden es la creada para esta canción. Sin pago verificado, no hay descarga.
const { captureOrderDetailed } = require('./_lib/paypal');
const H = require('./_lib/hm');
exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return H.json(400, { error: 'JSON inválido' }); }
    const id = String(b.id || ''), orderID = String(b.orderID || '');
    if (!H.UUID_RE.test(id) || !orderID) return H.json(400, { error: 'Solicitud inválida' });
    try {
        const s = await H.getSong(id);
        if (!s) return H.json(404, { error: 'Canción no encontrada' });
        if (s.paid) return H.json(200, { ok: true, paid: true });
        if (!s.order_id || s.order_id !== orderID) return H.json(400, { error: 'Esa orden no corresponde a esta canción.' });
        const r = await captureOrderDetailed(orderID);
        if (!r.ok) {
            await H.patchSong(id, { pay_status: 'rechazado:' + String(r.issue).slice(0, 60) });
            return H.json(402, { error: r.issue === 'INSTRUMENT_DECLINED' ? 'Tu medio de pago fue rechazado. Prueba con otro.' : 'PayPal no pudo completar el pago. No se cobró nada.' });
        }
        const order = r.order, cap = order.purchase_units && order.purchase_units[0] && order.purchase_units[0].payments && order.purchase_units[0].payments.captures && order.purchase_units[0].payments.captures[0];
        const good = order.status === 'COMPLETED' && cap && cap.status === 'COMPLETED' && cap.amount.currency_code === 'USD' && Number(cap.amount.value) >= Number(H.PRICE_USD) - 0.01;
        if (!good) {
            await H.patchSong(id, { pay_status: `no_verificado:${order.status}` });
            return H.json(402, { error: 'El pago quedó pendiente. Si ya se cobró, escríbeme y te habilito la descarga.' });
        }
        await H.patchSong(id, { paid: true, paid_at: new Date().toISOString(), payer_email: (order.payer && order.payer.email_address) || null, pay_status: 'completed' });
        return H.json(200, { ok: true, paid: true });
    } catch (e) {
        console.error('[hm-pay-capture]', e.message);
        return H.json(502, { error: 'No se pudo confirmar el pago. Si el cargo sí se hizo, escríbeme y lo resuelvo.' });
    }
};
