// HitMaker: prepara la letra ANTES de crear la canción. Dos modos:
//   ia      → escribe la letra a partir de lo que la persona cuenta;
//   ordenar → toma la letra que pegó y la reparte en estrofas con sus marcas, sin cambiar palabras.
// Nada se graba ni se gasta de Mozart aquí: la persona revisa y edita, y solo entonces crea la canción.
const H = require('./_lib/hm');
const { generateWithRetries } = require('./_lib/qer-gemini');

exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    const t0 = Date.now();
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return H.json(400, { error: 'JSON inválido' }); }
    const style = H.cleanStyle(b.style), mode = b.mode === 'ordenar' ? 'ordenar' : 'ia';
    const text = String(b.text || '').replace(/\r/g, '').trim();
    if (!style) return H.json(400, { error: 'Elige un estilo.' });
    if (mode === 'ia') {
        if (text.length < 15) return H.json(400, { error: 'Cuéntame un poco más de qué trata la canción.' });
        if (text.length > 1500) return H.json(400, { error: 'Es mucho texto: resúmelo a 1500 letras o menos.' });
        try {
            const d = await generateWithRetries(H.lyricsFromBriefPrompt(style, text), H.LYRICS_SCHEMA, H.validLyrics, { tag: 'hm-letra-ia', maxOutputTokens: 2000, deadline: t0 + 24000, attemptMs: 11000 });
            return H.json(200, { title: String(d.title).replace(/["“”]/g, '').trim().slice(0, 80), lyrics: String(d.lyrics).trim() });
        } catch (e) {
            console.error('[hm-lyrics] ia', e.message);
            return H.json(502, { error: 'No pudimos escribir la letra ahora. Inténtalo otra vez.' });
        }
    }
    if (text.length < 60) return H.json(400, { error: 'La letra es muy corta. Pega la letra completa.' });
    if (text.length > 2400) return H.json(400, { error: 'La letra es muy larga: máximo 2400 letras.' });
    try {
        const d = await generateWithRetries(H.orderPrompt(style, text), H.ORDER_SCHEMA, x => x && x.lyrics && H.sameWords(text, x.lyrics) && String(x.lyrics).length < 2600, { tag: 'hm-letra-ordenar', maxOutputTokens: 2400, deadline: t0 + 24000, attemptMs: 11000 });
        return H.json(200, { title: String(d.title || '').replace(/["“”]/g, '').trim().slice(0, 80), lyrics: String(d.lyrics).trim(), ordered: true });
    } catch (e) {
        console.error('[hm-lyrics] ordenar (se devuelve tal cual)', e.message);
        return H.json(200, { title: '', lyrics: H.localOrder(text), ordered: false });
    }
};
