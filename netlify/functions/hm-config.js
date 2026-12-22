// HitMaker: estilos, precio en colones y datos del SINPE (los decide el servidor).
const H = require('./_lib/hm');
exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    return H.json(200, {
        main: H.STYLE_MAIN, more: H.STYLE_MORE, priceCrc: H.PRICE_CRC,
        sinpe: { phone: H.SINPE_PHONE, name: H.PAYEE }, whatsapp: H.WHATSAPP
    }, { 'Cache-Control': 'public, max-age=300' });
};
