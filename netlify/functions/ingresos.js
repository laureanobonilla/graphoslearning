// Devuelve el país del visitante (para mostrar las cifras en su moneda). No guarda nada.
const { json, countryOf } = require('./_lib/rot-core');
exports.handler = async (event) => json(200, { pais: countryOf(event) || '' });
