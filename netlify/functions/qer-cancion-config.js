// «Tu canción»: Client ID público de PayPal (para pintar el botón) y el precio, que decide el servidor.
const { SONG_PRICE_USD, SONG_STYLES, json } = require('./_lib/qer-cancion');
exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    const clientId = process.env.PAYPAL_CLIENT_ID;
    if (!clientId) return json(503, { error: 'PAYPAL_CLIENT_ID no está configurado en el servidor.' });
    return json(200, { clientId, priceUsd: SONG_PRICE_USD, styles: Object.keys(SONG_STYLES) }, { 'Cache-Control': 'public, max-age=300' });
};
