// HitMaker: listas del juego y precio (los decide el servidor) + Client ID público de PayPal.
const H = require('./_lib/hm');
exports.handler = async (event) => {
    if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method Not Allowed' };
    return H.json(200, {
        genres: Object.keys(H.GENRES), themes: H.THEMES, heroes: H.HEROES, feelings: H.FEELINGS, phrases: H.PHRASES, minPhrases: H.MIN_PHRASES,
        priceUsd: H.PRICE_USD, clientId: process.env.PAYPAL_CLIENT_ID || null
    }, { 'Cache-Control': 'public, max-age=300' });
};
