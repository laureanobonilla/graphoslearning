// HitMaker: valida las elecciones del jugador (solo opciones de lista + nombre opcional), aplica límites y registra el pedido.
// El trabajo pesado lo hace hm-background.
const H = require('./_lib/hm');
const { cleanName } = require('./_lib/qer-song');

exports.handler = async (event) => {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };
    let b; try { b = JSON.parse(event.body || '{}'); } catch { return H.json(400, { error: 'JSON inválido' }); }
    const id = String(b.id || '');
    if (!H.UUID_RE.test(id)) return H.json(400, { error: 'Solicitud inválida' });
    const genre = String(b.genre || ''), theme = String(b.theme || ''), hero = String(b.hero || ''), feeling = String(b.feeling || '');
    if (!Object.prototype.hasOwnProperty.call(H.GENRES, genre) || !H.THEMES.includes(theme) || !H.HEROES.includes(hero) || !H.FEELINGS.includes(feeling))
        return H.json(400, { error: 'Faltan elecciones del juego.' });
    const dedic = H.DEDICS.includes(b.dedic) ? b.dedic : 'ninguna';
    const wantsName = dedic !== 'ninguna', name = wantsName ? cleanName(b.name) : '';
    if (wantsName && !name) return H.json(400, { error: dedic === 'mi' ? 'Escribe tu nombre (solo letras, hasta 30).' : 'Escribe el nombre de la persona (solo letras, hasta 30).' });
    const phrases = [];
    for (const pick of (Array.isArray(b.phrases) ? b.phrases : []).slice(0, H.PHRASES.length)) {
        const qi = Number(pick && pick.q), ai = Number(pick && pick.a), P = H.PHRASES[qi];
        if (P && P.a[ai] != null) phrases.push({ q: P.q, a: P.a[ai] });
    }
    if (phrases.length < H.MIN_PHRASES) return H.json(400, { error: `Completa al menos ${H.MIN_PHRASES} frases.` });
    if (name) phrases.push({ q: '__dedic', a: dedic }); // se guarda aquí a quién va dedicada (sin columna extra)
    const anonId = typeof b.anonId === 'string' ? b.anonId.slice(0, 64) : '';
    try {
        if (await H.getSong(id)) return H.json(200, { ok: true, id });
        const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
        const ip = H.ipHash(event);
        if (await H.countSongs(`ip_hash=eq.${ip}&created_at=gte.${encodeURIComponent(since)}&status=neq.failed`) >= H.ipMax())
            return H.json(429, { error: 'Ya hiciste varias canciones hoy. Vuelve mañana para crear otro éxito.' });
        if (await H.countSongs(`created_at=gte.${encodeURIComponent(since)}&status=neq.failed`) >= H.dayMax())
            return H.json(429, { error: 'Hoy ya se hicieron todas las canciones que el estudio puede preparar. Vuelve mañana.' });
        await H.insertSong({ id, name: name || null, genre, theme, hero, feeling, phrases, anon_id: anonId || null, ip_hash: ip, status: 'queued' });
        return H.json(200, { ok: true, id });
    } catch (e) {
        console.error('[hm-start]', e.message);
        return H.json(502, { error: 'No pudimos abrir el estudio. Inténtalo de nuevo en un momento.' });
    }
};
