// HitMaker: registra el pedido con la letra YA revisada por la persona (propia o escrita por la IA) y el estilo.
// El trabajo pesado lo hace hm-background.
const H = require('./_lib/hm');

// País de la visita (solo el código de 2 letras): Netlify lo manda en x-nf-geo (JSON en base64).
function countryOf(event) {
    try {
        const h = event.headers || {};
        const raw = h['x-nf-geo'] || h['X-Nf-Geo'];
        const code = raw ? JSON.parse(Buffer.from(raw, 'base64').toString('utf8'))?.country?.code : (h['x-country'] || h['X-Country']);
        return code && /^[A-Za-z]{2}$/.test(String(code)) ? String(code).toUpperCase() : null;
    } catch (_e) { return null; }
}

exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return H.json(400, { error: 'JSON inválido' }); }
    const id = String(b.id || '');
    if (!H.UUID_RE.test(id)) return H.json(400, { error: 'Solicitud inválida' });
    const style = H.cleanStyle(b.style);
    const lyrics = String(b.lyrics || '').replace(/\r/g, '').trim();
    const title = String(b.title || '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Mi canción';
    const src = b.src === 'propia' ? 'propia' : 'ia';
    if (!style) return H.json(400, { error: 'Elige un estilo.' });
    if (lyrics.length < 60 || lyrics.length > 2400) return H.json(400, { error: 'La letra debe tener entre 60 y 2400 letras.' });
    const anonId = typeof b.anonId === 'string' ? b.anonId.slice(0, 64) : '';
    try {
        if (await H.getSong(id)) return H.json(200, { ok: true, id });
        const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
        const ip = H.ipHash(event);
        if (await H.countSongs(`ip_hash=eq.${ip}&created_at=gte.${encodeURIComponent(since)}&status=neq.failed`) >= H.ipMax())
            return H.json(429, { error: 'Ya hiciste varias canciones hoy. Vuelve mañana para crear otra.' });
        if (await H.countSongs(`created_at=gte.${encodeURIComponent(since)}&status=neq.failed`) >= H.dayMax())
            return H.json(429, { error: 'Hoy ya se hicieron todas las canciones que el estudio puede preparar. Vuelve mañana.' });
        const row = { id, genre: style, title, lyrics, lyrics_src: src, anon_id: anonId || null, ip_hash: ip, status: 'queued' };
        try { await H.insertSong({ ...row, country: countryOf(event) }); }
        catch (e) { // si todavía no existe la columna country, se crea la canción igual, sin el país
            if (!/country/i.test(String(e.message))) throw e;
            await H.insertSong(row);
        }
        return H.json(200, { ok: true, id });
    } catch (e) {
        console.error('[hm-start]', e.message);
        return H.json(502, { error: 'No pudimos abrir el estudio. Inténtalo de nuevo en un momento.' });
    }
};
