// Pregunta sobre una frase de un texto (o de una respuesta anterior). Solo el dueño; la clave de la IA vive aquí, nunca en la página.
const { GoogleGenAI } = require('@google/genai');
const { json } = require('./_lib/rot-core');
const { acceso } = require('./_lib/lector-core');
const MODOS = {
    explicar: 'Explícamela con palabras sencillas: qué dice y cómo encaja en el argumento del texto.',
    relevante: '¿Es esencial para el argumento del texto o es accesorio? Justifícalo y dime qué se perdería si se quitara.',
    depurar: 'Depura los conceptos: identifica los términos clave, defínelos con precisión, dime si tienen varios sentidos y cuál usa el autor.',
    supone: '¿Qué supuestos o premisas implícitas tiene, y qué tendría que ser cierto para que valga?',
    ejemplo: 'Dame un ejemplo concreto y cotidiano que lo ilustre.',
    contra: 'Presenta la mejor objeción o postura contraria, con justicia, y cómo podría responder el autor.'
};
const SISTEMA = 'Eres un asistente de lectura crítica para una sola persona que estudia textos complejos. Responde con claridad y sin rodeos, en unas 150 palabras (más solo si la pregunta lo exige). Párrafos cortos; usa **negrita** solo para lo esencial y listas solo si ayudan. Distingue lo que el texto dice de lo que tú infieres. No inventes citas, datos ni pasajes que no estén en el texto; si algo es ambiguo o falta contexto, dilo.';
const cut = (s, n) => String(s || '').slice(0, n);
const pedido = (x) => (x && MODOS[x.modo]) ? MODOS[x.modo] : cut(x && x.libre, 1500) || 'Explícamelo.';
const IDIOMA = { es: ' Responde siempre en español, aunque el texto esté en otro idioma.', en: ' Always reply in English, even if the text is in another language.', texto: ' Responde en el mismo idioma en que está escrito el texto que estoy leyendo (si el texto está en inglés, responde en inglés), sin importar el idioma en que esté escrito mi pedido.' };
async function llamar(prompt, idioma) {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const model = process.env.LECTOR_MODEL || 'gemini-3.8-flash';
    const intentos = [{ thinkingConfig: { thinkingLevel: 'low' } }, {}];
    let ultimo;
    for (const extra of intentos) {
        try {
            const r = await Promise.race([
                ai.models.generateContent({ model, contents: prompt, config: { systemInstruction: SISTEMA + (IDIOMA[idioma] || IDIOMA.texto), maxOutputTokens: 1800, temperature: 0.4, ...extra } }),
                new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo agotado')), 22000))
            ]);
            const t = (r && r.text || '').trim();
            if (t) return t;
            ultimo = new Error('respuesta vacía');
        } catch (e) { ultimo = e; if (!/thinking|budget|level|400|invalid|unsupported/i.test(e.message || '')) break; }
    }
    throw ultimo || new Error('sin respuesta');
}
exports.handler = async (event, context) => {
    try {
        const a = acceso(context);
        if (a.error) return json(a.status, { error: a.error });
        if (event.httpMethod !== 'POST') return json(405, { error: 'Método no permitido' });
        if (!process.env.GEMINI_API_KEY) return json(503, { error: 'Falta GEMINI_API_KEY en Netlify.' });
        let b; try { b = JSON.parse(event.body || '{}'); } catch { return json(400, { error: 'Solicitud inválida' }); }
        const frase = cut(b.frase, 1600).trim();
        let texto = String(b.texto || ''), centro = Math.max(0, Math.min(texto.length, Number(b.centro) || 0));
        if (texto.length > 90000) { const i = Math.max(0, centro - 45000); texto = (i ? '[…]\n' : '') + texto.slice(i, i + 90000) + (i + 90000 < texto.length ? '\n[…]' : ''); }
        const cadena = (Array.isArray(b.cadena) ? b.cadena : []).slice(-8);
        let p = `TEXTO QUE ESTOY LEYENDO${b.titulo ? ' (' + cut(b.titulo, 200) + ')' : ''}:\n<<<\n${texto}\n>>>\n\n`;
        if (cadena.length) {
            p += 'CONVERSACIÓN PREVIA SOBRE ESE TEXTO (de la duda original a la más reciente):\n';
            cadena.forEach((c, i) => { p += `${i + 1}. Frase: «${cut(c.frase, 600)}»\n   Mi pedido: ${pedido(c)}\n   Tu respuesta: ${cut(c.resp, 3500)}\n`; });
            p += '\n';
        }
        if (frase) p += b.origen === 'respuesta'
            ? `Ahora me genera una duda esta frase, tomada de tu respuesta anterior:\n«${frase}»\n\n`
            : `La frase del texto que me genera una duda es:\n«${frase}»\n\n`;
        else p += b.origen === 'respuesta'
            ? 'Mi pedido se refiere a tu última respuesta (la última de la conversación previa), tomada completa.\n\n'
            : 'Mi pedido se refiere al texto completo.\n\n';
        p += 'Mi pedido: ' + pedido(b);
        const respuesta = await llamar(p, ['es', 'en'].includes(b.idioma) ? b.idioma : 'texto');
        return json(200, { text: respuesta });
    } catch (e) { console.error('[lector-ask]', e.message); return json(502, { error: 'La IA no respondió (' + String(e.message).slice(0, 80) + '). Intenta de nuevo.' }); }
};
